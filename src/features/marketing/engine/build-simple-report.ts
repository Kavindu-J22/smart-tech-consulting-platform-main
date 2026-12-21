import "server-only";
import { classifyAudienceHybrid } from "@/features/marketing/engine/gpt-audience-classifier";
import { rankMarketingChannels } from "@/features/marketing/engine/topsis";
import {
  buildCreativePlans,
  buildGroundedMessages,
} from "@/features/marketing/engine/creative-plans";
import { planBoosting } from "@/features/marketing/engine/daily-boost-planner";
import { evaluateAHPChannels } from "@/features/marketing/engine/ahp";
import { optimizeMarketingBudget } from "@/features/marketing/engine/budget";
import { retrieveMarketingKnowledge } from "@/features/marketing/engine/retrieve-marketing-knowledge";
import { marketingInputHash } from "@/features/marketing/engine/input-snapshot";
import { estimateChannelCost } from "@/features/marketing/cost-estimation/estimate";
import { localCostSources } from "@/features/marketing/cost-estimation/configured-providers";
import { MarketingV2ReportSchema } from "@/features/marketing/simple-report-schema";
import { CAMPAIGN_DURATION_MONTHS, CAMPAIGN_GOAL_LABELS } from "@/features/marketing/options";
import type { MarketingV2Answers } from "@/features/marketing/schema";

export async function buildSimpleMarketingReport(
  companyId: string,
  answers: MarketingV2Answers,
  now = new Date(),
  companyName?: string,
) {
  const estimate = await classifyAudienceHybrid(answers, now, [
    answers.productName,
    companyName ?? "",
  ]);
  const topsisRanking = rankMarketingChannels(answers, estimate.tier);
  const { topChannels, ranked } = topsisRanking;
  const topRows = ranked.slice(0, topChannels.length);
  const featureToValue = buildGroundedMessages(answers, estimate.tier);
  const creativePlans = buildCreativePlans(answers, estimate.tier, topChannels);
  const months = CAMPAIGN_DURATION_MONTHS[answers.campaignDuration];
  const budgetSchedule = planBoosting(
    answers.monthlyBudgetLkr,
    answers.reservePercentage,
    months,
    topRows,
  );
  const { benchmark, rates, metaPlacements } = localCostSources(companyId);
  const [knowledge, costEstimateSnapshots] = await Promise.all([
    retrieveMarketingKnowledge(answers, { publicContextOnly: true }),
    Promise.all(
      budgetSchedule.channels.map(({ channelId, monthlyLkr }) =>
        estimateChannelCost(
          {
            companyId,
            channelId,
            monthlyLkr,
            now,
            country: "LK",
            location: answers.audienceLocation,
            goals: answers.campaignGoals,
            language: "en",
            keywords: [],
            durationDays: months * budgetSchedule.days,
            metaConfigured:
              channelId === "facebook" || channelId === "instagram"
                ? !!metaPlacements?.[channelId]
                : undefined,
          },
          [benchmark],
          rates,
        ),
      ),
    ),
  ]);

  const first = topRows[0];
  const roadmap = [
    first
      ? `Prepare the ${creativePlans[0].format.toLowerCase()} for ${first.channelName} and check every product claim.`
      : "Finish describing the audience and choose a suitable channel.",
    "Publish one pilot and choose a simple measure for each campaign goal before spending.",
    budgetSchedule.paid
      ? "Run the scheduled pilot days and record what you actually spend in the ad account."
      : "Start with organic publishing or prepare a paid pilot while you build a budget.",
    "Review results weekly and decide whether to repeat, revise or pause.",
  ];
  const channelStrategy =
    estimate.tier === "unknown"
      ? undefined
      : evaluateAHPChannels({
          marketType: answers.marketType,
          audienceLiteracy: estimate.tier,
          campaignGoal: answers.campaignGoals[0],
          monthlyBudgetLkr: answers.monthlyBudgetLkr,
          audienceLocation: answers.audienceLocation,
          preferredContent: answers.preferredContent,
        });
  const budgetPlan = channelStrategy
    ? optimizeMarketingBudget({
        monthlyBudgetLkr: answers.monthlyBudgetLkr,
        campaignMonths: months,
        budgetFlexibility: answers.budgetFlexibility,
        reservePercentage: answers.reservePercentage,
        channels: channelStrategy.rankedChannels,
      })
    : undefined;
  const generatedAt = now.toISOString();

  return MarketingV2ReportSchema.parse({
    featureToValue,
    channelStrategy,
    budgetPlan,
    generatedAt,
    methodologyVersion: "Kalana Marketing V3",
    actionPlan: roadmap.map((actionItem, index) => ({
      phase: `Step ${index + 1}`,
      timeframe: index < 2 ? "Before launch" : "During the pilot",
      channel: first?.channelName ?? "Choose a channel",
      actionItem,
      recommendedContent: creativePlans[0]?.format ?? "Plan your content",
      goal: CAMPAIGN_GOAL_LABELS[answers.campaignGoals[0]],
    })),
    citations: knowledge.evidence.map(
      (item) => `${item.sourceTitle} (${item.publisher}, ${item.observedPeriod})`,
    ),
    retrievedEvidence: knowledge.evidence,
    evidenceSource: knowledge.source,
    evidenceNamespace: knowledge.namespace,
    simpleStrategy: {
      schemaVersion: "marketing-simple-v2",
      inputSnapshotHash: marketingInputHash(answers),
      generatedAt,
      productName: answers.productName,
      goals: answers.campaignGoals,
      recommendedMessage: featureToValue.recommendedMessage,
      executiveSummary: first
        ? `Start with ${creativePlans[0].format === "Opt-in email" ? "an" : "a"} ${creativePlans[0].format} for ${answers.productName} and focus on this benefit: ${featureToValue.coreValueProposition}`
        : `Clarify the audience and select a channel before launching a campaign for ${answers.productName}.`,
      nlpAudienceEstimate: estimate,
      topsisRanking,
      creativePlans,
      budgetSchedule,
      costEstimateSnapshots,
      roadmap,
      evidence: knowledge.evidence,
      evidenceIds: knowledge.evidence.map(({ id }) => id),
      knowledgeVersion: knowledge.namespace,
      knowledgeStatus: knowledge.source,
      generationSource: "Assessment-based templates",
      disclaimers: [
        "These are planning estimates. Advertising prices and results vary.",
        "Creative suggestions are drafts for you to produce, review and publish.",
      ],
    },
  });
}
