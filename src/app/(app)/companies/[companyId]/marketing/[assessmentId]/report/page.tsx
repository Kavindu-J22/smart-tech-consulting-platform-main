import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCompany } from "@/features/company/data";
import { getMarketingAssessment } from "@/features/marketing/data";
import { MarketingReport } from "@/features/marketing/components/report/marketing-report";
import type {
  MarketingV2Answers,
  MarketingReport as ReportType,
} from "@/features/marketing/schema";
import { MarketingV2ReportSchema } from "@/features/marketing/simple-report-schema";

export const metadata: Metadata = { title: "Marketing Strategy Results Dashboard" };

type Props = {
  params: Promise<{ companyId: string; assessmentId: string }>;
};

export default async function MarketingReportPage({ params }: Props) {
  const { companyId, assessmentId } = await params;
  await getCompany(companyId);
  const assessment = await getMarketingAssessment(companyId, assessmentId);

  if (!assessment.report) {
    redirect(`/companies/${companyId}/marketing/${assessmentId}`);
  }

  const v2 = MarketingV2ReportSchema.safeParse(assessment.report);
  const report = v2.success ? v2.data : (assessment.report as unknown as ReportType);
  const answers = (assessment.answers as unknown as MarketingV2Answers) || {};

  return (
    <MarketingReport
      companyId={companyId}
      assessmentId={assessment.id}
      report={report}
      answers={answers}
    />
  );
}
