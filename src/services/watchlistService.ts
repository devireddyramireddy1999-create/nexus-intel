import { useEffect, useState } from "react";
import { moveId } from "@/services/orderPrefs";

/**
 * The symbols the user follows. Saved on this device (localStorage), up to 12.
 * Symbols use Yahoo Finance spelling: NVDA, SPY, ^NSEI (Nifty 50), ^BSESN (Sensex), RELIANCE.NS.
 */

const STORAGE_KEY = "nexus-watchlist:v1";
const CHANGED_EVENT = "nexus-watchlist-changed";
export const WATCHLIST_LIMIT = 12;

export const WATCHLIST_SUGGESTIONS = [
  { symbol: "NVDA", label: "NVIDIA" },
  { symbol: "AAPL", label: "Apple" },
  { symbol: "TSLA", label: "Tesla" },
  { symbol: "^NSEI", label: "Nifty 50" },
  { symbol: "^BSESN", label: "Sensex" },
  { symbol: "RELIANCE.NS", label: "Reliance" },
];

const SYMBOL_PATTERN = /^[A-Z0-9^][A-Z0-9.^=\-&]{0,19}$/;

export function normalizeSymbol(value: string) {
  return value.trim().toUpperCase().replace(/\s+/g, "");
}

export function isValidSymbol(value: string) {
  return SYMBOL_PATTERN.test(normalizeSymbol(value));
}

export function getWatchlist(): string[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string").slice(0, WATCHLIST_LIMIT) : [];
  } catch {
    return [];
  }
}

function save(symbols: string[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(symbols));
  } catch {
    // Storage blocked: the list lasts for this visit only.
  }
  window.dispatchEvent(new Event(CHANGED_EVENT));
}

export function addToWatchlist(symbol: string) {
  const normalized = normalizeSymbol(symbol);
  const current = getWatchlist();
  if (!isValidSymbol(normalized) || current.includes(normalized) || current.length >= WATCHLIST_LIMIT) return false;
  save([...current, normalized]);
  return true;
}

export function removeFromWatchlist(symbol: string) {
  save(getWatchlist().filter((item) => item !== symbol));
}

/** Moves a symbol earlier (-1) or later (+1). The watchlist order is the order every panel shows. */
export function moveInWatchlist(symbol: string, delta: -1 | 1) {
  const current = getWatchlist();
  const next = moveId(current, symbol, delta);
  if (next !== current) save(next);
}

/** The current watchlist, kept in sync across every panel that shows it. */
export function useWatchlist() {
  const [symbols, setSymbols] = useState<string[]>(() => getWatchlist());
  useEffect(() => {
    const sync = () => setSymbols(getWatchlist());
    window.addEventListener(CHANGED_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(CHANGED_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return symbols;
}
