import { createHash } from "node:crypto";
import { canBoost } from "@/features/marketing/engine/topsis";
import type { ChannelId } from "@/features/marketing/engine/topsis";
import { CostSourceSchema, FxSchema } from "@/features/marketing/cost-estimation/types";
import type {
  CostProvider,
  CostRequest,
  CostSnapshot,
  CostSource,
  Fx,
} from "@/features/marketing/cost-estimation/types";

const DAY = 86_400_000;
const MAX_SOURCE_AGE = 365 * DAY;
type CachedQuote = { source: CostSource; expiresAt: number };
const cache = new Map<string, CachedQuote>();
const pending = new Map<string, Promise<CachedQuote | undefined>>();

export function plannedSpendOnly(channelId: ChannelId, now: Date): CostSnapshot {
  return {
    channelId,
    schemaVersion: "marketing-cost-snapshot-v3",
    allocationUse: "advisory_only",
    checkedAt: now.toISOString(),
    isActualPlatformBilling: false,
    isCrossMarketExtrapolation: false,
    status: canBoost(channelId) ? "offline" : "organic",
    note: canBoost(channelId)
      ? "No market price has been checked. Use the suggested spend for planning."
      : "Organic or operational costs only. Set aside creative or tool costs separately where needed.",
  };
}

export function costCacheKey(request: CostRequest, providerId: string) {
  return createHash("sha256")
    .update(
      JSON.stringify([
        "marketing-cost-v2.0",
        request.companyId,
        providerId,
        request.channelId,
        request.country,
        request.location,
        [...request.goals].sort(),
        request.language,
        [...request.keywords].sort(),
        request.monthlyLkr,
        request.durationDays,
        request.now.toISOString().slice(0, 7),
      ]),
    )
    .digest("hex");
}

export function convertCostRange(source: CostSource, rates: Fx[], now: Date) {
  const fx = rates.find((rate) => {
    const age = now.getTime() - Date.parse(rate.asOfDate);
    return (
      FxSchema.safeParse(rate).success &&
      rate.currency === source.currency &&
      age >= 0 &&
      age <= 7 * DAY
    );
  });
  const multiplier = source.currency === "LKR" ? 1 : fx?.rateToLkr;
  if (!multiplier) return {};
  const lkr = {
    low: source.low * multiplier,
    base: (source.base ?? (source.low + source.high) / 2) * multiplier,
    high: source.high * multiplier,
  };
  if (
    Object.values(lkr).some((value) => !Number.isFinite(value) || value <= 0) ||
    !(lkr.low < lkr.base && lkr.base < lkr.high)
  )
    return {};
  return { lkr, fx: source.currency === "LKR" ? undefined : fx };
}

export function illustrativeOutcome(
  metric: CostSource["metric"],
  budget: number,
  low: number,
  high: number,
) {
  if (metric === "top_of_page_bid" || !budget || !(low > 0 && high > low)) return;
  const multiplier = metric === "CPM" ? 1000 : 1;
  const minimum = Math.floor((multiplier * budget) / high);
  const maximum = Math.floor((multiplier * budget) / low);
  if (!Number.isSafeInteger(minimum) || !Number.isSafeInteger(maximum)) return;
  return {
    unit: metric === "CPM" ? ("impressions" as const) : ("clicks" as const),
    low: minimum,
    high: maximum,
  };
}

async function loadQuote(provider: CostProvider, request: CostRequest, key: string) {
  const inFlight = pending.get(key);
  if (inFlight) return inFlight;
  const operation = (async () => {
    try {
      const parsed = CostSourceSchema.safeParse(await provider.fetch(request));
      if (
        !parsed.success ||
        parsed.data.channelId !== request.channelId ||
        parsed.data.country !== request.country
      )
        return;
      const age = request.now.getTime() - Date.parse(parsed.data.asOfDate);
      if (age < 0 || age > MAX_SOURCE_AGE) return;
      const quote = {
        source: parsed.data,
        expiresAt: Math.min(
          request.now.getTime() + provider.ttlMs,
          Date.parse(parsed.data.asOfDate) + MAX_SOURCE_AGE,
        ),
      };
      if (cache.size >= 512) cache.delete(cache.keys().next().value!);
      cache.set(key, quote);
      return quote;
    } catch {
      return;
    }
  })();
  pending.set(key, operation);
  try {
    return await operation;
  } finally {
    pending.delete(key);
  }
}

export async function estimateChannelCost(
  request: CostRequest,
  providers: CostProvider[],
  rates: Fx[],
  previous?: CostSnapshot,
): Promise<CostSnapshot> {
  const empty = plannedSpendOnly(request.channelId, request.now);
  if (empty.status === "organic") return empty;
  const applicable = providers.filter((provider) => provider.supports(request));
  const now = request.now.getTime();
  const isMeta = request.channelId === "facebook" || request.channelId === "instagram";
  const metaStatus = isMeta
    ? applicable.some((provider) => provider.id.startsWith("meta-"))
      ? "no_usable_data"
      : request.metaConfigured
        ? "not_checked"
        : "not_connected"
    : undefined;
  for (const provider of applicable) {
    const key = costCacheKey(request, provider.id);
    const cached = cache.get(key);
    const isCached = !!cached && cached.expiresAt > now;
    const quote = isCached ? cached : await loadQuote(provider, request, key);
    if (!quote) continue;
    const converted = convertCostRange(quote.source, rates, request.now);
    return {
      ...empty,
      ...converted,
      source: quote.source,
      metaStatus:
        provider.id.startsWith("meta-") && quote.source.measurement ? "historical" : metaStatus,
      status: isCached ? "cached" : "available",
      expiresAt: new Date(
        Math.min(
          quote.expiresAt,
          converted.fx ? Date.parse(converted.fx.asOfDate) + 7 * DAY : Infinity,
        ),
      ).toISOString(),
      note: converted.lkr
        ? "Dated estimate for planning. Platform fees vary."
        : "LKR estimate unavailable. No current dated FX rate is configured.",
      outcome:
        converted.lkr && quote.source.outcomesComparable
          ? illustrativeOutcome(
              quote.source.metric,
              request.monthlyLkr,
              converted.lkr.low,
              converted.lkr.high,
            )
          : undefined,
    };
  }
  if (
    previous?.source &&
    (previous.source.sourceName !== "Meta Ads Insights" || metaStatus === "no_usable_data") &&
    applicable.length &&
    previous.expiresAt &&
    Date.parse(previous.expiresAt) <= now
  ) {
    return {
      ...empty,
      source: previous.source,
      metaStatus: previous.source.sourceName === "Meta Ads Insights" ? "stale" : metaStatus,
      expiresAt: previous.expiresAt,
      status: "stale",
      note: "The previous source has expired. We could not verify a replacement. Use planned spend only.",
    };
  }
  return {
    ...empty,
    metaStatus,
    status: applicable.length ? "unavailable" : "offline",
    note: applicable.length
      ? "No compatible dated source returned a usable price range."
      : "Integration not configured. Use the suggested spend for planning.",
  };
}
