import { useEffect, useState, useSyncExternalStore } from "react";

/**
 * Keeps on-screen data current while the app is open.
 *
 * One shared clock per feed (not one timer per card): prices refresh every 90 s, news every 5 min,
 * and every feed refreshes straight away when the app returns to the foreground or the network
 * comes back. Components put `useRefreshTick(feed)` in their fetch effect's dependencies.
 *
 * Feeds also report each result here, so the UI can say how fresh the data is and flag it when it
 * goes stale or falls back to saved data.
 */

export type Feed = "markets" | "crypto" | "news";

export const REFRESH_EVERY_MS: Record<Feed, number> = {
  markets: 90_000,
  crypto: 90_000,
  news: 5 * 60_000,
};

/** Older than this and the label turns to "stale". */
export const STALE_AFTER_MS: Record<Feed, number> = {
  markets: 15 * 60_000,
  crypto: 10 * 60_000,
  news: 30 * 60_000,
};

type FeedState = {
  tick: number;
  lastTickAt: number;
  /** When the server produced the data currently on screen. */
  updatedAt: number | null;
  /** True when the last attempt returned saved/fallback data instead of a live response. */
  offline: boolean;
};

const feeds: Record<Feed, FeedState> = {
  markets: { tick: 0, lastTickAt: Date.now(), updatedAt: null, offline: false },
  crypto: { tick: 0, lastTickAt: Date.now(), updatedAt: null, offline: false },
  news: { tick: 0, lastTickAt: Date.now(), updatedAt: null, offline: false },
};

const listeners = new Set<() => void>();
let version = 0;
let started = false;

function emit() {
  version += 1;
  listeners.forEach((listener) => listener());
}

function bump(feed: Feed) {
  feeds[feed] = { ...feeds[feed], tick: feeds[feed].tick + 1, lastTickAt: Date.now() };
}

/** Refresh every feed now (used on resume, reconnect, and by a manual refresh). */
export function refreshAll() {
  (Object.keys(feeds) as Feed[]).forEach(bump);
  emit();
}

function start() {
  if (started || typeof window === "undefined") return;
  started = true;

  // One heartbeat checks every feed; a hidden tab skips work and catches up on return.
  window.setInterval(() => {
    if (document.visibilityState !== "visible") return;
    const now = Date.now();
    let changed = false;
    (Object.keys(feeds) as Feed[]).forEach((feed) => {
      if (now - feeds[feed].lastTickAt >= REFRESH_EVERY_MS[feed]) {
        bump(feed);
        changed = true;
      }
    });
    if (changed) emit();
  }, 15_000);

  const resume = () => {
    if (document.visibilityState !== "visible") return;
    // Ignore focus flicker: only refresh if the last refresh is more than 30 s old.
    const now = Date.now();
    const due = (Object.keys(feeds) as Feed[]).filter((feed) => now - feeds[feed].lastTickAt > 30_000);
    if (!due.length) return;
    due.forEach(bump);
    emit();
  };
  document.addEventListener("visibilitychange", resume);
  window.addEventListener("focus", resume);
  window.addEventListener("pageshow", resume);
  window.addEventListener("online", refreshAll);
}

function subscribe(listener: () => void) {
  start();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Changes whenever `feed` should be fetched again. Add it to a fetch effect's dependency list. */
export function useRefreshTick(feed: Feed) {
  return useSyncExternalStore(subscribe, () => feeds[feed].tick, () => 0);
}

/** Called by the API layer after each fetch. */
export function reportFeed(feed: Feed, meta: { cachedAt?: string; fallback?: boolean; source?: string } | null | undefined) {
  if (!meta) return;
  const live = meta.fallback === false && meta.source !== "mock";
  const producedAt = meta.cachedAt ? Date.parse(meta.cachedAt) : Number.NaN;
  feeds[feed] = {
    ...feeds[feed],
    offline: !live,
    updatedAt: live ? (Number.isFinite(producedAt) ? producedAt : Date.now()) : feeds[feed].updatedAt,
  };
  emit();
}

export type Freshness = {
  status: "loading" | "live" | "stale" | "offline";
  updatedAt: number | null;
  /** "Updated just now", "Updated 4 min ago", "Stale: updated 22 min ago", "Offline: showing saved data". */
  label: string;
};

export function getFreshness(feed: Feed, now = Date.now()): Freshness {
  const state = feeds[feed];
  if (state.updatedAt === null) {
    return state.offline
      ? { status: "offline", updatedAt: null, label: "Offline: showing saved data" }
      : { status: "loading", updatedAt: null, label: "Updating…" };
  }
  const age = now - state.updatedAt;
  const ago = formatAgo(age);
  if (state.offline) return { status: "offline", updatedAt: state.updatedAt, label: `Offline: last live ${ago}` };
  if (age > STALE_AFTER_MS[feed]) return { status: "stale", updatedAt: state.updatedAt, label: `Stale: updated ${ago}` };
  return { status: "live", updatedAt: state.updatedAt, label: `Updated ${ago}` };
}

/** Freshness for one or more feeds (the worst one wins), re-rendered every 30 s so "ago" stays true. */
export function useFreshness(...feedList: Feed[]): Freshness {
  useSyncExternalStore(subscribe, () => version, () => 0);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const order: Freshness["status"][] = ["offline", "stale", "loading", "live"];
  const all = feedList.map((feed) => getFreshness(feed, now));
  return all.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status))[0];
}

function formatAgo(ms: number) {
  const minutes = Math.floor(Math.max(0, ms) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.floor(hours / 24)} d ago`;
}

/** A single value that changes when any of the given feeds is due for a refresh. */
export function useRefreshKey(...feedList: Feed[]) {
  const markets = useRefreshTick("markets");
  const crypto = useRefreshTick("crypto");
  const news = useRefreshTick("news");
  const ticks: Record<Feed, number> = { markets, crypto, news };
  return feedList.map((feed) => ticks[feed]).join(":");
}
