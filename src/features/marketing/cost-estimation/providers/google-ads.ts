import "server-only";
import { z } from "zod";
import { providerJson } from "@/features/marketing/cost-estimation/providers/http";
import type { CostProvider, CostRequest } from "@/features/marketing/cost-estimation/types";

export const GoogleConfig = z.object({
  customerId: z.string().regex(/^\d{10}$/),
  accessToken: z.string().min(1),
  managerId: z
    .string()
    .regex(/^\d{10}$/)
    .optional(),
  currency: z.string().regex(/^[A-Z]{3}$/),
  keywords: z.array(z.string().min(2).max(80)).min(1).max(20),
  forecastBidMicros: z
    .tuple([z.number().int().positive(), z.number().int().positive()])
    .refine(([low, high]) => low < high)
    .optional(),
});

const metricsSchema = z.object({
  results: z
    .array(
      z.object({
        text: z.string().optional(),
        keywordMetrics: z
          .object({
            lowTopOfPageBidMicros: z.coerce.number().nonnegative().optional(),
            highTopOfPageBidMicros: z.coerce.number().nonnegative().optional(),
            averageCpcMicros: z.coerce.number().nonnegative().optional(),
          })
          .optional(),
      }),
    )
    .optional(),
});
const forecastSchema = z.object({
  campaignForecastMetrics: z.object({ averageCpcMicros: z.coerce.number().positive() }),
});

export function parseGoogleForecasts(responses: unknown[]) {
  const values = responses.flatMap((response) => {
    const parsed = forecastSchema.safeParse(response);
    return parsed.success ? [parsed.data.campaignForecastMetrics.averageCpcMicros / 1_000_000] : [];
  });
  return values.length >= 2 && Math.min(...values) < Math.max(...values)
    ? { low: Math.min(...values), high: Math.max(...values) }
    : undefined;
}

export function parseGoogleHistorical(payload: unknown, request: CostRequest, currency: string) {
  const parsed = metricsSchema.safeParse(payload);
  const metrics = parsed.success
    ? (parsed.data.results ?? []).flatMap(({ keywordMetrics, text }) =>
        keywordMetrics ? [{ ...keywordMetrics, text }] : [],
      )
    : [];
  const bids = metrics.flatMap(({ lowTopOfPageBidMicros: low, highTopOfPageBidMicros: high }) =>
    low && high && low < high ? [{ low, high }] : [],
  );
  const averageCpcs = metrics.flatMap(({ averageCpcMicros }) =>
    averageCpcMicros ? [averageCpcMicros] : [],
  );
  const cpcRange = averageCpcs.length >= 2 && Math.min(...averageCpcs) < Math.max(...averageCpcs);
  if (!cpcRange && !bids.length) return;
  const date = request.now.toISOString().slice(0, 10);
  return {
    channelId: "google_ads" as const,
    kind: "official_historical" as const,
    country: request.country,
    sourceName: "Google Ads Keyword Planner",
    sourceUrl:
      "https://developers.google.com/google-ads/api/docs/keyword-planning/generate-historical-metrics",
    currency,
    metric: cpcRange ? ("CPC" as const) : ("top_of_page_bid" as const),
    low: Math.min(...(cpcRange ? averageCpcs : bids.map(({ low }) => low))) / 1_000_000,
    high: Math.max(...(cpcRange ? averageCpcs : bids.map(({ high }) => high))) / 1_000_000,
    observedPeriod: "Keyword Planner trailing historical window (provider default)",
    asOfDate: date,
    objective: "Search intent across configured keywords",
    placement: "Google Search, Sri Lanka (country level)",
    caveat: cpcRange
      ? "Range across historical average CPC values for the selected search keywords. Your campaign may differ."
      : "The outer historical bid percentiles across matched keywords describe top-of-page bids. CPC and billing can differ.",
    version: "google-ads-v26/historical-v2",
    measurement: {
      fetchedAt: request.now.toISOString(),
      method: cpcRange
        ? "Minimum and maximum of returned keyword average CPCs"
        : "Minimum 20th-percentile bid and maximum 80th-percentile bid across matching keyword records",
      filters: ["Sri Lanka", "English", "Google Search"],
      sampleCount: cpcRange ? averageCpcs.length : bids.length,
      sampleUnit: "matching keyword records" as const,
      keywords: request.keywords,
    },
  };
}

export function googleAdsProvider(config: z.infer<typeof GoogleConfig>): CostProvider {
  return {
    id: config.forecastBidMicros
      ? "google-ads-v26-forecast-historical"
      : "google-ads-v26-historical",
    ttlMs: 7 * 86_400_000,
    supports: ({ channelId, keywords }) =>
      channelId === "google_ads" && keywords.some((word) => config.keywords.includes(word)),
    async fetch(request) {
      const keywords = config.keywords.filter((keyword) => request.keywords.includes(keyword));
      const target = {
        geoTargetConstants: ["geoTargetConstants/2144"],
      };
      const headers = {
        Authorization: `Bearer ${config.accessToken}`,
        "Content-Type": "application/json",
        ...(config.managerId ? { "login-customer-id": config.managerId } : {}),
      };
      const endpoint = `https://googleads.googleapis.com/v26/customers/${config.customerId}:`;
      const post = (method: string, body: object, retry = false) =>
        providerJson(
          endpoint + method,
          { method: "POST", headers, body: JSON.stringify(body) },
          retry,
        );
      if (config.forecastBidMicros && request.monthlyLkr > 0) {
        const after = (days: number) =>
          new Date(request.now.getTime() + days * 86_400_000).toISOString().slice(0, 10);
        const forecastPeriod = {
          startDate: after(2),
          endDate: after(Math.min(request.durationDays, 30) + 1),
        };
        const responses = await Promise.all(
          config.forecastBidMicros.map((maxCpcBidMicros) =>
            post("generateKeywordForecastMetrics", {
              forecastPeriod,
              campaign: {
                ...target,
                languageConstants: ["languageConstants/1000"],
                biddingStrategy: { manualCpcBiddingStrategy: { maxCpcBidMicros } },
                adGroups: [{ keywords: keywords.map((text) => ({ text, matchType: "PHRASE" })) }],
              },
            }),
          ),
        );
        const range = parseGoogleForecasts(responses);
        if (range)
          return {
            ...range,
            channelId: "google_ads",
            kind: "official_forecast",
            country: "LK",
            sourceName: "Google Ads Keyword Planner forecast",
            currency: config.currency,
            metric: "CPC",
            sourceUrl:
              "https://developers.google.com/google-ads/api/docs/keyword-planning/generate-forecast-metrics",
            asOfDate: after(0),
            observedPeriod: `${forecastPeriod.startDate} to ${forecastPeriod.endDate} (forecast)`,
            objective: "Search intent across approved keywords",
            placement: "Google Search, Sri Lanka (country level)",
            caveat:
              "Range across two configured manual CPC bid scenarios. The forecast can differ from your actual campaign.",
            version: "google-ads-v26/forecast-v2",
            measurement: {
              fetchedAt: new Date().toISOString(),
              method: "Minimum and maximum CPC across the two configured manual-bid scenarios",
              filters: ["Sri Lanka", "English", "Phrase match"],
              sampleCount: responses.length,
              sampleUnit: "forecast scenarios",
              keywords,
            },
          };
      }
      const response = await post(
        "generateKeywordHistoricalMetrics",
        {
          ...target,
          keywords,
          language: "languageConstants/1000",
          keywordPlanNetwork: "GOOGLE_SEARCH",
          historicalMetricsOptions: { includeAverageCpc: true },
        },
        true,
      );
      const source = parseGoogleHistorical(response, { ...request, keywords }, config.currency);
      if (!source) return;
      return {
        ...source,
        measurement: { ...source.measurement, fetchedAt: new Date().toISOString() },
      };
    },
  };
}
