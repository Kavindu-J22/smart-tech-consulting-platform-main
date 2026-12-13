import type { ReactNode } from "react";

export function Disclosure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <details className="rounded-lg border bg-card px-4 print:hidden">
        <summary className="min-h-11 cursor-pointer py-3 font-semibold focus-visible:outline-ring">
          {label}
        </summary>
        <div className="space-y-3 pb-4 text-sm">{children}</div>
      </details>
      <div className="hidden space-y-2 print:block">
        <p className="font-semibold">{label}</p>
        {children}
      </div>
    </>
  );
}
