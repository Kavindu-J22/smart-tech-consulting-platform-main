import { getCompany } from "@/features/company/data";
import { getMarketingAssessment } from "@/features/marketing/data";
import { readSimpleStrategy } from "@/features/marketing/simple-report-schema";

type Context = { params: Promise<{ companyId: string; assessmentId: string }> };

export async function GET(_request: Request, { params }: Context) {
  const { companyId, assessmentId } = await params;
  await getCompany(companyId);
  const assessment = await getMarketingAssessment(companyId, assessmentId);
  const strategy = readSimpleStrategy(assessment.report);
  if (!strategy)
    return new Response("Summary is unavailable for this assessment.", { status: 404 });
  return new Response(JSON.stringify(strategy, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="marketing-summary.json"',
      "Cache-Control": "private, no-store",
    },
  });
}
