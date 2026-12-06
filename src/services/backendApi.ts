import { macroTimeline, sectorHeat } from "@/data/mockData";
import type {
  CryptoSignal,
  IntelligenceStory,
  MarketAsset as DashboardMarketAsset,
  RiskSignal,
  TechSignal,
  TrendPoint,
  WatchItem,
} from "@/types/intel";
import { buildAccessHeaders, clearAccessToken } from "@/services/accessService";
import {
  recordBriefingSnapshot,
  recordCryptoSnapshot,
  recordMarketSnapshot,
  recordNewsSnapshot,
} from "@/services/changeIntelligenceService";
import { formatMarketAssetValue, getMarketAssetPrice } from "@/services/marketFormatting";
import type { MarketAssetQuote } from "@/services/marketService";
import { reportFeed } from "@/services/liveRefresh";
import type { NewsItem } from "@/services/newsService";

export type ApiMeta = {
  cached: boolean;
  cachedAt: string;
  cacheable?: boolean;
  expiresAt?: string;
  fallback: boolean;
  source: "api" | "coinbase" | "coingecko" | "finnhub" | "local" | "openai" | "rss" | "mock";
  stale?: boolean;
  ttlMs?: number;
  error?: string;
  warning?: string;
};

export type ApiResult<T> = {
  data: T;
  meta: ApiMeta;
};

export type MarketsApiData = {
  assets: DashboardMarketAsset[];
  quotes: MarketAssetQuote[];
  sectorHeat: typeof sectorHeat;
  macroTimeline: typeof macroTimeline;
};

export type CryptoApiData = {
  assets: DashboardMarketAsset[];
  radar: CryptoSignal[];
};

export type NewsApiData = {
  stories: IntelligenceStory[];
  newsItems: NewsItem[];
  geopoliticalWatch: WatchItem[];
  riskSignals: RiskSignal[];
  techSignals: TechSignal[];
};

type ApiEnvelope<T> = {
  data: T;
  meta: ApiMeta;
};

const fallbackMeta: ApiMeta = {
  cached: false,
  cachedAt: new Date(0).toISOString(),
  fallback: true,
  source: "mock",
};

const liveCachePrefix = "nexus-live-cache:v4:";
const retryDelays = [800, 1500, 2500];

export function getMarketsData(): Promise<ApiResult<MarketsApiData>> {
  return shared("/api/markets", async () => {
    const response = await fetchWithFallback("/api/markets", buildMarketsFallback);
    const normalized = normalizeMarketsResult(response);
    recordMarketSnapshot(normalized.data, normalized.meta);
    reportFeed("markets", normalized.meta);
    return normalized;
  });
}

export function getCryptoData(): Promise<ApiResult<CryptoApiData>> {
  return shared("/api/crypto", async () => {
    const response = await fetchWithFallback("/api/crypto", buildCryptoFallback);
    const normalized = normalizeCryptoResult(response);
    recordCryptoSnapshot(normalized.data, normalized.meta);
    reportFeed("crypto", normalized.meta);
    return normalized;
  });
}

export function getNewsData(): Promise<ApiResult<NewsApiData>> {
  return shared("/api/news", async () => {
    const response = await fetchWithFallback("/api/news", buildNewsFallback);
    recordNewsSnapshot(response.data, response.meta);
    reportFeed("news", response.meta);
    return response;
  });
}

/**
 * Many cards read the same feed. When they refresh together they share one in-flight request, and a
 * result stays reusable for a few seconds, so a refresh is one network call per feed, not one per card.
 */
const SHARED_FOR_MS = 10_000;
const sharedRequests = new Map<string, { startedAt: number; promise: Promise<unknown> }>();

function shared<T>(key: string, load: () => Promise<T>): Promise<T> {
  const existing = sharedRequests.get(key);
  if (existing && Date.now() - existing.startedAt < SHARED_FOR_MS) return existing.promise as Promise<T>;
  const promise = load();
  sharedRequests.set(key, { startedAt: Date.now(), promise });
  promise.catch(() => sharedRequests.delete(key));
  return promise;
}

export type WatchlistApiData = {
  assets: DashboardMarketAsset[];
  unknown: string[];
};

/** Live quotes for the user's own symbols. Shares the price refresh clock and freshness. */
export function getWatchlistData(symbols: string[]): Promise<ApiResult<WatchlistApiData>> {
  const query = symbols.map((symbol) => encodeURIComponent(symbol)).join(",");
  return shared(`/api/watchlist?${query}`, () =>
    requestWithRetry<ApiEnvelope<WatchlistApiData>>(`/api/watchlist?symbols=${query}`),
  );
}

export type CalendarEvent = {
  id: string;
  at: string;
  allDay?: boolean;
  title: string;
  kind: "fed" | "inflation" | "jobs" | "earnings";
  importance: "high" | "medium";
  detail: string;
  source: string;
  symbol?: string;
  timing?: string;
};

/** Upcoming economic releases, Fed decisions and earnings (watchlist + big tech). */
export function getCalendarData(symbols: string[], days = 14): Promise<ApiResult<{ events: CalendarEvent[] }>> {
  const query = symbols.map((symbol) => encodeURIComponent(symbol)).join(",");
  return shared(`/api/calendar?${query}:${days}`, () =>
    requestWithRetry<ApiEnvelope<{ events: CalendarEvent[] }>>(`/api/calendar?days=${days}&symbols=${query}`),
  );
}

export async function postBriefing<T>(payload: unknown): Promise<ApiResult<T>> {
  const response = await requestWithRetry<ApiEnvelope<T>>("/api/briefing", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  recordBriefingSnapshot(response.data, response.meta);
  return response;
}

// Saved data is shown instantly only while it is still recent (e.g. switching pages). Older saved
// numbers would flash on screen and then jump, so the page shows loading placeholders instead.
const PRICE_CACHE_MAX_AGE = 3 * 60_000;
const NEWS_CACHE_MAX_AGE = 15 * 60_000;

export function getCachedMarketsData(): ApiResult<MarketsApiData> | null {
  const cached = readLiveCache<MarketsApiData>("/api/markets", PRICE_CACHE_MAX_AGE);
  return cached ? normalizeMarketsResult(cached) : null;
}

export function getCachedCryptoData(): ApiResult<CryptoApiData> | null {
  const cached = readLiveCache<CryptoApiData>("/api/crypto", PRICE_CACHE_MAX_AGE);
  return cached ? normalizeCryptoResult(cached) : null;
}

export function getCachedNewsData(): ApiResult<NewsApiData> | null {
  return readLiveCache<NewsApiData>("/api/news", NEWS_CACHE_MAX_AGE);
}

async function fetchWithFallback<T>(path: string, fallback: () => T): Promise<ApiResult<T>> {
  try {
    const envelope = await requestWithRetry<ApiEnvelope<T>>(path, undefined, shouldRetryEnvelope);
    writeLiveCache(path, envelope);
    return envelope;
  } catch (error) {
    const saved = readLiveCache<T>(path);
    return {
      data: saved?.data ?? fallback(),
      meta: {
        ...fallbackMeta,
        cachedAt: saved?.meta.cachedAt ?? new Date().toISOString(),
        error: error instanceof Error ? error.message : "Backend route unavailable.",
      },
    };
  }
}

async function requestWithRetry<T>(
  path: string,
  init?: RequestInit,
  shouldRetryResult: (result: T) => boolean = () => false,
): Promise<T> {
  let lastError: unknown;
  let lastRetryableResult: T | null = null;

  for (let attempt = 0; attempt <= retryDelays.length; attempt += 1) {
    try {
      const result = await request<T>(path, init);

      if (shouldRetryResult(result) && attempt < retryDelays.length) {
        lastRetryableResult = result;
        await delay(retryDelays[attempt]);
        continue;
      }

      return result;
    } catch (error) {
      lastError = error;

      if (attempt < retryDelays.length) {
        await delay(retryDelays[attempt]);
      }
    }
  }

  if (lastRetryableResult) {
    return lastRetryableResult;
  }

  throw lastError instanceof Error ? lastError : new Error("Backend route unavailable.");
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  const accessHeaders = buildAccessHeaders();

  for (const [key, value] of Object.entries(accessHeaders)) {
    headers.set(key, value);
  }

  const response = await fetch(path, {
    ...init,
    headers,
  });
  if (!response.ok) {
    if (response.status === 401) {
      clearAccessToken();
    }

    throw new Error(`Backend request failed: ${response.status}`);
  }

  return response.json() as Promise<T>;
}

function shouldRetryEnvelope<T>(result: ApiEnvelope<T>) {
  return Boolean(result?.meta?.fallback || result?.meta?.source === "mock");
}

function delay(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function readLiveCache<T>(path: string, maxAgeMs?: number): ApiResult<T> | null {
  if (typeof window === "undefined") return null;

  try {
    const raw = window.localStorage.getItem(liveCachePrefix + path);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as ApiResult<T>;
    if (!parsed?.data || parsed.meta?.fallback) return null;
    if (maxAgeMs !== undefined) {
      const savedAt = Date.parse(parsed.meta?.cachedAt ?? "");
      if (!Number.isFinite(savedAt) || Date.now() - savedAt > maxAgeMs) return null;
    }

    return {
      data: parsed.data,
      meta: {
        ...parsed.meta,
        cached: true,
        stale: true,
      },
    };
  } catch {
    return null;
  }
}

function writeLiveCache<T>(path: string, result: ApiResult<T>) {
  if (
    typeof window === "undefined" ||
    result.meta.cacheable === false ||
    result.meta.fallback ||
    result.meta.source === "coinbase" ||
    result.meta.source === "mock"
  ) return;

  try {
    window.localStorage.setItem(
      liveCachePrefix + path,
      JSON.stringify({
        data: result.data,
        meta: {
          ...result.meta,
          cachedAt: new Date().toISOString(),
          stale: false,
        },
      }),
    );
  } catch {
    // localStorage can be unavailable in private or restricted browser modes.
  }
}

function normalizeMarketsResult(result: ApiResult<MarketsApiData>): ApiResult<MarketsApiData> {
  const assets = result.data.assets.map(normalizeMarketAsset);

  return {
    ...result,
    data: {
      ...result.data,
      assets,
      quotes: result.data.quotes?.length ? result.data.quotes : assets.map(toQuote),
    },
  };
}

function normalizeCryptoResult(result: ApiResult<CryptoApiData>): ApiResult<CryptoApiData> {
  return {
    ...result,
    data: {
      ...result.data,
      assets: result.data.assets.map(normalizeMarketAsset),
    },
  };
}

type ApiMarketAsset = DashboardMarketAsset & {
  chart?: TrendPoint[] | { series?: TrendPoint[] };
  chartData?: TrendPoint[];
  history?: TrendPoint[];
  points?: TrendPoint[];
  sparkline?: TrendPoint[];
};

function normalizeMarketAsset(asset: DashboardMarketAsset): DashboardMarketAsset {
  const apiAsset = asset as ApiMarketAsset;
  const chartSeries = Array.isArray(apiAsset.chart) ? apiAsset.chart : apiAsset.chart?.series;
  const series = firstValidSeries([
    apiAsset.series,
    apiAsset.history,
    apiAsset.chartData,
    chartSeries,
    apiAsset.sparkline,
    apiAsset.points,
  ]);
  const price = getMarketAssetPrice(asset);

  return {
    ...asset,
    ...(Number.isFinite(price) ? { price } : {}),
    series,
    seriesSource: series.length >= 2 ? asset.seriesSource : "latest-quote-only",
    value: formatMarketAssetValue({ ...asset, ...(Number.isFinite(price) ? { price } : {}) }),
  };
}

function firstValidSeries(seriesCandidates: Array<TrendPoint[] | undefined>) {
  for (const candidate of seriesCandidates) {
    const series = normalizeSeries(candidate);

    if (series.length >= 2) return series;
  }

  return [];
}

function normalizeSeries(series: TrendPoint[] | undefined) {
  if (!Array.isArray(series)) return [];

  return series
    .map((point) => ({
      time: String(point?.time ?? ""),
      value: Number(point?.value),
    }))
    .filter((point) => point.time && Number.isFinite(point.value));
}

// When the server can't be reached and nothing was saved, show nothing rather than sample prices.
function buildMarketsFallback(): MarketsApiData {
  return { assets: [], quotes: [], sectorHeat: [], macroTimeline: [] };
}

function buildCryptoFallback(): CryptoApiData {
  return { assets: [], radar: [] };
}


function buildNewsFallback(): NewsApiData {
  return { stories: [], newsItems: [], geopoliticalWatch: [], riskSignals: [], techSignals: [] };
}

function toQuote(asset: DashboardMarketAsset): MarketAssetQuote {
  const price = getMarketAssetPrice(asset);

  return {
    symbol: asset.symbol,
    name: asset.name,
    price: Number.isFinite(price) ? price : 0,
    changePercent: asset.change,
    changeAvailable: asset.changeAvailable,
    changeSource: asset.changeSource,
    trend: asset.change > 0.05 ? "up" : asset.change < -0.05 ? "down" : "flat",
    category: asset.category,
  };
}

