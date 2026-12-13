import { redirect } from "next/navigation";
import { getCompany } from "@/features/company/data";
import { createMarketingAssessment } from "@/features/marketing/data";

type Props = {
  params: Promise<{ companyId: string }>;
};

export default async function NewMarketingAssessmentPage({ params }: Props) {
  const { companyId } = await params;
  const company = await getCompany(companyId);

  const assessment = await createMarketingAssessment(company.id);
  redirect(`/companies/${company.id}/marketing/${assessment.id}`);
}
