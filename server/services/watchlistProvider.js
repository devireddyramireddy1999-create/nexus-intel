// Live quotes for the user's own watchlist: any symbol Yahoo Finance charts, including US stocks
// and ETFs (NVDA, SPY), indices (^NSEI for Nifty 50, ^GSPC) and non-US listings (RELIANCE.NS).
// One chart request per symbol returns the price, name, exchange, currency, trading session and a
// month of daily closes, so no API key is needed.

const YAHOO_CHART_URL = "https://query1.finance.yahoo.com/v8/finance/chart";
const SYMBOL_PATTERN = /^[A-Z0-9^][A-Z0-9.^=\-&]{0,19}$/;
export const MAX_WATCHLIST = 12;
const CACHE_TTL_MS = 60_000;

const cache = new Map();

/** Uppercases, de-duplicates and validates the requested symbols. */
export function parseWatchlistSymbols(raw) {
  const symbols = String(raw ?? "")
    .split(",")
    .map((item) => item.trim().toUpperCase())
    .filter(Boolean);
  return [...new Set(symbols)].filter((symbol) => SYMBOL_PATTERN.test(symbol)).slice(0, MAX_WATCHLIST);
}

export async function getWatchlist(symbols) {
  const results = await Promise.all(symbols.map((symbol) => getQuote(symbol)));
  const assets = results.filter((item) => item.asset).map((item) => item.asset);
  const unknown = results.filter((item) => item.notFound).map((item) => item.symbol);
  const failed = results.filter((item) => item.error).map((item) => item.symbol);

  return {
    data: { assets, unknown },
    meta: {
      cachedAt: new Date().toISOString(),
      fallback: assets.length === 0 && failed.length > 0,
      source: "yahoo",
      ...(failed.length ? { error: `Could not load ${failed.join(", ")} right now.` } : {}),
    },
  };
}

async function getQuote(symbol) {
  const hit = cache.get(symbol);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;

  let value;
  try {
    value = { symbol, asset: await fetchYahooAsset(symbol) };
  } catch (error) {
    value = error?.notFound ? { symbol, notFound: true } : { symbol, error: true };
  }
  if (!value.error) cache.set(symbol, { at: Date.now(), value });
  return value;
}

async function fetchYahooAsset(symbol) {
  const url = new URL(`${YAHOO_CHART_URL}/${encodeURIComponent(symbol)}`);
  url.searchParams.set("range", "1mo");
  url.searchParams.set("interval", "1d");
  url.searchParams.set("includePrePost", "false");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_000);
  let payload;
  try {
    const response = await fetch(url, {
      headers: { accept: "application/json", "user-agent": "NEXUS-Intel/0.1" },
      signal: controller.signal,
    });
    if (response.status === 404) throw Object.assign(new Error("Unknown symbol"), { notFound: true });
    if (!response.ok) throw new Error(`Yahoo Finance responded with ${response.status}`);
    payload = await response.json();
  } finally {
    clearTimeout(timeout);
  }

  const result = payload?.chart?.result?.[0];
  const meta = result?.meta;
  const price = Number(meta?.regularMarketPrice);
  if (!result || !Number.isFinite(price) || price <= 0) {
    throw Object.assign(new Error("Unknown symbol"), { notFound: true });
  }

  const offset = Number(meta.gmtoffset) || 0;
  const dayOf = (seconds) => new Date((seconds + offset) * 1000).toISOString().slice(0, 10);
  const timestamps = Array.isArray(result.timestamp) ? result.timestamp : [];
  const closes = result.indicators?.quote?.[0]?.close ?? [];
  const points = timestamps
    .map((timestamp, index) => ({ timestamp, close: Number(closes[index]) }))
    .filter((point) => Number.isFinite(point.close) && point.close > 0);

  // Previous close = the last daily close from before the latest trading day.
  const marketDay = dayOf(Number(meta.regularMarketTime) || timestamps.at(-1) || 0);
  const previous = [...points].reverse().find((point) => dayOf(point.timestamp) < marketDay);
  const previousClose = previous?.close ?? Number(meta.chartPreviousClose);
  const change = Number.isFinite(previousClose) && previousClose > 0 ? ((price - previousClose) / previousClose) * 100 : 0;

  const series = points.map((point) => ({
    time: new Date(point.timestamp * 1000).toISOString(),
    value: Number(point.close.toFixed(4)),
  }));
  const regular = meta.currentTradingPeriod?.regular;

  return {
    symbol,
    name: meta.shortName ?? meta.longName ?? symbol,
    category: categoryFor(meta.instrumentType),
    price,
    value: formatPrice(price, meta.currency),
    change: Number(change.toFixed(4)),
    currency: meta.currency ?? "USD",
    exchange: meta.fullExchangeName ?? meta.exchangeName ?? "",
    exchangeTimezone: meta.exchangeTimezoneName ?? "America/New_York",
    // Today's regular session (UTC seconds), used to label the market open or closed.
    session: regular ? { start: regular.start, end: regular.end } : null,
    series,
    seriesSource: `Yahoo Finance chart:${symbol}`,
    source: `Yahoo Finance:${symbol}`,
    note: `Listed on ${meta.fullExchangeName ?? meta.exchangeName ?? "its exchange"}, priced in ${meta.currency ?? "USD"}. Chart shows recent daily closes.`,
    fallback: false,
    lastUpdatedAt: meta.regularMarketTime ? new Date(meta.regularMarketTime * 1000).toISOString() : new Date().toISOString(),
  };
}

function categoryFor(instrumentType) {
  if (instrumentType === "INDEX") return "Index";
  if (instrumentType === "ETF") return "ETF";
  if (instrumentType === "CRYPTOCURRENCY") return "Crypto";
  if (instrumentType === "CURRENCY") return "FX";
  if (instrumentType === "FUTURE") return "Commodity";
  return "Stock";
}

// Some exchanges quote in the currency's minor unit: London in pence (GBp), Johannesburg in cents
// (ZAc), Tel Aviv in agorot (ILA). Show them in the main unit, e.g. 1,278.20 GBp -> £12.78.
const MINOR_UNITS = { GBp: "GBP", GBX: "GBP", ZAc: "ZAR", ZAC: "ZAR", ILA: "ILS" };

function formatPrice(value, currency = "USD") {
  if (MINOR_UNITS[currency]) {
    value /= 100;
    currency = MINOR_UNITS[currency];
  }
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: value >= 1000 ? 2 : value >= 1 ? 2 : 4,
    }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency}`;
  }
}
