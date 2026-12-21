const signals = {
  low: [
    "paper ledgers",
    "paper records",
    "paper notebooks",
    "first time smartphone users",
    "basic phone calls",
    "little experience with apps",
    "general consumers",
    "everyday shoppers",
    "cash book",
    "කඩදාසි සටහන්",
    "සරල දුරකථන ඇමතුම්",
  ],
  medium: [
    "stock spreadsheets",
    "spreadsheets",
    "excel",
    "whatsapp orders",
    "online banking",
    "point of sale",
    "inventory software",
    "crm dashboards",
    "online orders",
    "digital payments",
    "accounting software",
    "එක්සෙල්",
    "අන්තර්ජාල බැංකුකරණය",
  ],
  high: [
    "software developers",
    "software engineers",
    "devops engineers",
    "rest apis",
    "api integration",
    "api integrations",
    "kubernetes",
    "sql queries",
    "cloud architecture",
    "ci cd pipelines",
    "writes code",
    "debug production",
    "මෘදුකාංග ඉංජිනේරුවන්",
  ],
} as const;

type Tier = keyof typeof signals;

function tokens(text: string) {
  return (
    text
      .normalize("NFKC")
      .toLowerCase()
      .match(/[\p{L}\p{M}\p{N}]+/gu) ?? []
  );
}

export function classifyAudienceFromText(description: string, notes = "") {
  const clauses = [description, notes].flatMap((text) =>
    text.split(/[.!?;\n]|\b(?:but|however|whereas)\b/iu).map(tokens),
  );
  const enoughText = clauses.reduce((count, words) => count + words.length, 0) >= 3;
  const evidence = !enoughText
    ? []
    : (Object.keys(signals) as Tier[]).flatMap((tier) =>
        signals[tier]
          .filter((phrase) => {
            const pattern = tokens(phrase);
            return clauses.some((words) =>
              words.some(
                (_, index) =>
                  pattern.every((word, offset) => words[index + offset] === word) &&
                  !/^(?:(?:is|are|was|were) (?:not|unfamiliar)|නොවේ|නැත)(?: |$)/u.test(
                    words.slice(index + pattern.length, index + pattern.length + 3).join(" "),
                  ) &&
                  !words
                    .slice(Math.max(0, index - 5), index)
                    .some((word) =>
                      /^(?:no|not|never|without|unfamiliar|cannot|don|doesn|didn|lack|නැත|නොවේ)$/u.test(
                        word,
                      ),
                    ),
              ),
            );
          })
          .map((phrase) => ({ tier, phrase })),
      );
  const levels = new Set(evidence.map(({ tier }) => tier));
  const tier: Tier | "unknown" = levels.size === 1 ? evidence[0].tier : "unknown";
  return {
    tier,
    evidence,
    modelId: "audience-phrase-lexicon-v2.0",
    note: "Indicative NLP signal. This method has not been empirically calibrated.",
    limitation:
      "Supports English, common Sri Lankan English expressions and selected Sinhala phrases. Other wording may need more context.",
    explanation:
      tier !== "unknown"
        ? "These audience phrases informed the suggested wording."
        : levels.size > 1
          ? "The audience description contains mixed signals. Describe the primary group’s regular tasks in more detail."
          : "Describe the audience’s regular tasks and the tools they use to help us suggest wording.",
  };
}
