import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatSigned(value: number, suffix = "%") {
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(2)}${suffix}`;
}

export function formatCompact(value: number) {
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

export function formatTime(date = new Date()) {
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

export function formatLocalTime(value: string | Date = new Date()) {
  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return typeof value === "string" ? value : "";
  }

  // 24-hour everywhere in NEXUS: "19:16", never "7:16 PM".
  return new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

export function formatPublishedTime(value?: string) {
  if (!value) return "time unavailable";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "time unavailable";

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

export function formatCoveredBy(source?: string, coveredBy?: string[], maxSources = 3) {
  const alternateSources = [...new Set((coveredBy ?? []).filter((item) => item && item !== source))];

  if (!alternateSources.length) return "";

  const visibleSources = alternateSources.slice(0, maxSources);
  const hiddenCount = alternateSources.length - visibleSources.length;
  const suffix = hiddenCount > 0 ? ` +${hiddenCount} more` : "";

  return `Also covered by ${visibleSources.join(", ")}${suffix}`;
}
