import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import fixtures from "./audience-v3-fixtures.json";
import { buildSimpleMarketingReport } from "@/features/marketing/engine/build-simple-report";
import { classifyAudienceHybrid } from "@/features/marketing/engine/gpt-audience-classifier";
import { buildCreativePlans } from "@/features/marketing/engine/creative-plans";
import { planBoosting } from "@/features/marketing/engine/daily-boost-planner";
import { rankMarketingChannels } from "@/features/marketing/engine/topsis";

import { MarketingV2AnswersSchema } from "@/features/marketing/schema";
import {
  readSimpleStrategy,
  SimpleStrategySchema,
} from "@/features/marketing/simple-report-schema";

const now = new Date("2026-12-21T09:00:00Z");
const model = "qa-model";
const payload = (tier: string, quote?: string) => ({
  tier,
  certainty: tier === "unknown" ? "low" : "high",
  evidenceSpans: quote
    ? [{ quote, interpretation: "This passage describes the audience’s routine." }]
    : [],
  explanation: "The result reflects only the stated routine.",
  limitations: [],
});

function response(output: unknown) {
  return Response.json({
    model,
    status: "completed",
    output: [
      {
        type: "message",
        role: "assistant",
        content: [{ type: "output_text", text: JSON.stringify(output), annotations: [] }],
      },
    ],
  });
}

const assessment = MarketingV2AnswersSchema.parse({
  productName: "Stock Alerts",
  productDescription: "An application for small shops to monitor inventory.",
  mainFeatures: "Low-stock alerts, Kubernetes API gateways",
  industry: "saas",
  primaryTargetCustomer: "Local retailers record sales by hand",
  marketType: "b2b",
  customerRole: "business_owner",
  audienceLocation: "central_province",
  keyCustomerBenefit: "Keep inventory information in one place.",
  customerPainPoints: ["saves_time"],
  channelsCurrentlyUsed: ["facebook"],
  channelsWorkingBest: ["facebook"],
  preferredContent: ["product_demos"],
  monthlyBudgetLkr: 60_000,
  budgetFlexibility: "fixed",
  campaignDuration: "duration_3m",
  campaignGoals: ["brand_awareness"],
  reservePercentage: 10,
});

for (const fixture of fixtures) {
  test(`Synthetic audience fixture via mocked Responses API: ${fixture.id}`, async () => {
    let calls = 0;
    const result = await classifyAudienceHybrid(
      { ...assessment, primaryTargetCustomer: fixture.text },
      now,
      ["Example Company", assessment.productName],
      {
        apiKey: "mock-key",
        model,
        fetch: async (_url, init) => {
          calls++;
          const body = JSON.parse(String(init?.body));
          assert.equal(body.store, false);
          assert.equal(body.text.format.strict, true);
          assert.equal(body.model, model);
          assert.deepEqual(Object.keys(JSON.parse(body.input)), [
            "primaryTargetCustomer",
            "customAudienceNotes",
          ]);
          assert.doesNotMatch(
            body.input,
            /Example Company|qa@example|555 1234|Kubernetes API gateways|Stock Alerts/,
          );
          if (fixture.id === "private-details") assert.match(body.input, /\[redacted\]/);
          return response(
            payload(
              fixture.tier,
              fixture.tier === "unknown" ? undefined : (fixture.quote ?? fixture.text),
            ),
          );
        },
      },
    );
    assert.equal(calls, fixture.skip ? 0 : 1);
    assert.equal(result.method, fixture.skip ? "lexicon_fallback" : "openai_gpt");
    assert.equal(result.tier, fixture.tier);
    assert.equal(result.generatedAt, now.toISOString());
    if (fixture.tier === "unknown") assert.match(result.missingInformation!, /task.*tools/);
  });
}

test("Invalid evidence, refusal, format errors and rate limits use the phrase fallback", async () => {
  const audience = { primaryTargetCustomer: "Shop managers update stock spreadsheets each day" };
  const providers = [
    () => response(payload("high", "writes API code")),
    () => response(payload("high")),
    () => response({ ...payload("medium"), tier: "expert" }),
    () =>
      Response.json({
        model,
        status: "completed",
        output: [{ type: "message", content: [{ type: "refusal", refusal: "Mock refusal" }] }],
      }),
    () => Response.json({ error: { message: "Mock rate limit" } }, { status: 429 }),
  ];
  assert.equal((await classifyAudienceHybrid(audience, now, [], {})).method, "lexicon_fallback");
  for (const provider of providers) {
    let calls = 0;
    const result = await classifyAudienceHybrid(audience, now, [], {
      apiKey: "mock-key",
      fetch: async () => {
        calls++;
        return provider();
      },
    });
    assert.equal(calls, 1);
    assert.equal(result.tier, "medium");
    assert.equal(result.method, "lexicon_fallback");
  }
});

test("Retry is bounded and negated-only evidence never selects high", async () => {
  let calls = 0;
  const result = await classifyAudienceHybrid(
    { primaryTargetCustomer: "They are not software engineers by trade" },
    now,
    [],
    {
      apiKey: "mock-key",
      fetch: async () =>
        ++calls === 1
          ? Response.json({ error: { message: "Mock timeout" } }, { status: 408 })
          : response(payload("high", "software engineers")),
    },
  );
  assert.equal(calls, 2);
  assert.equal(result.tier, "unknown");
  assert.equal(result.method, "openai_gpt");

  calls = 0;
  const offline = await classifyAudienceHybrid(assessment, now, [], {
    apiKey: "mock-key",
    fetch: async () => {
      calls++;
      throw new DOMException("Synthetic network timeout", "TimeoutError");
    },
  });
  assert.equal(calls, 2);
  assert.equal(offline.method, "lexicon_fallback");
});

test("One saved GPT tier controls wording, TOPSIS and the advanced comparison", async (context) => {
  const key = process.env.OPENAI_API_KEY;
  const index = process.env.PINECONE_INDEX;
  process.env.OPENAI_API_KEY = "mock-key";
  delete process.env.PINECONE_INDEX;
  context.after(() => {
    if (key === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = key;
    if (index !== undefined) process.env.PINECONE_INDEX = index;
  });
  const fetcher = context.mock.method(globalThis, "fetch", async () =>
    response(payload("low", assessment.primaryTargetCustomer)),
  );
  const report = await buildSimpleMarketingReport("synthetic-company", assessment, now);
  const plan = report.simpleStrategy;
  assert.equal(fetcher.mock.callCount(), 1);
  assert.equal(plan.nlpAudienceEstimate.method, "openai_gpt");
  assert.equal(plan.recommendedMessage, report.featureToValue.simpleMessage);
  assert.deepEqual(plan.topsisRanking, rankMarketingChannels(assessment, "low"));
  assert.deepEqual(
    readSimpleStrategy(JSON.parse(JSON.stringify(report))),
    JSON.parse(JSON.stringify(plan)),
  );
  assert.ok(report.channelStrategy);
  const invalid = structuredClone(plan);
  invalid.creativePlans[0].traceability![0].snippet = "An unused assessment detail";
  assert.equal(SimpleStrategySchema.safeParse(invalid).success, false);

  const legacy = JSON.parse(JSON.stringify(plan));
  legacy.generationSource = "Template fallback";
  legacy.nlpAudienceEstimate = {
    tier: "low",
    evidence: [],
    modelId: "v2-lexicon",
    note: "Historical note",
    limitation: "Historical limit",
    explanation: "Saved explanation",
  };
  delete legacy.budgetSchedule.allocation;
  for (const row of legacy.budgetSchedule.channels) delete row.allocation;
  for (const item of legacy.creativePlans) {
    delete item.traceability;
    delete item.totalSeconds;
    item.steps = item.steps.map(({ time, scene, screen, voice }: Record<string, string>) => ({
      time,
      scene,
      screen,
      voice,
    }));
  }
  for (const snapshot of legacy.costEstimateSnapshots) {
    delete snapshot.schemaVersion;
    delete snapshot.allocationUse;
    delete snapshot.metaStatus;
  }
  assert.ok(readSimpleStrategy({ simpleStrategy: legacy }));
});

test("Storyboards change with pain, benefit, content and goal. Print markup retains the closed storyboard", () => {
  const first = buildCreativePlans(assessment, "low", ["facebook"])[0];
  const [second, native] = buildCreativePlans(
    {
      ...assessment,
      mainFeatures: "අඩු තොග දැනුම්දීම්",
      keyCustomerBenefit: "Protect stock records with controls you can review. ".repeat(16).trim(),
      customerPainPoints: ["improves_security"],
      preferredContent: ["short_videos"],
      campaignGoals: ["leads"],
    },
    "medium",
    ["facebook", "google_ads"],
  );
  assert.notEqual(first.steps[0].screen, second.steps[0].screen);
  assert.notEqual(first.steps[1].scene, second.steps[1].scene);
  assert.notEqual(first.steps[2].screen, second.steps[2].screen);
  assert.notEqual(first.cta, second.cta);
  assert.notEqual(first.caption, second.caption);
  const [shortVideo] = buildCreativePlans(
    { ...assessment, preferredContent: ["short_videos"] },
    "low",
    ["facebook"],
  );
  assert.notEqual(first.caption, shortVideo.caption);
  assert.notEqual(first.steps[1].scene, shortVideo.steps[1].scene);
  assert.deepEqual(
    second.steps.map(({ time, title }) => [time, title]),
    [
      ["0–3 sec", "Customer pain point"],
      ["3–11 sec", "Main feature"],
      ["11–21 sec", "Product and key benefit"],
      ["21–26 sec", "Campaign goal"],
    ],
  );
  assert.equal(native.steps.length, 0);
  assert.ok(native.artifact.some(({ label }) => label === "Ad description"));
  assert.ok(second.traceability.some(({ fieldValue }) => fieldValue === "අඩු තොග දැනුම්දීම්"));
  const source = readFileSync(
    "src/features/marketing/components/summary/creative-card.tsx",
    "utf8",
  );
  const disclosure = readFileSync(
    "src/features/marketing/components/summary/disclosure.tsx",
    "utf8",
  );
  assert.match(source, /wrap-anywhere/);
  assert.match(source, /print:bg-transparent/);
  assert.match(disclosure, /<details className="[^"]*print:hidden"/);
  assert.match(disclosure, /print:block[\s\S]*\{children\}/);
});

test("Draft, reload, cost refresh, export and print have no analysis call paths", () => {
  const read = (path: string) => readFileSync(path, "utf8");
  const actions = read("src/features/marketing/actions.ts");
  assert.doesNotMatch(
    actions
      .split("export async function runMarketingAnalysisAction")[0]
      .split("export async function saveMarketingDraftAction")[1],
    /buildSimpleMarketingReport|classifyAudienceHybrid/,
  );
  assert.doesNotMatch(
    actions.split("export async function refreshMarketingCostsAction")[1],
    /buildSimpleMarketingReport|classifyAudienceHybrid/,
  );
  assert.match(actions, /const report = await buildSimpleMarketingReport/);
  const routes = "src/app/(app)/companies/[companyId]/marketing/[assessmentId]/summary";
  for (const file of [
    `${routes}/page.tsx`,
    `${routes}/export/route.ts`,
    "src/features/marketing/components/summary/summary-actions.tsx",
  ]) {
    assert.doesNotMatch(
      read(file),
      /buildSimpleMarketingReport|classifyAudienceHybrid|runMarketingAnalysisAction/,
    );
  }
});

test("Allocation trace reproduces rank, pilot, remainder, and daily totals", () => {
  const ranking = [
    { channelId: "facebook", score: 0.8 },
    { channelId: "website_seo", score: 0.7 },
    { channelId: "google_ads", score: 0.6 },
  ] as const;
  for (const monthly of [0, 1, 30_000, 60_000, 120_000]) {
    for (const days of [28, 29, 30, 31]) {
      const result = planBoosting(monthly, 10, 3, [...ranking], days);
      assert.equal(result.paid + result.uncommitted, result.allocation.allocablePaidLkr);
      assert.equal(monthly, result.reserve + result.creative + result.paid);
      for (const row of result.channels) {
        const { pilotLkr, proportionalLkr, remainderLkr } = row.allocation;
        assert.equal(row.monthlyLkr, pilotLkr + proportionalLkr + remainderLkr);
        assert.equal(
          row.monthlyLkr,
          row.daily.reduce((sum, day) => sum + day.amount, 0),
        );
        assert.equal(
          row.monthlyLkr,
          row.weeks.reduce((sum, week) => sum + week.amount, 0),
        );
      }
    }
  }
});
