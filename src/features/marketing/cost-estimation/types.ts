import { z } from "zod";
import { MARKETING_CHANNELS } from "@/features/marketing/options";
import type { ChannelId } from "@/features/marketing/engine/topsis";

export const httpsUrl = z.url({ protocol: /^https$/ }).refine((text) => {
  if (!URL.canParse(text)) return false;
  const url = new URL(text);
  return (
    !url.username &&
    !url.password &&
    ![...url.searchParams.keys()].some((key) =>
      /^(?:access_token|token|api_key|key|signature|sig|secret)$/i.test(key),
    )
  );
});
const amount = z.number().positive();
export const CostSourceSchema = z
  .object({
    channelId: z.enum(MARKETING_CHANNELS),
    kind: z.enum([
      "official_historical",
      "official_forecast",
      "third_party_historical",
      "verified_public_benchmark",
      "ai_sourced_research",
    ]),
    sourceName: z.string().min(1),
    sourceUrl: httpsUrl,
    metric: z.enum(["CPC", "CPM", "top_of_page_bid"]),
    country: z.literal("LK"),
    currency: z.string().regex(/^[A-Z]{3}$/),
    low: amount,
    base: amount.optional(),
    high: amount,
    observedPeriod: z.string().min(1),
    asOfDate: z.iso.date(),
    objective: z.string().min(1),
    placement: z.string().min(1),
    caveat: z.string().min(1),
    version: z.string().min(1),
    measurement: z
      .object({
        fetchedAt: z.iso.datetime(),
        method: z.string().min(1),
        filters: z.array(z.string()).min(1),
        sampleCount: z.number().int().positive(),
        sampleUnit: z.enum([
          "eligible ad-set days",
          "matching keyword records",
          "forecast scenarios",
        ]),
        impressions: z.number().int().positive().optional(),
        observedFrom: z.iso.date().optional(),
        observedTo: z.iso.date().optional(),
        maskedAccount: z
          .string()
          .regex(/^••••[0-9]{2,4}$/)
          .optional(),
        keywords: z.array(z.string()).optional(),
      })
      .optional(),
    recordId: z.string().optional(),
    outcomesComparable: z.boolean().optional(),
    requestCostUsd: z.number().nonnegative().optional(),
  })
  .refine(
    (row) => row.low < row.high && (!row.base || (row.low < row.base && row.base < row.high)),
    "The source must provide a positive, ordered range",
  )
  .refine(
    ({ channelId, metric }) =>
      channelId !== "website_seo" &&
      channelId !== "email_marketing" &&
      (metric !== "top_of_page_bid" || channelId === "google_ads"),
    "Incompatible channel and cost metric",
  );

export const FxSchema = z.object({
  currency: z.string().regex(/^[A-Z]{3}$/),
  rateToLkr: amount,
  asOfDate: z.iso.date(),
  sourceUrl: httpsUrl,
  sourceName: z.string().min(1),
});

export const CostSnapshotSchema = z.object({
  channelId: z.enum(MARKETING_CHANNELS),
  checkedAt: z.iso.datetime(),
  schemaVersion: z.literal("marketing-cost-snapshot-v3").optional(),
  allocationUse: z.literal("advisory_only").optional(),
  metaStatus: z
    .enum(["not_connected", "not_checked", "no_usable_data", "historical", "stale"])
    .optional(),
  status: z.enum(["offline", "organic", "available", "cached", "stale", "unavailable"]),
  note: z.string(),
  source: CostSourceSchema.optional(),
  fx: FxSchema.optional(),
  lkr: z.object({ low: amount, base: amount, high: amount }).optional(),
  expiresAt: z.iso.datetime().optional(),
  outcome: z
    .object({
      unit: z.enum(["clicks", "impressions"]),
      low: z.number().nonnegative().int(),
      high: z.number().nonnegative().int(),
    })
    .optional(),
  isActualPlatformBilling: z.literal(false),
  isCrossMarketExtrapolation: z.literal(false),
});

export type CostSource = z.infer<typeof CostSourceSchema>;
export type CostSnapshot = z.infer<typeof CostSnapshotSchema>;
export type Fx = z.infer<typeof FxSchema>;
export type CostRequest = {
  companyId: string;
  channelId: ChannelId;
  country: "LK";
  location: string;
  goals: string[];
  language: "en";
  keywords: string[];
  monthlyLkr: number;
  durationDays: number;
  metaConfigured?: boolean;
  now: Date;
};
export type CostProvider = {
  id: string;
  ttlMs: number;
  supports: (request: CostRequest) => boolean;
  fetch: (request: CostRequest) => Promise<CostSource | undefined>;
};
