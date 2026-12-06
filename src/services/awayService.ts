import { getCachedCryptoData, getCachedMarketsData, getCachedNewsData } from "@/services/backendApi";
import { getSmartAlertHistory } from "@/services/alertEngineService";
import type { MarketAsset, SmartAlert } from "@/types/intel";

/**
 * "While you were away": remembers prices when the user leaves the app and, on their return,
 * lists what moved, which alerts fired and which headlines arrived in between.
 */

const LAST_VISIT_KEY = "nexus-last-visit:v1";
const WATCHLIST_PRICES_KEY = "nexus-watchlist-prices:v1";

/** Shorter absences are just a glance away; nothing to catch up on. */
export const AWAY_THRESHOLD_MS = 30 * 60_000;

type PricePoint = { price: number; name: string };
type LastVisit = { at: number; prices: Record<string, PricePoint> };

export type AwayMove = { symbol: string; name: string; from: number; to: number; changePct: number };
export type AwayStory = { id: string; title: string; source?: string; publishedAt?: string };
export type AwaySummary = {
  since: number;
  moves: AwayMove[];
  alerts: SmartAlert[];
  stories: AwayStory[];
};

function read<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage blocked: the catch-up card simply won't appear.
  }
}

/** Watchlist quotes are not cached by the API layer, so the panel saves its latest prices here. */
export function rememberWatchlistPrices(assets: MarketAsset[]) {
  const current = read<Record<string, PricePoint>>(WATCHLIST_PRICES_KEY) ?? {};
  assets.forEach((asset) => {
    if (typeof asset.price === "number" && asset.price > 0) current[asset.symbol] = { price: asset.price, name: asset.name };
  });
  write(WATCHLIST_PRICES_KEY, current);
}

function priceOf(asset: MarketAsset) {
  if (typeof asset.price === "number" && Number.isFinite(asset.price)) return asset.price;
  const parsed = Number(String(asset.value).replace(/[^0-9.-]/g, ""));
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

/** Every live price currently known on this device, keyed by symbol. */
function currentPrices(): Record<string, PricePoint> {
  const prices: Record<string, PricePoint> = {};
  const live = [...(getCachedMarketsData()?.data.assets ?? []), ...(getCachedCryptoData()?.data.assets ?? [])];
  live
    .filter((asset) => asset.fallback !== true && asset.source !== "mock")
    .forEach((asset) => {
      const price = priceOf(asset);
      if (Number.isFinite(price) && price > 0) prices[asset.symbol] = { price, name: asset.name };
    });
  Object.assign(prices, read<Record<string, PricePoint>>(WATCHLIST_PRICES_KEY) ?? {});
  return prices;
}

/** Called when the user leaves the app (or dismisses the card): this becomes the next baseline. */
export function markVisit() {
  const prices = currentPrices();
  if (!Object.keys(prices).length) return;
  write(LAST_VISIT_KEY, { at: Date.now(), prices } satisfies LastVisit);
}

/** How far a price has to move before it is worth mentioning. */
function thresholdFor(symbol: string) {
  if (["BTC", "ETH", "SOL"].includes(symbol)) return 2;
  if (symbol === "USDINR") return 0.4;
  return 1;
}

/** What happened since the last visit, or null if the user was not away long enough or nothing happened. */
export function getAwaySummary(now = Date.now()): AwaySummary | null {
  const last = read<LastVisit>(LAST_VISIT_KEY);
  if (!last || now - last.at < AWAY_THRESHOLD_MS) return null;

  const prices = currentPrices();
  const moves = Object.entries(last.prices)
    .map(([symbol, before]) => {
      const after = prices[symbol];
      if (!after || !(before.price > 0)) return null;
      const changePct = ((after.price - before.price) / before.price) * 100;
      return { symbol, name: after.name, from: before.price, to: after.price, changePct };
    })
    .filter((move): move is AwayMove => move !== null && Math.abs(move.changePct) >= thresholdFor(move.symbol))
    .sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct))
    .slice(0, 4);

  // One line per alert title, keeping the most severe occurrence.
  const rank = { Critical: 4, High: 3, Medium: 2, Low: 1 } as Record<string, number>;
  const byTitle = new Map<string, SmartAlert>();
  getSmartAlertHistory()
    .filter((alert) => Date.parse(alert.createdAt) > last.at && alert.severity !== "Low")
    .forEach((alert) => {
      const seen = byTitle.get(alert.title);
      if (!seen || (rank[alert.severity] ?? 0) > (rank[seen.severity] ?? 0)) byTitle.set(alert.title, alert);
    });
  const alerts = [...byTitle.values()]
    .sort((a, b) => (rank[b.severity] ?? 0) - (rank[a.severity] ?? 0))
    .slice(0, 3);

  const stories = (getCachedNewsData()?.data.stories ?? [])
    .filter((story) => story.publishedAt && Date.parse(story.publishedAt) > last.at)
    .slice(0, 3)
    .map((story) => ({ id: story.id, title: story.title, source: story.source, publishedAt: story.publishedAt }));

  if (!moves.length && !alerts.length && !stories.length) return null;
  return { since: last.at, moves, alerts, stories };
}

/** Records the baseline whenever the app goes to the background or closes. Returns a cleanup. */
export function trackVisits() {
  const onHide = () => {
    if (document.visibilityState === "hidden") markVisit();
  };
  document.addEventListener("visibilitychange", onHide);
  window.addEventListener("pagehide", markVisit);
  return () => {
    document.removeEventListener("visibilitychange", onHide);
    window.removeEventListener("pagehide", markVisit);
  };
}
