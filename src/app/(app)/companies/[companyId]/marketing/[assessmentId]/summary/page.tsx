import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCompany } from "@/features/company/data";
import { getMarketingAssessment } from "@/features/marketing/data";
import { SummaryReport } from "@/features/marketing/components/summary/summary-report";
import { marketingInputHash } from "@/features/marketing/engine/input-snapshot";
import { MarketingV2AnswersSchema } from "@/features/marketing/schema";
import { readSimpleStrategy } from "@/features/marketing/simple-report-schema";

export const metadata: Metadata = { title: "Your Marketing Plan" };

type Props = { params: Promise<{ companyId: string; assessmentId: string }> };

export default async function MarketingSummaryPage({ params }: Props) {
  const { companyId, assessmentId } = await params;
  const company = await getCompany(companyId);
  const assessment = await getMarketingAssessment(companyId, assessmentId);
  const strategy = readSimpleStrategy(assessment.report);
  if (!strategy)
    redirect(
      `/companies/${companyId}/marketing/${assessmentId}${assessment.report ? "/report" : ""}`,
    );
  const answers = MarketingV2AnswersSchema.safeParse(assessment.answers);
  const stale = !answers.success || marketingInputHash(answers.data) !== strategy.inputSnapshotHash;
  return (
    <SummaryReport
      companyId={companyId}
      companyName={company.name}
      assessmentId={assessmentId}
      strategy={strategy}
      stale={stale}
      viewedAt={new Date().toISOString()}
    />
  );
}
