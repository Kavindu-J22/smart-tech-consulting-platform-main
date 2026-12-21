import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { providerJson } from "@/features/marketing/cost-estimation/providers/http";
import type { CostProvider, CostRequest } from "@/features/marketing/cost-estimation/types";

const accountId = z.string().regex(/^\d+$/);
export const MetaConfig = z.object({
  accountId,
  accessToken: z.string().min(1),
  version: z.string().regex(/^v\d+\.0$/),
  adSetByPlacement: z.object({ facebook: accountId.optional(), instagram: accountId.optional() }),
});

const rowSchema = z.object({
  adset_id: accountId.optional(),
  country: z.string().optional(),
  publisher_platform: z.string().optional(),
  account_currency: z.string().regex(/^[A-Z]{3}$/),
  date_start: z.iso.date(),
  date_stop: z.iso.date(),
  impressions: z.coerce.number().int().nonnegative(),
  cpm: z.coerce.number().nonnegative().nullish(),
  cpc: z.coerce.number().nonnegative().nullish(),
  objective: z
    .string()
    .regex(/^[A-Z0-9_]+$/)
    .nullish(),
});
const rowsSchema = z.object({
  data: z.array(rowSchema),
  paging: z.object({ next: z.string().optional() }).optional(),
});

export function parseMetaHistorical(
  payload: unknown,
  request: CostRequest,
  since: string,
  until: string,
) {
  const parsed = rowsSchema.safeParse(payload);
  if (!parsed.success || parsed.data.paging?.next) return;
  const rows = parsed.data.data.filter(
    (row) =>
      row.country === request.country &&
      row.publisher_platform === request.channelId &&
      row.impressions >= 100 &&
      row.date_start === row.date_stop &&
      row.date_start >= since &&
      row.date_stop <= until,
  );
  if (
    new Set(rows.map((row) => row.account_currency)).size !== 1 ||
    new Set(rows.map((row) => row.date_start)).size !== rows.length
  )
    return;
  const aimsForClicks = request.goals.some((goal) =>
    ["website_visitors", "leads", "sales"].includes(goal),
  );
  const cpc = rows.flatMap((row) => (row.cpc ? [row.cpc] : []));
  const useCpc = aimsForClicks && cpc.length >= 3 && Math.min(...cpc) < Math.max(...cpc);
  const eligible = rows.filter((row) => (useCpc ? row.cpc : row.cpm));
  const values = eligible.map((row) => (useCpc ? row.cpc! : row.cpm!)).sort((a, b) => a - b);
  if (values.length < 3) return;
  const low = values[Math.floor((values.length - 1) * 0.2)];
  const high = values[Math.ceil((values.length - 1) * 0.8)];
  if (low >= high) return;
  const metric = useCpc ? ("CPC" as const) : ("CPM" as const);
  const observedDays = eligible.map((row) => row.date_start).sort();
  const objectives = [...new Set(eligible.map((row) => row.objective ?? "Objective not returned"))];
  return {
    channelId: request.channelId,
    kind: "official_historical" as const,
    country: request.country,
    sourceName: "Meta Ads Insights",
    sourceUrl: "https://developers.facebook.com/documentation/ads-commerce/marketing-api/insights",
    currency: rows[0].account_currency,
    metric,
    low,
    high,
    observedPeriod: `${since} to ${until} (account time zone)`,
    asOfDate: until,
    objective: objectives.join(" · "),
    placement: `${request.channelId} placements in Sri Lanka`,
    caveat: `Historical ad-set benchmark from daily ${metric} percentiles. Days with fewer than 100 impressions are omitted. Your campaign may differ.`,
    version: "meta-insights-adset-v3",
    measurement: {
      fetchedAt: request.now.toISOString(),
      method: "Sorted daily rates. Low uses floor(0.20 × (n − 1)); high uses ceil(0.80 × (n − 1)).",
      filters: [
        "Sri Lanka (LK)",
        `Publisher platform ${request.channelId}`,
        "One ad set, one row per eligible day",
        "At least 100 impressions per day and a positive rate",
      ],
      sampleCount: values.length,
      sampleUnit: "eligible ad-set days" as const,
      impressions: eligible.reduce((sum, row) => sum + row.impressions, 0),
      observedFrom: observedDays[0],
      observedTo: observedDays.at(-1),
    },
  };
}

function matchPlacement(
  countryPayload: unknown,
  placementPayload: unknown,
  adSetId: string,
  channel: string,
) {
  const country = rowsSchema.safeParse(countryPayload);
  const placement = rowsSchema.safeParse(placementPayload);
  if (
    !country.success ||
    !placement.success ||
    country.data.paging?.next ||
    placement.data.paging?.next
  )
    return;
  const countryRows = country.data.data;
  const placementRows = placement.data.data.filter((row) => row.impressions > 0);
  if (
    !placementRows.length ||
    placementRows.some((row) => row.publisher_platform !== channel || row.adset_id !== adSetId) ||
    countryRows.some((row) => !row.country || row.adset_id !== adSetId) ||
    [...countryRows, ...placementRows].some((row) => row.date_start !== row.date_stop) ||
    new Set([...countryRows, ...placementRows].map((row) => row.account_currency)).size !== 1
  )
    return;
  // The API supports each breakdown separately. Require matching impression coverage on every day
  // before assigning country rows to a placement with an exclusive delivery history.
  const impressions = (rows: z.infer<typeof rowSchema>[], day: string) =>
    rows.filter((row) => row.date_start === day).reduce((total, row) => total + row.impressions, 0);
  const days = new Set([...countryRows, ...placementRows].map((row) => row.date_start));
  if ([...days].some((day) => impressions(countryRows, day) !== impressions(placementRows, day)))
    return;
  return { data: countryRows.map((row) => ({ ...row, publisher_platform: channel })) };
}

export function metaInsightsProvider(config: z.infer<typeof MetaConfig>): CostProvider {
  const getAdSet = (channelId: CostRequest["channelId"]) =>
    channelId === "facebook" || channelId === "instagram"
      ? config.adSetByPlacement[channelId]
      : undefined;
  return {
    id: `meta-${config.version}-adset-insights-v3-${createHash("sha256").update(JSON.stringify(config)).digest("hex")}`,
    ttlMs: 3 * 86_400_000,
    supports: ({ channelId }) => !!getAdSet(channelId),
    async fetch(request) {
      const adSetId = getAdSet(request.channelId);
      if (!adSetId) return;
      const until = new Date(request.now.getTime() - 2 * 86_400_000).toISOString().slice(0, 10);
      const since = new Date(request.now.getTime() - 31 * 86_400_000).toISOString().slice(0, 10);
      const readBreakdown = (breakdowns: "country" | "publisher_platform") => {
        const url = new URL(
          `https://graph.facebook.com/${config.version}/act_${config.accountId}/insights`,
        );
        url.search = new URLSearchParams({
          fields: "adset_id,account_currency,impressions,objective,cpc,cpm,date_start,date_stop",
          level: "adset",
          breakdowns,
          time_increment: "1",
          filtering: JSON.stringify([{ field: "adset.id", operator: "IN", value: [adSetId] }]),
          time_range: JSON.stringify({ since, until }),
          limit: "500",
        }).toString();
        return providerJson(
          url,
          { headers: { Authorization: `Bearer ${config.accessToken}` } },
          true,
        );
      };
      const [country, placement] = await Promise.all([
        readBreakdown("country"),
        readBreakdown("publisher_platform"),
      ]);
      const source = parseMetaHistorical(
        matchPlacement(country, placement, adSetId, request.channelId),
        request,
        since,
        until,
      );
      if (!source) return;
      return {
        ...source,
        measurement: {
          ...source.measurement,
          fetchedAt: new Date().toISOString(),
          maskedAccount: `••••${config.accountId.slice(config.accountId.length > 6 ? -4 : -2).padStart(2, "•")}`,
          filters: [
            ...source.measurement.filters,
            "Country and publisher-platform totals reconcile by day; delivery is exclusive to this platform",
          ],
        },
      };
    },
  };
}
