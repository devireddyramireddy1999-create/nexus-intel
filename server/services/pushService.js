import crypto from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import webpush from "web-push";
import { withCache } from "../lib/cache.js";
import { getCryptoData } from "./cryptoProvider.js";
import { getMarkets } from "./marketProvider.js";
import { getNews } from "./newsProvider.js";
import { getCalendar } from "./calendarProvider.js";
import { getWatchlist, parseWatchlistSymbols } from "./watchlistProvider.js";

/**
 * Push notifications that keep NEXUS useful while it is closed.
 *
 * Devices subscribe with their settings (which alerts, the times for the morning and evening
 * reminders, their time zone, watchlist and price levels). Every 2 minutes the server checks live
 * prices and sends:
 *   - big moves: a core asset or watchlist symbol is up/down a lot today (once per symbol per session)
 *   - price levels: a symbol crossed a level the user set (one-shot)
 *   - major news: a critical story, or a high-risk story covered by several outlets (max 3 a day,
 *     never overnight)
 *   - market events: ~30 minutes before CPI, the jobs report and Fed decisions, and at 08:00 on the
 *     day a watchlist company reports earnings
 *   - a morning nudge that the brief is ready to generate, and an evening debrief reminder
 *
 * Subscriptions are kept in server/data/push-store.json. On hosts with a temporary disk (Render's
 * free plan) that file is wiped on each deploy or restart, and devices re-register on next open.
 */

const CHECK_EVERY_MS = 2 * 60_000;
const currentDir = path.dirname(fileURLToPath(import.meta.url));
const STORE_PATH = path.resolve(currentDir, "../data/push-store.json");

/** Day move (absolute %) that counts as "big" for each kind of asset. */
const BIG_MOVE_PCT = { Crypto: 5, FX: 1, default: 3 };

/** Major-news rules: how fresh, how many a day, and the quiet window (local time) with no news pings. */
const NEWS_MAX_AGE_MS = 3 * 3600_000;
const NEWS_MAX_PER_DAY = 3;
const QUIET_START = 22 * 60 + 30;
const QUIET_END = 7 * 60;

function isMajorNews(item) {
  if (item.sourceType === "fallback") return false;
  if (item.riskLevel === "critical") return true;
  return item.riskLevel === "high" && Number(item.sourceCount) >= 2;
}

let configured = false;

export function isPushConfigured() {
  if (configured) return true;
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) return false;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT?.trim() || "mailto:alerts@nexus-intel.app", publicKey, privateKey);
  configured = true;
  return true;
}

export function getPublicKey() {
  return process.env.VAPID_PUBLIC_KEY?.trim() || null;
}

/* ---------------- storage ---------------- */

function loadStore() {
  try {
    if (!existsSync(STORE_PATH)) return { devices: [] };
    const parsed = JSON.parse(readFileSync(STORE_PATH, "utf8"));
    return Array.isArray(parsed?.devices) ? parsed : { devices: [] };
  } catch {
    return { devices: [] };
  }
}

function saveStore(store) {
  mkdirSync(path.dirname(STORE_PATH), { recursive: true });
  const temp = `${STORE_PATH}.tmp`;
  writeFileSync(temp, JSON.stringify(store, null, 2));
  renameSync(temp, STORE_PATH);
}

function deviceId(endpoint) {
  return crypto.createHash("sha256").update(endpoint).digest("hex").slice(0, 16);
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

function cleanSettings(raw = {}) {
  const timezone = typeof raw.timezone === "string" && isValidTimeZone(raw.timezone) ? raw.timezone : "UTC";
  const priceAlerts = (Array.isArray(raw.priceAlerts) ? raw.priceAlerts : [])
    .map((alert) => ({
      id: String(alert.id ?? crypto.randomUUID()).slice(0, 64),
      symbol: parseWatchlistSymbols(alert.symbol)[0],
      direction: alert.direction === "below" ? "below" : "above",
      price: Number(alert.price),
    }))
    .filter((alert) => alert.symbol && Number.isFinite(alert.price) && alert.price > 0)
    .slice(0, 20);

  return {
    bigMoves: raw.bigMoves !== false,
    majorNews: raw.majorNews !== false,
    marketEvents: raw.marketEvents !== false,
    priceLevels: raw.priceLevels !== false,
    morning: { enabled: raw.morning?.enabled === true, time: TIME.test(raw.morning?.time) ? raw.morning.time : "07:30" },
    evening: { enabled: raw.evening?.enabled === true, time: TIME.test(raw.evening?.time) ? raw.evening.time : "21:00" },
    timezone,
    watchlist: parseWatchlistSymbols((Array.isArray(raw.watchlist) ? raw.watchlist : []).join(",")),
    priceAlerts,
  };
}

function isValidTimeZone(timeZone) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

function isValidSubscription(subscription) {
  return (
    subscription &&
    typeof subscription.endpoint === "string" &&
    /^https:\/\//.test(subscription.endpoint) &&
    typeof subscription.keys?.p256dh === "string" &&
    typeof subscription.keys?.auth === "string"
  );
}

/** Adds or updates a device. Price levels already triggered on the server are kept triggered. */
export function saveDevice(subscription, rawSettings) {
  if (!isValidSubscription(subscription)) throw Object.assign(new Error("Invalid push subscription."), { status: 400 });
  const store = loadStore();
  const id = deviceId(subscription.endpoint);
  const existing = store.devices.find((device) => device.id === id);
  const settings = cleanSettings(rawSettings);
  const triggered = new Set(existing?.triggered ?? []);
  const device = {
    id,
    subscription,
    settings,
    sent: existing?.sent ?? {},
    triggered: [...triggered].filter((alertId) => settings.priceAlerts.some((alert) => alert.id === alertId)),
    createdAt: existing?.createdAt ?? new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  store.devices = [...store.devices.filter((item) => item.id !== id), device];
  saveStore(store);
  return { id, triggered: device.triggered };
}

export function removeDevice(endpoint) {
  const store = loadStore();
  const id = deviceId(String(endpoint ?? ""));
  store.devices = store.devices.filter((device) => device.id !== id);
  saveStore(store);
}

export function getDeviceState(endpoint) {
  const device = loadStore().devices.find((item) => item.id === deviceId(String(endpoint ?? "")));
  return device ? { registered: true, triggered: device.triggered ?? [] } : { registered: false, triggered: [] };
}

/* ---------------- sending ---------------- */

async function send(device, payload) {
  try {
    await webpush.sendNotification(device.subscription, JSON.stringify(payload), { TTL: 6 * 3600, urgency: payload.urgency ?? "normal" });
    return "sent";
  } catch (error) {
    // 404/410: the device unsubscribed or the subscription expired. Drop it.
    if (error?.statusCode === 404 || error?.statusCode === 410) return "gone";
    console.warn("[push] send failed:", error?.statusCode ?? "", error?.body ?? error?.message ?? error);
    return "failed";
  }
}

export async function sendTest(endpoint) {
  if (!isPushConfigured()) throw Object.assign(new Error("Notifications are not set up on the server."), { status: 503 });
  const store = loadStore();
  const device = store.devices.find((item) => item.id === deviceId(String(endpoint ?? "")));
  if (!device) throw Object.assign(new Error("This device is not registered for notifications."), { status: 404 });
  const result = await send(device, {
    title: "NEXUS notifications are on",
    body: "You'll hear about big moves, your price levels and your daily reminders here.",
    tag: "nexus-test",
    url: "/",
  });
  if (result === "gone") {
    removeDevice(endpoint);
    throw Object.assign(new Error("This device's subscription expired. Turn notifications off and on again."), { status: 410 });
  }
  if (result !== "sent") throw Object.assign(new Error("The notification service didn't accept the message."), { status: 502 });
}

/* ---------------- checking ---------------- */

function localParts(timeZone, date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type) => parts.find((part) => part.type === type)?.value ?? "00";
  return { day: `${get("year")}-${get("month")}-${get("day")}`, minutes: Number(get("hour")) * 60 + Number(get("minute")) };
}

function minutesOf(time) {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

function formatPrice(asset) {
  return asset.value ?? String(asset.price);
}

function pct(value) {
  return `${Math.abs(value).toFixed(2)}%`;
}

async function loadMajorNews(now) {
  const news = await withCache("news", 300_000, getNews).catch(() => null);
  if (!news || news.meta?.fallback) return [];
  return (news.data?.newsItems ?? [])
    .filter((item) => isMajorNews(item) && item.publishedAt && now.getTime() - Date.parse(item.publishedAt) <= NEWS_MAX_AGE_MS)
    .sort((a, b) => (b.importanceScore ?? 0) - (a.importanceScore ?? 0));
}

async function loadEvents(devices) {
  const symbols = [...new Set(devices.flatMap((device) => device.settings.watchlist))];
  const calendar = await getCalendar({ symbols, days: 2 }).catch(() => null);
  return calendar?.data?.events ?? [];
}

async function loadPrices(devices) {
  // Core symbols always come from their own feeds. On Yahoo, "BTC" is a Grayscale fund, not Bitcoin.
  const watchSymbols = [...new Set(devices.flatMap((device) => [
    ...device.settings.watchlist,
    ...device.settings.priceAlerts.map((alert) => alert.symbol),
  ]))].filter((symbol) => !CORE.includes(symbol));

  const [markets, cryptoData, watchlist] = await Promise.all([
    withCache("markets", 60_000, getMarkets).catch(() => null),
    withCache("crypto", 60_000, getCryptoData).catch(() => null),
    watchSymbols.length ? getWatchlist(watchSymbols).catch(() => null) : null,
  ]);

  const bySymbol = new Map();
  const add = (asset) => {
    if (!asset || asset.fallback === true || asset.source === "mock") return;
    const price = typeof asset.price === "number" ? asset.price : Number(String(asset.value).replace(/[^0-9.-]/g, ""));
    if (!Number.isFinite(price) || price <= 0) return;
    bySymbol.set(asset.symbol, { ...asset, price });
  };
  (watchlist?.data?.assets ?? []).forEach(add);
  (markets?.data?.assets ?? []).forEach(add);
  (cryptoData?.data?.assets ?? []).forEach(add);
  return bySymbol;
}

const CORE = ["SPX", "NDX", "XAU", "WTI", "USDINR", "BTC", "ETH", "SOL"];

async function checkDevice(device, prices, now, majorNews = [], events = []) {
  const { settings } = device;
  const local = localParts(settings.timezone, now);
  const notifications = [];

  if (settings.bigMoves) {
    for (const symbol of new Set([...CORE, ...settings.watchlist])) {
      const asset = prices.get(symbol);
      if (!asset || asset.changeAvailable === false || !Number.isFinite(asset.change)) continue;
      const limit = BIG_MOVE_PCT[asset.category] ?? BIG_MOVE_PCT.default;
      if (Math.abs(asset.change) < limit) continue;
      // Once per symbol per trading session (crypto: once per local day).
      const session = asset.category === "Crypto" ? local.day : String(asset.lastUpdatedAt ?? local.day).slice(0, 10);
      const key = `move:${symbol}:${session}:${asset.change > 0 ? "up" : "down"}`;
      if (device.sent[key]) continue;
      notifications.push({
        key,
        payload: {
          title: `${asset.name ?? symbol} ${asset.change > 0 ? "up" : "down"} ${pct(asset.change)}`,
          body: `${symbol} is at ${formatPrice(asset)}, ${asset.change > 0 ? "up" : "down"} ${pct(asset.change)} today.`,
          tag: `move-${symbol}`,
          url: "/#markets",
          urgency: "high",
        },
      });
    }
  }

  if (settings.priceLevels) {
    for (const alert of settings.priceAlerts) {
      if (device.triggered.includes(alert.id)) continue;
      const asset = prices.get(alert.symbol);
      if (!asset) continue;
      const hit = alert.direction === "above" ? asset.price >= alert.price : asset.price <= alert.price;
      if (!hit) continue;
      device.triggered.push(alert.id);
      notifications.push({
        key: `level:${alert.id}`,
        payload: {
          title: `${alert.symbol} ${alert.direction === "above" ? "rose above" : "fell below"} your level`,
          body: `${asset.name ?? alert.symbol} is at ${formatPrice(asset)}. Your alert was ${alert.direction} ${alert.price.toLocaleString("en-US")}.`,
          tag: `level-${alert.id}`,
          url: "/#markets",
          urgency: "high",
        },
      });
    }
  }

  if (settings.majorNews && majorNews.length) {
    const quiet = local.minutes >= QUIET_START || local.minutes < QUIET_END;
    const sentToday = Object.keys(device.sent).filter((key) => key.startsWith(`news:${local.day}:`)).length;
    const since = Date.parse(device.createdAt);
    let budget = NEWS_MAX_PER_DAY - sentToday;
    for (const item of majorNews) {
      if (quiet || budget <= 0) break;
      if (Date.parse(item.publishedAt) < since) continue;
      const story = item.clusterKey || item.id;
      // Same story from another outlet, or already sent on an earlier day: skip.
      if (Object.keys(device.sent).some((key) => key.startsWith("news:") && key.endsWith(`:${story}`))) continue;
      budget -= 1;
      notifications.push({
        key: `news:${local.day}:${story}`,
        payload: {
          title: item.riskLevel === "critical" ? `Breaking: ${item.title}` : item.title,
          body: `${String(item.summary || item.whyItMatters || "").slice(0, 180)}${item.source ? ` (${item.source})` : ""}`,
          tag: `news-${story}`.slice(0, 60),
          url: "/#news",
          urgency: item.riskLevel === "critical" ? "high" : "normal",
        },
      });
    }
  }

  if (settings.marketEvents && events.length) {
    for (const event of events) {
      const minutesAway = (Date.parse(event.at) - now.getTime()) / 60_000;
      const time = new Intl.DateTimeFormat("en-US", { timeZone: settings.timezone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(event.at));

      if (event.kind !== "earnings" && event.importance === "high" && minutesAway > 0 && minutesAway <= 35) {
        const key = `event:${event.id}`;
        if (!device.sent[key]) {
          notifications.push({
            key,
            payload: { title: `${event.title} at ${time}`, body: event.detail, tag: `event-${event.id}`.slice(0, 60), url: "/#calendar", urgency: "high" },
          });
        }
      }

      if (event.kind === "earnings" && event.symbol && settings.watchlist.includes(event.symbol)) {
        const eventDay = localParts(settings.timezone, new Date(event.at)).day;
        const key = `earn:${event.id}`;
        if (eventDay === local.day && local.minutes >= 8 * 60 && local.minutes <= 8 * 60 + 10 && !device.sent[key]) {
          notifications.push({
            key,
            payload: {
              title: `${event.symbol} reports earnings today`,
              body: `${event.timing ?? "Time not announced"}. ${event.detail}`,
              tag: `earn-${event.id}`.slice(0, 60),
              url: "/#calendar",
            },
          });
        }
      }
    }
  }

  const reminder = (name, config, payload) => {
    if (!config.enabled) return;
    const start = minutesOf(config.time);
    // Fire within 10 minutes after the chosen time (the checker runs every 2 minutes).
    if (local.minutes < start || local.minutes > start + 10) return;
    const key = `${name}:${local.day}`;
    if (!device.sent[key]) notifications.push({ key, payload });
  };
  reminder("morning", settings.morning, {
    title: "Good morning, your brief is ready",
    body: "Open NEXUS to see what changed overnight and generate today's brief.",
    tag: "morning-brief",
    url: "/#brief",
  });
  reminder("evening", settings.evening, {
    title: "Close the day",
    body: "Take a minute for tonight's debrief so tomorrow's brief knows what carried over.",
    tag: "evening-debrief",
    url: "/#debrief",
  });

  let gone = false;
  for (const { key, payload } of notifications) {
    const result = await send(device, payload);
    if (result === "gone") {
      gone = true;
      break;
    }
    if (result === "sent") device.sent[key] = now.toISOString();
  }
  return { gone, changed: notifications.length > 0 };
}

let running = false;

export async function runPushCheck(now = new Date()) {
  if (running || !isPushConfigured()) return;
  running = true;
  try {
    const store = loadStore();
    if (!store.devices.length) return;
    const [prices, majorNews, events] = await Promise.all([
      loadPrices(store.devices),
      store.devices.some((device) => device.settings.majorNews) ? loadMajorNews(now) : [],
      store.devices.some((device) => device.settings.marketEvents) ? loadEvents(store.devices) : [],
    ]);
    let changed = false;
    const keep = [];
    for (const device of store.devices) {
      const result = await checkDevice(device, prices, now, majorNews, events);
      if (result.gone) {
        changed = true;
        continue;
      }
      if (result.changed) changed = true;
      // Forget "already sent" markers older than 4 days.
      const cutoff = now.getTime() - 4 * 86_400_000;
      device.sent = Object.fromEntries(Object.entries(device.sent).filter(([, at]) => Date.parse(at) > cutoff));
      keep.push(device);
    }
    if (changed) saveStore({ devices: keep });
  } catch (error) {
    console.warn("[push] check failed:", error instanceof Error ? error.message : error);
  } finally {
    running = false;
  }
}

export function startPushScheduler() {
  if (!isPushConfigured()) {
    console.log("[push] VAPID keys not set; notifications are off.");
    return;
  }
  console.log("[push] notification checks every 2 minutes.");
  setTimeout(() => void runPushCheck(), 15_000);
  setInterval(() => void runPushCheck(), CHECK_EVERY_MS);
}
