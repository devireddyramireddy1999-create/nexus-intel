import { techSignals } from "../data/mockData.js";
import { getCryptoData } from "./cryptoProvider.js";
import { buildNexusJudgment, formatNexusReadItems } from "./judgmentEngine.js";
import { getMarkets } from "./marketProvider.js";
import { getNews } from "./newsProvider.js";

const OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses";
const OPENAI_TIMEOUT_MS = 25_000;
const OPENAI_MODEL = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";
const IS_REASONING_MODEL = /^(o\d|gpt-5)/i.test(OPENAI_MODEL);
const PERSONAL_CONTEXT_EMPTY_MESSAGE = "Personal context is not set yet. Add your goals to unlock personalized reads.";
const LOW_DATA_QUALITY_MESSAGE = "Signal quality is limited; treat this brief as directional.";
const NO_MAJOR_WORLD_SHIFT_MESSAGE = "No major global regime shift detected; current risk is mostly market and headline-driven.";

const majorWorldSituationPattern =
  /\b(war|conflict|ceasefire|missile|attack|military|diplomacy|sanction|sanctions|border|security|election|elections|policy|tariff|trade|central bank|rates|inflation|energy|oil|shipping|strait|hormuz|supply chain|russia|ukraine|iran|israel|china|taiwan|federal reserve|treasury|dollar|recession|global economy|market shock|systemic risk)\b/i;
const majorAiTechWorldPattern =
  /\b(openai|nvidia|semiconductor|semiconductors|chip|chips|cybersecurity|data center|export control|export controls|ai regulation|artificial intelligence regulation|cloud infrastructure|power demand)\b/i;
const lowWorldRelevancePattern =
  /\b(startup application|application deadline|applications open|funding announcement|fundraise|seed round|series a|product launch|launches new|generic company|press release|company pr|appointment|appoints|hiring|promotion|human-interest|human interest|wearable|gadget|review|deal|coupon|world cup|football|soccer|nba|nfl|cricket)\b/i;

const briefingWhyItMattersByCategory = {
  world: "This changes the macro backdrop that influences rates, trade flows, policy risk, and cross-asset positioning.",
  geopolitics: "This can affect security posture, supply chains, energy routes, defense demand, and regional risk premiums.",
  markets: "This can move rate expectations, dollar liquidity, commodities, and equity risk appetite.",
  crypto: "This can influence liquidity, risk appetite, and the relative bid for digital assets.",
  "ai-tech": "This can affect AI infrastructure demand, chip supply chains, cybersecurity budgets, and platform competition.",
};

const briefingMarketImpactByCategory = {
  world: "Watch rates, the dollar, energy, and defensive assets for second-order moves.",
  geopolitics: "Energy, shipping, defense tech, semiconductors, and insurance costs are most exposed.",
  markets: "Index breadth, commodities, treasury yields, and USD-sensitive assets should react first.",
  crypto: "Crypto beta can strengthen when liquidity improves and weaken when dollar stress rises.",
  "ai-tech": "AI infrastructure, semiconductors, cloud, networking, power, and security names are the likely transmission channels.",
};

const sectionTitles = {
  greeting: "Greeting",
  executiveSummary: "Executive Summary",
  nexusRead: "NEXUS Read",
  worldSituation: "World Situation",
  geopoliticalRisk: "Geopolitical Risk",
  marketSnapshot: "Market Snapshot",
  cryptoWatch: "Crypto Watch",
  aiTechSignals: "AI & Tech Signals",
  personalPriorityRecommendation: "Personal Priority Recommendation",
  personalCommand: "Personal Command",
  actionListForTheDay: "Action List For The Day",
};

export async function generateBriefing({ command = "Good morning", localGreeting, mode = "standard", personalContext }) {
  const normalized = command.trim().replace(/\s+/g, " ").toLowerCase();

  const context = await gatherBriefingContext({
    command,
    normalizedCommand: normalized,
    personalContext,
    requiredGreeting: getGreetingForCommand(normalized, localGreeting),
  });
  const apiKey = process.env.OPENAI_API_KEY?.trim();

  if (!apiKey) {
    return {
      data: buildFallbackBriefing({ context, mode, reason: "OPENAI_API_KEY is not configured." }),
      meta: {
        error: "OPENAI_API_KEY is not configured.",
        fallback: true,
        source: "local",
      },
    };
  }

  try {
    const aiBriefing = await requestOpenAIBriefing({ apiKey, context, mode });
    const dataQuality = getFeedQuality(context);
    return {
      data: mapAiBriefingToUiBriefing(aiBriefing, mode, context.generatedAt, dataQuality),
      meta: {
        fallback: false,
        source: "openai",
      },
    };
  } catch (error) {
    console.error("OpenAI briefing generation failed:", error instanceof Error ? error.message : "Unknown OpenAI error.");
    return {
      data: buildFallbackBriefing({ context, mode, reason: "OpenAI generation failed." }),
      meta: {
        error: error instanceof Error ? error.message : "OpenAI generation failed.",
        fallback: true,
        source: "local",
      },
    };
  }
}

async function gatherBriefingContext({ command, normalizedCommand, personalContext, requiredGreeting }) {
  const [cryptoEnvelope, marketsEnvelope, newsEnvelope] = await Promise.all([getCryptoData(), getMarkets(), getNews()]);
  const crypto = unwrapEnvelope(cryptoEnvelope);
  const markets = unwrapEnvelope(marketsEnvelope);
  const news = unwrapEnvelope(newsEnvelope);
  const feedMeta = {
    crypto: cryptoEnvelope?.meta ?? { fallback: true, source: "mock" },
    markets: marketsEnvelope?.meta ?? { fallback: true, source: "mock" },
    news: newsEnvelope?.meta ?? { fallback: true, source: "mock" },
  };

  return {
    crypto,
    feedMeta,
    markets,
    news: {
      ...news,
      newsItems: rankStories(news.newsItems ?? []),
    },
    personalContext: normalizePersonalContext(personalContext),
    personalPriorities: [],
    userPreferences: {},
    generatedAt: new Date().toISOString(),
    normalizedCommand,
    requiredGreeting,
    userInput: command,
  };
}

async function requestOpenAIBriefing({ apiKey, context, mode }) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), OPENAI_TIMEOUT_MS);

  try {
    const response = await fetch(OPENAI_RESPONSES_URL, {
      body: JSON.stringify({
        input: [
          {
            role: "system",
            content:
              "You are NEXUS Intel, a concise personal intelligence analyst. Produce a grounded daily briefing from the supplied live data only. Do not invent prices, articles, sources, personal tasks, calendar events, deadlines, meetings, memos, calls, or user obligations. The greeting must exactly match the required greeting supplied in the prompt, such as Good morning, Ram. Never use Sir. Use exact market and crypto values supplied in the prompt. If crypto 24h change is unavailable, say it is unavailable and do not imply momentum from spot-only data. If signal quality is thin, say so plainly in user-facing language. Do not expose implementation details, connector mechanics, browser storage, endpoint mechanics, or code object names. Write direct useful intelligence with clear why-it-matters and what-to-watch-today language. Avoid buzzwords.",
          },
          {
            role: "user",
            content: JSON.stringify(buildPromptPayload(context, mode)),
          },
        ],
        // Reasoning models (o-series, gpt-5) spend part of the budget thinking, so they get more room.
        max_output_tokens: (mode === "deep" ? 1800 : mode === "quick" ? 900 : 1300) + (IS_REASONING_MODEL ? 3000 : 0),
        model: OPENAI_MODEL,
        ...(IS_REASONING_MODEL ? { reasoning: { effort: "low" } } : {}),
        text: {
          format: {
            name: "nexus_daily_briefing",
            schema: briefingJsonSchema,
            strict: true,
            type: "json_schema",
          },
        },
      }),
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      method: "POST",
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`OpenAI responded with ${response.status}`);
    }

    const payload = await response.json();
    if (payload?.status === "incomplete") {
      throw new Error(`OpenAI brief was cut short (${payload.incomplete_details?.reason ?? "incomplete"}).`);
    }
    const content = extractResponseText(payload);
    const parsed = JSON.parse(content);

    return validateAiBriefing(parsed, context);
  } finally {
    clearTimeout(timeout);
  }
}

function buildPromptPayload(context, mode) {
  const marketAssets = context.markets.assets ?? [];
  const cryptoAssets = context.crypto.assets ?? [];
  const newsItems = selectBriefingStories(context.news.newsItems ?? [], mode);
  const feedQuality = getFeedQuality(context);
  const personalPriorities = context.personalPriorities ?? [];
  const requiredCryptoWatch = buildCryptoWatchText(context);
  const requiredMarketSnapshot = buildMarketProxySnapshotText(context);
  const tacticalWatchItems = buildTacticalActionList(context, newsItems);
  const nexusJudgment = buildBriefingJudgment(context, newsItems);
  const nexusReadItems = formatNexusReadItems(nexusJudgment);
  const personalCommandItems = buildPersonalCommandItems(context, nexusJudgment);
  const personalContextConnected = hasPersonalContext(context.personalContext);
  const personalPriorityRequirement = personalPriorities.length > 0
    ? "Use supplied personal priority data only."
    : buildPersonalPriorityRecommendation(context, PERSONAL_CONTEXT_EMPTY_MESSAGE);

  return {
    instruction: "Create a NEXUS Daily Briefing in structured JSON. Prioritize high-impact stories. Exclude appointment/personnel/company fluff, startup deadlines, product launches, generic PR, random funding items, and isolated human-interest stories from world/geopolitical context unless they are clearly market-moving or globally relevant.",
    mode,
    requiredSections: Object.values(sectionTitles),
    userInputContext: {
      originalInput: context.userInput,
      normalizedInput: context.normalizedCommand,
      requiredGreeting: context.requiredGreeting,
    },
    classificationRules: {
      markets: "Company stock moves, Walmart or other retailer stock/earnings/news, inflation, central banks, oil, dollar, stocks, economy, and treasury stories belong in Market Snapshot or Executive Summary, not World Situation.",
      geopolitics: "War, sanctions, military, diplomacy, border, security, election conflict, oil conflict, Iran, Russia, Ukraine, or regional conflict belong in Geopolitical Risk.",
      aiTech: "Artificial intelligence, AI, chips, semiconductors, cybersecurity, OpenAI, and Nvidia belong in AI & Tech Signals.",
      world: "World Situation is only for wars/conflict, geopolitical tension, elections/policy, sanctions, energy/shipping/security, central banks/rates/inflation, major economic risks, and major AI/tech market-moving developments. If no strong global item exists, say there is no major global regime shift.",
    },
    dataFreshness: {
      generatedAt: context.generatedAt,
      confidenceDataQuality: feedQuality,
      marketSources: uniqueValues(marketAssets.map((asset) => asset.source)),
      cryptoSources: uniqueValues(cryptoAssets.map((asset) => asset.source)),
      newsSources: uniqueValues(newsItems.map((item) => formatSourceTypeForPrompt(item.sourceType))),
    },
    exactOutputRequirements: {
      greeting: context.requiredGreeting,
      cryptoWatchMustInclude: requiredCryptoWatch,
      marketSnapshotMustInclude: requiredMarketSnapshot,
      nexusReadMustInclude: nexusReadItems,
      personalCommandMustInclude: personalCommandItems,
      personalPriorityRecommendation: personalPriorityRequirement,
      tacticalWatchItems,
    },
    nexusJudgment,
    personalContext: {
      connected: hasPersonalContext(context.personalContext),
      ...context.personalContext,
    },
    markets: marketAssets.map((asset) => ({
      symbol: asset.symbol,
      name: asset.name,
      value: asset.value,
      change: asset.change,
      category: asset.category,
      note: asset.note,
      source: asset.source,
      proxySymbol: asset.proxySymbol,
    })),
    crypto: cryptoAssets.map((asset) => ({
      symbol: asset.symbol,
      name: asset.name,
      value: asset.value,
      change: asset.change,
      changeAvailable: asset.changeAvailable !== false,
      changeSource: asset.changeSource ?? "24h",
      note: asset.note,
      source: asset.source,
    })),
    rankedNews: newsItems.map((item, index) => ({
      rank: index + 1,
      title: item.title,
      source: item.source,
      coveredBy: item.coveredBy ?? [item.source].filter(Boolean),
      sourceCount: item.sourceCount ?? 1,
      url: item.url,
      category: item.category,
      publishedAt: item.publishedAt,
      importanceScore: item.importanceScore,
      riskLevel: item.riskLevel,
      summary: item.summary,
      whyItMatters: item.whyItMatters,
      marketImpact: item.marketImpact,
      priorityReason: getStoryPriorityReason(item),
    })),
    sourceLinks: newsItems.slice(0, 10).map((item) => ({
      title: item.title,
      source: item.source,
      coveredBy: item.coveredBy ?? [item.source].filter(Boolean),
      sourceCount: item.sourceCount ?? 1,
      url: item.url,
      category: item.category,
    })),
    personalDataPolicy: {
      connected: personalPriorities.length > 0 || personalContextConnected,
      personalContextConnected,
      defaultRecommendation: personalPriorityRequirement,
      rule: "Do not invent personal tasks, calendar events, deadlines, meetings, memos, or reminders. Use only supplied personal context. If no personal priority or context data is supplied, use the default recommendation exactly.",
    },
    personalPriorities: personalPriorities.map((priority) => ({
      title: priority.title,
      focus: priority.focus,
      nextAction: priority.nextAction,
      due: priority.due,
    })),
    outputRules: [
      "Return only JSON matching the schema.",
      `Greeting must be exactly: "${context.requiredGreeting}"`,
      "Never use the word Sir in the greeting or elsewhere.",
      `Crypto Watch must include these exact live crypto readouts and availability notes: ${requiredCryptoWatch}`,
      `Market Snapshot must explicitly state these proxy mappings and exact values: ${requiredMarketSnapshot}`,
      "Include source names inline for factual claims, for example '(CNBC Markets)' or '(BBC World)'. Do not put raw URLs into every sentence; URLs are supplied for traceability.",
      "Treat rankedNews as deduplicated story clusters. Do not repeat the same title or story cluster across multiple news sections.",
      "Do not expose internal implementation wording or infrastructure terms in any user-facing sentence.",
      "Every news-driven sentence in World Situation, Geopolitical Risk, Market Snapshot, and AI & Tech Signals must include a source name near the claim.",
      "Do not cite or summarize low-impact appointment/personnel news unless no higher-impact stories are available.",
      `World Situation must include only major world-relevant topics. Exclude startup deadlines, small product launches, generic company PR, random funding announcements, and isolated human-interest stories. If there is no strong world signal, write exactly: "${NO_MAJOR_WORLD_SHIFT_MESSAGE}"`,
      "The executive summary should explain what matters most, whether markets are confirming or ignoring headline risk, and what to watch next.",
      `NEXUS Read must be a compact decision block using this deterministic judgment: ${nexusReadItems.join(" ")}`,
      `Personal Command must be short and practical, using this deterministic personal command: ${personalCommandItems.join(" ")}`,
      "Use personal context carefully. Do not make extreme recommendations, do not imply certainty, and do not give direct financial advice.",
      "Personal Priority Recommendation must use saved personal context when personalDataPolicy.personalContextConnected is true; otherwise use the exact default text if personalDataPolicy.connected is false.",
      "Keep each section clear enough to render as a dashboard bullet.",
      "Action list must contain 3 to 5 tactical watch items for today, not generic productivity advice.",
      "If any crypto 24h change is unavailable, do not say to use 24h changes as a risk-temperature or momentum check.",
      "Mention live proxy symbols when discussing SPX, NDX, XAU, or WTI if relevant.",
      "Do not mention data quality or confidence levels; the app shows them separately.",
      "Say each thing once. The Executive Summary gives the top story and the market reaction in two or three sentences. Later sections must add new information, never restate a sentence or story already covered. If a section has nothing new, give one short sentence saying so.",
      "Quote prices only in Market Snapshot and Crypto Watch. Other sections describe direction in words (rising, falling, mixed) without repeating numbers.",
      "Write plain English that sounds natural read aloud: short sentences, no ticker-to-index mappings, no slashes, at most one source name per sentence.",
      "The headline is one short line (under 12 words) naming today's main development, not a generic market phrase.",
      "Action list items must each be a different, specific thing to watch today, written as one short sentence without prices.",
    ],
  };
}

const briefingJsonSchema = {
  additionalProperties: false,
  properties: {
    actionListForTheDay: {
      items: { type: "string" },
      type: "array",
    },
    aiTechSignals: { type: "string" },
    cryptoWatch: { type: "string" },
    executiveSummary: { type: "string" },
    geopoliticalRisk: { type: "string" },
    greeting: { type: "string" },
    headline: { type: "string" },
    marketSnapshot: { type: "string" },
    nexusRead: {
      items: { type: "string" },
      type: "array",
    },
    personalCommand: {
      items: { type: "string" },
      type: "array",
    },
    personalPriorityRecommendation: { type: "string" },
    worldSituation: { type: "string" },
  },
  required: [
    "headline",
    "greeting",
    "executiveSummary",
    "nexusRead",
    "personalCommand",
    "worldSituation",
    "geopoliticalRisk",
    "marketSnapshot",
    "cryptoWatch",
    "aiTechSignals",
    "personalPriorityRecommendation",
    "actionListForTheDay",
  ],
  type: "object",
};

function validateAiBriefing(value, context) {
  for (const key of ["headline", "executiveSummary"]) {
    if (typeof value?.[key] !== "string" || !value[key].trim()) {
      throw new Error(`OpenAI briefing response missing ${key}.`);
    }
  }

  // A section the model left empty is filled with a short honest line instead of discarding the whole brief.
  const text = (key, fallback) => (typeof value?.[key] === "string" && value[key].trim() ? value[key] : fallback);
  const greeting = context.requiredGreeting ?? getGreetingForCommand(context.normalizedCommand);
  const nexusJudgment = buildBriefingJudgment(context);

  return {
    actionListForTheDay: buildActionList(context, value.actionListForTheDay),
    aiTechSignals: sanitizeUserFacingText(text("aiTechSignals", "No major AI or chip news stands out today.")),
    cryptoWatch: sanitizeUserFacingText(stripSirHonorific(mergeRequiredReadout(buildCryptoWatchText(context), value.cryptoWatch))),
    executiveSummary: sanitizeUserFacingText(stripDataQualityLine(value.executiveSummary)),
    geopoliticalRisk: sanitizeUserFacingText(text("geopoliticalRisk", "No new geopolitical development stands out today.")),
    greeting,
    headline: sanitizeUserFacingText(value.headline),
    marketSnapshot: sanitizeUserFacingText(stripSirHonorific(mergeRequiredReadout(buildMarketProxySnapshotText(context), value.marketSnapshot))),
    nexusRead: formatNexusReadItems(nexusJudgment).map(sanitizeUserFacingText),
    personalCommand: buildPersonalCommandItems(context, nexusJudgment).map(sanitizeUserFacingText),
    personalPriorityRecommendation: context.personalPriorities?.length
      ? sanitizeUserFacingText(text("personalPriorityRecommendation", ""))
      : buildPersonalPriorityRecommendation(context, PERSONAL_CONTEXT_EMPTY_MESSAGE),
    worldSituation: buildWorldSituationText(context, text("worldSituation", "")),
  };
}

function mapAiBriefingToUiBriefing(briefing, mode, generatedAt = new Date().toISOString(), dataQuality = "Low") {
  const sections = [
    { title: sectionTitles.greeting, items: [briefing.greeting] },
    { title: sectionTitles.executiveSummary, items: [briefing.executiveSummary] },
    { title: sectionTitles.nexusRead, items: briefing.nexusRead },
    { title: sectionTitles.worldSituation, items: [briefing.worldSituation] },
    { title: sectionTitles.geopoliticalRisk, items: [briefing.geopoliticalRisk] },
    { title: sectionTitles.marketSnapshot, items: [briefing.marketSnapshot] },
    { title: sectionTitles.cryptoWatch, items: [briefing.cryptoWatch] },
    { title: sectionTitles.aiTechSignals, items: [briefing.aiTechSignals] },
    { title: sectionTitles.personalPriorityRecommendation, items: [briefing.personalPriorityRecommendation] },
    { title: sectionTitles.personalCommand, items: briefing.personalCommand },
    { title: sectionTitles.actionListForTheDay, items: briefing.actionListForTheDay },
  ];

  return {
    dataQuality: getDataQualityDisplay(dataQuality),
    mode,
    generatedAt,
    headline: sanitizeUserFacingText(briefing.headline),
    sections: removeRepeats(mode === "quick" ? sections.slice(0, 5) : sections),
  };
}

/**
 * Each sentence is said once across the whole brief: a later copy (or near-copy) is dropped, and a
 * section left with nothing new disappears. Section-level items stay whole when nothing repeats.
 */
function removeRepeats(sections) {
  const said = [];
  return sections
    .map((section) => {
      const items = (section.items ?? [])
        .filter((item) => typeof item === "string")
        .map((item) => sanitizeUserFacingText(item))
        .map((item) => {
          const fresh = uniqueSentences(splitSentences(item), said);
          said.push(...fresh);
          return fresh.join(" ");
        })
        .filter(Boolean);
      return { title: section.title, items };
    })
    .filter((section) => section.items.length);
}

function buildFallbackBriefing({ context, mode, reason }) {
  if (reason) {
    console.error("Using local briefing fallback:", reason);
  }

  const marketAssets = context.markets.assets ?? [];
  const newsItems = selectBriefingStories(context.news.newsItems ?? [], mode);
  const strongest = [...marketAssets].sort((a, b) => b.change - a.change)[0];
  const weakest = [...marketAssets].sort((a, b) => a.change - b.change)[0];
  const topStory = newsItems[0];
  const worldStory = selectStrongWorldSituationStory(newsItems);
  const geoStory = newsItems.find((item) => item.category === "geopolitics") ?? topStory;
  const marketStory = newsItems.find((item) => item.category === "markets") ?? topStory;
  const aiStory = newsItems.find((item) => item.category === "ai-tech") ?? topStory;
  const priority = context.personalPriorities[0];
  const nexusJudgment = buildBriefingJudgment(context, newsItems);
  const nexusRead = formatNexusReadItems(nexusJudgment);
  const personalCommand = buildPersonalCommandItems(context, nexusJudgment);
  const fallback = {
    actionListForTheDay: buildTacticalActionList(context, newsItems),
    aiTechSignals: aiStory && aiStory !== geoStory && aiStory !== worldStory
      ? `${aiStory.summary || aiStory.title} (${aiStory.source})`
      : techSignals.slice(0, 2).map((signal) => `${signal.label}: ${signal.detail}`).join(" "),
    cryptoWatch: buildCryptoWatchText(context),
    executiveSummary: buildFallbackExecutiveSummary({ context, newsItems, strongest, weakest, topStory }),
    geopoliticalRisk: geoStory
      ? `${geoStory.summary || geoStory.title} (${geoStory.source}) ${geoStory.whyItMatters ?? ""}`
      : "No new geopolitical development stands out today.",
    greeting: context.requiredGreeting ?? getGreetingForCommand(context.normalizedCommand),
    headline: leadHeadline(worldStory ?? topStory, context),
    marketSnapshot:
      strongest && weakest
        ? `${buildMarketProxySnapshotText(context)} ${marketStory && marketStory !== topStory ? `${shortTitle(marketStory.title)} (${marketStory.source}) is the main market story.` : ""}`
        : "Market data is available, but no complete strongest or weakest signal was identified.",
    nexusRead,
    personalCommand,
    personalPriorityRecommendation: priority
      ? `${priority.title}: ${priority.nextAction}`
      : buildPersonalPriorityRecommendation(context, PERSONAL_CONTEXT_EMPTY_MESSAGE),
    // The same story is not told twice: World Situation steps aside when it would repeat Geopolitical Risk.
    worldSituation: worldStory && worldStory !== geoStory
      ? formatWorldSituationStory(worldStory)
      : worldStory
        ? ""
        : NO_MAJOR_WORLD_SHIFT_MESSAGE,
  };

  return mapAiBriefingToUiBriefing(fallback, mode, context.generatedAt, getFeedQuality(context, true));
}

function leadHeadline(story, context) {
  if (story?.title) return shortTitle(story.title);
  const spy = (context.markets.assets ?? []).find((asset) => asset.symbol === "SPX");
  if (spy && Number.isFinite(spy.change)) return `Stocks ${spy.change >= 0 ? "higher" : "lower"} with no single story in charge`;
  return "No single story is driving markets today";
}

function unwrapEnvelope(envelope) {
  return envelope?.data ?? envelope;
}

function buildBriefingJudgment(context, newsItems = context.news.newsItems ?? []) {
  return buildNexusJudgment({
    cryptoAssets: context.crypto.assets ?? [],
    marketAssets: context.markets.assets ?? [],
    newsItems,
    riskSignals: context.news.riskSignals ?? [],
    stories: context.news.stories ?? [],
  });
}

function normalizePersonalContext(value) {
  const source = value && typeof value === "object" ? value : {};

  return {
    currentPrimaryProject: cleanPersonalField(source.currentPrimaryProject),
    currentScheduleNote: cleanPersonalField(source.currentScheduleNote),
    financialPriority: cleanPersonalField(source.financialPriority),
    fitnessHealthPriority: cleanPersonalField(source.fitnessHealthPriority),
    mainLifeGoal: cleanPersonalField(source.mainLifeGoal),
    personalWatchlist: cleanPersonalField(source.personalWatchlist),
    thingsToAvoid: cleanPersonalField(source.thingsToAvoid),
    workSchoolPriority: cleanPersonalField(source.workSchoolPriority),
  };
}

function hasPersonalContext(personalContext) {
  return Object.values(personalContext ?? {}).some((value) => typeof value === "string" && value.trim());
}

function buildPersonalCommandItems(context, judgment) {
  const personalContext = context.personalContext ?? normalizePersonalContext();

  if (!hasPersonalContext(personalContext)) {
    return [PERSONAL_CONTEXT_EMPTY_MESSAGE];
  }

  const focus = personalContext.currentPrimaryProject ||
    personalContext.workSchoolPriority ||
    personalContext.mainLifeGoal ||
    "your main priority";
  const ignore = personalContext.thingsToAvoid || judgment.whatToIgnore;

  return [
    `Focus: ${focus}`,
    `Ignore: ${ignore}`,
    `Action: ${buildPersonalAction(personalContext, judgment)}`,
    `Next step: ${buildPersonalNextStep(personalContext)}`,
  ];
}

function buildPersonalPriorityRecommendation(context, fallbackRecommendation) {
  const personalContext = context.personalContext ?? normalizePersonalContext();

  if (!hasPersonalContext(personalContext)) return fallbackRecommendation;

  const priority = personalContext.workSchoolPriority ||
    personalContext.currentPrimaryProject ||
    personalContext.mainLifeGoal ||
    "your highest-value priority";

  return `Use your saved context: ${priority}. Keep the day practical and avoid distractions that do not move the main project forward.`;
}

function buildPersonalAction(personalContext, judgment) {
  if (judgment.riskPosture === "Crisis" || judgment.riskPosture === "Defensive") {
    return `${judgment.bestAction} Keep ${personalContext.financialPriority || "financial decisions"} disciplined.`;
  }

  if (judgment.marketMood === "Mixed" || judgment.marketMood === "Unclear") {
    return `No urgent market action. Use today for ${personalContext.currentPrimaryProject || personalContext.workSchoolPriority || "focused execution"}.`;
  }

  return `${judgment.bestAction} Prioritize ${personalContext.currentPrimaryProject || personalContext.workSchoolPriority || "the main goal"}.`;
}

function buildPersonalNextStep(personalContext) {
  const project = personalContext.currentPrimaryProject ||
    personalContext.workSchoolPriority ||
    personalContext.mainLifeGoal ||
    "your main priority";

  if (personalContext.currentScheduleNote) {
    return `Protect one 45-minute block for ${project}.`;
  }

  return `Pick one measurable improvement for ${project}.`;
}

function cleanPersonalField(value) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

function isBriefingIntent(normalizedCommand) {
  return ["", "good morning", "generate morning brief", "morning brief", "refresh brief"].includes(normalizedCommand);
}

function getGreetingForCommand(normalizedCommand, localGreeting) {
  const greeting = sanitizeGreeting(localGreeting);
  if (greeting) return greeting;

  return isBriefingIntent(normalizedCommand) ? "Good morning, Ram." : "Hello, Ram.";
}

function sanitizeGreeting(value) {
  if (typeof value !== "string") return "";

  const trimmed = value.trim();
  if (!/^(Good morning|Good afternoon|Good evening), Ram\.$/.test(trimmed)) return "";

  return trimmed;
}

const CRYPTO_NAMES = { BTC: "Bitcoin", ETH: "Ether", SOL: "Solana" };
const MARKET_PROXIES = [
  { symbol: "SPX", label: "S&P 500 (SPY)" },
  { symbol: "NDX", label: "Nasdaq 100 (QQQ)" },
  { symbol: "XAU", label: "gold (GLD)" },
  { symbol: "WTI", label: "oil (USO)" },
];

function describeChange(change) {
  const value = Number(change);
  if (!Number.isFinite(value)) return "change unavailable";
  if (Math.abs(value) < 0.005) return "flat";
  return `${value > 0 ? "up" : "down"} ${Math.abs(value).toFixed(2)}%`;
}

function joinList(parts) {
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

function capitalize(text) {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

/** "Bitcoin $46,371 (up 2.10% in 24 hours), Ether $1,444 and Solana $61.74." */
function buildCryptoWatchText(context) {
  const cryptoAssets = context.crypto.assets ?? [];
  let missingChange = false;
  const parts = ["BTC", "ETH", "SOL"]
    .map((symbol) => {
      const asset = cryptoAssets.find((item) => item.symbol === symbol);
      if (!asset) return null;
      if (asset.changeAvailable === false || !Number.isFinite(Number(asset.change))) {
        missingChange = true;
        return `${CRYPTO_NAMES[symbol]} ${asset.value}`;
      }
      return `${CRYPTO_NAMES[symbol]} ${asset.value} (${describeChange(asset.change)} in 24 hours)`;
    })
    .filter(Boolean);

  if (!parts.length) return "Crypto prices are unavailable right now.";
  return `${joinList(parts)}.${missingChange ? " The 24-hour change isn't available yet." : ""}`;
}

/** "S&P 500 (SPY) $728.08, down 1.50%; Nasdaq 100 (QQQ) $654.41, down 2.64%; …" */
function buildMarketProxySnapshotText(context) {
  const marketAssets = context.markets.assets ?? [];
  const parts = MARKET_PROXIES.map(({ symbol, label }) => {
    const asset = marketAssets.find((item) => item.symbol === symbol);
    if (!asset) return null;
    if (asset.fallback || asset.source === "mock") return null;
    return `${label} ${asset.value}, ${describeChange(asset.change)}${asset.stale ? " (last live price)" : ""}`;
  }).filter(Boolean);

  return parts.length ? `${capitalize(parts.join("; "))}.` : "Market prices are unavailable right now.";
}

function buildTacticalActionList(context, newsOrActions = []) {
  const newsItems = Array.isArray(newsOrActions) && typeof newsOrActions[0] === "object"
    ? newsOrActions
    : selectBriefingStories(context.news.newsItems ?? [], "standard");
  const marketAssets = context.markets.assets ?? [];
  const spy = marketAssets.find((asset) => asset.symbol === "SPX");
  const qqq = marketAssets.find((asset) => asset.symbol === "NDX");
  const geoStory = newsItems.find((item) => item.category === "geopolitics");
  const marketStory = newsItems.find((item) => item.category === "markets");
  const aiStory = newsItems.find((item) => item.category === "ai-tech");
  const equitiesDown = (spy?.change ?? 0) + (qqq?.change ?? 0) < 0;
  const bitcoin = (context.crypto.assets ?? []).find((asset) => asset.symbol === "BTC");

  return [
    geoStory ? `Watch for follow-up on ${shortTitle(geoStory.title)} (${geoStory.source}), especially any effect on oil and shipping.` : null,
    spy && qqq
      ? equitiesDown
        ? "See whether the S&P 500 and Nasdaq keep falling or find buyers."
        : "See whether the S&P 500 and Nasdaq can hold their gains."
      : null,
    "Watch gold and oil for signs of a move into safe havens.",
    bitcoin ? "Check whether Bitcoin holds its current level or breaks lower." : null,
    aiStory
      ? `Follow ${shortTitle(aiStory.title)} (${aiStory.source}) for any effect on chip and cloud stocks.`
      : marketStory
        ? `Follow ${shortTitle(marketStory.title)} (${marketStory.source}) for its effect on markets.`
        : null,
  ].filter(Boolean).slice(0, 5);
}

/** The AI's own watch list, without prices or repeats, topped up from the standard list if short. */
function buildActionList(context, aiItems) {
  const fromAi = (Array.isArray(aiItems) ? aiItems : [])
    .filter((item) => typeof item === "string")
    .map(sanitizeUserFacingText)
    .filter((item) => item && !/\$\s?\d/.test(item));
  const items = uniqueSentences(fromAi);
  if (items.length < 3) items.push(...uniqueSentences(buildTacticalActionList(context), items));
  return uniqueSentences(items).slice(0, 5);
}

function shortTitle(title = "") {
  const clean = title.replace(/\s+/g, " ").trim();
  return clean.length > 90 ? `${clean.slice(0, 87).replace(/\s+\S*$/, "")}…` : clean;
}

/* Repetition control: sentences are compared by their words, so near-copies count as repeats. */

function sentenceKey(text) {
  return text.toLowerCase().replace(/[^a-z0-9%$.]+/g, " ").replace(/\s+/g, " ").trim();
}

function isNearDuplicate(a, b) {
  if (a === b) return true;
  const wordsA = new Set(a.split(" ").filter((word) => word.length > 2));
  const wordsB = new Set(b.split(" ").filter((word) => word.length > 2));
  if (wordsA.size < 5 || wordsB.size < 5) return false;
  let shared = 0;
  for (const word of wordsA) if (wordsB.has(word)) shared += 1;
  return shared / Math.min(wordsA.size, wordsB.size) >= 0.8;
}

/** Keeps the first copy of each item; `already` holds items said earlier that should not be repeated. */
function uniqueSentences(items, already = []) {
  const seen = already.map(sentenceKey);
  const result = [];
  for (const item of items) {
    const key = sentenceKey(item);
    if (!key || seen.some((other) => isNearDuplicate(key, other))) continue;
    seen.push(key);
    result.push(item);
  }
  return result;
}

function splitSentences(text) {
  return (typeof text === "string" ? text : "")
    .split(/(?<=[.!?])\s+(?=[A-Z("'])/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function mergeRequiredReadout(requiredReadout, generatedText) {
  const extra = splitSentences(generatedText)
    .filter((sentence) => !/\$\s?\d|\buses\s+(?:SPY|QQQ|GLD|USO)\b|24h change|24-hour change|spot price|unavailable/i.test(sentence))
    .slice(0, 2);
  return [requiredReadout, ...extra].join(" ").trim();
}

function stripSirHonorific(text) {
  return typeof text === "string" ? text.replace(/\bSir\b[,.]?\s*/gi, "").trim() : text;
}

function sanitizeUserFacingText(text) {
  if (typeof text !== "string") return text;

  return stripSirHonorific(text)
    .replace(/\b(?:because\s+)?OpenAI fallback was used\.?/gi, LOW_DATA_QUALITY_MESSAGE)
    .replace(/\bOpenAI fallback\b/gi, "signal quality")
    .replace(/\bfallback\b/gi, "backup signal")
    .replace(/\bprovider\b/gi, "source")
    .replace(/\blocalStorage\b/gi, "saved app data")
    .replace(/\bapi\b/gi, "data feed")
    .replace(/\bmarket_chart\b/gi, "market history")
    .replace(/\bsnapshot object\b/gi, "saved comparison state")
    .replace(/\s+/g, " ")
    .trim();
}

function getDataQualityDisplay(dataQuality) {
  return ["High", "Medium", "Low"].includes(dataQuality) ? dataQuality : "Low";
}

function formatSourceTypeForPrompt(sourceType) {
  if (sourceType === "rss") return "live news feed";
  if (sourceType === "fallback") return "backup news feed";
  return sourceType ?? "news feed";
}

function buildWorldSituationText(context, generatedText) {
  const strongStory = selectStrongWorldSituationStory(context.news.newsItems ?? []);
  const cleanText = sanitizeUserFacingText(generatedText);

  if (!strongStory) return NO_MAJOR_WORLD_SHIFT_MESSAGE;
  if (!isStrongWorldSituationText(cleanText)) return formatWorldSituationStory(strongStory);

  return cleanText;
}

function formatWorldSituationStory(story) {
  const summary = story.summary ? `${story.summary}` : "This is the highest-relevance global signal in the current feed.";
  const why = story.whyItMatters ? ` ${story.whyItMatters}` : "";

  return sanitizeUserFacingText(`${story.title} (${story.source}) is the main global signal. ${summary}${why}`);
}

function selectStrongWorldSituationStory(newsItems) {
  return rankStories(newsItems).find(isStrongWorldSituationStory);
}

function isStrongWorldSituationStory(item) {
  const text = `${item.title ?? ""} ${item.summary ?? ""} ${item.whyItMatters ?? ""} ${item.marketImpact ?? ""}`.toLowerCase();

  if (isLowImpactStory(item)) return false;
  if (lowWorldRelevancePattern.test(text) && !majorWorldSituationPattern.test(text) && !majorAiTechWorldPattern.test(text)) return false;

  return majorWorldSituationPattern.test(text) || majorAiTechWorldPattern.test(text);
}

function isStrongWorldSituationText(text) {
  if (typeof text !== "string" || !text.trim()) return false;
  if (text.includes(NO_MAJOR_WORLD_SHIFT_MESSAGE)) return true;
  if (lowWorldRelevancePattern.test(text) && !majorWorldSituationPattern.test(text) && !majorAiTechWorldPattern.test(text)) return false;

  return majorWorldSituationPattern.test(text) || majorAiTechWorldPattern.test(text);
}

function buildFallbackExecutiveSummary({ context, newsItems, strongest, weakest, topStory }) {
  const leadStory = selectStrongWorldSituationStory(newsItems) ?? topStory;
  const lead = leadStory
    ? `The main story: ${shortTitle(leadStory.title)} (${leadStory.source}).`
    : "No single dominant global headline is strong enough to define the session.";
  const marketRead = buildMarketConfirmationSentence(context);
  const watch = buildWatchNextSentence(context, newsItems);

  return sanitizeUserFacingText(`${lead} ${marketRead} ${watch}`);
}

function buildMarketConfirmationSentence(context) {
  const marketAssets = context.markets.assets ?? [];
  const spy = marketAssets.find((asset) => asset.symbol === "SPX");
  const qqq = marketAssets.find((asset) => asset.symbol === "NDX");
  const gld = marketAssets.find((asset) => asset.symbol === "XAU");
  const uso = marketAssets.find((asset) => asset.symbol === "WTI");
  const equityAverage = averageChange([spy, qqq]);
  const hedgeAverage = averageChange([gld, uso]);

  if (equityAverage > 0.15 && hedgeAverage <= 0.15) {
    return "Markets are absorbing headline risk for now; oil and gold are not confirming a broad risk-off move.";
  }
  if (equityAverage < -0.15 && hedgeAverage > 0.15) {
    return "Markets are showing stress confirmation through weaker equities and firmer macro hedges.";
  }
  if (Math.abs(equityAverage - hedgeAverage) <= 0.3) {
    return "Market confirmation is mixed, so treat the news signal as directional rather than decisive.";
  }

  const strongestText = strongestAssetText([spy, qqq, gld, uso], "strongest");
  const weakestText = strongestAssetText([spy, qqq, gld, uso], "weakest");
  return `${strongestText} ${weakestText} Cross-asset confirmation is uneven.`;
}

function buildWatchNextSentence(context, newsItems) {
  const watchItems = [];
  const hasGeopolitics = newsItems.some((item) => classifyBriefingStory(item) === "geopolitics");
  const hasAiTech = newsItems.some((item) => classifyBriefingStory(item) === "ai-tech" && !isLowImpactStory(item));

  if (hasGeopolitics) watchItems.push("oil", "gold", "policy or military follow-through");
  watchItems.push("SPY/QQQ risk appetite", "BTC/ETH confirmation");
  if (hasAiTech) watchItems.push("AI/chip read-through");

  return `Watch ${uniqueValues(watchItems).slice(0, 5).join(", ")} next.`;
}

function averageChange(assets) {
  const values = assets
    .map((asset) => asset?.change)
    .filter((value) => typeof value === "number" && Number.isFinite(value));

  if (!values.length) return 0;

  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function strongestAssetText(assets, direction) {
  const sorted = assets
    .filter((asset) => asset && typeof asset.change === "number" && Number.isFinite(asset.change))
    .sort((a, b) => direction === "strongest" ? b.change - a.change : a.change - b.change);
  const asset = sorted[0];

  if (!asset) return direction === "strongest" ? "No clear strongest market signal." : "No clear weakest market signal.";

  return `${asset.name} is the ${direction} market read at ${formatSigned(asset.change)}.`;
}

function selectBriefingStories(newsItems, mode) {
  const ranked = rankStories(newsItems);
  const highQuality = ranked.filter((item) => !isLowImpactStory(item));
  const targetCount = mode === "quick" ? 8 : mode === "deep" ? 24 : 18;
  const minimumUsefulCount = Math.min(6, targetCount);
  const pool = highQuality.length >= minimumUsefulCount ? highQuality : ranked;
  const selected = pool.slice(0, targetCount);
  const requiredCategories = ["geopolitics", "markets", "ai-tech", "world"];

  for (const category of requiredCategories) {
    const alreadySelected = selected.some((story) => story.category === category);
    if (alreadySelected) continue;

    const candidate = pool.find((story) => story.category === category && !selected.some((selectedStory) => selectedStory.id === story.id));
    if (!candidate) continue;

    if (selected.length < targetCount) {
      selected.push(candidate);
      continue;
    }

    const replaceIndex = findReplaceableStoryIndex(selected, requiredCategories);
    selected[replaceIndex] = candidate;
  }

  return selected.sort((a, b) => getBriefingStoryScore(b) - getBriefingStoryScore(a)).slice(0, targetCount);
}

function findReplaceableStoryIndex(stories, requiredCategories) {
  const index = stories.findLastIndex((story) => !requiredCategories.includes(story.category));

  return index === -1 ? stories.length - 1 : index;
}

function rankStories(newsItems) {
  return [...newsItems]
    .map((item) => {
      const category = classifyBriefingStory(item);

      return {
        ...item,
        category,
        importanceScore: Math.max(item.importanceScore ?? 60, getBriefingStoryScore(item)),
        marketImpact: briefingMarketImpactByCategory[category] ?? item.marketImpact,
        priorityScore: getBriefingStoryScore(item),
        whyItMatters: briefingWhyItMattersByCategory[category] ?? item.whyItMatters,
      };
    })
    .sort((a, b) => b.priorityScore - a.priorityScore || b.importanceScore - a.importanceScore)
    .map(({ priorityScore, ...item }) => item);
}

function classifyBriefingStory(item) {
  const text = `${item.title ?? ""} ${item.summary ?? ""}`.toLowerCase();

  if (/\b(walmart|target|amazon|apple|microsoft|tesla|meta|alphabet|google|ibm|oracle|salesforce|netflix)\b/.test(text) &&
      /\b(stock|stocks|shares|earnings|revenue|profit|sales|guidance|cash flow|market value|turnaround|rises|falls|jumps|drops)\b/.test(text)) {
    return "markets";
  }
  if (/\b(war|sanction|sanctions|military|diplomacy|border|security|conflict|missile|defense|oil conflict|iran|ukraine|russia|israel|election|elections)\b/.test(text)) {
    return "geopolitics";
  }
  if (/\b(artificial intelligence|openai|nvidia|semiconductor|semiconductors|chip|chips|cybersecurity|gpu)\b/.test(text)) {
    return "ai-tech";
  }
  if (/\b(inflation|central bank|oil|dollar|stocks|stock|shares|economy|treasury|earnings|revenue|wall street|yield|yields)\b/.test(text)) {
    return "markets";
  }
  if (/\b(policy|election|elections|trade|global|conflict)\b/.test(text)) {
    return "world";
  }

  return item.category ?? "world";
}

function getBriefingStoryScore(item) {
  const category = classifyBriefingStory(item);
  const text = `${item.title ?? ""} ${item.summary ?? ""}`.toLowerCase();
  const categoryWeight = {
    geopolitics: 40,
    markets: 34,
    "ai-tech": 28,
    world: 22,
    crypto: 18,
  }[category] ?? 18;
  const riskWeight = {
    critical: 20,
    high: 15,
    medium: 8,
    low: 2,
  }[item.riskLevel] ?? 2;
  const importance = Math.round((item.importanceScore ?? 60) / 4);
  const impactBoost =
    (/\b(war|sanction|military|security|conflict|oil|iran|ukraine|russia)\b/.test(text) ? 12 : 0) +
    (/\b(walmart|stocks|shares|earnings|inflation|central bank|treasury|dollar|economy)\b/.test(text) ? 10 : 0) +
    (/\b(artificial intelligence|openai|nvidia|chip|semiconductor|cybersecurity)\b/.test(text) ? 8 : 0);
  const lowImpactPenalty = isLowImpactStory(item) ? 30 : 0;

  return categoryWeight + riskWeight + importance + impactBoost - lowImpactPenalty;
}

function isLowImpactStory(item) {
  const text = `${item.title ?? ""} ${item.summary ?? ""} ${item.source ?? ""}`.toLowerCase();

  return /\b(appoints|appointment|joins|hiring|promotion|board|chief people|executive appointment)\b/.test(text) ||
    /\b(world cup|football|soccer|nba|nfl|cricket|tennis|match|squad|coach|player|goalkeeper)\b/.test(text) ||
    /\b(ask me anything|review robot vacuum|robot vacuums|product review|best switch|protective case|cases|tested several|review)\b/.test(text) ||
    /\b(smart glasses|gaming|movies|usb-c|refurbished|snag|deal|deals|coupon)\b/.test(text) ||
    /\b(how to get|what is an? |what is the |personal loan|unsecured loan|apr on a personal loan|earnings transcript)\b/.test(text);
}

function getStoryPriorityReason(item) {
  const category = classifyBriefingStory(item);
  if (category === "geopolitics") return "Security/geopolitical impact ranked ahead of lower-impact headlines.";
  if (category === "markets") return "Market/economy impact ranked ahead of broad or low-impact headlines.";
  if (category === "ai-tech") return "AI/technology impact ranked after geopolitics and markets.";
  return "Broad world relevance.";
}

function getFeedQuality(context, openAiFallback = false) {
  if (openAiFallback) return "Low";

  const metas = [context.feedMeta?.crypto, context.feedMeta?.markets, context.feedMeta?.news].filter(Boolean);
  const fallbackCount = metas.filter((meta) => meta.fallback).length;

  if (fallbackCount === 0) return "High";
  if (fallbackCount === 1) return "Medium";
  return "Low";
}

/** The app shows data quality as its own label, so any confidence sentence is taken out of the prose. */
function stripDataQualityLine(text) {
  return (typeof text === "string" ? text : "")
    .replace(/\s*Confidence\s*\/\s*Data Quality:\s*[^.]*\.?/gi, "")
    .split(LOW_DATA_QUALITY_MESSAGE)
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

function extractResponseText(payload) {
  if (typeof payload?.output_text === "string") {
    return payload.output_text;
  }

  for (const output of payload?.output ?? []) {
    for (const content of output.content ?? []) {
      if (typeof content.text === "string") {
        return content.text;
      }
    }
  }

  throw new Error("OpenAI response did not include output text.");
}

function uniqueValues(values) {
  return [...new Set(values.filter(Boolean))];
}

function formatSigned(value) {
  const sign = value > 0 ? "+" : "";
  return `${sign}${Number(value).toFixed(2)}%`;
}
