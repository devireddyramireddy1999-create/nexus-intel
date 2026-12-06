import { Bell, BellOff, Loader2, Plus, Send, X } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  disableNotifications,
  enableNotifications,
  sendTestNotification,
  updateNotifySettings,
  usePushState,
  type NotifySettings,
} from "@/services/pushClient";
import { isValidSymbol, normalizeSymbol } from "@/services/watchlistService";

export function NotificationsCard() {
  const { status, settings, triggered } = usePushState();
  const [busy, setBusy] = useState<"" | "enable" | "disable" | "test">("");
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const on = status === "on";

  const run = async (kind: "enable" | "disable" | "test", action: () => Promise<void>, success: string) => {
    setBusy(kind);
    setMessage(null);
    try {
      await action();
      setMessage({ tone: "ok", text: success });
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : "Something went wrong. Try again." });
    } finally {
      setBusy("");
    }
  };

  const set = (patch: Partial<NotifySettings>) => updateNotifySettings((current) => ({ ...current, ...patch }));

  return (
    <Card className="mt-5">
      <CardHeader>
        <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="mb-2 flex items-center gap-2 font-display text-sm font-semibold text-muted-foreground">
              <Bell className="size-4" />
              Notifications
            </div>
            <CardTitle>Stay updated when NEXUS is closed</CardTitle>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">{statusText(status)}</p>
          </div>
          {status === "off" || status === "on" ? (
            on ? (
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" disabled={!!busy} onClick={() => run("test", sendTestNotification, "Test sent. It should arrive in a few seconds.")}>
                  {busy === "test" ? <Loader2 className="animate-spin" /> : <Send />}
                  Send test
                </Button>
                <Button variant="ghost" disabled={!!busy} onClick={() => run("disable", disableNotifications, "Notifications are off on this device.")}>
                  {busy === "disable" ? <Loader2 className="animate-spin" /> : <BellOff />}
                  Turn off
                </Button>
              </div>
            ) : (
              <Button disabled={!!busy} onClick={() => run("enable", enableNotifications, "Notifications are on. Send a test to check.")}>
                {busy === "enable" ? <Loader2 className="animate-spin" /> : <Bell />}
                Turn on notifications
              </Button>
            )
          ) : null}
        </div>
        {message ? (
          <p className={cn("mt-3 text-sm", message.tone === "ok" ? "text-nexus-good" : "text-nexus-ember")} role="status">
            {message.text}
          </p>
        ) : null}
      </CardHeader>

      <CardContent>
        <div className="grid gap-0 border border-nexus-line">
          <SettingRow title="Big moves" detail="A market, coin or watchlist symbol moves 3% or more in a day (crypto 5%, USD/INR 1%).">
            <Switch label="Big moves" checked={settings.bigMoves} onChange={(value) => set({ bigMoves: value })} />
          </SettingRow>
          <SettingRow title="Major news" detail="Critical stories, or high-risk ones several outlets are covering. Up to 3 a day, never between 22:30 and 07:00.">
            <Switch label="Major news" checked={settings.majorNews} onChange={(value) => set({ majorNews: value })} />
          </SettingRow>
          <SettingRow title="Market events" detail="About 30 minutes before CPI, the jobs report and Fed decisions, and at 08:00 on days a watchlist company reports earnings.">
            <Switch label="Market events" checked={settings.marketEvents} onChange={(value) => set({ marketEvents: value })} />
          </SettingRow>
          <SettingRow title="Your price levels" detail="When a symbol crosses a level you set below.">
            <Switch label="Your price levels" checked={settings.priceLevels} onChange={(value) => set({ priceLevels: value })} />
          </SettingRow>
          <SettingRow title="Morning brief reminder" detail="A nudge to open NEXUS and generate today's brief.">
            <TimeSetting
              label="Morning reminder"
              value={settings.morning}
              onChange={(morning) => set({ morning })}
            />
          </SettingRow>
          <SettingRow title="Evening debrief reminder" detail="A nudge to close the day with your debrief.">
            <TimeSetting label="Evening reminder" value={settings.evening} onChange={(evening) => set({ evening })} />
          </SettingRow>
        </div>

        <PriceLevels settings={settings} triggered={triggered} onChange={(priceAlerts) => set({ priceAlerts })} />
      </CardContent>
    </Card>
  );
}

function statusText(status: ReturnType<typeof usePushState>["status"]) {
  switch (status) {
    case "checking":
      return "Checking this device…";
    case "on":
      return "On for this device. NEXUS checks prices and news every 2 minutes and tells you what matters.";
    case "off":
      return "Get big moves, major news, your price levels and daily reminders on this device, even when the app is closed.";
    case "needs-install":
      return "On iPhone and iPad, notifications only work from the Home Screen app. In Safari tap Share, then Add to Home Screen, and open NEXUS from there.";
    case "blocked":
      return "Notifications are blocked for NEXUS. Allow them in your device or browser settings, then come back here.";
    case "server-off":
      return "Notifications aren't set up on the server yet. Add the VAPID keys to the server's environment and restart it.";
    default:
      return "This browser can't receive notifications. Try Safari on iPhone (from the Home Screen), Chrome, Edge or Firefox.";
  }
}

function SettingRow({ title, detail, children }: { title: string; detail: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 items-center justify-between gap-4 border-b border-nexus-line p-3 last:border-b-0 sm:p-4">
      <div className="min-w-0">
        <p className="font-display text-sm font-semibold text-foreground">{title}</p>
        <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{detail}</p>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn("relative h-6 w-11 shrink-0 border transition-colors", checked ? "border-primary bg-primary" : "border-nexus-line bg-nexus-raised")}
    >
      <span
        aria-hidden
        className={cn("absolute top-0.5 h-[18px] w-[18px] bg-white transition-[left] motion-reduce:transition-none", checked ? "left-[22px]" : "left-0.5")}
      />
    </button>
  );
}

function TimeSetting({
  label,
  value,
  onChange,
}: {
  label: string;
  value: { enabled: boolean; time: string };
  onChange: (value: { enabled: boolean; time: string }) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      {/* A list rather than <input type="time">: iPhone always draws that picker in 12-hour AM/PM. */}
      <select
        aria-label={`${label} time`}
        value={value.time}
        onChange={(event) => onChange({ ...value, time: event.target.value })}
        className="h-9 w-[5.5rem] border border-nexus-line bg-[#090c11] px-2 font-display text-sm text-foreground tabular outline-none focus-visible:border-primary"
      >
        {timeOptions(value.time).map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
      <Switch label={label} checked={value.enabled} onChange={(enabled) => onChange({ ...value, enabled })} />
    </div>
  );
}

/** 00:00 to 23:45 in 15-minute steps, plus the saved time if it is in between (e.g. 07:20). */
function timeOptions(current: string) {
  const options = Array.from({ length: 96 }, (_, index) => {
    const hours = String(Math.floor(index / 4)).padStart(2, "0");
    const minutes = String((index % 4) * 15).padStart(2, "0");
    return `${hours}:${minutes}`;
  });
  return options.includes(current) ? options : [...options, current].sort();
}

function PriceLevels({
  settings,
  triggered,
  onChange,
}: {
  settings: NotifySettings;
  triggered: string[];
  onChange: (alerts: NotifySettings["priceAlerts"]) => void;
}) {
  const [symbol, setSymbol] = useState("");
  const [direction, setDirection] = useState<"above" | "below">("above");
  const [price, setPrice] = useState("");
  const [error, setError] = useState("");

  const add = (event: FormEvent) => {
    event.preventDefault();
    const normalized = normalizeSymbol(symbol);
    const level = Number(price.replace(/,/g, ""));
    if (!isValidSymbol(normalized)) return setError("Enter a symbol like BTC, NVDA, XAU or ^NSEI.");
    if (!Number.isFinite(level) || level <= 0) return setError("Enter the price as a number, like 45000.");
    if (settings.priceAlerts.length >= 20) return setError("You can keep up to 20 price levels.");
    setError("");
    onChange([...settings.priceAlerts, { id: crypto.randomUUID(), symbol: normalized, direction, price: level }]);
    setSymbol("");
    setPrice("");
  };

  return (
    <div className="mt-5">
      <p className="font-display text-sm font-semibold text-foreground">Price levels</p>
      <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
        Works for the core symbols (SPX, NDX, XAU, WTI, USDINR, BTC, ETH, SOL) and anything on your watchlist. Each level notifies once.
      </p>

      <form onSubmit={add} className="mt-3 flex flex-wrap gap-2">
        <label className="sr-only" htmlFor="level-symbol">Symbol</label>
        <Input id="level-symbol" value={symbol} onChange={(event) => setSymbol(event.target.value)} placeholder="Symbol, e.g. BTC" autoCapitalize="characters" autoCorrect="off" spellCheck={false} className="h-10 w-36" />
        <label className="sr-only" htmlFor="level-direction">Direction</label>
        <select
          id="level-direction"
          value={direction}
          onChange={(event) => setDirection(event.target.value as "above" | "below")}
          className="h-10 border border-nexus-line bg-[#090c11] px-2 text-sm text-foreground outline-none focus-visible:border-primary"
        >
          <option value="above">rises above</option>
          <option value="below">falls below</option>
        </select>
        <label className="sr-only" htmlFor="level-price">Price</label>
        <Input id="level-price" value={price} onChange={(event) => setPrice(event.target.value)} placeholder="Price" inputMode="decimal" className="h-10 w-32" />
        <Button type="submit" variant="secondary" disabled={!symbol.trim() || !price.trim()}>
          <Plus />
          Add level
        </Button>
      </form>
      {error ? <p className="mt-2 text-sm text-nexus-ember">{error}</p> : null}

      {settings.priceAlerts.length ? (
        <ul className="mt-3 border border-nexus-line">
          {settings.priceAlerts.map((alert) => {
            const fired = triggered.includes(alert.id);
            return (
              <li key={alert.id} className="flex items-center justify-between gap-3 border-b border-nexus-line px-3 py-2 last:border-b-0">
                <span className="min-w-0 text-sm text-foreground">
                  <span className="font-display font-bold text-white">{alert.symbol}</span> {alert.direction === "above" ? "rises above" : "falls below"}{" "}
                  <span className="tabular">{alert.price.toLocaleString()}</span>
                  {fired ? <span className="ml-2 font-display text-xs font-semibold text-nexus-good">Notified</span> : null}
                </span>
                <button
                  type="button"
                  onClick={() => onChange(settings.priceAlerts.filter((item) => item.id !== alert.id))}
                  aria-label={`Remove ${alert.symbol} ${alert.direction} ${alert.price}`}
                  className="flex size-8 items-center justify-center text-muted-foreground hover:text-white"
                >
                  <X className="size-4" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

