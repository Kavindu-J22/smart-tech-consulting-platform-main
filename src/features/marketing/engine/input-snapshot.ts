import { createHash } from "node:crypto";
import type { MarketingV2Answers } from "@/features/marketing/schema";

export function marketingInputHash(answers: MarketingV2Answers) {
  const normalized = {
    ...answers,
    ageGroup: answers.marketType === "b2c" ? answers.ageGroup : null,
    customAudienceNotes: answers.customAudienceNotes ?? "",
  };
  return createHash("sha256")
    .update(
      JSON.stringify(
        Object.entries(normalized).sort(([left], [right]) => left.localeCompare(right)),
      ),
    )
    .digest("hex");
}
