import assert from "node:assert/strict";
import test from "node:test";
import {
  costCacheKey,
  convertCostRange,
  estimateChannelCost,
  illustrativeOutcome,
} from "@/features/marketing/cost-estimation/estimate";
import {
  CostSourceSchema,
  type CostProvider,
  type CostRequest,
  type CostSource,
} from "@/features/marketing/cost-estimation/types";
import {
  parseGoogleForecasts,
  googleAdsProvider,
  parseGoogleHistorical,
} from "@/features/marketing/cost-estimation/providers/google-ads";
import {
  metaInsightsProvider,
  parseMetaHistorical,
} from "@/features/marketing/cost-estimation/providers/meta-insights";
import { parseDataForSeo } from "@/features/marketing/cost-estimation/providers/dataforseo";
import { providerJson } from "@/features/marketing/cost-estimation/providers/http";
import { corroborateWebObservation } from "@/features/marketing/cost-estimation/providers/openai-web-research";
import { ReviewedBenchmarkSchema } from "@/features/marketing/cost-estimation/providers/verified-benchmarks";

const now = new Date("2026-12-14T00:00:00Z");
const request: CostRequest = {
  companyId: "test-scope",
  channelId: "google_ads",
  country: "LK",
  location: "all_island",
  goals: ["leads"],
  language: "en",
  keywords: ["stock tools"],
  monthlyLkr: 7000,
  durationDays: 30,
  now,
};
const fx = {
  currency: "USD",
  rateToLkr: 300,
  asOfDate: "2026-12-13",
  sourceName: "Synthetic FX fixture",
  sourceUrl: "https://example.com/fx",
};
const source: CostSource = {
  channelId: "google_ads",
  kind: "verified_public_benchmark",
  country: "LK",
  sourceName: "Synthetic publisher",
  sourceUrl: "https://example.com/benchmark",
  currency: "USD",
  objective: "leads",
  placement: "Search",
  metric: "CPC",
  low: 1,
  base: 2,
  high: 3,
  observedPeriod: "November 2026",
  asOfDate: "2026-11-30",
  caveat: "Synthetic test evidence",
  version: "fixture-v1",
  recordId: "fixture",
  outcomesComparable: true,
};

test("Google historical micros are bid percentiles; scenarios use forecast CPC only", () => {
  const parsed = parseGoogleHistorical(
    {
      results: [
        { keywordMetrics: { lowTopOfPageBidMicros: "1200000", highTopOfPageBidMicros: "2500000" } },
      ],
    },
    request,
    "USD",
  );
  assert.equal(parsed?.metric, "top_of_page_bid");
  assert.equal(parsed.low, 1.2);
  assert.equal(parsed.high, 2.5);
  assert.deepEqual(
    parseGoogleForecasts([
      { campaignForecastMetrics: { averageCpcMicros: "1000000" } },
      { campaignForecastMetrics: { averageCpcMicros: "2000000" } },
    ]),
    { low: 1, high: 2 },
  );
  assert.equal(
    parseGoogleForecasts([{ campaignForecastMetrics: { averageCpcMicros: 0 } }]),
    undefined,
  );
  assert.equal(illustrativeOutcome("top_of_page_bid", 1000, 10, 20), undefined);
});

test("Google connector posts scoped requests to the v26 keyword-planning methods", async (context) => {
  const mocked = context.mock.method(
    globalThis,
    "fetch",
    async (input: string, init: RequestInit) => {
      assert.equal(new URL(input).hostname, "googleads.googleapis.com");
      assert.match(
        new URL(input).pathname,
        /^\/v26\/customers\/1234567890:generateKeywordForecastMetrics$/,
      );
      const body = JSON.parse(String(init.body));
      assert.deepEqual(body.campaign.geoTargetConstants, ["geoTargetConstants/2144"]);
      assert.deepEqual(body.campaign.languageConstants, ["languageConstants/1000"]);
      assert.equal("keywordPlanNetwork" in body.campaign, false);
      assert.equal(body.campaign.adGroups[0].keywords[0].text, "stock tools");
      return Response.json({
        campaignForecastMetrics: {
          averageCpcMicros: String(
            body.campaign.biddingStrategy.manualCpcBiddingStrategy.maxCpcBidMicros,
          ),
        },
      });
    },
  );
  const result = await googleAdsProvider({
    customerId: "1234567890",
    accessToken: "mock",
    currency: "LKR",
    keywords: ["stock tools"],
    forecastBidMicros: [1_000_000, 2_000_000],
  }).fetch(request);
  assert.equal(result?.kind, "official_forecast");
  assert.equal(result.low, 1);
  assert.equal(result.high, 2);
  assert.equal(mocked.mock.callCount(), 2);
});

test("Meta excludes other platforms, geography, sparse days and paginated incomplete samples", () => {
  const row = {
    country: "LK",
    publisher_platform: "facebook",
    account_currency: "LKR",
    date_start: "2026-12-01",
    date_stop: "2026-12-01",
    impressions: "150",
    cpm: "77",
  };
  const data = [
    row,
    { ...row, cpm: "102", date_start: "2026-12-02", date_stop: "2026-12-02" },
    { ...row, cpm: "206", date_start: "2026-12-03", date_stop: "2026-12-03" },
    { ...row, country: "US", cpm: "1" },
    { ...row, publisher_platform: "instagram", cpm: "1" },
    { ...row, impressions: "1", cpm: "999" },
  ];
  const search = { ...request, channelId: "facebook" as const };
  const result = parseMetaHistorical({ data }, search, "2026-11-14", "2026-12-12");
  assert.equal(result?.low, 77);
  assert.equal(result.high, 206);
  assert.equal(result.metric, "CPM");
  assert.equal(
    parseMetaHistorical(
      { data, paging: { next: "https://example.com" } },
      search,
      "2026-11-14",
      "2026-12-12",
    ),
    undefined,
  );
});

test("Meta fetches the supported breakdowns separately and rejects mixed placements", async (context) => {
  let mixed = false;
  const mocked = context.mock.method(globalThis, "fetch", async (input: URL) => {
    assert.equal(input.hostname, "graph.facebook.com");
    assert.match(input.searchParams.get("filtering") ?? "", /"1234"/);
    const dimension = input.searchParams.get("breakdowns");
    assert.ok(dimension === "country" || dimension === "publisher_platform");
    return Response.json({
      data: [1, 2, 3].map((day) => ({
        adset_id: "1234",
        [dimension]: dimension === "country" ? "LK" : mixed && day === 3 ? "instagram" : "facebook",
        account_currency: "LKR",
        impressions: "150",
        date_start: `2026-12-0${day}`,
        date_stop: `2026-12-0${day}`,
        cpm: String(90 * day),
        cpc: String(4 * day),
      })),
    });
  });
  const provider = metaInsightsProvider({
    accountId: "1212",
    version: "v27.0",
    accessToken: "mock",
    adSetByPlacement: { facebook: "1234" },
  });
  const metaRequest = { ...request, channelId: "facebook" as const };
  const result = await provider.fetch(metaRequest);
  assert.equal(result?.metric, "CPC");
  assert.equal(result.low, 4);
  mixed = true;
  assert.equal(await provider.fetch(metaRequest), undefined);
  assert.equal(mocked.mock.callCount(), 4);
});

test("Paid search provider requires Sri Lanka results and tracks request charges", () => {
  const response = {
    status_code: 20000,
    cost: 0.08,
    tasks: [
      {
        status_code: 20000,
        result: [
          { location_code: 2144, cpc: 1 },
          { location_code: 2144, cpc: 3 },
        ],
      },
    ],
  };
  const parsed = parseDataForSeo(response, request);
  assert.equal(parsed?.requestCostUsd, 0.08);
  assert.equal(parsed?.channelId, "google_ads");
  response.tasks[0].result[1].location_code = 2840;
  assert.equal(parseDataForSeo(response, request), undefined);
});

test("Source validation, FX and planning outcome bounds", () => {
  assert.equal(CostSourceSchema.safeParse({ ...source, country: "US" }).success, false);
  assert.equal(CostSourceSchema.safeParse({ ...source, asOfDate: null }).success, false);
  assert.equal(
    CostSourceSchema.safeParse({ ...source, sourceUrl: "javascript:alert(1)" }).success,
    false,
  );
  assert.equal(CostSourceSchema.safeParse({ ...source, base: 3 }).success, false);
  assert.equal(CostSourceSchema.safeParse({ ...source, low: 0 }).success, false);
  assert.equal(
    CostSourceSchema.safeParse({ ...source, channelId: "email_marketing" }).success,
    false,
  );
  assert.deepEqual(convertCostRange(source, [fx], now).lkr, { low: 300, base: 600, high: 900 });
  assert.deepEqual(convertCostRange({ ...source, currency: "LKR" }, [], now).lkr, {
    low: 1,
    base: 2,
    high: 3,
  });
  assert.deepEqual(convertCostRange(source, [{ ...fx, asOfDate: "2026-11-01" }], now), {});
  assert.deepEqual(convertCostRange(source, [], now), {});
  assert.deepEqual(illustrativeOutcome("CPC", 9000, 300, 900), {
    low: 10,
    high: 30,
    unit: "clicks",
  });
  assert.deepEqual(illustrativeOutcome("CPM", 9000, 300, 900), {
    low: 10000,
    high: 30000,
    unit: "impressions",
  });
  assert.equal(illustrativeOutcome("CPM", 9000, 0, 900), undefined);
});

test("Web result requires a retrieved URL and independently reviewed matching observation", () => {
  const evidenceText = "Synthetic example values include one to three units.";
  const record = ReviewedBenchmarkSchema.parse({
    cost: source,
    publishedAt: "2026-12-01",
    reviewedAt: "2026-12-04",
    methodology: "A synthetic test example",
    licence: "Test fixture",
    applicableGoals: ["leads"],
    evidenceText,
  });
  const value = {
    sourceUrl: source.sourceUrl,
    publisher: source.sourceName,
    publicationDate: "2026-12-01",
    observedPeriod: source.observedPeriod,
    geo: "LK",
    currency: "USD",
    metric: "CPC",
    valueLow: 1,
    valueHigh: 3,
    evidenceText,
  };
  const cites = new Set([source.sourceUrl]);
  assert.equal(
    corroborateWebObservation(JSON.stringify(value), cites, [record], now, "test-model")?.kind,
    "ai_sourced_research",
  );
  assert.equal(
    corroborateWebObservation(JSON.stringify(value), new Set(), [record], now, "test-model"),
    undefined,
  );
  assert.equal(
    corroborateWebObservation(
      JSON.stringify({ ...value, valueHigh: 4 }),
      cites,
      [record],
      now,
      "test-model",
    ),
    undefined,
  );
  assert.equal(
    corroborateWebObservation("invalid JSON", cites, [record], now, "test-model"),
    undefined,
  );
});

test("Fallback, scoped caching, expiration and provider priority", async () => {
  let calls = 0;
  const failing: CostProvider = {
    id: "failed",
    ttlMs: 50,
    supports: () => true,
    fetch: async () => {
      throw new Error("timeout");
    },
  };
  const wrongPlatform: CostProvider = {
    id: "wrong",
    ttlMs: 50,
    supports: () => true,
    fetch: async () => ({ ...source, channelId: "facebook" }),
  };
  const provider: CostProvider = {
    id: "valid",
    ttlMs: 50,
    supports: () => true,
    fetch: async () => (++calls < 3 ? source : undefined),
  };
  assert.equal((await estimateChannelCost(request, [], [])).status, "offline");
  assert.equal(
    (await estimateChannelCost({ ...request, channelId: "website_seo" }, [provider], [])).status,
    "organic",
  );
  const initial = await estimateChannelCost(request, [failing, wrongPlatform, provider], [fx]);
  assert.equal(initial.status, "available");
  assert.equal(initial.isActualPlatformBilling, false);
  assert.equal(initial.outcome?.unit, "clicks");
  assert.equal((await estimateChannelCost(request, [provider], [fx])).status, "cached");
  assert.equal(
    (await estimateChannelCost({ ...request, companyId: "another" }, [provider], [])).lkr,
    undefined,
  );
  const expired = await estimateChannelCost(
    { ...request, now: new Date(now.getTime() + 51) },
    [provider],
    [fx],
    initial,
  );
  assert.equal(expired.status, "stale");
  assert.equal(expired.lkr, undefined);
  for (const variant of [
    { goals: ["sales"] },
    { keywords: ["another"] },
    { location: "central" },
    { companyId: "other" },
  ]) {
    assert.notEqual(
      costCacheKey(request, "test"),
      costCacheKey({ ...request, ...variant }, "test"),
    );
  }
});

test("HTTP retries 429 for eligible read-only sources, and does not retry chargeable sources", async (context) => {
  const mocked = context.mock.method(
    globalThis,
    "fetch",
    async () => new Response(undefined, { status: 429 }),
  );
  mocked.mock.mockImplementationOnce(async () => new Response(undefined, { status: 429 }));
  mocked.mock.mockImplementationOnce(async () => Response.json({ fixture: true }), 1);
  assert.deepEqual(await providerJson("https://example.com", undefined, true), { fixture: true });
  assert.equal(await providerJson("https://example.com"), undefined);
  assert.equal(mocked.mock.callCount(), 3);
});
