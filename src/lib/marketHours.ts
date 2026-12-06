/**
 * Is this price moving right now? Labels each asset with its market session so a weekend price
 * reads as "Closed: Friday's close" instead of looking like a frozen feed.
 *
 * - US-listed (the S&P 500 / Nasdaq / gold / oil proxies, US watchlist names): NYSE regular hours,
 *   09:30–16:00 New York time, with the 2026–2027 holidays and 13:00 early closes.
 * - Other exchanges on the watchlist (NSE, …): the session times Yahoo Finance returns with the quote.
 * - Crypto: trades around the clock.
 * - USD/INR: a once-a-day reference rate (ECB, weekdays).
 */

export type MarketState = "open" | "pre" | "closed" | "always";

export type MarketStatus = {
  state: MarketState;
  /** Short label for a price card, e.g. "Open", "Opens 09:30 ET", "Closed: Friday's close". */
  label: string;
};

const NY = "America/New_York";

// NYSE full-day closures (New York dates).
const NYSE_HOLIDAYS = new Set([
  "2026-01-01", "2026-01-19", "2026-02-16", "2026-04-03", "2026-05-25", "2026-06-19",
  "2026-07-03", "2026-09-07", "2026-11-26", "2026-12-25",
  "2027-01-01", "2027-01-18", "2027-02-15", "2027-03-26", "2027-05-31", "2027-06-18",
  "2027-07-05", "2027-09-06", "2027-11-25", "2027-12-24",
]);

// NYSE 1:00 pm early closes.
const NYSE_EARLY_CLOSE = new Set(["2026-11-27", "2026-12-24", "2027-11-26"]);

type ZonedParts = { date: string; weekday: number; minutes: number };

function zoned(now: Date, timeZone: string): ZonedParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    weekday,
    minutes: Number(get("hour")) * 60 + Number(get("minute")),
  };
}

function isNyseTradingDay(date: string, weekday: number) {
  return weekday >= 1 && weekday <= 5 && !NYSE_HOLIDAYS.has(date);
}

/** The most recent NYSE trading day strictly before `now`'s New York date, as a weekday name. */
function previousNyseSessionName(now: Date) {
  for (let back = 1; back <= 7; back += 1) {
    const day = new Date(now.getTime() - back * 86_400_000);
    const { date, weekday } = zoned(day, NY);
    if (isNyseTradingDay(date, weekday)) {
      return new Intl.DateTimeFormat("en-US", { timeZone: NY, weekday: "long" }).format(day);
    }
  }
  return "the last";
}

export function getNyseStatus(now: Date = new Date()): MarketStatus {
  const { date, weekday, minutes } = zoned(now, NY);
  const open = 9 * 60 + 30;
  const close = NYSE_EARLY_CLOSE.has(date) ? 13 * 60 : 16 * 60;

  if (!isNyseTradingDay(date, weekday)) {
    return { state: "closed", label: `Closed: ${previousNyseSessionName(now)}'s close` };
  }
  if (minutes < open) return { state: "pre", label: "Opens 09:30 ET" };
  if (minutes >= close) return { state: "closed", label: "Closed: today's close" };
  return { state: "open", label: close === 13 * 60 ? "Open, early close 13:00 ET" : "Open" };
}

type SessionAsset = {
  category?: string;
  symbol?: string;
  exchangeTimezone?: string;
  session?: { start: number; end: number } | null;
  lastUpdatedAt?: string;
};

export function getMarketStatus(asset: SessionAsset, now: Date = new Date()): MarketStatus {
  if (asset.category === "Crypto") return { state: "always", label: "Trades 24/7" };

  if (asset.symbol === "USDINR" || asset.category === "FX") {
    const { weekday } = zoned(now, "Europe/Berlin");
    return weekday === 0 || weekday === 6
      ? { state: "closed", label: "Closed: Friday's rate" }
      : { state: "always", label: "Daily reference rate" };
  }

  // Non-US exchanges: use the session Yahoo Finance reported with the quote.
  if (asset.session && asset.exchangeTimezone && asset.exchangeTimezone !== NY) {
    const nowSec = now.getTime() / 1000;
    const { start, end } = asset.session;
    const tz = asset.exchangeTimezone;
    const time = (sec: number) =>
      new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZoneName: "short" }).format(new Date(sec * 1000));
    if (nowSec >= start && nowSec < end) return { state: "open", label: "Open" };
    if (nowSec < start && start - nowSec < 18 * 3600) return { state: "pre", label: `Opens ${time(start)}` };
    const last = asset.lastUpdatedAt ? new Date(asset.lastUpdatedAt) : new Date(end * 1000);
    const lastDay = zoned(last, tz).date === zoned(now, tz).date
      ? "today"
      : new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "long" }).format(last);
    return { state: "closed", label: `Closed: ${lastDay === "today" ? "today" : `${lastDay}'s`} close` };
  }

  return getNyseStatus(now);
}
