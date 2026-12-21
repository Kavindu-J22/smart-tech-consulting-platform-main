import Link from "next/link";
import { ChartNoAxesColumn, Download, Megaphone, UsersRound } from "lucide-react";
import { AppButton } from "@/components/shared/app-button";
import { PageHeader } from "@/components/shared/page-header";
import { CreativeCard } from "@/features/marketing/components/summary/creative-card";
import { BoostingSchedule } from "@/features/marketing/components/summary/boosting-schedule";
import { lkr } from "@/features/marketing/components/summary/cost-estimate-card";
import { Disclosure } from "@/features/marketing/components/summary/disclosure";
import {
  PrintSimpleReport,
  RefreshMarketingCosts,
} from "@/features/marketing/components/summary/summary-actions";
import type { SimpleStrategy } from "@/features/marketing/simple-report-schema";

const audienceLabels = {
  low: "LOW · Use simple, everyday benefits",
  medium: "MEDIUM · Combine benefits with practical features",
  high: "HIGH · Include technical details",
  unknown: "Not enough audience information",
};

const ranks = ["1st Choice", "2nd Choice", "3rd Choice"];
const accents = ["bg-lilac-50", "bg-blue-50", "bg-lime-50"];
const date = (text: string) =>
  new Date(text).toLocaleDateString("en-LK", { timeZone: "Asia/Colombo", dateStyle: "medium" });

export function SummaryReport({
  companyId,
  companyName,
  assessmentId,
  strategy,
  stale,
  viewedAt,
}: {
  companyId: string;
  companyName: string;
  assessmentId: string;
  strategy: SimpleStrategy;
  stale: boolean;
  viewedAt: string;
}) {
  const base = `/companies/${companyId}/marketing/${assessmentId}`;
  const {
    nlpAudienceEstimate: audience,
    topsisRanking: ranking,
    budgetSchedule: budget,
  } = strategy;
  const topRows = ranking.ranked.slice(0, ranking.topChannels.length);
  const usablePrices = strategy.costEstimateSnapshots.filter(
    (snapshot) =>
      snapshot.lkr &&
      snapshot.status !== "stale" &&
      (!snapshot.expiresAt || snapshot.expiresAt > viewedAt),
  ).length;
  return (
    <article
      id="simple-marketing-report"
      className="min-w-0 space-y-7 pb-10 wrap-anywhere print:space-y-4 print:pb-0 print:text-sm"
    >
      <style>{`@media print {
        @page { size: A4; margin: 13mm; }
        body:has(#simple-marketing-report) > div:has(> main #simple-marketing-report) { display: block !important; }
        body:has(#simple-marketing-report) > div:has(> main #simple-marketing-report) > :is(aside, header),
        body:has(#simple-marketing-report) [data-sonner-toaster] { display: none !important; }
        main:has(#simple-marketing-report) { display: block; padding: 0 !important; width: 100%; max-width: none; }
        #simple-marketing-report { color: black; }
        #simple-marketing-report :is(h1,h2,h3,summary) { break-after: avoid; }
        #simple-marketing-report p { orphans: 2; widows: 2; }
      }`}</style>
      <header className="space-y-4 rounded-2xl border bg-lilac-50 p-5 sm:p-7 print:border-0 print:bg-transparent print:p-0">
        <p className="hidden text-sm font-semibold print:block">
          Smart Tech Consulting Platform · Simple Marketing Report
        </p>
        <PageHeader
          title="Your Marketing Plan"
          description={`${strategy.productName} · ${companyName}`}
        />
        <p className="text-sm">
          Generated {date(strategy.generatedAt)}{" "}
          <span className="hidden print:inline">· {strategy.schemaVersion}</span>
        </p>
        <p className="max-w-2xl text-lg font-medium">{strategy.executiveSummary}</p>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <PrintSimpleReport />
          <AppButton variant="secondary" asChild className="min-h-11 gap-2">
            <a href={`${base}/summary/export`}>
              <Download size={16} aria-hidden="true" /> Export Summary
            </a>
          </AppButton>
          <AppButton variant="secondary" asChild className="min-h-11">
            <Link href={base}>Edit &amp; Rerun</Link>
          </AppButton>
          <AppButton variant="ghost" asChild className="min-h-11 text-xs">
            <Link href={`${base}/report`}>View Complex Output</Link>
          </AppButton>
        </div>
      </header>

      {stale && (
        <p role="status" className="rounded-lg border bg-yellow-50 p-3 font-medium">
          This report shows the last completed analysis. Saved answers have changed. Edit and rerun
          to update the plan.
        </p>
      )}

      <section aria-labelledby="summary-audience" className="space-y-3">
        <h2 id="summary-audience" className="flex items-center gap-2 text-xl font-bold">
          <UsersRound size={20} aria-hidden="true" /> Who are your customers?
        </h2>
        <div className="space-y-3 rounded-xl border bg-card p-4 print:p-2">
          <p
            className={`inline-block rounded-lg px-3 py-2 text-lg font-bold ${audience.tier === "unknown" ? "bg-yellow-50" : accents[audience.tier === "low" ? 1 : audience.tier === "medium" ? 2 : 0]}`}
          >
            {audienceLabels[audience.tier]}
          </p>
          <p className="text-sm font-medium">
            {audience.method === "openai_gpt"
              ? "GPT-assisted NLP · Subjective estimate"
              : audience.method === "lexicon_fallback"
                ? audience.fallbackReason === "insufficient_input"
                  ? "Rule-based fallback · Insufficient evidence"
                  : "Rule-based fallback · AI classification unavailable"
                : "Saved V2 · Rule-based audience estimate"}
          </p>
          <p className="text-sm">
            {audience.missingInformation && audience.method === "lexicon_fallback"
              ? audience.missingInformation
              : audience.explanation}{" "}
            {audience.evidence.map(({ phrase }) => `“${phrase}”`).join(", ")}
          </p>
          {audience.missingInformation && audience.method === "openai_gpt" && (
            <p className="text-sm">{audience.missingInformation}</p>
          )}
          {audience.tier === "unknown" && (
            <Link
              href={base}
              className="inline-flex min-h-11 items-center font-semibold underline print:hidden"
            >
              Add audience details
            </Link>
          )}
          <Disclosure label="How was this decided?">
            <p>
              {audience.note} {audience.limitation}
            </p>
            <p>
              Model {audience.modelId} ·{" "}
              {audience.source ?? "Audience description and optional notes"}
            </p>
            {audience.generatedAt && <p>Estimated {date(audience.generatedAt)}</p>}
            {audience.certainty && <p>Subjective certainty · {audience.certainty}</p>}
            {!!audience.evidenceSpans?.length && (
              <ul className="list-disc space-y-1 pl-5">
                {audience.evidenceSpans.map(({ quote, interpretation }, index) => (
                  <li key={index}>
                    <q>{quote}</q> · {interpretation}
                  </li>
                ))}
              </ul>
            )}
            {audience.limitations?.slice(1).map((item, index) => (
              <p key={index}>{item}</p>
            ))}
          </Disclosure>
        </div>
      </section>

      <section aria-labelledby="summary-channels" className="space-y-3">
        <h2 id="summary-channels" className="flex items-center gap-2 text-xl font-bold">
          <ChartNoAxesColumn size={20} aria-hidden="true" /> Where should you market?
        </h2>
        <div className="grid gap-3 lg:grid-cols-3 print:grid-cols-3">
          {topRows.map((row, index) => (
            <div
              key={row.channelId}
              className={`min-w-0 break-inside-avoid space-y-2 rounded-xl border p-4 print:p-2 ${accents[index]}`}
            >
              <p className="text-sm font-bold">{ranks[index]}</p>
              <h3 className="text-lg font-bold">{row.channelName}</h3>
              <p className="text-sm">
                <strong>Suitable for</strong> · {row.suitableFor}
              </p>
              <p className="text-sm">{row.rationale}</p>
              <p className="text-sm">
                {strategy.creativePlans[index].format} · {lkr(budget.channels[index].monthlyLkr)}{" "}
                planned
              </p>
            </div>
          ))}
        </div>
        {topRows.length < 3 && (
          <p className="text-sm">
            The campaign has {topRows.length} eligible channel{topRows.length === 1 ? "" : "s"}{" "}
            under your current constraints.
          </p>
        )}
        <a
          href="#summary-budget"
          className="flex min-h-11 flex-wrap items-center gap-x-2 rounded-lg border bg-card p-3 text-sm print:pointer-events-none"
        >
          <strong>{lkr(budget.monthly)}/month</strong>
          <span>· {lkr(budget.paid)} planned for boosting</span>
          <span>
            ·{" "}
            {usablePrices
              ? `${usablePrices} dated LKR cost range${usablePrices === 1 ? "" : "s"} available`
              : "No live market-price evidence · planned spend shown"}
          </span>
        </a>
      </section>

      <section aria-labelledby="summary-creative" className="space-y-3">
        <h2 id="summary-creative" className="flex items-center gap-2 text-xl font-bold">
          <Megaphone size={20} aria-hidden="true" /> What should you post?
        </h2>
        <div className="rounded-lg border bg-lilac-50 p-4">
          <p className="font-bold">Recommended message</p>
          <p className="select-text">{strategy.recommendedMessage}</p>
        </div>
        <p className="text-sm">
          {strategy.generationSource} · Drafts to develop and publish yourself.
        </p>
        {strategy.creativePlans.map((plan, index) => (
          <CreativeCard key={plan.channelId} plan={plan} name={topRows[index].channelName} />
        ))}
      </section>

      <section aria-labelledby="summary-budget" className="space-y-3">
        <h2 id="summary-budget" className="scroll-mt-16 text-xl font-bold">
          How much should you spend?
        </h2>
        <p className="text-sm">
          Budget &amp; Boosting Plan{" "}
          {strategy.costsRefreshedAt
            ? `· Costs last checked ${date(strategy.costsRefreshedAt)}`
            : ""}
        </p>
        {!stale && <RefreshMarketingCosts companyId={companyId} assessmentId={assessmentId} />}
        <BoostingSchedule strategy={strategy} viewedAt={viewedAt} />
      </section>

      <section aria-labelledby="summary-roadmap" className="space-y-3">
        <h2 id="summary-roadmap" className="text-xl font-bold">
          Your next steps
        </h2>
        <ol className="list-decimal space-y-2 rounded-xl border bg-card p-4 pl-9">
          {strategy.roadmap.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ol>
      </section>

      <Disclosure label="How we calculated this">
        <p>
          <strong>TOPSIS recommendation scoring assumptions</strong> ·{" "}
          {topRows
            .map(({ channelName, score }) => `${channelName} ${score.toFixed(2)}`)
            .join(" · ")}
        </p>
        <p>
          TOPSIS compares your channels with the best and worst combinations of the scored criteria.
          Version {ranking.version}.
        </p>
        <p>
          {ranking.criteria
            .map(({ id, weight }) => `${id} ${Math.round(weight * 100)}%`)
            .join(" · ")}
        </p>
        {topRows.map((row) => (
          <p key={row.channelId}>
            {row.channelName} ·{" "}
            {ranking.criteria
              .map(({ id }, index) => `${id} ${row.values[index].toFixed(3)}`)
              .join(" · ")}
          </p>
        ))}
        <ul className="list-disc space-y-1 pl-5">
          {ranking.assumptions.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <p>
          Marketing evidence ·{" "}
          {strategy.knowledgeStatus === "pinecone_rag"
            ? "Pinecone source available"
            : strategy.knowledgeStatus === "local_dataset_fallback"
              ? "Local evidence catalogue · Pinecone source unavailable"
              : "Source unavailable"}{" "}
          · {strategy.knowledgeVersion}
        </p>
        {strategy.evidence.map((item) => (
          <div key={item.id} className="break-inside-avoid">
            <p>
              <strong>{item.sourceTitle}</strong> · {item.publisher} · {item.observedPeriod}
            </p>
            <p>
              {item.claim} {item.caveat}
            </p>
            {item.sourceUrl.startsWith("https://") && (
              <>
                <a className="underline print:hidden" href={item.sourceUrl}>
                  Read the source
                </a>
                <p className="hidden wrap-anywhere print:block">{item.sourceUrl}</p>
              </>
            )}
          </div>
        ))}
      </Disclosure>
      <p className="text-sm">{strategy.disclaimers.join(" ")}</p>
    </article>
  );
}
