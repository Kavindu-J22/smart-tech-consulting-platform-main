"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireCompany } from "@/lib/dal";
import {
  completeMarketingAssessment,
  createMarketingAssessment,
  deleteMarketingAssessment,
  getMarketingAssessment,
  updateMarketingAssessmentAnswers,
  updateMarketingAssessmentReport,
} from "@/features/marketing/data";
import { MarketingV2AnswersSchema, MarketingV2DraftSchema } from "@/features/marketing/schema";
import { buildSimpleMarketingReport } from "@/features/marketing/engine/build-simple-report";
import { marketingInputHash } from "@/features/marketing/engine/input-snapshot";
import { MarketingV2ReportSchema } from "@/features/marketing/simple-report-schema";
import { estimateChannelCost } from "@/features/marketing/cost-estimation/estimate";
import { configuredCostProviders } from "@/features/marketing/cost-estimation/configured-providers";
import type { Prisma } from "@/generated/prisma/client";

const activeAnalyses = new Set<string>();
const activeRefreshes = new Set<string>();

export async function createMarketingAssessmentAction(companyId: string) {
  const assessment = await createMarketingAssessment(companyId);
  revalidatePath(`/companies/${companyId}/marketing`);
  redirect(`/companies/${companyId}/marketing/${assessment.id}`);
}

export async function saveMarketingDraftAction(
  companyId: string,
  assessmentId: string,
  rawAnswers: unknown,
) {
  const assessment = await getMarketingAssessment(companyId, assessmentId);
  const parsed = MarketingV2DraftSchema.safeParse(rawAnswers);
  if (!parsed.success) return { success: false, error: "Check draft answers before saving." };
  const saved = await updateMarketingAssessmentAnswers(
    companyId,
    assessmentId,
    {
      ...(assessment.answers as Record<string, Prisma.InputJsonValue>),
      ...parsed.data,
    } as Prisma.InputJsonValue,
    assessment.updatedAt,
  );
  if (!saved)
    return {
      success: false,
      error: "The assessment changed while saving. Reload it before trying again.",
    };
  revalidatePath(`/companies/${companyId}/marketing`);
  revalidatePath(`/companies/${companyId}/marketing/${assessmentId}/summary`);
  return { success: true };
}

export async function runMarketingAnalysisAction(
  companyId: string,
  assessmentId: string,
  rawAnswers: unknown,
) {
  const assessment = await getMarketingAssessment(companyId, assessmentId);
  const parsed = MarketingV2AnswersSchema.safeParse(rawAnswers);
  if (!parsed.success)
    return { success: false, error: "Complete all required questions before running analysis." };
  if (activeAnalyses.has(companyId))
    return { success: false, error: "An analysis is already running for this company." };

  activeAnalyses.add(companyId);
  try {
    const answers = {
      ...parsed.data,
      ageGroup: parsed.data.marketType === "b2c" ? parsed.data.ageGroup : null,
    };
    const company = await requireCompany(companyId);
    const report = await buildSimpleMarketingReport(companyId, answers, new Date(), company.name);
    const saved = await completeMarketingAssessment(
      companyId,
      assessmentId,
      JSON.parse(JSON.stringify(answers)) as Prisma.InputJsonValue,
      JSON.parse(JSON.stringify(report)) as Prisma.InputJsonValue,
      assessment.updatedAt,
    );
    if (!saved)
      return {
        success: false,
        error: "The assessment changed while analysis was running. Reload it before running again.",
      };
  } catch {
    return { success: false, error: "The analysis could not be saved. Try running it again." };
  } finally {
    activeAnalyses.delete(companyId);
  }

  revalidatePath(`/companies/${companyId}/marketing`);
  redirect(`/companies/${companyId}/marketing/${assessmentId}/summary`);
}

export async function refreshMarketingCostsAction(companyId: string, assessmentId: string) {
  const assessment = await getMarketingAssessment(companyId, assessmentId);
  const report = MarketingV2ReportSchema.safeParse(assessment.report);
  const answers = MarketingV2AnswersSchema.safeParse(assessment.answers);
  if (
    !report.success ||
    !answers.success ||
    marketingInputHash(answers.data) !== report.data.simpleStrategy.inputSnapshotHash
  ) {
    return {
      success: false,
      error: "Run the assessment with your current answers before refreshing costs.",
    };
  }
  if (activeRefreshes.has(assessmentId))
    return { success: false, error: "A cost check is already running." };

  activeRefreshes.add(assessmentId);
  try {
    const now = new Date();
    const strategy = report.data.simpleStrategy;
    if (
      strategy.costsRefreshedAt &&
      now.getTime() - Date.parse(strategy.costsRefreshedAt) < 60_000
    ) {
      return { success: false, error: "Wait one minute before checking costs again." };
    }
    const { providers, rates, keywords, metaPlacements } = configuredCostProviders(companyId);
    const productTerms: string[] =
      `${answers.data.productName} ${answers.data.productDescription} ${answers.data.mainFeatures}`
        .toLowerCase()
        .match(/[\p{L}\p{N}]+/gu) ?? [];
    const relevantKeywords = keywords.filter((keyword) =>
      keyword
        .toLowerCase()
        .split(/\s+/)
        .some((word) => word.length >= 4 && productTerms.includes(word)),
    );
    const costEstimateSnapshots = await Promise.all(
      strategy.budgetSchedule.channels.map(({ channelId, monthlyLkr }) =>
        estimateChannelCost(
          {
            companyId,
            channelId,
            monthlyLkr,
            now,
            country: "LK",
            location: answers.data.audienceLocation,
            goals: strategy.goals,
            language: "en",
            keywords: relevantKeywords,
            durationDays: strategy.budgetSchedule.days * strategy.budgetSchedule.months,
            metaConfigured:
              channelId === "facebook" || channelId === "instagram"
                ? !!metaPlacements?.[channelId]
                : undefined,
          },
          providers,
          rates,
          strategy.costEstimateSnapshots.find((item) => item.channelId === channelId),
        ),
      ),
    );
    const updated = MarketingV2ReportSchema.parse({
      ...report.data,
      simpleStrategy: { ...strategy, costEstimateSnapshots, costsRefreshedAt: now.toISOString() },
    });
    const saved = await updateMarketingAssessmentReport(
      companyId,
      assessmentId,
      JSON.parse(JSON.stringify(updated)) as Prisma.InputJsonValue,
      assessment.updatedAt,
    );
    if (!saved)
      return {
        success: false,
        error: "The assessment changed during the cost check. Reload it before trying again.",
      };
    revalidatePath(`/companies/${companyId}/marketing/${assessmentId}/summary`);
    return { success: true };
  } catch {
    return { success: false, error: "The cost check could not be saved. Try again shortly." };
  } finally {
    activeRefreshes.delete(assessmentId);
  }
}

export async function deleteMarketingAssessmentAction(companyId: string, assessmentId: string) {
  await deleteMarketingAssessment(companyId, assessmentId);
  revalidatePath(`/companies/${companyId}/marketing`);
  redirect(`/companies/${companyId}/marketing`);
}
