import assert from "node:assert/strict";
import test from "node:test";
import { configuredCostProviders } from "@/features/marketing/cost-estimation/configured-providers";
import { estimateChannelCost } from "@/features/marketing/cost-estimation/estimate";
import { parseMetaHistorical } from "@/features/marketing/cost-estimation/providers/meta-insights";
import { parseGoogleHistorical } from "@/features/marketing/cost-estimation/providers/google-ads";
import { CostSnapshotSchema, type CostRequest } from "@/features/marketing/cost-estimation/types";

const request: CostRequest = {
  companyId: "with-meta-v3",
  channelId: "facebook",
  country: "LK",
  location: "all_island",
  now: new Date("2026-12-21T12:00:00Z"),
  language: "en",
  goals: ["website_visitors"],
  keywords: ["inventory app"],
  monthlyLkr: 21_000,
  durationDays: 30,
};

const accountId = "876543219876";
const adSetId = "9876543210";
const token = "dummy-test-meta-token";
function row(day: number) {
  return {
    adset_id: adSetId,
    objective: "OUTCOME_TRAFFIC",
    account_currency: "LKR",
    date_start: `2026-12-0${day}`,
    date_stop: `2026-12-0${day}`,
    impressions: "150",
    cpm: String(120 * day),
    cpc: String(5 * day),
  };
}

test("Meta provenance is derived from a complete company-bound read and excludes private IDs", async (context) => {
  const previous = process.env.MARKETING_AD_COST_ACCOUNTS;
  process.env.MARKETING_AD_COST_ACCOUNTS = JSON.stringify({
    [request.companyId]: {
      meta: {
        accountId,
        accessToken: token,
        version: "v27.0",
        adSetByPlacement: { facebook: adSetId },
      },
    },
    expired: {
      meta: {
        accountId,
        accessToken: "expired-mock",
        version: "v27.0",
        adSetByPlacement: { facebook: adSetId },
      },
    },
  });
  context.after(() => {
    if (previous === undefined) delete process.env.MARKETING_AD_COST_ACCOUNTS;
    else process.env.MARKETING_AD_COST_ACCOUNTS = previous;
  });

  const fetcher = context.mock.method(globalThis, "fetch", async (url: URL, init: RequestInit) => {
    const header = new Headers(init.headers).get("Authorization");
    if (header === "Bearer expired-mock") return Response.json({}, { status: 401 });
    assert.equal(header, `Bearer ${token}`);
    assert.equal(url.searchParams.has("access_token"), false);
    const dimension = url.searchParams.get("breakdowns");
    return Response.json({
      data: [1, 2, 3, 4].map((day) => ({
        ...row(day),
        ...(dimension === "country" ? { country: "LK" } : { publisher_platform: "facebook" }),
      })),
    });
  });

  const { providers, rates, metaPlacements } = configuredCostProviders(request.companyId);
  assert.equal(metaPlacements?.facebook, adSetId);
  const snapshot = CostSnapshotSchema.parse(await estimateChannelCost(request, providers, rates));
  assert.equal(snapshot.metaStatus, "historical");
  assert.equal(snapshot.schemaVersion, "marketing-cost-snapshot-v3");
  assert.equal(snapshot.allocationUse, "advisory_only");
  assert.equal(snapshot.source?.objective, "OUTCOME_TRAFFIC");
  assert.equal(snapshot.source?.measurement?.sampleCount, 4);
  assert.equal(snapshot.source?.measurement?.impressions, 600);
  assert.equal(snapshot.source?.measurement?.maskedAccount, "••••9876");
  assert.equal(snapshot.source?.measurement?.observedFrom, "2026-12-01");
  assert.equal(snapshot.source?.measurement?.observedTo, "2026-12-04");
  assert.ok(snapshot.source?.measurement?.fetchedAt);
  assert.equal(snapshot.source?.metric, "CPC");
  assert.deepEqual(snapshot.lkr, { low: 5, base: 12.5, high: 20 });
  assert.equal(snapshot.isActualPlatformBilling, false);
  for (const secret of [accountId, adSetId, token])
    assert.ok(!JSON.stringify(snapshot).includes(secret));

  const other = configuredCostProviders("other-company");
  const disconnected = await estimateChannelCost(
    { ...request, companyId: "other-company" },
    other.providers,
    other.rates,
  );
  assert.equal(disconnected.metaStatus, "not_connected");
  assert.equal(fetcher.mock.callCount(), 2);
  assert.equal(disconnected.source, undefined);
  const expired = configuredCostProviders("expired");
  const unusable = await estimateChannelCost(
    { ...request, companyId: "expired" },
    expired.providers,
    expired.rates,
  );
  assert.equal(unusable.metaStatus, "no_usable_data");
  assert.equal(unusable.source, undefined);
  assert.equal(unusable.outcome, undefined);
  assert.equal(fetcher.mock.callCount(), 4);
});

test("Meta rejects incomplete evidence and switches to CPM when eligible CPC is absent", async () => {
  const matched = [1, 2, 3].map((day) => ({
    ...row(day),
    country: "LK",
    publisher_platform: "facebook",
    cpc: null,
  }));
  const parse = (data: unknown[]) =>
    parseMetaHistorical({ data }, request, "2026-11-28", "2026-12-19");
  const cpm = parse(matched);
  assert.equal(cpm?.metric, "CPM");
  assert.equal(cpm.measurement.sampleUnit, "eligible ad-set days");
  assert.equal(parse(matched.slice(0, 2)), undefined);
  assert.equal(parse(matched.map((item) => ({ ...item, country: "IN" }))), undefined);
  assert.equal(parse(matched.map((item) => ({ ...item, cpm: null }))), undefined);
  assert.equal(parse(matched.map((item) => ({ ...item, date_stop: undefined }))), undefined);
  assert.equal(parse([...matched, matched[0]]), undefined);
  assert.equal(
    parse([matched[0], matched[1], { ...matched[2], account_currency: "USD" }]),
    undefined,
  );
  assert.equal(
    parse([matched[0], matched[1], { ...matched[2], publisher_platform: "instagram" }]),
    undefined,
  );
  assert.equal(
    parseMetaHistorical(
      { data: matched, paging: { next: "https://example.test/next" } },
      request,
      "2026-11-28",
      "2026-12-19",
    ),
    undefined,
  );
});

test("Google bid provenance remains Google-only and missing or stale FX leaves only original currency", async () => {
  const source = parseGoogleHistorical(
    {
      results: [
        { keywordMetrics: { lowTopOfPageBidMicros: "1000000", highTopOfPageBidMicros: "3000000" } },
      ],
    },
    { ...request, channelId: "google_ads" },
    "USD",
  );
  assert.ok(source);
  assert.equal(source.metric, "top_of_page_bid");
  assert.equal(source.measurement.sampleCount, 1);
  assert.deepEqual(source.measurement.keywords, ["inventory app"]);

  const provider = {
    id: "google-v3-test",
    ttlMs: 7 * 86_400_000,
    supports: () => true,
    fetch: async () => source,
  };
  const offline = await estimateChannelCost(request, [provider], []);
  assert.equal(offline.source, undefined);
  const google = { ...request, channelId: "google_ads" as const };
  const withoutFx = await estimateChannelCost(google, [provider], []);
  assert.equal(withoutFx.source?.currency, "USD");
  assert.equal(withoutFx.lkr, undefined);
  assert.equal(withoutFx.outcome, undefined);
  const rate = {
    currency: "USD",
    rateToLkr: 300,
    asOfDate: "2026-12-20",
    sourceName: "Synthetic fixture",
    sourceUrl: "https://example.test/fx",
  };
  const withFx = await estimateChannelCost(google, [provider], [rate]);
  assert.equal(withFx.lkr?.low, 300);
  assert.equal(withFx.fx?.asOfDate, rate.asOfDate);
  assert.equal(withFx.expiresAt, "2026-12-27T00:00:00.000Z");
  assert.equal(
    (await estimateChannelCost(google, [provider], [{ ...rate, asOfDate: "2026-12-01" }])).lkr,
    undefined,
  );
  const staleProvider = {
    ...provider,
    id: "google-v3-stale-test",
    fetch: async () => ({ ...source, asOfDate: "2024-12-01" }),
  };
  assert.equal((await estimateChannelCost(google, [staleProvider], [rate])).source, undefined);
});
