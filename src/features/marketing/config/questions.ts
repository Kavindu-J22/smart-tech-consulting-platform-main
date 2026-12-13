// Four-step V2 assessment. The method amendment maps the original questionnaire numbering.
export interface WizardStep {
  step: number;
  id: string;
  title: string;
  description: string;
  questionIds: string[];
}

export const WIZARD_STEPS: WizardStep[] = [
  {
    step: 1,
    id: "product",
    title: "Product Information",
    description: "Define your product or digital service, core features, and industry (Q1–Q4)",
    questionIds: ["productName", "productDescription", "mainFeatures", "industry"],
  },
  {
    step: 2,
    id: "audience",
    title: "Target Customer",
    description: "Identify target audience demographics, roles, and geography in Sri Lanka (Q5–Q9)",
    questionIds: [
      "primaryTargetCustomer",
      "marketType",
      "ageGroup",
      "customerRole",
      "audienceLocation",
      "customAudienceNotes",
    ],
  },
  {
    step: 3,
    id: "value_channels",
    title: "Value & Channels",
    description: "Detail customer benefits, pain points, active channels, and content (Q10–Q14)",
    questionIds: [
      "keyCustomerBenefit",
      "customerPainPoints",
      "channelsCurrentlyUsed",
      "channelsWorkingBest",
      "preferredContent",
    ],
  },
  {
    step: 4,
    id: "budget_goals",
    title: "Budget & Goals",
    description:
      "Specify monthly budget in LKR, duration, flexibility, and campaign goals (Q15–Q18)",
    questionIds: [
      "monthlyBudgetLkr",
      "budgetFlexibility",
      "campaignDuration",
      "campaignGoals",
      "reservePercentage",
    ],
  },
];
