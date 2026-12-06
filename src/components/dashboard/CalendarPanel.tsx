import { CalendarDays, Landmark, LineChart, Star, Users } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { getCalendarData, type CalendarEvent } from "@/services/backendApi";
import { useRefreshKey } from "@/services/liveRefresh";
import { useWatchlist } from "@/services/watchlistService";

/**
 * This week's market-moving events, laid out like a race-weekend session schedule:
 * a day header, then each session with its start time, a light for how much it matters,
 * and a countdown.
 */

type Filter = "all" | "economy" | "earnings";

const KIND_LABEL: Record<CalendarEvent["kind"], string> = {
  fed: "Federal Reserve",
  inflation: "Inflation",
  jobs: "Jobs",
  earnings: "Earnings",
};

const KIND_ICON: Record<CalendarEvent["kind"], typeof Landmark> = {
  fed: Landmark,
  inflation: LineChart,
  jobs: Users,
  earnings: Star,
};

export function useCalendar(days = 14) {
  const watchlist = useWatchlist();
  const refreshKey = useRefreshKey("news");
  const [events, setEvents] = useState<CalendarEvent[] | null>(null);
  const [error, setError] = useState("");
  const key = watchlist.join(",");

  useEffect(() => {
    let active = true;
    getCalendarData(watchlist, days)
      .then((response) => {
        if (!active) return;
        setEvents(response.data.events);
        setError(response.meta?.error ?? "");
      })
      .catch(() => {
        if (active) setError("The calendar couldn't load. NEXUS will try again shortly.");
      });
    return () => {
      active = false;
    };
    // key stands in for the watchlist array.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, days, refreshKey]);

  return { events, error, watchlist };
}

function useNow(everyMs = 60_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), everyMs);
    return () => window.clearInterval(id);
  }, [everyMs]);
  return now;
}

export function CalendarPanel() {
  const { events, error, watchlist } = useCalendar(14);
  const [filter, setFilter] = useState<Filter>("all");
  const now = useNow();

  const visible = useMemo(
    () =>
      (events ?? []).filter((event) =>
        filter === "all" ? true : filter === "earnings" ? event.kind === "earnings" : event.kind !== "earnings",
      ),
    [events, filter],
  );

  const days = useMemo(() => {
    const groups = new Map<string, CalendarEvent[]>();
    visible.forEach((event) => {
      const key = new Date(event.at).toLocaleDateString("en-CA");
      groups.set(key, [...(groups.get(key) ?? []), event]);
    });
    return [...groups.entries()];
  }, [visible]);

  return (
    <section aria-labelledby="calendar-title" className="min-w-0">
      <div className="mb-4 flex min-w-0 flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-display text-sm font-semibold text-muted-foreground">
            <CalendarDays className="size-4" />
            Next two weeks
          </p>
          <h2 id="calendar-title" className="mt-1 font-display text-xl font-semibold text-foreground">
            What could move markets
          </h2>
        </div>
        <div role="group" aria-label="Filter events" className="flex border border-nexus-line">
          {(["all", "economy", "earnings"] as Filter[]).map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={filter === item}
              onClick={() => setFilter(item)}
              className={cn(
                "px-3 py-1.5 font-display text-xs font-semibold capitalize transition-colors",
                filter === item ? "bg-primary text-white" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      {error ? <p className="mb-3 text-sm text-nexus-ember">{error}</p> : null}

      {events === null ? (
        <div className="glass-card h-40 animate-pulse motion-reduce:animate-none" aria-label="Loading calendar" />
      ) : !days.length ? (
        <p className="glass-card p-5 text-sm text-muted-foreground">
          Nothing major scheduled in the next two weeks{filter !== "all" ? " for this filter" : ""}.
        </p>
      ) : (
        <div className="grid gap-5">
          {days.map(([day, items]) => (
            <div key={day} className="glass-card min-w-0">
              <h3 className="flex items-baseline justify-between gap-3 border-b border-nexus-line px-4 py-3 sm:px-5">
                <span className="font-display text-lg font-bold italic uppercase text-white">{dayLabel(day, now)}</span>
                <span className="font-display text-xs font-semibold text-muted-foreground">
                  {items.length} {items.length === 1 ? "event" : "events"}
                </span>
              </h3>
              <ul>
                {items.map((event) => (
                  <EventRow key={event.id} event={event} now={now} watched={!!event.symbol && watchlist.includes(event.symbol)} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      <p className="mt-3 text-xs leading-5 text-muted-foreground">
        Times shown in your time zone. Sources: U.S. Bureau of Labor Statistics, Federal Reserve, Finnhub (earnings for your US watchlist names and big tech).
      </p>
    </section>
  );
}

function EventRow({ event, now, watched }: { event: CalendarEvent; now: number; watched: boolean }) {
  const Icon = KIND_ICON[event.kind];
  const at = Date.parse(event.at);
  const past = at < now;

  return (
    <li className={cn("relative flex min-w-0 gap-4 border-b border-nexus-line px-4 py-3 last:border-b-0 sm:px-5", past && "opacity-55")}>
      <span
        aria-hidden
        className={cn("absolute inset-y-0 left-0 w-[3px]", event.importance === "high" ? "bg-nexus-danger" : "bg-nexus-ember")}
      />
      <div className="w-[4.5rem] shrink-0">
        <p className="font-display text-base font-bold italic text-white tabular">{event.allDay ? "TBA" : timeLabel(at)}</p>
        <p className="font-display text-[0.7rem] font-semibold text-muted-foreground">{countdown(at, now)}</p>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <p className="font-display text-base font-semibold text-foreground">{event.title}</p>
          {watched ? (
            <span className="flex items-center gap-1 font-display text-[0.7rem] font-semibold text-nexus-ember">
              <Star className="size-3" />
              On your watchlist
            </span>
          ) : null}
        </div>
        <p className="mt-0.5 flex items-center gap-1.5 font-display text-xs font-semibold text-muted-foreground">
          <Icon className="size-3.5" />
          {KIND_LABEL[event.kind]}
          {event.importance === "high" ? <span className="text-nexus-danger">High impact</span> : null}
        </p>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">{event.detail}</p>
      </div>
    </li>
  );
}

/** Compact "Coming up" strip for the Brief tab: the next few high-impact events this week. */
export function NextUpStrip({ onOpen }: { onOpen: () => void }) {
  const { events } = useCalendar(7);
  const now = useNow();
  const next = (events ?? []).filter((event) => event.importance === "high" && Date.parse(event.at) > now - 30 * 60_000).slice(0, 3);
  if (!next.length) return null;

  return (
    <section aria-label="Coming up" className="glass-card min-w-0 p-3 sm:p-4">
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 font-display text-sm font-semibold text-muted-foreground">
          <CalendarDays className="size-4" />
          Coming up
        </p>
        <button type="button" onClick={onOpen} className="font-display text-xs font-semibold text-muted-foreground hover:text-white">
          Full calendar
        </button>
      </div>
      <ul className="grid min-w-0 border border-nexus-line sm:grid-cols-3">
        {next.map((event) => {
          const at = Date.parse(event.at);
          return (
            <li key={event.id} className="min-w-0 border-b border-nexus-line px-3 py-2.5 last:border-b-0 sm:border-b-0 sm:border-r sm:last:border-r-0">
              <p className="font-display text-xs font-semibold text-muted-foreground">
                {shortDay(at, now)} {event.allDay ? "" : timeLabel(at)}
              </p>
              <p className="mt-0.5 truncate font-display text-sm font-semibold text-foreground">{event.title}</p>
              <p className="font-display text-xs font-bold italic text-nexus-champagne">{countdown(at, now)}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function timeLabel(ms: number) {
  return new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
}

function dayLabel(isoDay: string, now: number) {
  const today = new Date(now).toLocaleDateString("en-CA");
  const tomorrow = new Date(now + 86_400_000).toLocaleDateString("en-CA");
  const date = new Date(`${isoDay}T12:00:00`);
  const named = date.toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" });
  if (isoDay === today) return `Today, ${named}`;
  if (isoDay === tomorrow) return `Tomorrow, ${named}`;
  return named;
}

function shortDay(ms: number, now: number) {
  const day = new Date(ms).toLocaleDateString("en-CA");
  if (day === new Date(now).toLocaleDateString("en-CA")) return "Today";
  if (day === new Date(now + 86_400_000).toLocaleDateString("en-CA")) return "Tomorrow";
  return new Date(ms).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
}

function countdown(at: number, now: number) {
  const diff = at - now;
  if (diff <= 0) return diff > -3 * 3600_000 ? "Just released" : "Done";
  const minutes = Math.round(diff / 60_000);
  if (minutes < 60) return `in ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `in ${hours} h`;
  const days = Math.round(hours / 24);
  return `in ${days} day${days === 1 ? "" : "s"}`;
}
