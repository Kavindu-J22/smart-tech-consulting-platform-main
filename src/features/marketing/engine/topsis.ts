import { CHANNEL_PROFILES } from "@/features/marketing/config/channels";
import { MARKETING_CHANNELS } from "@/features/marketing/options";
import type { MarketingV2Answers } from "@/features/marketing/schema";

export type ChannelId = (typeof MARKETING_CHANNELS)[number];

type Criterion = { id: string; weight: number; direction: "benefit" | "cost" };
type Alternative = { channelId: string; values: number[] };

export function calculateTopsis<T extends Alternative>(rows: T[], criteria: Criterion[]) {
  if (
    !criteria.length ||
    criteria.some(({ weight }) => !Number.isFinite(weight) || weight < 0) ||
    criteria.every(({ weight }) => weight === 0) ||
    rows.some(
      ({ values }) =>
        values.length !== criteria.length || values.some((value) => !Number.isFinite(value)),
    )
  ) {
    throw new RangeError("Invalid TOPSIS matrix or weights");
  }
  if (!rows.length) return { ranked: [], positive: [], negative: [] };
  const norms = criteria.map((_, column) =>
    Math.hypot(...rows.map(({ values }) => values[column])),
  );
  const matrix = rows.map(({ values }) =>
    values.map((value, i) => (norms[i] ? (value / norms[i]) * criteria[i].weight : 0)),
  );
  const ideal = (positive: boolean) =>
    criteria.map(({ direction }, column) => {
      const values = matrix.map((row) => row[column]);
      return positive === (direction === "benefit") ? Math.max(...values) : Math.min(...values);
    });
  const positive = ideal(true);
  const negative = ideal(false);
  const ranked = rows
    .map((row, index) => {
      const weighted = matrix[index];
      const distance = (point: number[]) =>
        Math.hypot(...weighted.map((value, i) => value - point[i]));
      const dPlus = distance(positive);
      const dMinus = distance(negative);
      return {
        ...row,
        weighted,
        dPlus,
        dMinus,
        score: dPlus + dMinus ? dMinus / (dPlus + dMinus) : 0.5,
      };
    })
    .sort((a, b) => b.score - a.score || a.channelId.localeCompare(b.channelId, "en"));
  return { ranked, positive, negative };
}

export const TOPSIS_CRITERIA = [
  { id: "audience", weight: 0.28, direction: "benefit" },
  { id: "goals", weight: 0.34, direction: "benefit" },
  { id: "costBurden", weight: 0.13, direction: "cost" },
  { id: "location", weight: 0.11, direction: "benefit" },
  { id: "content", weight: 0.14, direction: "benefit" },
] satisfies Criterion[];

const goalOrder = [
  "website_visitors",
  "leads",
  "sales",
  "social_engagement",
  "brand_awareness",
] as const;

const goalFit: Record<ChannelId, number[]> = {
  facebook: [0.7, 0.7, 0.6, 1, 0.95],
  instagram: [0.55, 0.55, 0.65, 0.95, 0.95],
  linkedin: [0.65, 1, 0.6, 0.65, 0.7],
  tiktok: [0.5, 0.45, 0.5, 0.95, 0.95],
  youtube: [0.65, 0.6, 0.55, 0.8, 0.95],
  google_ads: [1, 0.95, 0.95, 0.2, 0.65],
  email_marketing: [0.75, 0.85, 0.85, 0.45, 0.4],
  website_seo: [0.95, 0.8, 0.75, 0.4, 0.7],
};

const channelContext: Record<ChannelId, string> = {
  facebook: "Local communities and broad consumer discovery",
  instagram: "Visual product discovery and demonstrations",
  linkedin: "Professional buyers and business decision-makers",
  tiktok: "Short-form discovery and social engagement",
  youtube: "People looking for visual explanations and tutorials",
  google_ads: "People actively searching for a solution",
  email_marketing: "Opted-in contacts and follow-up campaigns",
  website_seo: "People researching the problem and comparing solutions",
};

export const isPaidOnly = (id: ChannelId) => id === "google_ads";
export const canBoost = (id: ChannelId) => id !== "website_seo" && id !== "email_marketing";

export const PILOT_MINIMUM_LKR = 5000;
export const CREATIVE_PERCENT = 15;

export function rankMarketingChannels(
  answers: MarketingV2Answers,
  tier: "low" | "medium" | "high" | "unknown",
  eligible: readonly ChannelId[] = MARKETING_CHANNELS,
) {
  const paidPool =
    answers.monthlyBudgetLkr -
    Math.floor((answers.monthlyBudgetLkr * answers.reservePercentage) / 100) -
    Math.floor((answers.monthlyBudgetLkr * CREATIVE_PERCENT) / 100);
  const rows = [...new Set(eligible)]
    .filter((id) => !isPaidOnly(id) || paidPool >= PILOT_MINIMUM_LKR)
    .map((channelId) => {
      const profile = CHANNEL_PROFILES[channelId];
      const goals = [...new Set(answers.campaignGoals)];
      const formats = [...new Set(answers.preferredContent)];
      const familiarity = answers.channelsWorkingBest.includes(channelId)
        ? 0.08
        : answers.channelsCurrentlyUsed.includes(channelId)
          ? 0.04
          : 0;
      const audience = Math.min(
        1,
        profile.marketAffinity[answers.marketType] * 0.8 +
          (tier === "unknown" ? 0.5 : profile.literacyAffinity[tier]) * 0.2 +
          familiarity,
      );
      const objective = goals.length
        ? goals.reduce((sum, goal) => sum + goalFit[channelId][goalOrder.indexOf(goal)], 0) /
          goals.length
        : 0.5;
      const cost = !canBoost(channelId)
        ? 0
        : isPaidOnly(channelId)
          ? Math.min(1, (PILOT_MINIMUM_LKR * 2) / Math.max(1, paidPool))
          : 0.15 + 0.35 * Math.min(1, PILOT_MINIMUM_LKR / Math.max(1, paidPool));
      const location =
        answers.audienceLocation === "all_island"
          ? 0.75
          : channelId === "facebook" || channelId === "google_ads" || channelId === "website_seo"
            ? 0.85
            : 0.65;
      const supported =
        channelId === "facebook"
          ? [...profile.supportedContent, "product_demos"]
          : profile.supportedContent;
      const matching = formats.filter((format) => supported.includes(format));
      const reason =
        objective >= 0.8
          ? "It fits the campaign goals you selected."
          : familiarity
            ? "You already know this channel, which can make it easier to start."
            : matching.length
              ? "It supports a content format you selected."
              : "Try its native format with a small pilot.";
      return {
        channelId,
        channelName: profile.name,
        suitableFor: channelContext[channelId],
        rationale: reason,
        values: [
          audience,
          objective,
          cost,
          location,
          formats.length ? matching.length / formats.length : 0.5,
        ],
      };
    });
  const result = calculateTopsis(rows, TOPSIS_CRITERIA);
  return {
    ...result,
    topChannels: result.ranked.slice(0, 3).map((row) => row.channelId),
    criteria: TOPSIS_CRITERIA,
    version: "topsis-assumptions-v2.0",
    assumptions: [
      "Each criterion is scored from 0 to 1. The weights and channel profiles are planning judgments, not expert-validated measurements.",
      "Audience fit combines market affinity (80%) and wording affinity (20%), then adds 0.08 for a best-performing channel or 0.04 for one already used, capped at 1. Unknown wording affinity uses 0.5.",
      "Goal fit averages configured ratings for all selected goals. Content fit divides supported by selected formats after removing duplicates.",
      "Location fit uses 0.75 for all-island, or 0.85 for Facebook, Google Search and SEO and 0.65 for others when locally targeted.",
      "Cost burden is 0 for organic-only channels, min(1, twice the pilot minimum divided by the paid pool) for Search, and 0.15 + 0.35 × min(1, pilot minimum divided by the pool) for other paid channels. A zero pool uses 1 as the denominator.",
      "The relative suitability score compares the options in this assessment. It does not predict success.",
    ],
  };
}
