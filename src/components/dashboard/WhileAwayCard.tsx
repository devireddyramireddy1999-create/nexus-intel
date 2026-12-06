import { AlertTriangle, ArrowDownRight, ArrowUpRight, BellRing, Check, Newspaper } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatLocalTime } from "@/lib/utils";
import { cn } from "@/lib/utils";
import { getAwaySummary, markVisit, type AwaySummary } from "@/services/awayService";
import { useRefreshKey } from "@/services/liveRefresh";

/** Catch-up card shown at the top of the Brief tab after the user has been away 30+ minutes. */
export function WhileAwayCard() {
  const refreshKey = useRefreshKey("markets", "crypto", "news");
  const [summary, setSummary] = useState<AwaySummary | null>(() => getAwaySummary());
  const [dismissed, setDismissed] = useState(false);

  // Recompute as fresh prices arrive, and when an installed app is brought back to the front.
  useEffect(() => {
    if (!dismissed) setSummary(getAwaySummary());
  }, [refreshKey, dismissed]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      setDismissed(false);
      setSummary(getAwaySummary());
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  if (!summary || dismissed) return null;

  const dismiss = () => {
    markVisit();
    setDismissed(true);
  };

  return (
    <section aria-labelledby="while-away-title" className="glass-card nexus-kerb min-w-0 p-4 pl-6 sm:p-5 sm:pl-8">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="while-away-title" className="font-display text-xl font-bold italic uppercase text-white">
            While you were away
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Since {formatLocalTime(new Date(summary.since))}, {formatAway(Date.now() - summary.since)} ago.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={dismiss}>
          <Check />
          Got it
        </Button>
      </div>

      <div className="mt-4 grid min-w-0 gap-4 lg:grid-cols-3">
        {summary.moves.length ? (
          <div className="min-w-0">
            <p className="mb-2 font-display text-sm font-semibold text-muted-foreground">Prices that moved</p>
            <ul className="border border-nexus-line">
              {summary.moves.map((move) => {
                const up = move.changePct >= 0;
                return (
                  <li key={move.symbol} className="flex items-center justify-between gap-3 border-b border-nexus-line px-3 py-2 last:border-b-0">
                    <span className="min-w-0">
                      <span className="font-display text-sm font-bold text-white">{move.symbol}</span>
                      <span className="ml-2 truncate text-xs text-muted-foreground">{move.name}</span>
                    </span>
                    <span className={cn("flex shrink-0 items-center gap-1 font-display text-sm font-bold italic tabular", up ? "text-nexus-good" : "text-nexus-danger")}>
                      {up ? <ArrowUpRight className="size-4" /> : <ArrowDownRight className="size-4" />}
                      {up ? "+" : ""}
                      {move.changePct.toFixed(2)}%
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        {summary.alerts.length ? (
          <div className="min-w-0">
            <p className="mb-2 font-display text-sm font-semibold text-muted-foreground">New alerts</p>
            <ul className="border border-nexus-line">
              {summary.alerts.map((alert) => {
                const high = alert.severity === "High" || alert.severity === "Critical";
                const Icon = high ? AlertTriangle : BellRing;
                return (
                  <li key={alert.id} className="flex items-start gap-2 border-b border-nexus-line px-3 py-2 last:border-b-0">
                    <Icon className={cn("mt-0.5 size-4 shrink-0", high ? "text-nexus-danger" : "text-nexus-ember")} />
                    <span className="min-w-0 text-sm text-foreground">{alert.title}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        {summary.stories.length ? (
          <div className="min-w-0">
            <p className="mb-2 font-display text-sm font-semibold text-muted-foreground">New headlines</p>
            <ul className="border border-nexus-line">
              {summary.stories.map((story) => (
                <li key={story.id} className="flex items-start gap-2 border-b border-nexus-line px-3 py-2 last:border-b-0">
                  <Newspaper className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0">
                    <span className="block text-sm leading-5 text-foreground">{story.title}</span>
                    {story.source ? <span className="text-xs text-muted-foreground">{story.source}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </section>
  );
}

function formatAway(ms: number) {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ${minutes % 60 ? `${minutes % 60} min` : ""}`.trim();
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"}`;
}
