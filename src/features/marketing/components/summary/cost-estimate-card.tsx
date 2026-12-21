import { Disclosure } from "@/features/marketing/components/summary/disclosure";
import type { CostSnapshot } from "@/features/marketing/cost-estimation/types";

const titles = {
  official_historical: "Historical account benchmark",
  official_forecast: "Google Ads forecast",
  third_party_historical: "Third-party historical benchmark",
  verified_public_benchmark: "Verified dated benchmark",
  ai_sourced_research: "AI-researched rough benchmark",
};

export const lkr = (value: number) => `LKR ${new Intl.NumberFormat("en-LK").format(value)}`;
const rate = (value: number) =>
  new Intl.NumberFormat("en-LK", { maximumSignificantDigits: 4 }).format(value);

export function CostEstimateCard({
  snapshot,
  viewedAt,
}: {
  snapshot: CostSnapshot;
  viewedAt: string;
}) {
  const { source, fx, lkr: range, outcome, checkedAt, expiresAt, status } = snapshot;
  const stale = status === "stale" || (!!expiresAt && expiresAt <= viewedAt);
  const metric = source?.metric === "top_of_page_bid" ? "top-of-page bid" : source?.metric;
  let title = status === "organic" ? "Organic / operational cost plan" : "No market-price data";
  if (source)
    title = stale
      ? "Source stale"
      : status === "cached"
        ? "Using cached benchmark"
        : titles[source.kind];
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">{title}</p>
      {!stale && range && (
        <p className="font-mono text-sm">
          LKR {rate(range.low)}–{rate(range.high)} · {metric}
        </p>
      )}
      <Disclosure label="How much might this channel cost?">
        <p>
          {stale
            ? "This snapshot’s source review window has expired. Use the suggested spend until you refresh."
            : snapshot.note}
        </p>
        <p>
          Last checked {checkedAt.slice(0, 10)}
          {expiresAt ? ` · Cache expiry ${expiresAt.slice(0, 10)}` : ""}
        </p>
        {source && (
          <>
            <p>
              <strong>{titles[source.kind]}</strong> · {source.sourceName} · {source.country} ·{" "}
              {source.placement}
            </p>
            <p>
              Observed {source.observedPeriod} · As of {source.asOfDate} · {source.objective}
            </p>
            <p>
              Original range {source.currency} {rate(source.low)}–{rate(source.high)} · {metric}
            </p>
            {fx && (
              <p>
                FX {rate(fx.rateToLkr)} LKR per {fx.currency} as of {fx.asOfDate}.{" "}
                <a className="underline print:hidden" href={fx.sourceUrl}>
                  {fx.sourceName}
                </a>
                <span className="hidden wrap-anywhere print:inline">{fx.sourceUrl}</span>
              </p>
            )}
            {!stale && range && (
              <p>
                Low {lkr(range.low)} · Centre {lkr(range.base)} · High {lkr(range.high)}. The centre
                is the midpoint unless the source supplied one.
              </p>
            )}
            {!stale && outcome && (
              <p>
                Illustrative range at your scheduled spend: {outcome.low.toLocaleString()}–
                {outcome.high.toLocaleString()} {outcome.unit}. Delivery varies.
              </p>
            )}
            <p>{source.caveat}</p>
            <a className="underline print:hidden" href={source.sourceUrl}>
              Read the source
            </a>
            <p className="hidden wrap-anywhere print:block">{source.sourceUrl}</p>
          </>
        )}
      </Disclosure>
    </div>
  );
}
