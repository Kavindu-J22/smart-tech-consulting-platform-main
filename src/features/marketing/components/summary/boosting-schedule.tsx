import { CalendarDays } from "lucide-react";
import { CAMPAIGN_GOAL_LABELS } from "@/features/marketing/options";
import { Disclosure } from "@/features/marketing/components/summary/disclosure";
import { CostEstimateCard, lkr } from "@/features/marketing/components/summary/cost-estimate-card";
import { BoostScenario } from "@/features/marketing/components/summary/boost-scenario";
import type { SimpleStrategy } from "@/features/marketing/simple-report-schema";

export function BoostingSchedule({
  strategy,
  viewedAt,
}: {
  strategy: SimpleStrategy;
  viewedAt: string;
}) {
  const { budgetSchedule: budget, costEstimateSnapshots, topsisRanking } = strategy;
  const allocation = budget.allocation;
  const totals = [
    { label: "Paid boosting", value: budget.paid, color: "bg-lilac-300" },
    { label: "Creative production", value: budget.creative, color: "bg-blue-200" },
    { label: "Reserve", value: budget.reserve, color: "bg-lime-100" },
  ];
  return (
    <div className="space-y-4">
      <div className="space-y-4 rounded-xl border bg-card p-5 print:p-2">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm font-medium">Total monthly marketing budget</p>
            <p className="font-mono text-3xl font-bold">{lkr(budget.monthly)}</p>
          </div>
          <p className="text-sm">
            <strong>
              {budget.months} month{budget.months !== 1 && "s"}
            </strong>{" "}
            · {lkr(budget.total)} total campaign cap
          </p>
        </div>
        {!!budget.monthly && (
          <div className="flex h-4 overflow-hidden rounded-full print:hidden" aria-hidden="true">
            {totals.map(({ label, value, color }) => (
              <span
                key={label}
                className={color}
                style={{ width: `${(100 * value) / budget.monthly}%` }}
              />
            ))}
          </div>
        )}
        <dl className="grid gap-2 sm:grid-cols-3 print:grid-cols-3">
          {totals.map(({ label, value, color }) => (
            <div key={label} className="rounded-lg border p-3 print:p-1.5">
              <dt className="flex items-center gap-2 text-sm">
                <span
                  aria-hidden="true"
                  className={`size-2.5 rounded-full ${color} print:hidden`}
                />
                {label}
              </dt>
              <dd className="font-mono font-bold">{lkr(value)}</dd>
              <dd className="text-xs">
                {budget.monthly ? ((100 * value) / budget.monthly).toFixed(1) : "0"}% of monthly
                budget
              </dd>
            </div>
          ))}
        </dl>
        <p className="text-sm">{budget.assumption}</p>
        {!!budget.uncommitted && (
          <p className="text-sm">
            Reserve includes {lkr(budget.uncommitted)} left uncommitted after choosing paid
            channels.
          </p>
        )}
        <Disclosure label="Why this split?">
          <p>
            <strong>User supplied.</strong> {lkr(budget.monthly)} per month × {budget.months}{" "}
            month(s) = {lkr(budget.total)}. Goals ·{" "}
            {strategy.goals.map((goal) => CAMPAIGN_GOAL_LABELS[goal]).join(" · ")}.
          </p>
          <p>
            <strong>Allocable paid pool.</strong> {lkr(budget.monthly)} −{" "}
            {lkr(budget.initialReserve)} user reserve
            {allocation && ` (floor of ${allocation.userReservePercent}%)`} − {lkr(budget.creative)}{" "}
            creative allowance
            {allocation && ` (floor of ${allocation.creativePercent}%, planning assumption)`} ={" "}
            {lkr(budget.paid + budget.uncommitted)}.
          </p>
          {allocation && (
            <p>
              <strong>Allocation rule.</strong> Fund up to{" "}
              {Math.floor(allocation.allocablePaidLkr / allocation.pilotMinimumLkr)} paid options
              from the recommendations in TOPSIS order. {allocation.fundedChannels} qualified and
              received a {lkr(allocation.pilotMinimumLkr)} planning minimum each. Split the
              remaining {lkr(allocation.remainingAfterPilots)} in proportion to their TOPSIS scores
              (weight floor {allocation.weightFloor}, total weight {allocation.fundedWeightSum}).
              Round shares down and assign leftover rupees by largest fractional share, breaking
              ties by rank.
            </p>
          )}
          <p>
            <strong>Sum check.</strong> {lkr(budget.paid)} paid + {lkr(budget.creative)} creative +{" "}
            {lkr(budget.initialReserve)} user reserve + {lkr(budget.uncommitted)} uncommitted ={" "}
            {lkr(budget.monthly)} per month.
          </p>
          <p>Spreading the same monthly budget over more active days lowers the daily average.</p>
          <p>
            TOPSIS weights and criterion mappings are planning assumptions pending expert
            validation. Price evidence is advisory and does not change this allocation.
          </p>
        </Disclosure>
      </div>

      {budget.channels.map((row, index) => {
        const channel = topsisRanking.ranked[index];
        const snapshot = costEstimateSnapshots[index];
        const isMeta = row.channelId === "facebook" || row.channelId === "instagram";
        const isGoogle = row.channelId === "google_ads";
        return (
          <article
            key={row.channelId}
            className="space-y-3 rounded-xl border bg-card p-4 print:p-2"
          >
            <h3 className="flex items-center gap-2 text-lg font-bold">
              <CalendarDays size={19} aria-hidden="true" /> {channel.channelName}
            </h3>
            <p className="text-sm">
              <strong>
                {row.mode === "paid"
                  ? "Paid pilot"
                  : row.mode === "organic"
                    ? "Organic publishing"
                    : "Paid pilot deferred"}
              </strong>{" "}
              · {lkr(row.monthlyLkr)} monthly · {row.percentage.toFixed(1)}% of full budget
            </p>
            <p className="text-sm">Main goal · {CAMPAIGN_GOAL_LABELS[strategy.goals[0]]}</p>
            {row.allocation && (
              <Disclosure label={`Why ${channel.channelName} received this amount`}>
                <p>
                  TOPSIS rank {row.allocation.rank} · Score {row.allocation.score} ·{" "}
                  {row.allocation.paidShare.toFixed(1)}% of the allocated paid pool.
                </p>
                <p>
                  {row.allocation.limit === "funded"
                    ? `Pilot ${lkr(row.allocation.pilotLkr)} + proportional allocation ${lkr(row.allocation.proportionalLkr)} (weight ${row.allocation.weight}) + rounding remainder ${lkr(row.allocation.remainderLkr)} = ${lkr(row.monthlyLkr)}.`
                    : row.allocation.limit === "organic_channel"
                      ? "This channel uses an organic format in the plan."
                      : "Higher-ranked paid options used the available pilot slots, or the pool was below the pilot minimum."}
                </p>
                {row.sessions > 0 && (
                  <p>
                    Active days = min({row.allocation.sessionCap}, max(1, floor({row.monthlyLkr} ÷{" "}
                    {row.allocation.sessionThreshold}))) = {row.sessions}. Spread these evenly
                    across {budget.days} planning days (offset {row.allocation.dayOffset}).{" "}
                    {row.monthlyLkr % row.sessions} sessions receive one extra rupee. Daily and
                    weekly amounts each sum to {lkr(row.monthlyLkr)} for the month.
                  </p>
                )}
              </Disclosure>
            )}
            <p className="text-sm font-semibold">Suggested daily boosting budget</p>
            {row.sessions > 0 ? (
              <>
                <p className="text-sm">
                  <strong>{row.sessions} active days</strong> · about{" "}
                  <strong>{lkr(row.averageDaily)}</strong> planned per active day, across{" "}
                  {row.weeks.length} planning weeks.
                </p>
                <Disclosure label={`Weekly and daily schedule · ${budget.days}-day planning month`}>
                  <ul className="divide-y">
                    {row.weeks.map((week) => (
                      <li key={week.week} className="break-inside-avoid py-2">
                        <p>
                          <strong>
                            Week {week.week} (days {week.startDay}–{week.endDay})
                          </strong>{" "}
                          · {lkr(week.amount)}
                        </p>
                        <p>
                          {row.daily
                            .slice(week.startDay - 1, week.endDay)
                            .filter(({ amount }) => amount > 0)
                            .map(({ day, amount }) => `Day ${day} · ${lkr(amount)}`)
                            .join(" / ") || "No planned boosting"}
                        </p>
                      </li>
                    ))}
                  </ul>
                  <p>
                    Day 1 is your campaign start. Days without a listed amount have no planned
                    spend.
                  </p>
                </Disclosure>
                {isMeta && (
                  <p className="text-sm">
                    Meta can spend different amounts on different days as it paces delivery.{" "}
                    <a href="https://www.facebook.com/business/ads/pricing" className="underline">
                      Meta ad pricing
                    </a>
                    <span className="hidden print:inline">
                      {" "}
                      · https://www.facebook.com/business/ads/pricing
                    </span>
                  </p>
                )}
                {isGoogle && (
                  <p className="text-sm">
                    Google Ads can vary daily spend. Most campaigns have a monthly limit of 30.4
                    times their average daily budget, with campaign-specific exceptions.{" "}
                    <a
                      href="https://support.google.com/google-ads/answer/10486637"
                      className="underline"
                    >
                      Google spending limits
                    </a>
                    <span className="hidden print:inline">
                      {" "}
                      · https://support.google.com/google-ads/answer/10486637
                    </span>
                  </p>
                )}
              </>
            ) : (
              <p className="text-sm">
                {row.mode === "deferred"
                  ? "Fund this paid-only channel in a later pilot if it fits your budget."
                  : "Publish without paid boosting in this plan."}
              </p>
            )}
            <CostEstimateCard snapshot={snapshot} viewedAt={viewedAt} />
          </article>
        );
      })}
      {budget.paid > 0 && <BoostScenario paid={budget.paid} />}
    </div>
  );
}
