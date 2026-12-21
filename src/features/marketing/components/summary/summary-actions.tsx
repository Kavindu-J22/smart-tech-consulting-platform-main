"use client";

import { useState, useTransition } from "react";
import { Printer, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { AppButton } from "@/components/shared/app-button";
import { refreshMarketingCostsAction } from "@/features/marketing/actions";

export function PrintSimpleReport() {
  return (
    <AppButton type="button" className="min-h-11 gap-2" onClick={() => window.print()}>
      <Printer size={16} aria-hidden="true" /> Print Simple Report
    </AppButton>
  );
}

export function RefreshMarketingCosts({
  companyId,
  assessmentId,
}: {
  companyId: string;
  assessmentId: string;
}) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  return (
    <div className="space-y-2 print:hidden">
      <AppButton
        type="button"
        variant="secondary"
        className="min-h-11 gap-2"
        disabled={pending}
        onClick={() => {
          setMessage("");
          startTransition(async () => {
            const result = await refreshMarketingCostsAction(companyId, assessmentId);
            setMessage(
              result.success
                ? "Cost check saved. Your budget plan is ready to review below."
                : (result.error ?? "The cost check failed."),
            );
            if (result.success) router.refresh();
          });
        }}
      >
        <RefreshCw size={16} aria-hidden="true" />{" "}
        {pending ? "Checking cost sources…" : "Refresh Cost Estimates"}
      </AppButton>
      <p role="status" className="text-sm text-muted-foreground">
        {message}
      </p>
    </div>
  );
}
