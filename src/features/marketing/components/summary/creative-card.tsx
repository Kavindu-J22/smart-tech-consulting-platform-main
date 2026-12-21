import { Clapperboard, FileText } from "lucide-react";
import { Disclosure } from "@/features/marketing/components/summary/disclosure";
import type { CreativeSelection, SimpleStrategy } from "@/features/marketing/simple-report-schema";

const chipColors = ["bg-lilac-50", "bg-blue-50", "bg-lime-50", "bg-yellow-50"];

function SelectionChips({ items }: { items: CreativeSelection[] }) {
  if (!items.length) return null;
  return (
    <ul aria-label="Selected by you" className="mt-1 flex min-w-0 flex-wrap gap-2">
      {items.map(({ assessmentField, fieldValue, label }, index) => (
        <li
          key={`${assessmentField}:${fieldValue}`}
          className={`max-w-full rounded-md border px-2 py-1 text-xs font-semibold wrap-anywhere print:bg-transparent ${chipColors[index % chipColors.length]}`}
        >
          {label}
          {["primaryTargetCustomer", "keyCustomerBenefit", "mainFeatures", "productName"].includes(
            assessmentField,
          )
            ? ` · ${fieldValue}`
            : ""}
        </li>
      ))}
    </ul>
  );
}

export function CreativeCard({
  plan,
  name,
}: {
  plan: SimpleStrategy["creativePlans"][number];
  name: string;
}) {
  const Icon = plan.steps.length ? Clapperboard : FileText;
  const selections = plan.traceability ?? [];
  const usedIn = (stage?: CreativeSelection["usedIn"][number]) =>
    selections.filter((selection) => stage && selection.usedIn.includes(stage));
  return (
    <article className="min-w-0 space-y-3 rounded-xl border bg-card p-4 wrap-anywhere print:p-2">
      <h3 className="flex items-center gap-2 text-lg font-bold">
        <Icon size={19} aria-hidden="true" /> {name}
      </h3>
      <p className="text-sm font-medium">
        {plan.format} · {plan.cadence}
      </p>
      <p className="text-sm">{plan.rationale}</p>
      {!!selections.length && (
        <div>
          <p className="font-semibold">Chosen from your assessment · Selected by you</p>
          <SelectionChips items={selections} />
        </div>
      )}
      <Disclosure
        label={plan.steps.length ? "View storyboard and caption" : "View draft and example copy"}
      >
        <p className="font-semibold">Suggested creative · Draft and production notes</p>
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
            <dd>
              {plan.hook}
              <SelectionChips items={usedIn("hook")} />
            </dd>
          </div>
          <div>
            <dt className="font-semibold">Headline</dt>
            <dd>{plan.headline}</dd>
          </div>
          <div>
            <dt className="font-semibold">Caption or draft copy</dt>
            <dd className="select-text">
              {plan.caption}
              <SelectionChips items={usedIn("caption")} />
            </dd>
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
          {plan.artifact.map(({ label, text, stage }) => (
            <div key={label}>
              <dt className="font-semibold">{label}</dt>
              <dd>
                {text}
                <SelectionChips items={usedIn(stage)} />
              </dd>
            </div>
          ))}
        </dl>
        {!!plan.steps.length && (
          <div className="space-y-2">
            <p className="font-semibold">
              Storyboard · {plan.orientation}
              {plan.totalSeconds ? ` · ${plan.totalSeconds} seconds` : ""}
            </p>
            <ol className="space-y-2">
              {plan.steps.map((step) => (
                <li key={step.time} className="break-inside-avoid rounded-lg border p-3 print:p-2">
                  <p className="font-bold">
                    {step.time}
                    {step.title && ` · ${step.title}`}
                  </p>
                  <p>
                    <strong>What viewers see</strong> {step.scene}
                  </p>
                  <p>
                    <strong>On screen</strong> {step.screen}
                  </p>
                  <p>
                    <strong>Voice-over</strong> {step.voice}
                  </p>
                  <SelectionChips items={usedIn(step.stage)} />
                </li>
              ))}
            </ol>
          </div>
        )}
        <p className="text-xs">
          Check product claims before publishing. Use product materials you can verify and have
          permission to share.
        </p>
      </Disclosure>
    </article>
  );
}
