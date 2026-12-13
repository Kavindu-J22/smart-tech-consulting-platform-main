"use client";

import { useState } from "react";
import { AppButton } from "@/components/shared/app-button";
import { lkr } from "@/features/marketing/components/summary/cost-estimate-card";

export function BoostScenario({ paid }: { paid: number }) {
  const [days, setDays] = useState(10);
  return (
    <details className="rounded-lg border bg-card px-4 print:hidden">
      <summary className="min-h-11 cursor-pointer py-3 font-semibold">
        Try a different number of boosting days
      </summary>
      <div className="space-y-3 pb-4 text-sm">
        <p>
          Compare spreading the saved paid pool across different active days. These examples leave
          the saved report and channel amounts as submitted.
        </p>
        <label htmlFor="boost-days" className="block font-medium">
          Active days in the standard scenario ({days})
        </label>
        <input
          className="w-full max-w-xs accent-primary"
          id="boost-days"
          type="range"
          min={1}
          max={30}
          value={days}
          onChange={(event) => setDays(Number(event.target.value))}
        />
        <div className="flex flex-wrap gap-4" aria-live="polite">
          {[
            [Math.min(30, days + 5), "Spread out"],
            [days, "Standard"],
            [Math.max(1, days - 5), "Concentrated"],
          ].map(([count, name]) => (
            <p key={name}>
              <strong>{name}</strong> · {count} days · {lkr(Math.round(paid / Number(count)))}/day
            </p>
          ))}
        </div>
        <AppButton type="button" variant="secondary" onClick={() => setDays(10)}>
          Reset scenario
        </AppButton>
      </div>
    </details>
  );
}
