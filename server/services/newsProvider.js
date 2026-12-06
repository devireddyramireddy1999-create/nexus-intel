import Parser from "rss-parser";
import { geopoliticalWatch, riskSignals, techSignals, topStories } from "../data/mockData.js";

const RSS_TIMEOUT_MS = 12_000;
const ARTICLES_PER_FEED = 8;
const ARTICLES_PER_CATEGORY = 8;
/** Indian market news keeps its own slots so US/global market stories don't crowd it out. */
const ARTICLES_PER_REGION = 9;
/** Within a region, no single outlet takes every slot. */
const ARTICLES_PER_REGION_SOURCE = 3;

/** Optional `limit`: most stories a single feed may contribute per refresh. */
const rssFeeds = [
  {
    category: "world",
    name: "BBC World",
    url: "https://feeds.bbci.co.uk/news/world/rss.xml",
  },
  {
    category: "world",
    name: "NPR World",
    url: "https://feeds.npr.org/1004/rss.xml",
  },
  {
    category: "geopolitics",
    name: "Al Jazeera",
    url: "https://www.aljazeera.com/xml/rss/all.xml",
  },
  {
    category: "markets",
    name: "CNBC Markets",
    url: "https://www.cnbc.com/id/100003114/device/rss/rss.html",
  },
  {
    // Yahoo retired /news/rssindex (404). The per-symbol headline feed still works: S&P 500 + Nasdaq.
    category: "markets",
    name: "Yahoo Finance",
    // Mostly commentary pieces; keep it from crowding out CNBC's reporting.
    limit: 3,
    url: "https://feeds.finance.yahoo.com/rss/2.0/headline?s=%5EGSPC,%5EIXIC&region=US&lang=en-US",
  },
  {
    category: "markets",
    region: "india",
    name: "Economic Times",
    url: "https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms",
  },
  {
    category: "markets",
    region: "india",
    name: "Livemint",
    url: "https://www.livemint.com/rss/markets",
  },
  {
    category: "business",
    name: "BBC Business",
    url: "https://feeds.bbci.co.uk/news/business/rss.xml",
    limit: 4,
  },
  {
    category: "business",
    name: "CNBC Business",
    url: "https://www.cnbc.com/id/10001147/device/rss/rss.html",
    limit: 3,
  },
  {
    category: "business",
    region: "india",
    name: "Economic Times Industry",
    url: "https://economictimes.indiatimes.com/industry/rssfeeds/13352306.cms",
  },
  {
    category: "crypto",
    name: "CoinDesk",
    url: "https://www.coindesk.com/arc/outboundfeeds/rss/",
    limit: 3,
  },
  {
    category: "crypto",
    name: "Decrypt",
    url: "https://decrypt.co/feed",
    limit: 3,
  },
  {
    category: "crypto",
    name: "The Block",
    url: "https://www.theblock.co/rss.xml",
    limit: 3,
  },
  {
    category: "ai-tech",
    name: "TechCrunch AI",
    url: "https://techcrunch.com/category/artificial-intelligence/feed/",
  },
  {
    category: "ai-tech",
    name: "The Verge",
    url: "https://www.theverge.com/rss/index.xml",
  },
];

const parser = new Parser({
  // Feed fields that can carry a story image (BBC, The Verge and others).
  customFields: {
    item: [
      ["media:content", "mediaContent", { keepArray: true }],
      ["media:thumbnail", "mediaThumbnail", { keepArray: true }],
      ["content:encoded", "contentEncoded"],
    ],
  },
  headers: {
    "user-agent": "NEXUS-Intel/0.1",
  },
  maxRedirects: 5,
  requestOptions: {
    family: 4,
  },
  timeout: RSS_TIMEOUT_MS,
});

const categoryLabels = {
  world: "World",
  geopolitics: "Geopolitics",
  markets: "Markets",
  "ai-tech": "AI & Tech",
  crypto: "Crypto",
  business: "Business",
};

const categoryMap = {
  World: "world",
  Markets: "markets",
  Geopolitics: "geopolitics",
  "AI & Tech": "ai-tech",
  Crypto: "crypto",
  Business: "business",
};

const riskBySentiment = {
  bullish: "low",
  neutral: "medium",
  caution: "high",
  risk: "critical",
};

const sentimentByRisk = {
  low: "neutral",
  medium: "caution",
  high: "risk",
  critical: "risk",
};

const publishedAt = [
  "2026-05-20T06:10:00-04:00",
  "2026-05-20T06:22:00-04:00",
  "2026-05-20T06:35:00-04:00",
  "2026-05-20T06:48:00-04:00",
];

const whyItMattersByCategory = {
  world: "This changes the macro backdrop that influences rates, trade flows, policy risk, and cross-asset positioning.",
  geopolitics: "This can affect security posture, supply chains, energy routes, defense demand, and regional risk premiums.",
  markets: "This can move rate expectations, dollar liquidity, commodities, and equity risk appetite.",
  crypto: "This can influence liquidity, risk appetite, and the relative bid for digital assets.",
  business: "This can change earnings expectations, deal activity, and how investors value the companies involved.",
  "ai-tech": "This can affect AI infrastructure demand, chip supply chains, cybersecurity budgets, and platform competition.",
};

const marketImpactByCategory = {
  world: "Watch rates, the dollar, energy, and defensive assets for second-order moves.",
  geopolitics: "Energy, shipping, defense tech, semiconductors, and insurance costs are most exposed.",
  markets: "Index breadth, commodities, treasury yields, and USD-sensitive assets should react first.",
  crypto: "Crypto beta can strengthen when liquidity improves and weaken when dollar stress rises.",
  business: "The companies named, their suppliers and sector peers are the first to reprice.",
  "ai-tech": "AI infrastructure, semiconductors, cloud, networking, power, and security names are the likely transmission channels.",
};

const categoryKeywords = {
  geopolitics: ["war", "sanctions", "military", "diplomacy", "border", "security", "election", "conflict", "iran", "ukraine", "russia"],
  markets: ["inflation", "central bank", "oil", "dollar", "stocks", "stock", "shares", "economy", "treasury", "earnings", "revenue", "wall street", "yield", "yields", "walmart"],
  "ai-tech": ["artificial intelligence", "ai", "chip", "chips", "semiconductor", "cybersecurity", "openai", "nvidia"],
};

const riskKeywords = {
  critical: ["attack", "missile", "invasion", "nuclear", "terror", "emergency", "crisis"],
  high: ["war", "sanction", "military", "conflict", "border", "strike", "oil", "inflation", "cyberattack"],
  medium: ["election", "trade", "tariff", "central bank", "dollar", "security", "semiconductor", "chip"],
};

const sourceNameWords = [
  "al",
  "aljazeera",
  "bbc",
  "cnbc",
  "finance",
  "jazeera",
  "markets",
  "npr",
  "techcrunch",
  "the",
  "verge",
  "world",
  "yahoo",
];

const dedupeStopWords = new Set([
  ...sourceNameWords,
  "a",
  "about",
  "after",
  "again",
  "against",
  "all",
  "amid",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "been",
  "before",
  "being",
  "breaking",
  "brief",
  "but",
  "by",
  "day",
  "for",
  "from",
  "has",
  "have",
  "how",
  "in",
  "into",
  "is",
  "it",
  "its",
  "latest",
  "live",
  "more",
  "new",
  "news",
  "of",
  "on",
  "over",
  "report",
  "reports",
  "says",
  "the",
  "this",
  "to",
  "today",
  "update",
  "updates",
  "us",
  "was",
  "will",
  "with",
]);

const entityPatterns = [
  ["trump", /\b(donald trump|trump|president trump)\b/i],
  ["iran", /\b(iran|iranian|tehran)\b/i],
  ["strait-hormuz", /\b(strait of hormuz|hormuz)\b/i],
  ["israel", /\b(israel|israeli|jerusalem)\b/i],
  ["gaza", /\b(gaza|hamas|palestinian)\b/i],
  ["ukraine", /\b(ukraine|ukrainian|kyiv)\b/i],
  ["russia", /\b(russia|russian|moscow|putin)\b/i],
  ["china", /\b(china|chinese|beijing)\b/i],
  ["taiwan", /\b(taiwan|taiwanese)\b/i],
  ["india", /\b(india|indian|new delhi)\b/i],
  ["pakistan", /\b(pakistan|pakistani|islamabad)\b/i],
  ["walmart", /\b(walmart|wmt)\b/i],
  ["nvidia", /\b(nvidia|nvda)\b/i],
  ["openai", /\b(openai|chatgpt)\b/i],
  ["fed", /\b(federal reserve|fed|powell)\b/i],
  ["oil", /\b(oil|crude|brent|wti)\b/i],
  ["dollar", /\b(dollar|usd|greenback)\b/i],
];

const anglePatterns = [
  ["ai-tech", /\b(ai|artificial intelligence|chip|chips|semiconductor|nvidia|openai|cybersecurity|gpu)\b/i],
  ["diplomacy", /\b(talk|talks|deal|diplomacy|diplomatic|negotiation|ceasefire|agreement)\b/i],
  ["energy-shipping", /\b(oil|crude|shipping|ship|strait|hormuz|red sea|suez|tanker|energy)\b/i],
  ["military", /\b(war|attack|strike|missile|military|troops|invasion|defense|weapon)\b/i],
  ["sanctions", /\b(sanction|sanctions|tariff|embargo|restriction)\b/i],
  ["election-policy", /\b(election|vote|policy|law|court|minister|president|congress|parliament)\b/i],
  ["markets", /\b(stock|stocks|shares|earnings|revenue|profit|inflation|central bank|treasury|yield|market|economy)\b/i],
];

export async function getNews() {
  try {
    const newsItems = await addStoryImages(await fetchRssNews());

    if (!newsItems.length) {
      throw new Error("RSS feeds returned no usable articles.");
    }

    return {
      data: {
        stories: buildStories(newsItems),
        newsItems,
        geopoliticalWatch: buildGeopoliticalWatch(newsItems),
        riskSignals: buildRiskSignals(newsItems),
        techSignals: buildTechSignals(newsItems),
      },
      meta: {
        fallback: false,
        source: "rss",
      },
    };
  } catch (error) {
    return {
      data: getFallbackNewsData(),
      meta: {
        error: error instanceof Error ? error.message : "RSS news request failed.",
        fallback: true,
        source: "mock",
      },
    };
  }
}

async function fetchRssNews() {
  const results = await Promise.allSettled(rssFeeds.map(fetchFeedArticles));
  const articles = results.flatMap((result) => (result.status === "fulfilled" ? result.value : []));
  const deduped = dedupeArticles(articles);

  if (!deduped.length) {
    const errors = results
      .filter((result) => result.status === "rejected")
      .map((result) => result.reason?.message)
      .filter(Boolean);
    throw new Error(errors[0] ?? "RSS feeds returned no usable articles.");
  }

  return limitArticlesByCategory(deduped);
}

async function fetchFeedArticles(feed) {
  const parsedFeed = await parser.parseURL(feed.url);
  const items = Array.isArray(parsedFeed.items) ? parsedFeed.items : [];

  return items
    .slice(0, feed.limit ?? ARTICLES_PER_FEED)
    .map((item, index) => normalizeRssArticle({ feed, item, index }))
    .filter((item) => item.title && item.url);
}

function normalizeRssArticle({ feed, item, index }) {
  const title = cleanText(item.title) || `${categoryLabels[feed.category]} update`;
  const summary = cleanSummary(item.contentSnippet || item.summary || item.content || title);
  const source = feed.name;
  const category = inferCategory({ feedCategory: feed.category, source, summary, title, url: item.link });
  const riskLevel = getRiskLevel(`${title} ${summary}`);
  const importanceScore = getImportanceScore({ category, index, riskLevel, title });
  const published = parsePublishedDate(item.isoDate || item.pubDate);

  return {
    id: `${category}-${hashId(item.guid || item.link || title)}`,
    title,
    source,
    url: item.link || feed.url,
    category,
    publishedAt: published ?? new Date().toISOString(),
    summary: buildSummary({ category, source, summary, title }),
    importanceScore,
    riskLevel,
    whyItMatters: whyItMattersByCategory[category],
    marketImpact: marketImpactByCategory[category],
    sourceType: "rss",
    region: feed.region ?? null,
    image: getFeedImage(item),
  };
}

/* ---------- story images ---------- */

const IMAGE_CACHE_TTL_MS = 24 * 3600_000;
const IMAGE_LOOKUP_BUDGET_MS = 3_500;
const IMAGE_LOOKUPS_PER_REFRESH = 30;
const imageCache = new Map();

/** Generic logos and share placeholders are worse than no picture. */
function isPlaceholderImage(url) {
  // Judge the file name only: Livemint keeps real photos under a "/logo/" folder.
  const file = String(url).split(/[?#]/)[0].split("/").pop() ?? "";
  return /facebook-default/i.test(url) || /^(logo|default|placeholder|blank|spacer)\b|[-_](logo|default|placeholder)[-_.]|^1x1|\b1x1\b/i.test(file);
}

function getFeedImage(item) {
  const candidates = [
    ...(item.mediaContent ?? []).map((media) => media?.$?.url),
    ...(item.mediaThumbnail ?? []).map((media) => media?.$?.url),
    // Some feeds mislabel photo enclosures (Economic Times sends "video/wmv" for /photo/ URLs).
    item.enclosure?.type?.startsWith?.("image") || /\.(jpe?g|png|webp)|\/photo\//i.test(item.enclosure?.url ?? "") ? item.enclosure?.url : null,
    String(item.contentEncoded || item.content || "").match(/<img[^>]+src="([^"]+)"/i)?.[1],
  ].filter((url) => typeof url === "string" && /^https:\/\//.test(url) && !isPlaceholderImage(url));
  // BBC thumbnails come at 240px; the same image is available at 976px.
  return candidates[0]?.replace(/(ichef\.bbci\.co\.uk\/[^/]+\/standard\/)\d+\//, "$1976/") ?? null;
}

/** Reads the article's share image (og:image), the same one link previews use. Cached for a day. */
async function lookupArticleImage(url) {
  const hit = imageCache.get(url);
  if (hit && Date.now() - hit.at < IMAGE_CACHE_TTL_MS) return hit.image;
  let image = null;
  try {
    const response = await fetch(url, {
      headers: { "user-agent": "Mozilla/5.0 (compatible; NEXUS-Intel/0.1)" },
      signal: AbortSignal.timeout(6_000),
    });
    if (response.ok) {
      const html = (await response.text()).slice(0, 300_000);
      // Try the share images first, then (when those are a generic logo, as NPR often uses) the first
      // real photo in the article body.
      const candidates = [
        html.match(/<meta[^>]+property=["']og:image(?::url)?["'][^>]+content=["']([^"']+)/i)?.[1],
        html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image/i)?.[1],
        html.match(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)/i)?.[1],
        ...[...html.matchAll(/<img[^>]+src=["'](https:\/\/[^"']+\.(?:jpe?g|png|webp)(?:\?[^"']*)?)["']/gi)]
          .map((match) => match[1])
          .filter((src) => !/(icon|sprite|avatar|badge|pixel|tracking|logo|template|[-_]tile[-_]|_sq[-_.])/i.test(src))
          // Skip thumbnails sized in the URL (NPR show logos: "-s100-c85" or "?s=100").
          .filter((src) => !(Number(src.match(/[-_]s(\d{2,4})[-_]c\d+|[?&]s=(\d{2,4})\b/)?.slice(1).find(Boolean) ?? 9999) < 400))
          .slice(0, 3),
      ];
      image =
        candidates
          .map((candidate) => candidate?.replace(/&amp;/g, "&"))
          .find((candidate) => candidate && /^https:\/\//.test(candidate) && !isPlaceholderImage(candidate)) ?? null;
    }
  } catch {
    // No picture for this one; the story still shows.
  }
  imageCache.set(url, { at: Date.now(), image });
  return image;
}

/**
 * Gives stories without a feed image their article's share image. Never holds up the news: lookups
 * get a short budget, and anything slower lands in the cache for the next refresh.
 */
async function addStoryImages(items) {
  // Skip articles already checked (cached), so lower-ranked stories also get their turn.
  const missing = [...items]
    .filter((item) => !item.image && item.url && /^https:\/\//.test(item.url))
    .filter((item) => {
      const hit = imageCache.get(item.url);
      return !(hit && Date.now() - hit.at < IMAGE_CACHE_TTL_MS);
    })
    .sort((a, b) => b.importanceScore - a.importanceScore)
    .slice(0, IMAGE_LOOKUPS_PER_REFRESH);

  const lookups = missing.map((item) => lookupArticleImage(item.url).then((image) => ({ id: item.id, image })));
  const budget = new Promise((resolve) => setTimeout(resolve, IMAGE_LOOKUP_BUDGET_MS, "timeout"));
  await Promise.race([Promise.allSettled(lookups), budget]);

  return items.map((item) => {
    if (item.image) return item;
    const cached = imageCache.get(item.url);
    return cached?.image ? { ...item, image: cached.image } : { ...item, image: null };
  });
}

function getFallbackNewsData() {
  const newsItems = topStories.map(toFallbackNewsItem);

  return {
    stories: topStories.map((story, index) => ({
      ...story,
      publishedAt: publishedAt[index] ?? publishedAt[0],
      source: "NEXUS Mock Wire",
      sourceType: "fallback",
      url: `https://mock.nexus.local/news/${story.id}`,
      coveredBy: ["NEXUS Mock Wire"],
      sourceCount: 1,
    })),
    newsItems,
    geopoliticalWatch,
    riskSignals,
    techSignals,
  };
}

function toFallbackNewsItem(story, index) {
  const category = categoryMap[story.section];
  const source = "NEXUS Mock Wire";

  return {
    id: story.id,
    title: story.title,
    source,
    url: `https://mock.nexus.local/news/${story.id}`,
    category,
    publishedAt: publishedAt[index] ?? publishedAt[0],
    importanceScore: story.confidence,
    riskLevel: riskBySentiment[story.sentiment],
    summary: story.summary,
    whyItMatters: story.impact,
    marketImpact: marketImpactByCategory[category],
    sourceType: "fallback",
    coveredBy: [source],
    sourceCount: 1,
  };
}

function buildStories(newsItems) {
  return [...newsItems]
    .sort((a, b) => b.importanceScore - a.importanceScore)
    .map((item) => ({
      id: item.id,
      section: categoryLabels[item.category],
      title: item.title,
      summary: item.summary,
      impact: item.whyItMatters,
      sentiment: sentimentByRisk[item.riskLevel],
      confidence: item.importanceScore,
      publishedAt: item.publishedAt,
      source: item.source,
      sourceType: item.sourceType,
      url: item.url,
      image: item.image ?? null,
      region: item.region ?? null,
      coveredBy: item.coveredBy,
      sourceCount: item.sourceCount,
    }));
}

function buildGeopoliticalWatch(newsItems) {
  const geopoliticalItems = newsItems.filter((item) => item.category === "geopolitics").slice(0, 4);

  return geopoliticalItems.map((item) => ({
    region: inferRegion(item.title),
    title: item.title,
    signal: item.whyItMatters,
    severity: item.riskLevel === "critical" || item.riskLevel === "high" ? "High" : "Medium",
  }));
}

function buildRiskSignals(newsItems) {
  const averageRisk = Math.round(
    newsItems.reduce((total, item) => total + riskScore(item.riskLevel), 0) / Math.max(newsItems.length, 1),
  );
  const geopoliticsRisk = categoryRisk(newsItems, "geopolitics");
  const marketRisk = categoryRisk(newsItems, "markets");
  const techRisk = categoryRisk(newsItems, "ai-tech");

  return [
    {
      label: "Global Risk",
      value: averageRisk,
      posture: postureForValue(averageRisk),
      description: "Live RSS headlines are being scored for conflict, policy, inflation, and security pressure.",
    },
    {
      label: "Geopolitics",
      value: geopoliticsRisk,
      posture: postureForValue(geopoliticsRisk),
      description: "Military, sanctions, border, diplomacy, and security headlines are driving this channel.",
    },
    {
      label: "Markets",
      value: marketRisk,
      posture: postureForValue(marketRisk),
      description: "Inflation, central bank, oil, dollar, and economy coverage shape the market risk read.",
    },
    {
      label: "Technology",
      value: techRisk,
      posture: postureForValue(techRisk),
      description: "AI, chips, and cybersecurity coverage determine the technology signal surface.",
    },
  ];
}

function buildTechSignals(newsItems) {
  const techItems = newsItems.filter((item) => item.category === "ai-tech").slice(0, 3);

  return techItems.map((item) => ({
    label: inferTechLabel(item.title),
    title: item.title,
    detail: item.summary,
    velocity: item.importanceScore,
  }));
}

function inferCategory({ feedCategory, source, summary, title, url }) {
  // Dedicated crypto and business desks keep their own section; keyword guessing never produced them.
  if (feedCategory === "crypto" || feedCategory === "business") return feedCategory;
  const text = `${title} ${summary} ${source} ${url ?? ""}`.toLowerCase();

  if (hasCompanyMarketSignal(text)) return "markets";
  if (hasKeyword(text, categoryKeywords.geopolitics)) return "geopolitics";
  if (hasMarketMovementSignal(text)) return "markets";
  if (hasKeyword(text, categoryKeywords["ai-tech"])) return "ai-tech";
  if (hasKeyword(text, categoryKeywords.markets)) return "markets";

  return "world";
}

function hasCompanyMarketSignal(text) {
  return /\b(walmart|target|amazon|apple|microsoft|tesla|meta|alphabet|google|ibm|oracle|salesforce|netflix|spotify|stellantis|spacex|starlink)\b/.test(text) &&
    /\b(stock|stocks|shares|earnings|revenue|profit|sales|guidance|outlook|cash flow|market value|turnaround|ipo|investor day)\b/.test(text);
}

function hasMarketMovementSignal(text) {
  return /\b(stock|stocks|shares|earnings|revenue|profit|sales|guidance|ipo|investor day|equity stake|equity stakes)\b/.test(text) ||
    /\b(soar|soars|surge|surges|jump|jumps|pop|pops|fall|falls|drop|drops|slump|slumps)\b/.test(text) &&
      /\b(market|markets|stock|stocks|shares|wall street|nasdaq|s&p|dow)\b/.test(text);
}

function limitArticlesByCategory(newsItems) {
  const counts = new Map();
  const selected = [];

  for (const item of newsItems.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))) {
    const bucket = item.region ? `region:${item.region}` : item.category;
    const limit = item.region ? ARTICLES_PER_REGION : ARTICLES_PER_CATEGORY;
    const count = counts.get(bucket) ?? 0;
    if (count >= limit) continue;
    if (item.region) {
      const sourceKey = `${bucket}:${item.source}`;
      const sourceCount = counts.get(sourceKey) ?? 0;
      if (sourceCount >= ARTICLES_PER_REGION_SOURCE) continue;
      counts.set(sourceKey, sourceCount + 1);
    }

    selected.push(item);
    counts.set(bucket, count + 1);
  }

  return selected;
}

function dedupeArticles(articles) {
  const clusters = [];
  const clustersByUrl = new Map();

  for (const article of articles) {
    const prepared = prepareArticleForDedupe(article);
    const urlKey = normalizeUrl(article.url);
    const urlCluster = urlKey ? clustersByUrl.get(urlKey) : null;
    const cluster = urlCluster ?? clusters.find((candidate) => isSameStoryCluster(candidate, prepared));

    if (cluster) {
      addArticleToCluster(cluster, article, prepared);
    } else {
      clusters.push(createStoryCluster(article, prepared));
    }

    const targetCluster = cluster ?? clusters.at(-1);
    if (urlKey && targetCluster) {
      clustersByUrl.set(urlKey, targetCluster);
    }
  }

  return clusters.map(finalizeStoryCluster).sort((a, b) => b.importanceScore - a.importanceScore || Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
}

function createStoryCluster(article, prepared) {
  const cluster = {
    angles: new Set(),
    articles: [],
    entities: new Set(),
    normalizedTitles: new Set(),
    sources: new Set(),
    tokenSets: [],
    topics: new Set(),
    winner: article,
  };

  addArticleToCluster(cluster, article, prepared);
  return cluster;
}

function addArticleToCluster(cluster, article, prepared) {
  cluster.articles.push(article);
  cluster.normalizedTitles.add(prepared.normalizedTitle);
  cluster.tokenSets.push(prepared.tokens);
  prepared.entities.forEach((entity) => cluster.entities.add(entity));
  prepared.topics.forEach((topic) => cluster.topics.add(topic));
  prepared.angles.forEach((angle) => cluster.angles.add(angle));
  if (article.source) cluster.sources.add(article.source);

  if (isBetterClusterArticle(article, cluster.winner)) {
    cluster.winner = article;
  }
}

function finalizeStoryCluster(cluster) {
  const winner = cluster.winner;
  const coveredBy = [
    winner.source,
    ...cluster.articles
      .sort((a, b) => getClusterArticleScore(b) - getClusterArticleScore(a))
      .map((article) => article.source),
  ].filter(Boolean);
  const uniqueSources = uniqueValues(coveredBy);
  const clusterKey = buildClusterKey(cluster);

  return {
    ...winner,
    // If the leading outlet has no picture, borrow one from another outlet covering the story.
    image: winner.image ?? cluster.articles.find((article) => article.image)?.image ?? null,
    id: `${winner.category}-${hashId(clusterKey || winner.id)}`,
    clusterKey,
    coveredBy: uniqueSources,
    sourceCount: uniqueSources.length,
  };
}

function prepareArticleForDedupe(article) {
  const text = `${article.title ?? ""} ${article.summary ?? ""}`;
  const normalizedTitle = normalizeTitleForDedupe(article.title);
  const tokens = tokenizeForDedupe(`${article.title ?? ""} ${article.summary ?? ""}`);
  const entities = extractPatternMatches(text, entityPatterns);
  const angles = extractPatternMatches(text, anglePatterns);
  const topics = new Set([...tokens].filter((token) => token.length >= 5).slice(0, 16));

  entities.forEach((entity) => topics.add(entity));
  angles.forEach((angle) => topics.add(angle));

  if (!angles.size) {
    angles.add(article.category ?? "world");
  }

  return {
    angles,
    entities,
    normalizedTitle,
    tokens,
    topics,
  };
}

function isSameStoryCluster(cluster, prepared) {
  if (cluster.normalizedTitles.has(prepared.normalizedTitle)) return true;

  const titleSimilarity = Math.max(...cluster.tokenSets.map((tokens) => jaccardSimilarity(tokens, prepared.tokens)), 0);
  const entityOverlap = intersectionSize(cluster.entities, prepared.entities);
  const topicOverlap = intersectionSize(cluster.topics, prepared.topics);
  const angleOverlap = intersectionSize(cluster.angles, prepared.angles);

  if (titleSimilarity >= 0.68) return true;
  if (angleOverlap >= 1 && entityOverlap >= 2 && titleSimilarity >= 0.34) return true;
  if (angleOverlap >= 1 && entityOverlap >= 1 && topicOverlap >= 4 && titleSimilarity >= 0.42) return true;
  if (angleOverlap >= 1 && topicOverlap >= 6 && titleSimilarity >= 0.5) return true;

  return false;
}

function normalizeUrl(value) {
  if (!value) return "";

  try {
    const url = new URL(value);
    [
      "cmpid",
      "feedName",
      "feedType",
      "guccounter",
      "utm_campaign",
      "utm_content",
      "utm_medium",
      "utm_source",
      "utm_term",
    ].forEach((key) => url.searchParams.delete(key));
    url.hash = "";
    return url.toString().replace(/\/$/, "").toLowerCase();
  } catch {
    return String(value).replace(/[?#].*$/, "").replace(/\/$/, "").toLowerCase();
  }
}

function normalizeTitleForDedupe(value) {
  return [...tokenizeForDedupe(value)].join(" ");
}

function tokenizeForDedupe(value) {
  const text = cleanText(value)
    .toLowerCase()
    .replace(/&amp;/g, " and ")
    .replace(/['’]s\b/g, "")
    .replace(/[^a-z0-9]+/g, " ");
  const tokens = text
    .split(" ")
    .map((token) => normalizeToken(token))
    .filter((token) => token.length > 2 && !dedupeStopWords.has(token));

  return new Set(tokens);
}

function normalizeToken(token) {
  const aliases = {
    ai: "artificial-intelligence",
    chipmaker: "chip",
    chipmakers: "chip",
    equities: "stock",
    hormuz: "strait-hormuz",
    iranian: "iran",
    israeli: "israel",
    markets: "market",
    palestinians: "palestinian",
    sanctions: "sanction",
    shares: "stock",
    stocks: "stock",
    ukrainian: "ukraine",
  };
  const normalized = token.replace(/ies$/, "y").replace(/s$/, "");

  return aliases[token] ?? aliases[normalized] ?? normalized;
}

function extractPatternMatches(text, patterns) {
  const matches = new Set();

  patterns.forEach(([label, pattern]) => {
    if (pattern.test(text)) matches.add(label);
  });

  return matches;
}

function isBetterClusterArticle(candidate, current) {
  return getClusterArticleScore(candidate) > getClusterArticleScore(current);
}

function getClusterArticleScore(article) {
  const sourceWeight = {
    "BBC World": 6,
    "NPR World": 6,
    "CNBC Markets": 5,
    "Al Jazeera": 5,
    "Yahoo Finance": 4,
    "TechCrunch AI": 4,
    "The Verge": 4,
  }[article.source] ?? 2;
  const timestamp = Date.parse(article.publishedAt);
  const recencyWeight = Number.isNaN(timestamp) ? 0 : Math.max(0, 12 - Math.floor((Date.now() - timestamp) / 3_600_000));
  const summaryWeight = Math.min(Math.floor((article.summary?.length ?? 0) / 80), 4);

  return (article.importanceScore ?? 60) * 10 + sourceWeight + recencyWeight + summaryWeight;
}

function buildClusterKey(cluster) {
  const entities = [...cluster.entities].sort().join("-");
  const angles = [...cluster.angles].sort().join("-");
  const topics = [...cluster.topics].sort().slice(0, 8).join("-");

  return [entities, angles, topics].filter(Boolean).join("|");
}

function jaccardSimilarity(left, right) {
  const union = new Set([...left, ...right]);

  if (!union.size) return 0;

  return intersectionSize(left, right) / union.size;
}

function intersectionSize(left, right) {
  let count = 0;

  for (const value of left) {
    if (right.has(value)) count += 1;
  }

  return count;
}

function uniqueValues(values) {
  return [...new Set(values.filter(Boolean))];
}

const HTML_ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—", hellip: "…" };

/** Feeds sometimes double-encode headlines ("S&amp;P 500"); decode named and numeric entities. */
function decodeEntities(value) {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code) => {
    if (code[0] === "#") {
      const point = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(point) ? String.fromCodePoint(point) : match;
    }
    return HTML_ENTITIES[code.toLowerCase()] ?? match;
  });
}

function cleanText(value) {
  return typeof value === "string" ? decodeEntities(value).replace(/\s+/g, " ").trim() : "";
}

function cleanSummary(value) {
  const text = cleanText(stripHtml(value));
  return text.length > 260 ? `${text.slice(0, 257).trim()}...` : text;
}

function stripHtml(value) {
  return cleanText(value).replace(/<[^>]*>/g, " ");
}

function parsePublishedDate(value) {
  if (!value) return null;

  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
}

function buildSummary({ category, source, summary, title }) {
  const text = summary && summary !== title ? summary : `${source} is reporting a ${categoryLabels[category].toLowerCase()} development: ${title}`;
  return text;
}

function getRiskLevel(text) {
  const normalized = text.toLowerCase();

  if (hasKeyword(normalized, riskKeywords.critical)) return "critical";
  if (hasKeyword(normalized, riskKeywords.high)) return "high";
  if (hasKeyword(normalized, riskKeywords.medium)) return "medium";
  return "low";
}

function hasKeyword(text, keywords) {
  return keywords.some((keyword) => new RegExp(`\\b${escapeRegex(keyword)}\\b`, "i").test(text));
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getImportanceScore({ category, index, riskLevel, title }) {
  const normalized = title.toLowerCase();
  const baseByCategory = {
    world: 72,
    geopolitics: 78,
    markets: 74,
    "ai-tech": 76,
    crypto: 74,
    business: 73,
  };
  const riskBoost = {
    low: 0,
    medium: 6,
    high: 12,
    critical: 18,
  };
  const lengthBoost = Math.min(Math.floor(title.length / 35), 4);
  const impactBoost =
    (category === "geopolitics" && /\b(war|sanction|military|diplomacy|border|security|conflict|oil|iran|ukraine|russia)\b/.test(normalized) ? 7 : 0) +
    (category === "markets" && /\b(walmart|stocks|shares|earnings|inflation|central bank|treasury|oil|dollar|economy)\b/.test(normalized) ? 6 : 0) +
    (category === "ai-tech" && /\b(artificial intelligence|openai|nvidia|chip|semiconductor|cybersecurity)\b/.test(normalized) ? 5 : 0);
  const lowImpactPenalty = /\b(appoints|appointment|joins|hiring|promotion|board|chief people|executive appointment)\b/.test(normalized) ? 14 : 0;
  const score = (baseByCategory[category] ?? 72) + riskBoost[riskLevel] + lengthBoost + impactBoost - lowImpactPenalty - index;

  return Math.max(55, Math.min(96, score));
}

function hashId(value) {
  let hash = 0;
  const input = String(value);

  for (let index = 0; index < input.length; index += 1) {
    hash = (hash << 5) - hash + input.charCodeAt(index);
    hash |= 0;
  }

  return Math.abs(hash).toString(36);
}

function inferRegion(title) {
  const normalized = title.toLowerCase();

  if (/(china|taiwan|japan|korea|pacific|asia)/.test(normalized)) return "Indo-Pacific";
  if (/(ukraine|russia|europe|nato|eu\b)/.test(normalized)) return "Europe";
  if (/(iran|israel|gaza|red sea|middle east|syria|iraq)/.test(normalized)) return "Middle East";
  if (/(india|pakistan|south asia)/.test(normalized)) return "South Asia";
  if (/(africa|sudan|sahel)/.test(normalized)) return "Africa";
  if (/(america|mexico|canada|brazil)/.test(normalized)) return "Americas";
  return "Global Security";
}

function inferTechLabel(title) {
  const normalized = title.toLowerCase();

  if (/(chip|semiconductor|gpu|nvidia)/.test(normalized)) return "Chips";
  if (/(cyber|security|hack|breach)/.test(normalized)) return "Security";
  if (/(openai|artificial intelligence|ai|model)/.test(normalized)) return "AI";
  return "Tech";
}

function riskScore(level) {
  return {
    low: 48,
    medium: 62,
    high: 76,
    critical: 88,
  }[level];
}

function categoryRisk(newsItems, category) {
  const items = newsItems.filter((item) => item.category === category);

  if (!items.length) return 55;

  return Math.round(items.reduce((total, item) => total + riskScore(item.riskLevel), 0) / items.length);
}

function postureForValue(value) {
  if (value >= 80) return "critical";
  if (value >= 66) return "elevated";
  if (value >= 54) return "guarded";
  return "low";
}
