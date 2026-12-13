import { CAMPAIGN_GOAL_LABELS } from "@/features/marketing/options";
import type { MarketingV2Answers, FeatureToValueReport } from "@/features/marketing/schema";
import type { ChannelId } from "@/features/marketing/engine/topsis";

type Tier = "low" | "medium" | "high" | "unknown";

const pain: Record<string, string> = {
  saves_time: "time-consuming tasks",
  reduces_costs: "operating costs",
  improves_efficiency: "slow workflows",
  reduces_errors: "repeat errors",
  improves_security: "security concerns",
  makes_work_easier: "complicated tasks",
  better_customer_experience: "customer experience problems",
};

const formats: Record<ChannelId, { format: string; style: string; cadence: string; cta: string }> =
  {
    facebook: {
      format: "Facebook Reel",
      style: "Start on an everyday task in a familiar setting",
      cadence: "Two posts each week",
      cta: "Message us to learn more",
    },
    instagram: {
      format: "Instagram Reel",
      style: "Open with a close-up of the product in use",
      cadence: "Two Reels each week",
      cta: "See the link in our bio",
    },
    tiktok: {
      format: "TikTok walkthrough",
      style: "Film one task from the user’s point of view",
      cadence: "Two short clips each week",
      cta: "See how it works",
    },
    youtube: {
      format: "YouTube Short",
      style: "Open with a how-to question and a labelled screen recording",
      cadence: "One Short each week",
      cta: "Find out more in the description",
    },
    linkedin: {
      format: "LinkedIn educational post",
      style: "Explain one work problem in a practical post",
      cadence: "One post each week",
      cta: "Ask us about your workflow",
    },
    google_ads: {
      format: "Google Search ad",
      style: "Group keywords by what people want to do",
      cadence: "Review search terms weekly during a pilot",
      cta: "Visit the product page",
    },
    email_marketing: {
      format: "Opt-in email",
      style: "Write a short email about a familiar problem",
      cadence: "One email every two weeks",
      cta: "Learn more about the product",
    },
    website_seo: {
      format: "Product landing page",
      style: "Answer the questions people ask before they choose",
      cadence: "Publish once and review weekly",
      cta: "Explore the product",
    },
  };

function groundedClaim(text: string, fallback: string) {
  const containsUnverifiedClaim =
    /(?:\b(?:guarantee\w*|risk.free|certified|award.winning|compliant|proven|\d+\s*(?:%|percent|x\b))|\b(?:roi|roas)\b)/iu.test(
      text,
    );
  return containsUnverifiedClaim ? fallback : text;
}

function adCopy(text: string, limit: number) {
  if (text.length <= limit) return text;
  const clipped = text.slice(0, limit - 1);
  const space = clipped.lastIndexOf(" ");
  return `${space >= limit / 2 ? clipped.slice(0, space) : clipped}…`;
}

export function buildGroundedMessages(
  answers: MarketingV2Answers,
  tier: Tier,
): FeatureToValueReport {
  const product = answers.productName;
  const benefit = groundedClaim(
    answers.keyCustomerBenefit,
    "Review the product information for your workflow.",
  );
  const features = answers.mainFeatures
    .split(/[;,\n]+/)
    .map((item) => groundedClaim(item.trim(), ""))
    .filter(Boolean)
    .slice(0, 3);
  const simpleMessage = `Meet ${product}. Here is what it can help you with: ${benefit}`;
  const balancedMessage = `${product} in practice: ${benefit} See it in a typical task${features.length ? ` using ${features[0]}` : ""}.`;
  const technicalMessage = `Review the capabilities of ${product}${features.length ? `: ${features.join("; ")}` : ""}. Assess how they support this use case: ${benefit}`;
  const recommendedMessage =
    tier === "high" ? technicalMessage : tier === "medium" ? balancedMessage : simpleMessage;
  return {
    featureBenefitPairs: features.map((feature) => ({
      feature,
      benefitStatement: benefit,
      targetConcernAddressed: pain[answers.customerPainPoints[0]] ?? "the stated customer need",
    })),
    simpleMessage,
    balancedMessage,
    technicalMessage,
    recommendedMessage,
    coreValueProposition: benefit,
    shortHeadline: `Meet ${product}`,
    socialCaption: recommendedMessage,
    cta: "See how it works",
    rationale:
      tier === "unknown"
        ? "Start with plain wording while you clarify audience familiarity."
        : "The wording follows the estimated audience familiarity and uses the product information you supplied.",
    audienceFit: answers.primaryTargetCustomer,
    claimWarnings: ["Check every product claim before publishing."],
    isAiGenerated: false,
    generationModel: "Grounded channel templates v2.0",
    generationSource: "Template Fallback",
  };
}

export function buildCreativePlans(answers: MarketingV2Answers, tier: Tier, ids: ChannelId[]) {
  const messages = buildGroundedMessages(answers, tier);
  const product = answers.productName;
  const feature = messages.featureBenefitPairs[0]?.feature ?? "the product overview";
  const benefit = messages.coreValueProposition;
  const videoDemo: Partial<Record<ChannelId, string>> = {
    facebook: "Cut from the familiar task to a real side-by-side demonstration.",
    instagram: "Use two close-up shots and a short on-screen label for the key action.",
    tiktok: "Keep the personal point of view as you demonstrate one tap or action.",
    youtube: "Highlight the first action in a clean product screen recording.",
  };
  const problem = pain[answers.customerPainPoints[0]] ?? "an everyday problem";
  const low = tier === "low" || tier === "unknown";
  const hooks: Record<ChannelId, string> = {
    facebook: `Does your day get slowed down by ${problem}?`,
    instagram: `Take a quick look at ${product} in use.`,
    tiktok: `What does ${product} actually do? Watch this task.`,
    youtube: `How does ${product} fit into a real task?`,
    linkedin: `How does your team handle ${problem}?`,
    google_ads: `Looking for a solution to ${problem}?`,
    email_marketing: `A practical note about ${problem}`,
    website_seo: `Explore ${product} for ${problem}`,
  };
  const headlines: Record<ChannelId, string> = {
    facebook: `Meet ${product} in action`,
    instagram: `Inside ${product}`,
    tiktok: `One task with ${product}`,
    youtube: `${product}: a quick walkthrough`,
    linkedin: `A workflow example with ${product}`,
    google_ads: `Explore ${product}`,
    email_marketing: `A closer look at ${product}`,
    website_seo: `Get to know ${product}`,
  };
  return ids.map((channelId) => {
    const format = formats[channelId];
    const hook = hooks[channelId];
    const headline =
      channelId === "google_ads" ? adCopy(headlines[channelId], 30) : headlines[channelId];
    const caption = `${hook} ${messages.recommendedMessage} ${format.cta}.`;
    const isVideo = ["facebook", "instagram", "tiktok", "youtube"].includes(channelId);
    const steps = isVideo
      ? [
          { time: "0–3 sec", scene: format.style, screen: hook, voice: hook },
          {
            time: "3–9 sec",
            scene: videoDemo[channelId] ?? "Show the product in use.",
            screen: low ? "See how it works" : feature,
            voice: low ? `Here is one way to use ${product}.` : `Take a look at ${feature}.`,
          },
          {
            time: "9–15 sec",
            scene: "Show the product name and a real screen, photo or live demonstration.",
            screen: product,
            voice: benefit,
          },
          {
            time: "15–20 sec",
            scene: "End on a readable action card.",
            screen: format.cta,
            voice: format.cta,
          },
        ]
      : [];
    const artifact =
      channelId === "google_ads"
        ? [
            { label: "Search themes", text: `${product}; tools for ${problem}; ${feature}` },
            { label: "Ad description", text: adCopy(`Explore ${product}. ${benefit}`, 90) },
            { label: "Landing page action", text: format.cta },
          ]
        : channelId === "website_seo"
          ? [
              { label: "Hero text", text: caption },
              {
                label: "Page sections",
                text: `The problem: ${problem}. Product walkthrough: ${feature}. Next step: ${format.cta}.`,
              },
            ]
          : channelId === "email_marketing"
            ? [
                { label: "Subject", text: headline },
                { label: "Preheader", text: hook },
                { label: "Email body", text: caption },
              ]
            : channelId === "linkedin"
              ? [
                  { label: "Post copy", text: caption },
                  {
                    label: "Post outline",
                    text: `Describe ${problem}, show an example using ${feature}, and close with a question about the reader’s workflow.`,
                  },
                ]
              : [];
    return {
      channelId,
      ...format,
      hook,
      headline,
      caption,
      goal: answers.campaignGoals.map((g) => CAMPAIGN_GOAL_LABELS[g]).join(" · "),
      audience: answers.primaryTargetCustomer,
      steps,
      artifact,
      orientation: isVideo ? "Vertical 9:16 (1080 × 1920)" : "",
      hashtags: isVideo
        ? [`#${product.replace(/[^\p{L}\p{N}]/gu, "")}`].filter((tag) => tag.length > 1)
        : [],
      rationale: `The ${format.format.toLowerCase()} gives your audience a practical way to explore a product relevant to ${problem}.`,
    };
  });
}
