import { useCallback, useEffect, useState } from "react";
import { buildAccessHeaders } from "@/services/accessService";
import { getWatchlist } from "@/services/watchlistService";

/**
 * This device's side of push notifications: permission, the push subscription, and the settings
 * the server uses to decide what to send. Settings are saved locally and re-sent to the server on
 * every change and every app start, so a server that lost its store (e.g. after a redeploy) heals.
 */

export type PriceAlert = { id: string; symbol: string; direction: "above" | "below"; price: number };

export type NotifySettings = {
  bigMoves: boolean;
  majorNews: boolean;
  marketEvents: boolean;
  priceLevels: boolean;
  morning: { enabled: boolean; time: string };
  evening: { enabled: boolean; time: string };
  priceAlerts: PriceAlert[];
};

export type PushStatus =
  | "unsupported" // this browser cannot receive web push
  | "needs-install" // iPhone/iPad: only works from the Home Screen app
  | "server-off" // server has no push keys
  | "blocked" // the user denied permission
  | "off"
  | "on";

const SETTINGS_KEY = "nexus-notify-settings:v1";
const CHANGED = "nexus-notify-changed";

export const DEFAULT_SETTINGS: NotifySettings = {
  bigMoves: true,
  majorNews: true,
  marketEvents: true,
  priceLevels: true,
  morning: { enabled: true, time: "07:30" },
  evening: { enabled: false, time: "21:00" },
  priceAlerts: [],
};

export function getNotifySettings(): NotifySettings {
  try {
    const saved = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) ?? "null");
    return saved ? { ...DEFAULT_SETTINGS, ...saved } : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function storeSettings(settings: NotifySettings) {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage blocked: settings last for this visit only.
  }
  window.dispatchEvent(new Event(CHANGED));
}

export function isPushSupported() {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

function isIos() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function isInstalled() {
  return window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { "content-type": "application/json", ...buildAccessHeaders(), ...(init?.headers ?? {}) },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body?.error?.message ?? `Request failed (${response.status})`);
  return body as T;
}

function base64UrlToUint8Array(value: string) {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const raw = atob((value + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (char) => char.charCodeAt(0));
}

async function currentSubscription() {
  if (!isPushSupported()) return null;
  const registration = await navigator.serviceWorker.ready;
  return registration.pushManager.getSubscription();
}

function payload(subscription: PushSubscription, settings: NotifySettings) {
  return JSON.stringify({
    subscription: subscription.toJSON(),
    settings: {
      ...settings,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      watchlist: getWatchlist(),
    },
  });
}

/** Re-sends this device's settings to the server. Safe to call often. */
export async function syncDevice() {
  if (!isPushSupported() || Notification.permission !== "granted") return null;
  const subscription = await currentSubscription();
  if (!subscription) return null;
  return api<{ triggered: string[] }>("/api/push/subscribe", { method: "POST", body: payload(subscription, getNotifySettings()) });
}

export async function enableNotifications() {
  const key = await api<{ enabled: boolean; publicKey: string | null }>("/api/push/key");
  if (!key.enabled || !key.publicKey) throw new Error("Notifications aren't set up on the server yet.");

  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Notifications are blocked. Allow them for NEXUS in your device settings.");

  const registration = await navigator.serviceWorker.ready;
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToUint8Array(key.publicKey) }));

  await api("/api/push/subscribe", { method: "POST", body: payload(subscription, getNotifySettings()) });
  window.dispatchEvent(new Event(CHANGED));
}

export async function disableNotifications() {
  const subscription = await currentSubscription();
  if (subscription) {
    await api("/api/push/unsubscribe", { method: "POST", body: JSON.stringify({ endpoint: subscription.endpoint }) }).catch(() => undefined);
    await subscription.unsubscribe().catch(() => undefined);
  }
  window.dispatchEvent(new Event(CHANGED));
}

export async function sendTestNotification() {
  const subscription = await currentSubscription();
  if (!subscription) throw new Error("Turn notifications on first.");
  await api("/api/push/test", { method: "POST", body: JSON.stringify({ endpoint: subscription.endpoint }) });
}

async function readStatus(): Promise<PushStatus> {
  if (!isPushSupported()) return isIos() && !isInstalled() ? "needs-install" : "unsupported";
  if (isIos() && !isInstalled()) return "needs-install";
  try {
    const key = await api<{ enabled: boolean }>("/api/push/key");
    if (!key.enabled) return "server-off";
  } catch {
    return "server-off";
  }
  if (Notification.permission === "denied") return "blocked";
  const subscription = await currentSubscription();
  return subscription && Notification.permission === "granted" ? "on" : "off";
}

let syncTimer: number | undefined;
function scheduleSync() {
  window.clearTimeout(syncTimer);
  syncTimer = window.setTimeout(() => void syncDevice().catch(() => undefined), 600);
}

/** Saves settings locally and pushes them to the server (debounced). */
export function updateNotifySettings(update: (current: NotifySettings) => NotifySettings) {
  storeSettings(update(getNotifySettings()));
  scheduleSync();
}

function currentTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/**
 * Keeps the server in step with this device: on start, whenever the watchlist changes, and when the
 * phone's time zone changes (iOS sets it from location when travelling), so reminders and the
 * 08:00 earnings heads-up stay on local time.
 */
export function startPushSync() {
  if (!isPushSupported()) return () => undefined;
  let syncedZone = currentTimeZone();
  scheduleSync();

  const onReturn = () => {
    if (document.visibilityState !== "visible") return;
    const zone = currentTimeZone();
    if (zone !== syncedZone) {
      syncedZone = zone;
      scheduleSync();
    }
  };

  window.addEventListener("nexus-watchlist-changed", scheduleSync);
  document.addEventListener("visibilitychange", onReturn);
  window.addEventListener("focus", onReturn);
  return () => {
    window.removeEventListener("nexus-watchlist-changed", scheduleSync);
    document.removeEventListener("visibilitychange", onReturn);
    window.removeEventListener("focus", onReturn);
  };
}

/** Status, settings and which price alerts have already fired, for the Settings screen. */
export function usePushState() {
  const [status, setStatus] = useState<PushStatus | "checking">("checking");
  const [settings, setSettings] = useState<NotifySettings>(() => getNotifySettings());
  const [triggered, setTriggered] = useState<string[]>([]);

  const refresh = useCallback(async () => {
    setSettings(getNotifySettings());
    const next = await readStatus();
    setStatus(next);
    if (next === "on") {
      const subscription = await currentSubscription();
      if (subscription) {
        const state = await api<{ triggered: string[] }>("/api/push/state", {
          method: "POST",
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        }).catch(() => ({ triggered: [] }));
        setTriggered(state.triggered);
      }
    }
  }, []);

  useEffect(() => {
    void refresh();
    window.addEventListener(CHANGED, refresh);
    return () => window.removeEventListener(CHANGED, refresh);
  }, [refresh]);

  return { status, settings, triggered, refresh };
}
