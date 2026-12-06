import { useEffect, useState } from "react";

/**
 * Time-of-day greeting shared by the dashboard header, the generated brief and the spoken brief,
 * so all three always say the same thing.
 *
 * Morning 5:00–11:59, afternoon 12:00–16:59, evening 17:00–4:59 (late night reads as evening,
 * not "good morning" at 2 a.m.).
 */

export const USER_NAME = "Ram";

export type DayPart = "morning" | "afternoon" | "evening";

export function getDayPart(date: Date = new Date()): DayPart {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  return "evening";
}

/** "Good morning" / "Good afternoon" / "Good evening". */
export function getGreetingWords(date: Date = new Date()) {
  return `Good ${getDayPart(date)}`;
}

/** "Good morning, Ram" */
export function getGreeting(date: Date = new Date(), name = USER_NAME) {
  return `${getGreetingWords(date)}, ${name}`;
}

/**
 * Current greeting that updates on its own: every minute while the app is open, and immediately when
 * the app comes back to the foreground (an installed PWA is often resumed hours later, not reloaded).
 */
export function useGreeting(name = USER_NAME) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const refresh = () => setNow(new Date());
    const timer = window.setInterval(refresh, 60_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, []);

  return {
    now,
    dayPart: getDayPart(now),
    greeting: getGreeting(now, name),
    dateLabel: new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(now),
  };
}
