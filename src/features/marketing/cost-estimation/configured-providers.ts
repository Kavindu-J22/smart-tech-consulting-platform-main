import "server-only";
import { z } from "zod";
import { FxSchema } from "@/features/marketing/cost-estimation/types";
import type { CostProvider } from "@/features/marketing/cost-estimation/types";
import {
  googleAdsProvider,
  GoogleConfig,
} from "@/features/marketing/cost-estimation/providers/google-ads";
import {
  metaInsightsProvider,
  MetaConfig,
} from "@/features/marketing/cost-estimation/providers/meta-insights";
import {
  dataForSeoProvider,
  DataForSeoConfig,
} from "@/features/marketing/cost-estimation/providers/dataforseo";
import {
  benchmarkProvider,
  ReviewedBenchmarkSchema,
} from "@/features/marketing/cost-estimation/providers/verified-benchmarks";
import { webResearchProvider } from "@/features/marketing/cost-estimation/providers/openai-web-research";

const CompanyConfig = z.object({
  google: z.unknown().optional(),
  meta: z.unknown().optional(),
  dataforseo: z.unknown().optional(),
});
const rowArray = z.array(z.unknown());

function readRows<T>(env: string | undefined, schema: z.ZodType<T>) {
  if (!env) return [];
  try {
    const parsed = rowArray.parse(JSON.parse(env));
    return parsed.flatMap((row) => {
      const match = schema.safeParse(row);
      return match.success ? [match.data] : [];
    });
  } catch {
    return [];
  }
}

function readCompany(companyId: string) {
  try {
    const companies = z
      .record(z.string(), z.unknown())
      .parse(JSON.parse(process.env.MARKETING_AD_COST_ACCOUNTS ?? "{}"));
    if (!Object.hasOwn(companies, companyId)) return;
    const company = CompanyConfig.safeParse(companies[companyId]);
    if (company.success)
      return {
        google: GoogleConfig.safeParse(company.data.google).data,
        meta: MetaConfig.safeParse(company.data.meta).data,
        dataforseo: DataForSeoConfig.safeParse(company.data.dataforseo).data,
      };
  } catch {
    return;
  }
}

export function localCostSources(companyId?: string) {
  return {
    metaPlacements: companyId ? readCompany(companyId)?.meta?.adSetByPlacement : undefined,
    benchmark: benchmarkProvider(
      readRows(process.env.MARKETING_AD_COST_BENCHMARKS, ReviewedBenchmarkSchema),
    ),
    rates: readRows(process.env.MARKETING_AD_COST_FX, FxSchema),
  };
}

export function configuredCostProviders(companyId: string) {
  const config = readCompany(companyId);
  const { benchmark, rates } = localCostSources();
  const providers: CostProvider[] = [];
  if (config?.google) providers.push(googleAdsProvider(config.google));
  if (config?.meta) providers.push(metaInsightsProvider(config.meta));
  if (config?.dataforseo) providers.push(dataForSeoProvider(config.dataforseo));
  providers.push(benchmark);

  const model = process.env.MARKETING_AD_COST_WEB_MODEL;
  const apiKey = process.env.OPENAI_API_KEY;
  const dailyLimit = Number(process.env.MARKETING_AD_COST_WEB_DAILY_LIMIT);
  if (model && apiKey && Number.isInteger(dailyLimit) && dailyLimit > 0 && dailyLimit <= 10) {
    providers.push(
      webResearchProvider(
        apiKey,
        model,
        dailyLimit,
        readRows(process.env.MARKETING_AD_COST_WEB_REVIEWED_SOURCES, ReviewedBenchmarkSchema),
      ),
    );
  }
  return {
    providers,
    rates,
    metaPlacements: config?.meta?.adSetByPlacement,
    keywords: [
      ...new Set([...(config?.google?.keywords ?? []), ...(config?.dataforseo?.keywords ?? [])]),
    ],
  };
}
