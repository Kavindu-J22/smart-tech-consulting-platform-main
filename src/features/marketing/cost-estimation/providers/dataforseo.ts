import "server-only";
import { z } from "zod";
import { providerJson } from "@/features/marketing/cost-estimation/providers/http";
import type { CostProvider, CostRequest } from "@/features/marketing/cost-estimation/types";

export const DataForSeoConfig = z.object({
  login: z.string().min(1),
  password: z.string().min(1),
  keywords: z.array(z.string().min(2).max(80)).min(2).max(20),
  maxDailyRequests: z.number().int().min(1).max(10),
  maxDailyUsd: z.number().positive().max(50),
  reservedUsdPerRequest: z.number().positive(),
});
const responseSchema = z.object({
  status_code: z.literal(20000),
  cost: z.number().nonnegative(),
  tasks: z.array(
    z.object({
      status_code: z.literal(20000),
      result: z
        .array(
          z.object({ location_code: z.literal(2144), cpc: z.number().nonnegative().nullable() }),
        )
        .nullable(),
    }),
  ),
});
let quota = { day: "", count: 0, reservedUsd: 0 };

export function parseDataForSeo(payload: unknown, request: CostRequest) {
  const parsed = responseSchema.safeParse(payload);
  if (!parsed.success) return;
  const values = parsed.data.tasks
    .flatMap((task) => task.result ?? [])
    .flatMap((row) => (row.cpc ? [row.cpc] : []));
  if (values.length < 2 || Math.min(...values) >= Math.max(...values)) return;
  return {
    channelId: "google_ads" as const,
    kind: "third_party_historical" as const,
    country: request.country,
    sourceName: "DataForSEO Google Ads Keywords Data",
    sourceUrl: "https://docs.dataforseo.com/v3/keywords_data/google_ads/search_volume/live/",
    currency: "USD",
    metric: "CPC" as const,
    low: Math.min(...values),
    high: Math.max(...values),
    asOfDate: request.now.toISOString().slice(0, 10),
    observedPeriod: "Provider historical keyword data; exact CPC window unspecified",
    objective: "Configured search keywords",
    placement: "Google Search, Sri Lanka (country level)",
    caveat:
      "Range across historical average CPC values for matched keywords. These keyword averages can differ from your campaign.",
    version: "dataforseo-v3/search-volume-v1",
    requestCostUsd: parsed.data.cost,
  };
}

export function dataForSeoProvider(config: z.infer<typeof DataForSeoConfig>): CostProvider {
  return {
    id: "dataforseo-v3-search-volume",
    ttlMs: 7 * 86_400_000,
    supports: ({ channelId, keywords }) =>
      channelId === "google_ads" &&
      config.keywords.filter((word) => keywords.includes(word)).length >= 2,
    async fetch(request) {
      const day = request.now.toISOString().slice(0, 10);
      if (day !== quota.day) quota = { day, count: 0, reservedUsd: 0 };
      if (
        quota.count >= config.maxDailyRequests ||
        quota.reservedUsd + config.reservedUsdPerRequest > config.maxDailyUsd
      )
        return;
      quota.count++;
      quota.reservedUsd += config.reservedUsdPerRequest;
      const result = parseDataForSeo(
        await providerJson(
          "https://api.dataforseo.com/v3/keywords_data/google_ads/search_volume/live",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Basic ${Buffer.from(`${config.login}:${config.password}`).toString("base64")}`,
            },
            body: JSON.stringify([
              {
                keywords: config.keywords.filter((keyword) => request.keywords.includes(keyword)),
                location_code: 2144,
                language_code: "en",
                search_partners: false,
              },
            ]),
          },
        ),
        request,
      );
      if (result && result.requestCostUsd > config.reservedUsdPerRequest) {
        quota.reservedUsd += result.requestCostUsd - config.reservedUsdPerRequest;
      }
      return result;
    },
  };
}
