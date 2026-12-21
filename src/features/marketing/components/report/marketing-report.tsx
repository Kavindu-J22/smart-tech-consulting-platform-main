"use client";

import Link from "next/link";
import { ArrowLeft, Download, Printer, RefreshCw } from "lucide-react";
import { AppButton } from "@/components/shared/app-button";
import { AudienceCard } from "./audience-card";
import { MessagesCard } from "./messages-card";
import { AHPCard } from "./ahp-card";
import { BudgetCard } from "./budget-card";
import { ActionsCard } from "./actions-card";
import { CitationsCard } from "./citations-card";
import { ResearchEvalCard } from "./research-eval-card";
import type {
  MarketingV2Answers,
  MarketingReport as ReportType,
} from "@/features/marketing/schema";

import type { MarketingV2Report } from "@/features/marketing/simple-report-schema";

type Props = {
  companyId: string;
  assessmentId: string;
  report: ReportType | MarketingV2Report;
  answers: MarketingV2Answers;
};

export function MarketingReport({ companyId, assessmentId, report, answers }: Props) {
  const simple = "simpleStrategy" in report ? report.simpleStrategy : undefined;
  const base = `/companies/${companyId}/marketing/${assessmentId}`;
  const handlePrint = () => {
    window.print();
  };

  const handleDownloadJSON = () => {
    const payload = {
      assessmentId,
      companyId,
      answers,
      report,
      exportTimestamp: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `marketing_strategy_report_${answers.productName?.toLowerCase().replace(/\s+/g, "_") || "assessment"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8 pb-16">
      {/* Executive Report Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-neutral-200 pb-5 sm:flex-row sm:items-center">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <AppButton variant="ghost" asChild className="-ml-2 gap-1.5 text-xs">
              <Link href={`/companies/${companyId}/marketing`}>
                <ArrowLeft className="size-4" />
                Back to Marketing
              </Link>
            </AppButton>
            <span className="text-neutral-300">|</span>
            <span className="font-mono text-xs text-neutral-500">
              ID: {assessmentId.slice(0, 8)}...
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-neutral-900">
            Marketing Strategy Assessment:{" "}
            {simple?.productName || answers.productName || "Product Report"}
          </h1>
          <p className="text-xs text-neutral-500">
            Generated on{" "}
            {new Date(report.generatedAt).toLocaleDateString("en-LK", {
              year: "numeric",
              month: "long",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}{" "}
            • Methodology {report.methodologyVersion}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {simple && (
            <AppButton variant="ghost" asChild className="text-xs">
              <Link href={`${base}/summary`}>View Simple Results</Link>
            </AppButton>
          )}
          <AppButton variant="secondary" onClick={handleDownloadJSON} className="gap-1.5 text-xs">
            <Download className="size-3.5" />
            Export Data
          </AppButton>
          <AppButton variant="secondary" onClick={handlePrint} className="gap-1.5 text-xs">
            <Printer className="size-3.5" />
            Print Report
          </AppButton>
          <AppButton asChild className="gap-1.5 text-xs">
            <Link href={`/companies/${companyId}/marketing/${assessmentId}`}>
              <RefreshCw className="size-3.5" />
              Edit / Rerun
            </Link>
          </AppButton>
        </div>
      </div>

      {!simple && (
        <p className="text-sm text-muted-foreground print:hidden">
          To create a Simple Results plan for this assessment, edit the answers and explicitly rerun
          it.
        </p>
      )}
      {simple && (
        <section className="space-y-2 rounded-xl border bg-card p-4">
          <h2 className="font-bold">Advanced AHP comparison</h2>
          <p>
            The Simple Results page uses the separate TOPSIS ranking and budget. This comparison
            uses the first campaign goal and the AHP model.
          </p>
          <p>
            Audience text estimate ·{" "}
            <strong>
              {simple.nlpAudienceEstimate.tier === "unknown"
                ? "Not enough audience information"
                : simple.nlpAudienceEstimate.tier.toUpperCase()}
            </strong>
          </p>
          <p>
            {simple.nlpAudienceEstimate.explanation}{" "}
            {simple.nlpAudienceEstimate.evidence.map(({ phrase }) => phrase).join(", ")}
          </p>
          {(!report.channelStrategy || !report.budgetPlan) && (
            <p>
              AHP comparison and its budget are unavailable until the audience description supports
              a literacy tier.
            </p>
          )}
        </section>
      )}
      {"audienceIntelligence" in report && <AudienceCard data={report.audienceIntelligence} />}
      <MessagesCard data={report.featureToValue} />
      {report.channelStrategy && <AHPCard data={report.channelStrategy} />}
      {report.budgetPlan && <BudgetCard data={report.budgetPlan} />}
      <ActionsCard actions={report.actionPlan} />
      <CitationsCard
        citations={report.citations}
        retrievedEvidence={report.retrievedEvidence}
        evidenceSource={report.evidenceSource}
        evidenceNamespace={report.evidenceNamespace}
      />
      {simple ? (
        <p className="text-sm">
          The research method amendment documents the NLP-only estimate, TOPSIS and pending
          empirical validation.
        </p>
      ) : (
        <ResearchEvalCard />
      )}
    </div>
  );
}
