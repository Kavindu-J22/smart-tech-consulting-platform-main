import { Clapperboard, FileText } from "lucide-react";
import { Disclosure } from "@/features/marketing/components/summary/disclosure";
import type { SimpleStrategy } from "@/features/marketing/simple-report-schema";

export function CreativeCard({
  plan,
  name,
}: {
  plan: SimpleStrategy["creativePlans"][number];
  name: string;
}) {
  const Icon = plan.steps.length ? Clapperboard : FileText;
  return (
    <article className="space-y-3 rounded-xl border bg-card p-4 print:p-2">
      <h3 className="flex items-center gap-2 text-lg font-bold">
        <Icon size={19} aria-hidden="true" /> {name}
      </h3>
      <p className="text-sm font-medium">
        {plan.format} · {plan.cadence}
      </p>
      <p className="text-sm">{plan.rationale}</p>
      <Disclosure
        label={plan.steps.length ? "View storyboard and caption" : "View draft and example copy"}
      >
        <dl className="space-y-2 wrap-anywhere">
          <div>
            <dt className="font-semibold">Audience</dt>
            <dd>{plan.audience}</dd>
          </div>
          <div>
            <dt className="font-semibold">Campaign goals</dt>
            <dd>{plan.goal}</dd>
          </div>
          <div>
            <dt className="font-semibold">Hook</dt>
            <dd>{plan.hook}</dd>
          </div>
          <div>
            <dt className="font-semibold">Headline</dt>
            <dd>{plan.headline}</dd>
          </div>
          <div>
            <dt className="font-semibold">Caption or draft copy</dt>
            <dd className="select-text">{plan.caption}</dd>
          </div>
          <div>
            <dt className="font-semibold">Call to action</dt>
            <dd>{plan.cta}</dd>
          </div>
          {!!plan.hashtags.length && (
            <div>
              <dt className="font-semibold">Suggested hashtags</dt>
              <dd>{plan.hashtags.join(" ")}</dd>
            </div>
          )}
          {plan.artifact.map(({ label, text }) => (
            <div key={label}>
              <dt className="font-semibold">{label}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
        {!!plan.steps.length && (
          <div className="space-y-2">
            <p className="font-semibold">Storyboard · {plan.orientation}</p>
            <ol className="space-y-2">
              {plan.steps.map((step) => (
                <li key={step.time} className="break-inside-avoid rounded-lg border p-3 print:p-2">
                  <p className="font-mono font-bold">{step.time}</p>
                  <p>{step.scene}</p>
                  <p>
                    <strong>On screen</strong> {step.screen}
                  </p>
                  <p>
                    <strong>Voice-over</strong> {step.voice}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        )}
      </Disclosure>
    </article>
  );
}
