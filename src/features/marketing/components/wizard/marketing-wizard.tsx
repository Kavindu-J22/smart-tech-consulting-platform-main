"use client";

import { useRef, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, CheckCircle2, Loader2, Save } from "lucide-react";
import { AppButton } from "@/components/shared/app-button";
import { FormPanel } from "@/components/shared/form-panel";
import { StepProduct } from "./step-product";
import { StepAudience } from "./step-audience";
import { StepChannels } from "./step-channels";
import { StepBudget } from "./step-budget";
import { WIZARD_STEPS } from "@/features/marketing/config/questions";
import { MarketingV2AnswersSchema, type MarketingV2Answers } from "@/features/marketing/schema";
import { runMarketingAnalysisAction, saveMarketingDraftAction } from "@/features/marketing/actions";
import { cn } from "@/lib/utils";

type Props = {
  companyId: string;
  assessmentId: string;
  initialAnswers?: Record<string, unknown>;
};

export function MarketingWizard({ companyId, assessmentId, initialAnswers }: Props) {
  const runLock = useRef(false);
  const [currentStep, setCurrentStep] = useState(1);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [isAnalyzing, startTransition] = useTransition();

  const form = useForm<MarketingV2Answers>({
    resolver: zodResolver(MarketingV2AnswersSchema),
    defaultValues: {
      productName: (initialAnswers?.productName as string) ?? "",
      productDescription: (initialAnswers?.productDescription as string) ?? "",
      mainFeatures: (initialAnswers?.mainFeatures as string) ?? "",
      industry: (initialAnswers?.industry as MarketingV2Answers["industry"]) ?? undefined,
      primaryTargetCustomer: (initialAnswers?.primaryTargetCustomer as string) ?? "",
      marketType: (initialAnswers?.marketType as MarketingV2Answers["marketType"]) ?? undefined,
      ageGroup: (initialAnswers?.ageGroup as MarketingV2Answers["ageGroup"]) ?? undefined,
      customerRole:
        (initialAnswers?.customerRole as MarketingV2Answers["customerRole"]) ?? undefined,
      audienceLocation:
        (initialAnswers?.audienceLocation as MarketingV2Answers["audienceLocation"]) ?? undefined,
      keyCustomerBenefit: (initialAnswers?.keyCustomerBenefit as string) ?? "",
      customerPainPoints:
        (initialAnswers?.customerPainPoints as MarketingV2Answers["customerPainPoints"]) ?? [],
      channelsCurrentlyUsed:
        (initialAnswers?.channelsCurrentlyUsed as MarketingV2Answers["channelsCurrentlyUsed"]) ??
        [],
      channelsWorkingBest:
        (initialAnswers?.channelsWorkingBest as MarketingV2Answers["channelsWorkingBest"]) ?? [],
      preferredContent:
        (initialAnswers?.preferredContent as MarketingV2Answers["preferredContent"]) ?? [],
      monthlyBudgetLkr:
        (initialAnswers?.monthlyBudgetLkr as number) ?? (undefined as unknown as number),
      budgetFlexibility:
        (initialAnswers?.budgetFlexibility as MarketingV2Answers["budgetFlexibility"]) ?? undefined,
      campaignDuration:
        (initialAnswers?.campaignDuration as MarketingV2Answers["campaignDuration"]) ?? undefined,
      campaignGoals: (initialAnswers?.campaignGoals as MarketingV2Answers["campaignGoals"]) ?? [],
      reservePercentage: (initialAnswers?.reservePercentage as number) ?? 0,
      customAudienceNotes: (initialAnswers?.customAudienceNotes as string) ?? "",
    },
    mode: "onBlur",
  });

  const {
    register,
    control,
    handleSubmit,
    trigger,
    getValues,
    setValue,
    formState: { errors },
  } = form;

  const currentStepConfig = WIZARD_STEPS[currentStep - 1];

  const handleNext = async () => {
    // Validate only fields in the current step before advancing
    const stepFields = currentStepConfig.questionIds as (keyof MarketingV2Answers)[];
    const isValid = await trigger(stepFields);
    if (!isValid) {
      toast.error("Please answer the required questions in this section before continuing.");
      return;
    }

    if (currentStep < WIZARD_STEPS.length) {
      setCurrentStep((prev) => prev + 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handlePrev = () => {
    if (currentStep > 1) {
      setCurrentStep((prev) => prev - 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleSaveDraft = async () => {
    setIsSavingDraft(true);
    try {
      const currentValues = getValues();
      const draft = { ...currentValues, monthlyBudgetLkr: currentValues.monthlyBudgetLkr ?? null };
      const res = await saveMarketingDraftAction(companyId, assessmentId, draft);
      if (res?.success) {
        toast.success("Draft saved successfully.");
      } else {
        toast.error(res.error ?? "Failed to save draft.");
      }
    } catch {
      toast.error("An error occurred while saving the draft.");
    } finally {
      setIsSavingDraft(false);
    }
  };

  // Explicit user-intent submission gate: only triggered by user explicitly clicking the Run button on the final step
  const handleExplicitRun = async () => {
    if (isAnalyzing || isSavingDraft || runLock.current) return;
    if (currentStep !== WIZARD_STEPS.length) {
      toast.error("Please complete and navigate to the final step before running analysis.");
      return;
    }

    runLock.current = true;
    startTransition(async () => {
      try {
        await handleSubmit(
          async (values) => {
            const res = await runMarketingAnalysisAction(companyId, assessmentId, values);
            if (res && !res.success) toast.error(res.error);
          },
          () => {
            toast.error(
              "Please complete all required questions across all sections before running analysis.",
            );
          },
        )();
      } finally {
        runLock.current = false;
      }
    });
  };

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      {/* Wizard Step Navigation Bar */}
      <nav
        aria-label="Assessment questionnaire progress"
        className="rounded-xl border border-neutral-200 bg-card p-4 shadow-xs"
      >
        <ol className="grid grid-cols-4 gap-2 sm:gap-4">
          {WIZARD_STEPS.map((s) => {
            const isPassed = currentStep > s.step;
            const isCurrent = currentStep === s.step;
            return (
              <li key={s.step} className="flex flex-col gap-1.5">
                <button
                  type="button"
                  aria-current={isCurrent ? "step" : undefined}
                  aria-label={s.title}
                  onClick={() => s.step < currentStep && setCurrentStep(s.step)}
                  disabled={s.step > currentStep || isAnalyzing}
                  className={cn(
                    "group flex items-center gap-2 text-left transition-opacity",
                    s.step > currentStep ? "cursor-not-allowed opacity-50" : "cursor-pointer",
                  )}
                >
                  <div
                    className={cn(
                      "flex size-7 items-center justify-center rounded-full text-xs font-bold transition-colors",
                      isPassed
                        ? "bg-emerald-600 text-white"
                        : isCurrent
                          ? "bg-neutral-900 text-white ring-2 ring-neutral-900 ring-offset-2"
                          : "bg-neutral-100 text-neutral-600",
                    )}
                  >
                    {isPassed ? <CheckCircle2 className="size-4" /> : s.step}
                  </div>
                  <span className="hidden truncate text-xs font-medium text-neutral-800 md:inline">
                    {s.title}
                  </span>
                </button>
                <div
                  className={cn(
                    "h-1 w-full rounded-full transition-colors",
                    isPassed ? "bg-emerald-600" : isCurrent ? "bg-neutral-900" : "bg-neutral-150",
                  )}
                />
              </li>
            );
          })}
        </ol>
      </nav>

      <FormPanel title={currentStepConfig.title} description={currentStepConfig.description}>
        {/* Form intercepts implicit submit and Enter key on inputs to prevent premature submission */}
        <form
          aria-busy={isAnalyzing || isSavingDraft}
          onSubmit={(e) => e.preventDefault()}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.target as HTMLElement)?.tagName === "INPUT") {
              e.preventDefault();
            }
          }}
          noValidate
          className="flex flex-col gap-6"
        >
          <fieldset disabled={isAnalyzing || isSavingDraft} className="min-w-0">
            {currentStep === 1 && (
              <StepProduct register={register} control={control} errors={errors} />
            )}
            {currentStep === 2 && (
              <StepAudience
                register={register}
                control={control}
                setValue={setValue}
                errors={errors}
              />
            )}
            {currentStep === 3 && (
              <StepChannels register={register} control={control} errors={errors} />
            )}
            {currentStep === WIZARD_STEPS.length && (
              <StepBudget register={register} control={control} errors={errors} />
            )}
          </fieldset>
          {/* Action Navigation Buttons */}
          <div className="flex flex-col-reverse items-center justify-between gap-3 border-t border-neutral-200 pt-6 sm:flex-row">
            <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-start">
              <AppButton
                type="button"
                variant="secondary"
                onClick={handlePrev}
                disabled={currentStep === 1 || isAnalyzing}
                className="gap-2"
              >
                <ArrowLeft className="size-4" />
                Previous
              </AppButton>
              <AppButton
                type="button"
                variant="ghost"
                onClick={handleSaveDraft}
                disabled={isSavingDraft || isAnalyzing}
                className="gap-2 text-neutral-600 hover:text-neutral-900"
              >
                {isSavingDraft ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Save className="size-4" />
                )}
                Save Draft
              </AppButton>
            </div>

            {currentStep === WIZARD_STEPS.length && (
              <p className="max-w-sm text-sm text-muted-foreground">
                Running analysis can send your audience description and notes to OpenAI for a
                wording estimate. Describe roles, tasks and tools without personal or confidential
                details.
              </p>
            )}
            <div className="flex w-full justify-end sm:w-auto">
              {currentStep < WIZARD_STEPS.length ? (
                <AppButton
                  type="button"
                  onClick={handleNext}
                  disabled={isAnalyzing || isSavingDraft}
                  className="w-full gap-2 sm:w-auto"
                >
                  Continue to Next Step
                  <ArrowRight className="size-4" />
                </AppButton>
              ) : (
                <AppButton
                  type="button"
                  onClick={handleExplicitRun}
                  disabled={isAnalyzing}
                  className="w-full gap-2 bg-emerald-600 text-white hover:bg-emerald-700 sm:w-auto"
                >
                  {isAnalyzing ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Building your marketing plan…
                    </>
                  ) : (
                    <>
                      Run Marketing Analysis
                      <ArrowRight className="size-4" />
                    </>
                  )}
                </AppButton>
              )}
            </div>
          </div>
        </form>
      </FormPanel>
    </div>
  );
}
