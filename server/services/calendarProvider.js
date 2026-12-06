// Upcoming market-moving events, from official sources where possible:
//   - US economic releases: the Bureau of Labor Statistics release schedule (iCalendar feed)
//   - Fed rate decisions: the Federal Reserve's FOMC meeting calendar page
//   - Earnings dates: Finnhub's earnings calendar (free tier), for the watchlist and big US tech
// Each source is cached for hours; if one fails, the others still show.

const BLS_ICS_URL = "https://www.bls.gov/schedule/news_release/bls.ics";
const FED_URL = "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm";
const FINNHUB_EARNINGS_URL = "https://finnhub.io/api/v1/calendar/earnings";
const USER_AGENT = "NEXUS-Intel/0.1";
const NY = "America/New_York";

/** Big names whose earnings move the whole market, always included. */
export const MARKET_MOVERS = ["AAPL", "MSFT", "NVDA", "AMZN", "GOOGL", "META", "TSLA"];

/** BLS releases worth showing, with plain names. Everything else in the feed is skipped. */
const BLS_RELEASES = [
  { match: /^Consumer Price Index$/i, title: "US inflation (CPI)", kind: "inflation", importance: "high", detail: "Monthly consumer prices. The release most likely to move rate expectations." },
  { match: /^Employment Situation$/i, title: "US jobs report", kind: "jobs", importance: "high", detail: "Payrolls, unemployment rate and wage growth for last month." },
  { match: /^Producer Price Index$/i, title: "US producer prices (PPI)", kind: "inflation", importance: "medium", detail: "Wholesale prices, an early read on inflation pressure." },
  { match: /^Job Openings and Labor Turnover Survey$/i, title: "US job openings (JOLTS)", kind: "jobs", importance: "medium", detail: "Openings, hires and quits, a gauge of labour-market heat." },
  { match: /^Employment Cost Index$/i, title: "US wage costs (ECI)", kind: "jobs", importance: "medium", detail: "Quarterly wages and benefits, watched closely by the Fed." },
];

const TTL = { bls: 12 * 3600_000, fed: 12 * 3600_000, earnings: 6 * 3600_000 };
const cache = new Map();

async function cached(key, ttl, load) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.value;
  try {
    const value = await load();
    cache.set(key, { at: Date.now(), value });
    return value;
  } catch (error) {
    // Serve the last good copy rather than nothing.
    if (hit) return hit.value;
    throw error;
  }
}

async function fetchText(url) {
  const response = await fetch(url, { headers: { "user-agent": USER_AGENT }, signal: AbortSignal.timeout(12_000) });
  if (!response.ok) throw new Error(`${new URL(url).host} responded with ${response.status}`);
  return response.text();
}

/** New York wall-clock time → UTC ISO string (handles daylight saving). */
function newYorkToIso(year, month, day, hour = 0, minute = 0) {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: NY,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(guess));
  const get = (type) => Number(parts.find((part) => part.type === type)?.value);
  const shown = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  return new Date(guess + (guess - shown)).toISOString();
}

/* ---------- BLS economic releases ---------- */

async function getBlsEvents() {
  const ics = await cached("bls", TTL.bls, () => fetchText(BLS_ICS_URL));
  const events = [];
  for (const block of ics.split("BEGIN:VEVENT").slice(1)) {
    const summary = block.match(/^SUMMARY:(.+)$/m)?.[1]?.trim().replace(/\\,/g, ",");
    const start = block.match(/^DTSTART[^:]*:(\d{8})T(\d{4})/m);
    if (!summary || !start) continue;
    const release = BLS_RELEASES.find((item) => item.match.test(summary));
    if (!release) continue;
    const [, ymd, hm] = start;
    const iso = newYorkToIso(+ymd.slice(0, 4), +ymd.slice(4, 6), +ymd.slice(6, 8), +hm.slice(0, 2), +hm.slice(2, 4));
    events.push({
      id: `bls-${release.kind}-${ymd}-${release.title}`,
      at: iso,
      title: release.title,
      kind: release.kind,
      importance: release.importance,
      detail: release.detail,
      source: "U.S. Bureau of Labor Statistics",
    });
  }
  return events;
}

/* ---------- Fed rate decisions ---------- */

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

async function getFedEvents() {
  const html = await cached("fed", TTL.fed, () => fetchText(FED_URL));
  const headings = [...html.matchAll(/(\d{4}) FOMC Meetings/g)].map((match) => ({ year: Number(match[1]), index: match.index }));
  const events = [];

  headings.forEach((heading, position) => {
    const end = headings.slice(position + 1).map((item) => item.index).find((index) => index > heading.index) ?? html.length;
    const section = html.slice(heading.index, end);
    const months = [...section.matchAll(/fomc-meeting__month[^>]*>\s*(?:<strong>)?([^<]+)</g)].map((match) => match[1].trim());
    const dates = [...section.matchAll(/fomc-meeting__date[^>]*>\s*([^<]+)</g)].map((match) => match[1].trim());

    months.forEach((monthText, index) => {
      const dateText = dates[index] ?? "";
      if (/notation vote|unscheduled/i.test(dateText)) return;
      const days = dateText.match(/(\d{1,2})(?:\s*-\s*(\d{1,2}))?/);
      if (!days) return;
      // "April/May" with "30-1": the decision is on the second month's day.
      const monthNames = monthText.toLowerCase().split("/").map((name) => name.trim());
      const month = MONTHS.indexOf(monthNames[monthNames.length - 1]) + 1;
      if (month < 1) return;
      const lastDay = Number(days[2] ?? days[1]);
      const withProjections = dateText.includes("*");
      events.push({
        id: `fed-${heading.year}-${month}-${lastDay}`,
        at: newYorkToIso(heading.year, month, lastDay, 14, 0),
        title: "Fed rate decision",
        kind: "fed",
        importance: "high",
        detail: withProjections
          ? "Statement at 14:00 ET, press conference at 14:30 ET, plus new economic and rate projections."
          : "Statement at 14:00 ET, press conference at 14:30 ET.",
        source: "Federal Reserve",
      });
    });
  });
  return events;
}

/* ---------- Earnings ---------- */

const HOUR_LABEL = { bmo: "Before the open", amc: "After the close", dmh: "During market hours" };

async function getEarningsEvents(symbols, from, to) {
  const apiKey = process.env.FINNHUB_API_KEY?.trim();
  if (!apiKey) return [];
  // Finnhub's free calendar covers US listings; skip indices and non-US symbols (^NSEI, RELIANCE.NS).
  const usSymbols = [...new Set(symbols)].filter((symbol) => /^[A-Z]{1,5}$/.test(symbol));
  const results = await Promise.all(
    usSymbols.map((symbol) =>
      cached(`earnings:${symbol}:${from}:${to}`, TTL.earnings, async () => {
        const url = new URL(FINNHUB_EARNINGS_URL);
        url.searchParams.set("from", from);
        url.searchParams.set("to", to);
        url.searchParams.set("symbol", symbol);
        url.searchParams.set("token", apiKey);
        const response = await fetch(url, { headers: { "user-agent": USER_AGENT }, signal: AbortSignal.timeout(10_000) });
        if (!response.ok) throw new Error(`Finnhub earnings ${response.status}`);
        const body = await response.json();
        return Array.isArray(body?.earningsCalendar) ? body.earningsCalendar : [];
      }).catch(() => []),
    ),
  );

  return results.flat().map((item) => {
    const [year, month, day] = String(item.date).split("-").map(Number);
    // Approximate times so the list sorts sensibly: before open 08:00, after close 16:05 ET.
    const time = item.hour === "bmo" ? [8, 0] : item.hour === "amc" ? [16, 5] : [12, 0];
    const estimate = Number.isFinite(item.epsEstimate) ? ` Analysts expect EPS of ${item.epsEstimate.toFixed(2)}.` : "";
    return {
      id: `earnings-${item.symbol}-${item.date}`,
      at: newYorkToIso(year, month, day, time[0], time[1]),
      allDay: !HOUR_LABEL[item.hour],
      title: `${item.symbol} earnings`,
      symbol: item.symbol,
      kind: "earnings",
      importance: MARKET_MOVERS.includes(item.symbol) ? "high" : "medium",
      timing: HOUR_LABEL[item.hour] ?? "Time not announced",
      detail: `Q${item.quarter} ${item.year} results. ${HOUR_LABEL[item.hour] ?? "Time not announced"}.${estimate}`,
      source: "Finnhub",
    };
  });
}

/* ---------- combined ---------- */

/** Events from now (minus a 3-hour grace, so today's just-released items still show) to `days` ahead. */
export async function getCalendar({ symbols = [], days = 14 } = {}) {
  const now = Date.now();
  const startMs = now - 3 * 3600_000;
  const endMs = now + days * 86_400_000;
  const from = new Date(startMs).toISOString().slice(0, 10);
  const to = new Date(endMs).toISOString().slice(0, 10);

  const [bls, fed, earnings] = await Promise.allSettled([
    getBlsEvents(),
    getFedEvents(),
    getEarningsEvents([...MARKET_MOVERS, ...symbols], from, to),
  ]);

  const failed = [
    bls.status === "rejected" ? "economic releases" : null,
    fed.status === "rejected" ? "Fed meetings" : null,
  ].filter(Boolean);

  const events = [bls, fed, earnings]
    .flatMap((result) => (result.status === "fulfilled" ? result.value : []))
    .filter((event) => {
      const at = Date.parse(event.at);
      return at >= startMs && at <= endMs;
    })
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));

  return {
    data: { events },
    meta: {
      cachedAt: new Date().toISOString(),
      fallback: false,
      source: "official",
      ...(failed.length ? { error: `Couldn't load ${failed.join(" or ")} right now.` } : {}),
    },
  };
}
