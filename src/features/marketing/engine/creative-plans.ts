import {
  AUDIENCE_LOCATION_LABELS,
  CAMPAIGN_GOAL_LABELS,
  CONTENT_TYPE_LABELS,
  CUSTOMER_PAIN_POINT_LABELS,
  MARKET_TYPE_LABELS,
} from "@/features/marketing/options";
import type { CreativeSelection } from "@/features/marketing/simple-report-schema";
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

const formats: Record<ChannelId, { format: string; style: string; cadence: string }> = {
  facebook: {
    format: "Facebook Reel",
    style: "Start on an everyday task in a familiar setting",
    cadence: "Two posts each week",
  },
  instagram: {
    format: "Instagram Reel",
    style: "Open with a close-up of the product in use",
    cadence: "Two Reels each week",
  },
  tiktok: {
    format: "TikTok walkthrough",
    style: "Film one task from the user’s point of view",
    cadence: "Two short clips each week",
  },
  youtube: {
    format: "YouTube Short",
    style: "Open with a how-to question and a labelled screen recording",
    cadence: "One Short each week",
  },
  linkedin: {
    format: "LinkedIn educational post",
    style: "Explain one work problem in a practical post",
    cadence: "One post each week",
  },
  google_ads: {
    format: "Google Search ad",
    style: "Group keywords by what people want to do",
    cadence: "Review search terms weekly during a pilot",
  },
  email_marketing: {
    format: "Opt-in email",
    style: "Write a short email about a familiar problem",
    cadence: "One email every two weeks",
  },
  website_seo: {
    format: "Product landing page",
    style: "Answer the questions people ask before they choose",
    cadence: "Publish once and review weekly",
  },
};

const actions: Record<MarketingV2Answers["campaignGoals"][number], string> = {
  website_visitors: "Visit the product page",
  leads: "Ask for a product walkthrough",
  sales: "See purchase options",
  social_engagement: "Tell us how you handle this task",
  brand_awareness: "Remember the name",
};

const contentDirections: Record<MarketingV2Answers["preferredContent"][number], string> = {
  product_demos: "Walk through one real action from start to finish.",
  short_videos: "Make one quick before-and-after cut showing the task and the product action.",
  educational_videos: "Teach one step of the task with a short explanation.",
  images_graphics: "Use clear labels and a single product image supplied by your team.",
  articles_blogs: "Explain the task in a short, skimmable written walkthrough.",
  case_studies: "Use a real case study only after receiving permission and checking the details.",
  customer_testimonials:
    "Add an attributed customer quote only if you have permission and can verify it.",
};

const videoCaption: Partial<Record<MarketingV2Answers["preferredContent"][number], string>> = {
  product_demos: "Follow a product walkthrough.",
  short_videos: "Watch a quick look at one task.",
  educational_videos: "Learn one step of the task.",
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
  const suppliedFeature = messages.featureBenefitPairs[0]?.feature;
  const feature = suppliedFeature ?? "the product overview";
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
    instagram: `Start with the task. How do you handle ${problem}?`,
    tiktok: `Dealing with ${problem}? Watch this task.`,
    youtube: `What can you do about ${problem}?`,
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
    const goal = answers.campaignGoals[0];
    const goalLabel = CAMPAIGN_GOAL_LABELS[goal];
    const cta = goal === "brand_awareness" ? `Get to know ${product}` : actions[goal];
    const isVideo = !!videoDemo[channelId];
    const preferred = answers.preferredContent.find((item) =>
      isVideo
        ? ["product_demos", "short_videos", "educational_videos"].includes(item)
        : channelId !== "google_ads" && !["short_videos", "educational_videos"].includes(item),
    );
    const preview = isVideo && preferred ? videoCaption[preferred] : undefined;
    const caption = [hook, preview, messages.recommendedMessage, `${cta}.`]
      .filter(Boolean)
      .join(" ");
    const direction = preferred ? contentDirections[preferred] : format.style;
    const painId = answers.customerPainPoints[0];
    const audience = answers.primaryTargetCustomer;
    const locationLabel = AUDIENCE_LOCATION_LABELS[answers.audienceLocation];
    const location =
      answers.audienceLocation !== "all_island" &&
      ["facebook", "google_ads", "website_seo"].includes(channelId)
        ? `Use examples relevant to ${locationLabel}.`
        : "";
    const marketLabel = MARKET_TYPE_LABELS[answers.marketType];
    const market = channelId === "linkedin" ? `Write for this market segment: ${marketLabel}.` : "";
    const channelHistory = answers.channelsWorkingBest.includes(channelId)
      ? {
          assessmentField: "channelsWorkingBest" as const,
          label: "Best-performing channel",
          text: "Build on the format that worked on this channel, using your own results as a reference.",
        }
      : answers.channelsCurrentlyUsed.includes(channelId)
        ? {
            assessmentField: "channelsCurrentlyUsed" as const,
            label: "Channel already used",
            text: "Use your existing publishing workflow on this channel.",
          }
        : undefined;
    const production = [
      direction,
      `Audience brief: ${audience}`,
      location,
      market,
      channelHistory?.text,
    ]
      .filter(Boolean)
      .join(" ");
    const longVoice = feature.length > 45 || benefit.length > 45 || product.length > 35;
    const productEnd = longVoice ? 21 : 15;
    const solutionEnd = longVoice ? 11 : 9;
    const totalSeconds = productEnd + 5;
    const video = [
      {
        startSecond: 0,
        endSecond: 3,
        stage: "problem" as const,
        title: "Customer pain point",
        scene: `${format.style}. Show a task involving ${problem}.`,
        screen: hook,
        voice: `Dealing with ${problem}?`,
      },
      {
        startSecond: 3,
        endSecond: solutionEnd,
        stage: "solution" as const,
        title: "Main feature",
        scene: `${videoDemo[channelId]} Show ${feature}. ${production}`,
        screen: low ? "See one task in action" : adCopy(feature, 75),
        voice: low
          ? `Here is one way to use ${adCopy(product, 42)}.`
          : `Look at ${adCopy(feature, 70)}.`,
      },
      {
        startSecond: solutionEnd,
        endSecond: productEnd,
        stage: "product" as const,
        title: "Product and key benefit",
        scene: `Show ${product} with a real product screen, photo or live demonstration if available. Focus on this benefit: ${benefit}`,
        screen: `${product} · ${adCopy(benefit, 85)}`,
        voice: adCopy(benefit, longVoice ? 125 : 80),
      },
      {
        startSecond: productEnd,
        endSecond: totalSeconds,
        stage: "CTA" as const,
        title: "Campaign goal",
        scene: `End on a readable action card. Selected goal: ${goalLabel}.`,
        screen: cta,
        voice: adCopy(cta, 85),
      },
    ];
    const steps = isVideo
      ? video.map((step) => ({ ...step, time: `${step.startSecond}–${step.endSecond} sec` }))
      : [];
    const artifact =
      channelId === "google_ads"
        ? [
            { label: "Search themes", text: `${product}; tools for ${problem}; ${feature}` },
            { label: "Ad description", text: adCopy(`Explore ${product}. ${benefit}`, 90) },
            { label: "Landing page action", text: cta },
          ]
        : channelId === "website_seo"
          ? [
              { label: "Hero text", text: caption },
              {
                label: "Page sections",
                text: `The problem: ${problem}. Product walkthrough: ${feature}. Next step: ${cta}.`,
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
                    text: `Describe ${problem}, show an example using ${feature}, and close with “${cta}”.`,
                  },
                ]
              : [];
    const traceability: CreativeSelection[] = [
      {
        assessmentField: "customerPainPoints",
        fieldValue: painId,
        label: CUSTOMER_PAIN_POINT_LABELS[painId],
        usedIn: isVideo ? ["problem", "caption"] : ["hook", "caption"],
        snippet: problem,
      },
      {
        assessmentField: "primaryTargetCustomer",
        fieldValue: audience,
        label: "Primary audience",
        usedIn: ["solution"],
        snippet: audience,
      },
      {
        assessmentField: "campaignGoals",
        fieldValue: goal,
        label: goalLabel,
        usedIn: ["CTA"],
        snippet: goalLabel,
      },
      {
        assessmentField: "productName",
        fieldValue: product,
        label: "Product",
        usedIn: ["product"],
        snippet: product,
      },
    ];
    if (suppliedFeature)
      traceability.push({
        assessmentField: "mainFeatures",
        fieldValue: suppliedFeature,
        label: "Main feature",
        usedIn: ["solution"],
        snippet: suppliedFeature,
      });
    if (benefit === answers.keyCustomerBenefit)
      traceability.push({
        assessmentField: "keyCustomerBenefit",
        fieldValue: benefit,
        label: "Key customer benefit",
        usedIn: ["product", "caption"],
        snippet: benefit,
      });
    if (preferred)
      traceability.push({
        assessmentField: "preferredContent",
        fieldValue: preferred,
        label: CONTENT_TYPE_LABELS[preferred],
        usedIn: ["solution"],
        snippet: direction,
      });
    if (location)
      traceability.push({
        assessmentField: "audienceLocation",
        fieldValue: answers.audienceLocation,
        label: locationLabel,
        usedIn: ["solution"],
        snippet: location,
      });
    if (market)
      traceability.push({
        assessmentField: "marketType",
        fieldValue: answers.marketType,
        label: marketLabel,
        usedIn: ["solution"],
        snippet: market,
      });
    if (channelHistory)
      traceability.push({
        assessmentField: channelHistory.assessmentField,
        fieldValue: channelId,
        label: channelHistory.label,
        usedIn: ["solution"],
        snippet: channelHistory.text,
      });

    return {
      channelId,
      ...format,
      cta,
      hook,
      headline,
      caption,
      goal: answers.campaignGoals.map((g) => CAMPAIGN_GOAL_LABELS[g]).join(" · "),
      audience,
      steps,
      traceability,
      totalSeconds: isVideo ? totalSeconds : undefined,
      artifact: isVideo
        ? artifact
        : [
            ...artifact,
            {
              label: "Production brief",
              text: `Show ${feature}. ${production}`,
              stage: "solution" as const,
            },
            {
              label: "Product and benefit",
              text: `${product} · ${benefit}`,
              stage: "product" as const,
            },
            { label: "Goal and next step", text: `${goalLabel} · ${cta}`, stage: "CTA" as const },
          ],
      orientation: isVideo ? "Vertical 9:16 (1080 × 1920)" : "",
      hashtags: isVideo
        ? [`#${product.replace(/[^\p{L}\p{N}]/gu, "")}`].filter((tag) => tag.length > 1)
        : [],
      rationale: `The ${format.format.toLowerCase()} gives your audience a practical way to explore a product relevant to ${problem}.`,
    };
  });
}
