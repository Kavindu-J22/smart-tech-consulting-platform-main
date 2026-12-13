import { z } from "zod";
import { CAMPAIGN_GOALS, MARKETING_CHANNELS } from "@/features/marketing/options";
import { CostSnapshotSchema } from "@/features/marketing/cost-estimation/types";
import { MarketingReportSchema, RetrievedEvidenceSchema } from "@/features/marketing/schema";

const channelId = z.enum(MARKETING_CHANNELS);
const tier = z.enum(["low", "medium", "high"]);
const lkr = z.number().int().nonnegative();
const day = z.number().int().min(1).max(31);

export const SimpleStrategySchema = z
  .object({
    schemaVersion: z.literal("marketing-simple-v2"),
    inputSnapshotHash: z.string().regex(/^[a-f\d]{64}$/),
    generatedAt: z.iso.datetime(),
    productName: z.string(),
    executiveSummary: z.string(),
    goals: z.array(z.enum(CAMPAIGN_GOALS)).min(1),
    recommendedMessage: z.string(),
    nlpAudienceEstimate: z.object({
      tier: z.union([tier, z.literal("unknown")]),
      evidence: z.array(z.object({ tier, phrase: z.string() })),
      modelId: z.string(),
      note: z.string(),
      limitation: z.string(),
      explanation: z.string(),
    }),
    topsisRanking: z.object({
      topChannels: z.array(channelId).max(3),
      criteria: z.array(
        z.object({
          id: z.string(),
          weight: z.number().min(0).max(1),
          direction: z.enum(["benefit", "cost"]),
        }),
      ),
      ranked: z.array(
        z.object({
          channelId,
          channelName: z.string(),
          suitableFor: z.string(),
          rationale: z.string(),
          values: z.array(z.number().min(0).max(1)),
          weighted: z.array(z.number()),
          dPlus: z.number().nonnegative(),
          dMinus: z.number().nonnegative(),
          score: z.number().min(0).max(1),
        }),
      ),
      positive: z.array(z.number()),
      negative: z.array(z.number()),
      version: z.string(),
      assumptions: z.array(z.string()),
    }),
    creativePlans: z.array(
      z.object({
        channelId,
        format: z.string(),
        style: z.string(),
        cadence: z.string(),
        cta: z.string(),
        hook: z.string(),
        headline: z.string(),
        caption: z.string(),
        goal: z.string(),
        audience: z.string(),
        steps: z.array(
          z.object({ time: z.string(), scene: z.string(), screen: z.string(), voice: z.string() }),
        ),
        artifact: z.array(z.object({ label: z.string(), text: z.string() })),
        orientation: z.string(),
        hashtags: z.array(z.string()),
        rationale: z.string(),
      }),
    ),
    budgetSchedule: z.object({
      monthly: lkr,
      paid: lkr,
      creative: lkr,
      reserve: lkr,
      initialReserve: lkr,
      uncommitted: lkr,
      total: lkr,
      months: z.number().int().positive(),
      days: day,
      assumption: z.string(),
      amountType: z.literal("suggested"),
      actualSpend: z.literal("not_connected"),
      channels: z.array(
        z.object({
          channelId,
          mode: z.enum(["paid", "organic", "deferred"]),
          monthlyLkr: lkr,
          percentage: z.number().min(0).max(100),
          sessions: z.number().int().min(0).max(31),
          averageDaily: lkr,
          daily: z.array(z.object({ day, amount: lkr })),
          weeks: z.array(
            z.object({
              week: z.number().int().min(1).max(5),
              startDay: day,
              endDay: day,
              amount: lkr,
            }),
          ),
        }),
      ),
    }),
    costEstimateSnapshots: z.array(CostSnapshotSchema),
    costsRefreshedAt: z.iso.datetime().optional(),
    roadmap: z.array(z.string()),
    evidence: z.array(RetrievedEvidenceSchema),
    evidenceIds: z.array(z.string()),
    knowledgeVersion: z.string(),
    knowledgeStatus: z.string(),
    generationSource: z.literal("Template fallback"),
    disclaimers: z.array(z.string()),
  })
  .refine((result) => {
    const { topsisRanking, creativePlans, budgetSchedule: budget, costEstimateSnapshots } = result;
    const ids = topsisRanking.topChannels.join();
    const matchesIds = [
      topsisRanking.ranked.slice(0, 3),
      creativePlans,
      budget.channels,
      costEstimateSnapshots,
    ].every((list) => list.map(({ channelId }) => channelId).join() === ids);
    return (
      matchesIds &&
      new Set(topsisRanking.topChannels).size === topsisRanking.topChannels.length &&
      costEstimateSnapshots.every(
        ({ channelId, source }) => !source || source.channelId === channelId,
      ) &&
      budget.paid + budget.creative + budget.reserve === budget.monthly &&
      budget.initialReserve + budget.uncommitted === budget.reserve &&
      budget.total === budget.monthly * budget.months &&
      budget.channels.reduce((sum, row) => sum + row.monthlyLkr, 0) === budget.paid &&
      budget.channels.every(
        (row) =>
          row.daily.length === budget.days &&
          row.daily.every((daily, index) => daily.day === index + 1) &&
          row.daily.filter(({ amount }) => amount > 0).length === row.sessions &&
          row.daily.reduce((sum, day) => sum + day.amount, 0) === row.monthlyLkr &&
          row.weeks.length === Math.ceil(budget.days / 7) &&
          row.weeks.every(
            (week, index) =>
              week.week === index + 1 &&
              week.startDay === index * 7 + 1 &&
              week.endDay === Math.min(budget.days, (index + 1) * 7) &&
              row.daily
                .slice(week.startDay - 1, week.endDay)
                .reduce((sum, day) => sum + day.amount, 0) === week.amount,
          ),
      )
    );
  }, "The saved channels and integer budget schedule must agree");

export const MarketingV2ReportSchema = MarketingReportSchema.omit({ audienceIntelligence: true })
  .partial({
    channelStrategy: true,
    budgetPlan: true,
  })
  .extend({ simpleStrategy: SimpleStrategySchema });

export type SimpleStrategy = z.infer<typeof SimpleStrategySchema>;
export type MarketingV2Report = z.infer<typeof MarketingV2ReportSchema>;

export function readSimpleStrategy(report: unknown) {
  if (!report || typeof report !== "object" || !("simpleStrategy" in report)) return;
  const parsed = SimpleStrategySchema.safeParse(report.simpleStrategy);
  return parsed.success ? parsed.data : undefined;
}
