import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { WIZARD_STEPS } from "@/features/marketing/config/questions";
import { classifyAudienceFromText } from "@/features/marketing/engine/nlp-audience-classifier";
import {
  buildCreativePlans,
  buildGroundedMessages,
} from "@/features/marketing/engine/creative-plans";
import { planBoosting } from "@/features/marketing/engine/daily-boost-planner";
import { calculateTopsis, rankMarketingChannels } from "@/features/marketing/engine/topsis";
import { buildSimpleMarketingReport } from "@/features/marketing/engine/build-simple-report";
import { marketingInputHash } from "@/features/marketing/engine/input-snapshot";
import { MARKETING_CHANNELS } from "@/features/marketing/options";
import {
  MarketingV2AnswersSchema,
  MarketingV2DraftSchema,
  type MarketingV2Answers,
} from "@/features/marketing/schema";
import {
  readSimpleStrategy,
  SimpleStrategySchema,
} from "@/features/marketing/simple-report-schema";

const answers: MarketingV2Answers = {
  productName: "Kandy Stock Book",
  productDescription: "Keeps a list of stock for local shops.",
  mainFeatures: "Stock lists, order records",
  industry: "saas",
  primaryTargetCustomer:
    "Retail shop owners who track their stock with spreadsheets and take WhatsApp orders.",
  marketType: "b2b",
  customerRole: "business_owner",
  audienceLocation: "central_province",
  keyCustomerBenefit: "Keep stock and order records together.",
  customerPainPoints: ["saves_time", "reduces_errors"],
  channelsCurrentlyUsed: ["facebook"],
  channelsWorkingBest: ["facebook"],
  preferredContent: ["short_videos", "product_demos"],
  monthlyBudgetLkr: 30_000,
  budgetFlexibility: "fixed",
  campaignDuration: "duration_3m",
  campaignGoals: ["brand_awareness", "social_engagement"],
  reservePercentage: 10,
};

const personas = [
  ["Everyday shoppers use basic phone calls", "low"],
  ["Kandy traders keep paper ledgers", "low"],
  ["First-time smartphone users in Galle", "low"],
  ["ගනුදෙනුකරුවන් කඩදාසි සටහන් භාවිතා කරති", "low"],
  ["Village shop owners take WhatsApp orders", "medium"],
  ["They update stock spreadsheets every morning", "medium"],
  ["Owner reconciles invoices through online banking", "medium"],
  ["වෙළඳසැල් හිමියෝ එක්සෙල් භාවිතා කරති", "medium"],
  ["Software engineers manage Kubernetes clusters", "high"],
  ["Build REST APIs and run SQL queries", "high"],
  ["මෘදුකාංග ඉංජිනේරුවන් දත්ත පද්ධති ගොඩනගති", "high"],
  ["Some teams use paper records but software developers maintain reports", "unknown"],
  ["Staff do not use Kubernetes for their work", "unknown"],
  ["REST APIs are unfamiliar to these teams", "unknown"],
  ["Restaurant owners manage their premises", "unknown"],
  ["excel", "unknown"],
  ["", "unknown"],
  ["Shop owners are unfamiliar with REST APIs but track Excel sheets", "medium"],
] as const;

for (const [description, expected] of personas) {
  test(`V2 text estimate (synthetic): ${description || "empty"}`, () => {
    const result = classifyAudienceFromText(description);
    assert.equal(result.tier, expected);
    assert.match(result.note, /not been empirically calibrated/);
  });
}

test("V2 accepts drafts, retains conditional age validation and discards legacy literacy inputs", () => {
  const raw = {
    ...answers,
    techComfort: "comfort_5",
    techTermsFamiliarity: "terms_5",
    targetAudienceLiteracyOverride: "high",
  };
  const parsed = MarketingV2AnswersSchema.parse(raw);
  assert.deepEqual(parsed, answers);
  assert.equal(MarketingV2AnswersSchema.safeParse({ ...raw, marketType: "b2c" }).success, false);
  assert.equal(
    MarketingV2AnswersSchema.safeParse({ ...raw, marketType: "both", ageGroup: null }).success,
    true,
  );
  assert.deepEqual(
    MarketingV2DraftSchema.parse({ productName: "A", campaignGoals: [], industry: undefined }),
    { productName: "A", campaignGoals: [] },
  );
  assert.equal(classifyAudienceFromText(parsed.primaryTargetCustomer).tier, "medium");
  assert.equal(
    marketingInputHash(parsed),
    marketingInputHash({ ...parsed, ageGroup: null, customAudienceNotes: "" }),
  );
  assert.notEqual(
    marketingInputHash(parsed),
    marketingInputHash({ ...parsed, monthlyBudgetLkr: 1 }),
  );
});

test("Only the explicit final Run button calls the analysis action", () => {
  const wizard = readFileSync(
    "src/features/marketing/components/wizard/marketing-wizard.tsx",
    "utf8",
  );
  assert.deepEqual(
    WIZARD_STEPS.map((step) => step.id),
    ["product", "audience", "value_channels", "budget_goals"],
  );
  assert.doesNotMatch(
    wizard,
    /StepLiteracy|targetAudienceLiteracyOverride|messageDetailPreference/,
  );
  assert.equal(wizard.match(/await runMarketingAnalysisAction\(/g)?.length, 1);
  assert.match(wizard, /onSubmit=\{\(e\) => e\.preventDefault\(\)\}/);
  assert.match(wizard, /onClick=\{handleExplicitRun\}/);
});

test("TOPSIS matches manual ideals, cost direction, zero columns and deterministic ties", () => {
  const criteria = [
    { id: "value", weight: 0.5, direction: "benefit" as const },
    { id: "cost", weight: 0.5, direction: "cost" as const },
    { id: "zero", weight: 0, direction: "benefit" as const },
  ];
  const result = calculateTopsis(
    [
      { channelId: "worst", values: [1, 2, 0] },
      { channelId: "best", values: [2, 1, 0] },
      { channelId: "mid", values: [1.5, 1.5, 0] },
    ],
    criteria,
  );
  const norm = Math.sqrt(1 + 4 + 2.25);
  assert.deepEqual(result.positive, [1 / norm, 0.5 / norm, 0]);
  assert.deepEqual(result.negative, [0.5 / norm, 1 / norm, 0]);
  assert.deepEqual(
    result.ranked.map((row) => row.channelId),
    ["best", "mid", "worst"],
  );
  assert.ok(Math.abs(result.ranked[1].score - 0.5) < 1e-12);
  assert.equal(result.ranked[0].score, 1);
  assert.equal(result.ranked[2].score, 0);
  const ties = calculateTopsis(
    ["z", "a"].map((channelId) => ({ channelId, values: [0, 0, 0] })),
    criteria,
  );
  assert.deepEqual(
    ties.ranked.map(({ channelId, score }) => [channelId, score]),
    [
      ["a", 0.5],
      ["z", 0.5],
    ],
  );
  assert.throws(() => calculateTopsis([], [{ ...criteria[0], weight: NaN }]));
});

test("TOPSIS includes every goal and ranks up to three eligible channels", () => {
  const rank = rankMarketingChannels(answers, "medium");
  assert.equal(rank.ranked.length, 8);
  assert.deepEqual(rank, rankMarketingChannels(answers, "medium"));
  const singleGoal = rankMarketingChannels({ ...answers, campaignGoals: ["sales"] }, "medium");
  assert.notEqual(
    rank.ranked.find(({ channelId }) => channelId === "facebook")?.values[1],
    singleGoal.ranked.find(({ channelId }) => channelId === "facebook")?.values[1],
  );
  assert.ok(rank.ranked.every(({ score }) => score >= 0 && score <= 1));
  for (const size of [0, 1, 2, 3]) {
    assert.equal(
      rankMarketingChannels(answers, "medium", MARKETING_CHANNELS.slice(0, size)).topChannels
        .length,
      size,
    );
  }
  assert.equal(
    rankMarketingChannels({ ...answers, monthlyBudgetLkr: 0 }, "unknown").ranked.some(
      ({ channelId }) => channelId === "google_ads",
    ),
    false,
  );
});

test("Creative drafts follow text-estimated wording and use native formats", () => {
  const low = buildGroundedMessages(answers, "low");
  const medium = buildGroundedMessages(answers, "medium");
  const high = buildGroundedMessages(answers, "high");
  assert.equal(low.recommendedMessage, low.simpleMessage);
  assert.equal(medium.recommendedMessage, medium.balancedMessage);
  assert.equal(high.recommendedMessage, high.technicalMessage);
  assert.equal(
    new Set([low.recommendedMessage, medium.recommendedMessage, high.recommendedMessage]).size,
    3,
  );
  const plans = buildCreativePlans(
    { ...answers, keyCustomerBenefit: "Guaranteed 70% ROI" },
    "high",
    [...MARKETING_CHANNELS],
  );
  assert.equal(new Set(plans.map(({ caption }) => caption)).size, 8);
  for (const plan of plans) {
    assert.ok(plan.hook && plan.headline && plan.cta && plan.rationale);
    assert.doesNotMatch(plan.caption, /70%|Guaranteed|testimonials/i);
    assert.equal(
      plan.steps.length,
      ["facebook", "instagram", "tiktok", "youtube"].includes(plan.channelId) ? 4 : 0,
    );
    if (plan.channelId === "google_ads") {
      assert.ok(plan.headline.length <= 30);
      assert.ok(plan.artifact.find(({ label }) => label === "Ad description")!.text.length <= 90);
    }
  }
});

test("Monthly, weekly and daily plans preserve the full integer LKR budget across edge cases", () => {
  const options = [
    { channelId: "facebook", score: 0.8 },
    { channelId: "instagram", score: 0.7 },
    { channelId: "google_ads", score: 0.6 },
  ] as const;
  const paidCounts = new Set<number>();
  for (const monthly of [0, 1, 999, 14_999, 15_000, 20_000, 23_001, 60_000, 100_000]) {
    for (const reserve of [0, 12.5, 50]) {
      for (const months of [1, 3, 6]) {
        for (const days of [28, 29, 30, 31]) {
          const plan = planBoosting(monthly, reserve, months, [...options], days);
          assert.equal(plan.reserve + plan.creative + plan.paid, monthly);
          assert.equal(plan.total, monthly * months);
          assert.equal(
            plan.channels.reduce((sum, row) => sum + row.monthlyLkr, 0),
            plan.paid,
          );
          assert.equal(plan.actualSpend, "not_connected");
          paidCounts.add(plan.channels.filter(({ monthlyLkr }) => monthlyLkr > 0).length);
          for (const row of plan.channels) {
            assert.equal(row.daily.length, days);
            assert.equal(row.weeks.length, Math.ceil(days / 7));
            assert.ok(row.daily.every(({ amount }) => Number.isInteger(amount) && amount >= 0));
            assert.equal(
              row.daily.reduce((sum, day) => sum + day.amount, 0),
              row.monthlyLkr,
            );
            assert.equal(
              row.weeks.reduce((sum, week) => sum + week.amount, 0),
              row.monthlyLkr,
            );
            assert.equal(row.daily.filter(({ amount }) => amount > 0).length, row.sessions);
            assert.ok(row.monthlyLkr === 0 || row.monthlyLkr >= 5_000);
          }
        }
      }
    }
  }
  assert.deepEqual([...paidCounts].sort(), [0, 1, 2, 3]);
  assert.equal(planBoosting(60_000, 10, 1, [{ channelId: "website_seo", score: 1 }]).paid, 0);
});

test("The saved V2 report uses TOPSIS for creative and spending and keeps optional advanced comparisons", async () => {
  const report = await buildSimpleMarketingReport("test-company", answers);
  const plan = report.simpleStrategy;
  assert.equal(readSimpleStrategy(report)?.schemaVersion, "marketing-simple-v2");
  assert.equal(plan.nlpAudienceEstimate.tier, "medium");
  assert.equal(plan.recommendedMessage, report.featureToValue.balancedMessage);
  assert.ok(report.channelStrategy);
  assert.equal(readSimpleStrategy({ methodologyVersion: "Kalana-Marketing-AHP-v1.0" }), undefined);
  assert.deepEqual(
    plan.topsisRanking.topChannels,
    plan.budgetSchedule.channels.map(({ channelId }) => channelId),
  );
  assert.deepEqual(
    plan.topsisRanking.topChannels,
    plan.creativePlans.map(({ channelId }) => channelId),
  );
  assert.equal(
    SimpleStrategySchema.safeParse({ ...plan, creativePlans: [...plan.creativePlans].reverse() })
      .success,
    false,
  );
  const unknown = await buildSimpleMarketingReport("test-company", {
    ...answers,
    primaryTargetCustomer: "Nearby customers",
  });
  assert.equal(unknown.channelStrategy, undefined);
  assert.equal(unknown.budgetPlan, undefined);
  assert.equal(unknown.simpleStrategy.nlpAudienceEstimate.tier, "unknown");
});
