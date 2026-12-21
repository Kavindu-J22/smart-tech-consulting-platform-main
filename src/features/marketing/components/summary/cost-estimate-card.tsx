import { Disclosure } from "@/features/marketing/components/summary/disclosure";
import type { CostSnapshot } from "@/features/marketing/cost-estimation/types";

const titles = {
  official_historical: "Historical account data",
  official_forecast: "Forecast",
  third_party_historical: "Third-party historical benchmark",
  verified_public_benchmark: "Reviewed public benchmark",
  ai_sourced_research: "AI-researched benchmark",
};

const metricUnits = {
  CPC: "CPC per click",
  CPM: "CPM per 1,000 impressions",
  top_of_page_bid: "top-of-page bid per click opportunity",
};
const metaDocs = "https://developers.facebook.com/docs/graph-api/reference/adaccount/insights/";

export const lkr = (value: number) => `LKR ${new Intl.NumberFormat("en-LK").format(value)}`;
const rate = (value: number) =>
  new Intl.NumberFormat("en-LK", { maximumSignificantDigits: 6 }).format(value);

export function CostEstimateCard({
  snapshot,
  viewedAt,
}: {
  snapshot: CostSnapshot;
  viewedAt: string;
}) {
  const { source, fx, lkr: range, outcome, checkedAt, expiresAt, status, metaStatus } = snapshot;
  const stale = status === "stale" || (!!expiresAt && expiresAt <= viewedAt);
  const measurement = source?.measurement;
  const unit = source ? metricUnits[source.metric] : "";
  const metaEvidence = source?.sourceName === "Meta Ads Insights";
  const metaChannel = snapshot.channelId === "facebook" || snapshot.channelId === "instagram";
  const title = stale
    ? "Stale price evidence"
    : source
      ? source.kind === "official_historical" && !measurement?.maskedAccount && metaEvidence
        ? "Saved historical range · measurement details unavailable"
        : titles[source.kind]
      : status === "organic"
        ? "Organic and operational costs"
        : "No live market-price evidence";

  return (
    <div className="space-y-2 rounded-lg border bg-blue-50 p-3 print:bg-transparent">
      <p className="text-sm font-semibold">
        {metaEvidence ? "Meta Ads Evidence" : "Source-backed price evidence"}
      </p>
      <p className="text-sm">
        Data status · {title}
        {status === "cached" && !stale ? " (cached)" : ""}
      </p>
      {!stale && range && (
        <p className="font-mono text-sm">
          LKR {rate(range.low)}–{rate(range.high)} · {unit}
        </p>
      )}
      {metaChannel && metaStatus === "not_connected" && (
        <p className="text-sm">
          Meta Ads account not connected for this platform. Use the suggested budget for planning.
          No verified Meta estimate is available.
        </p>
      )}
      {metaChannel && metaStatus === "not_checked" && (
        <p className="text-sm">
          Meta account configuration is present. Select Refresh Cost Estimates to check its
          historical data.
        </p>
      )}
      {metaChannel && metaStatus === "no_usable_data" && (
        <p className="text-sm">
          The account check returned no usable Meta records for this platform. An operator can check
          access, dates and delivery history.
        </p>
      )}
      <Disclosure label="How we checked the estimate">
        <p>
          {stale
            ? "The saved price evidence has expired. Refresh costs to check for a current source."
            : snapshot.note}
        </p>
        {(source || status === "unavailable") && (
          <p>
            Snapshot evaluated {checkedAt} {expiresAt ? `· Use before ${expiresAt}` : ""}
          </p>
        )}
        {metaChannel && !metaEvidence && (
          <p>
            <a className="underline" href={metaDocs}>
              Meta Ads Insights setup and read access
            </a>
            <span className="hidden print:inline"> · {metaDocs}</span>
          </p>
        )}
        {source && (
          <>
            <p>
              <strong>{source.sourceName}</strong> · Sri Lanka ({source.country}) ·{" "}
              {source.placement}
            </p>
            <p>
              Reporting period {source.observedPeriod} · As of {source.asOfDate} ·{" "}
              {source.objective}
            </p>
            <p>
              Original range {source.currency} {rate(source.low)}–{rate(source.high)} · {unit}
            </p>
            {source.metric === "top_of_page_bid" && (
              <p>
                This range describes historical placement bids. Charged CPC is a separate metric.
              </p>
            )}
            {range && !stale && source.currency === "LKR" && (
              <p>Source currency is LKR. No conversion was needed.</p>
            )}
            {fx && (
              <p>
                FX {rate(fx.rateToLkr)} LKR per {fx.currency} as of {fx.asOfDate} ·{" "}
                <a className="underline" href={fx.sourceUrl}>
                  {fx.sourceName}
                </a>
                <span className="hidden wrap-anywhere print:inline"> · {fx.sourceUrl}</span>
              </p>
            )}
            {measurement && (
              <>
                <p>Retrieved {measurement.fetchedAt} (UTC)</p>
                {measurement.observedFrom && measurement.observedTo && (
                  <p>
                    Eligible observations from {measurement.observedFrom} to{" "}
                    {measurement.observedTo}
                  </p>
                )}
                <p>
                  {measurement.sampleCount} {measurement.sampleUnit}
                  {measurement.impressions
                    ? ` · ${new Intl.NumberFormat("en-LK").format(measurement.impressions)} impressions across those records`
                    : ""}
                  .
                </p>
                <p>{measurement.method}</p>
                <p>Filters · {measurement.filters.join(" · ")}</p>
                {!!measurement.keywords?.length && (
                  <p>Requested keywords · {measurement.keywords.join(", ")}</p>
                )}
                {measurement.maskedAccount && (
                  <p>
                    Read-only company account {measurement.maskedAccount}. Authorized operators can
                    reproduce the report in Ads Manager using the same ad set, dates and breakdowns.
                  </p>
                )}
              </>
            )}
            {!stale && outcome && (
              <p>
                Illustrative result at the proposed budget · {outcome.low}–{outcome.high}{" "}
                {outcome.unit}.
              </p>
            )}
            <p>{source.caveat}</p>
            <p>
              <a className="underline" href={source.sourceUrl}>
                {source.kind === "official_historical" || source.kind === "official_forecast"
                  ? "Provider API documentation"
                  : "Read the benchmark source"}
              </a>
              <span className="hidden wrap-anywhere print:inline"> · {source.sourceUrl}</span>
              {(metaEvidence ||
                source.kind === "official_forecast" ||
                source.kind === "official_historical") &&
                " · Account observations are only available to authorized account users."}
            </p>
          </>
        )}
        <p>
          Price evidence is advisory. The TOPSIS score and the paid allocation use the submitted
          budget and planning assumptions.
        </p>
      </Disclosure>
    </div>
  );
}
