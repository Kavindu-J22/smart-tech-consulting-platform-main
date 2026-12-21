import "server-only";
import { z } from "zod";
import { CostSourceSchema } from "@/features/marketing/cost-estimation/types";
import type { CostProvider } from "@/features/marketing/cost-estimation/types";

export const ReviewedBenchmarkSchema = z
  .object({
    cost: CostSourceSchema,
    publishedAt: z.iso.date(),
    reviewedAt: z.iso.date(),
    methodology: z.string().min(10),
    licence: z.string().min(1),
    evidenceText: z.string().min(15),
    applicableGoals: z.array(z.string()).min(1),
  })
  .refine(({ cost }) => cost.kind === "verified_public_benchmark" && !!cost.recordId);
export type ReviewedBenchmark = z.infer<typeof ReviewedBenchmarkSchema>;

export function benchmarkProvider(records: ReviewedBenchmark[]): CostProvider {
  return {
    id: "reviewed-public-v1",
    ttlMs: 30 * 86_400_000,
    supports: (request) => records.some(({ cost }) => cost.channelId === request.channelId),
    async fetch(request) {
      const today = request.now.toISOString().slice(0, 10);
      const match = records
        .filter(
          ({ cost, applicableGoals, reviewedAt, publishedAt }) =>
            cost.channelId === request.channelId &&
            request.goals.some((goal) => applicableGoals.includes(goal)) &&
            reviewedAt <= today &&
            publishedAt <= reviewedAt &&
            cost.asOfDate <= reviewedAt,
        )
        .sort((a, b) => b.cost.asOfDate.localeCompare(a.cost.asOfDate))[0];
      if (!match) return;
      return {
        ...match.cost,
        caveat: `${match.cost.caveat} Sample method: ${match.methodology}. Licence: ${match.licence}. Reviewed ${match.reviewedAt}.`,
      };
    },
  };
}
