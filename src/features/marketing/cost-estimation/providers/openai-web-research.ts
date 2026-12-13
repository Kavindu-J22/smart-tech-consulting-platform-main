import "server-only";
import OpenAI from "openai";
import { z } from "zod";
import { httpsUrl } from "@/features/marketing/cost-estimation/types";
import type { CostProvider } from "@/features/marketing/cost-estimation/types";
import type { ReviewedBenchmark } from "@/features/marketing/cost-estimation/providers/verified-benchmarks";

const observation = z.object({
  sourceUrl: httpsUrl,
  publisher: z.string().min(1),
  publicationDate: z.iso.date(),
  observedPeriod: z.string().min(1),
  geo: z.literal("LK"),
  currency: z.string().regex(/^[A-Z]{3}$/),
  metric: z.enum(["CPC", "CPM"]),
  valueLow: z.number().positive(),
  valueHigh: z.number().positive(),
  evidenceText: z.string().min(15),
});
export function corroborateWebObservation(
  raw: string,
  citations: Set<string>,
  records: ReviewedBenchmark[],
  now: Date,
  model: string,
) {
  let untrusted: unknown;
  try {
    untrusted = JSON.parse(raw);
  } catch {
    return;
  }
  const parsed = observation.safeParse(untrusted);
  if (!parsed.success || !citations.has(parsed.data.sourceUrl)) return;
  const row = parsed.data;
  const match = records.find(
    ({ cost, evidenceText, publishedAt, reviewedAt }) =>
      cost.sourceUrl === row.sourceUrl &&
      cost.sourceName === row.publisher &&
      cost.country === row.geo &&
      cost.currency === row.currency &&
      cost.metric === row.metric &&
      cost.low === row.valueLow &&
      cost.high === row.valueHigh &&
      cost.observedPeriod === row.observedPeriod &&
      publishedAt === row.publicationDate &&
      Date.parse(reviewedAt) <= now.getTime() &&
      evidenceText.includes(row.evidenceText),
  );
  if (!match) return;
  return {
    ...match.cost,
    kind: "ai_sourced_research" as const,
    version: `openai-web-v1/${model}`,
    caveat: `${match.cost.caveat} Retrieved ${now.toISOString().slice(0, 10)} and corroborated against the reviewed source record.`,
  };
}

let usage = { day: "", count: 0 };
export function webResearchProvider(
  apiKey: string,
  model: string,
  dailyLimit: number,
  records: ReviewedBenchmark[],
): CostProvider {
  return {
    id: `openai-web-v1/${model}`,
    ttlMs: 7 * 86_400_000,
    supports: (request) => records.some(({ cost }) => cost.channelId === request.channelId),
    async fetch(request) {
      const today = request.now.toISOString().slice(0, 10);
      if (today !== usage.day) usage = { day: today, count: 0 };
      const relevant = records.filter(
        ({ cost, applicableGoals }) =>
          cost.channelId === request.channelId &&
          applicableGoals.some((goal) => request.goals.includes(goal)),
      );
      if (!relevant.length || usage.count >= dailyLimit) return;
      usage.count++;
      const client = new OpenAI({ apiKey, timeout: 8000, maxRetries: 0 });
      const payload: OpenAI.Responses.ResponseCreateParamsNonStreaming & {
        max_tool_calls: number;
      } = {
        model,
        store: false,
        max_tool_calls: 1,
        max_output_tokens: 650,
        tools: [
          {
            type: "web_search",
            filters: {
              allowed_domains: [
                ...new Set(relevant.map(({ cost }) => new URL(cost.sourceUrl).hostname)),
              ].slice(0, 10),
            },
          },
        ],
        tool_choice: "required",
        include: ["web_search_call.action.sources"],
        input: `Search for a published Sri Lankan ${request.channelId} advertising benchmark. Consult these source URLs only: ${relevant.map(({ cost }) => cost.sourceUrl).join(", ")}. Return a JSON object with sourceUrl, publisher, publicationDate (YYYY-MM-DD), observedPeriod, geo (LK), currency, metric (CPC or CPM), valueLow, valueHigh, evidenceText (verbatim passage). Return {} if any field is unsupported.`,
        text: { format: { type: "json_object" } },
      };
      const response = await client.responses.create(payload);
      const sources = new Set(
        response.output.flatMap((item) =>
          item.type === "web_search_call" && item.action?.type === "search"
            ? (item.action.sources ?? []).map((source) => source.url)
            : [],
        ),
      );
      return corroborateWebObservation(response.output_text, sources, relevant, request.now, model);
    },
  };
}
