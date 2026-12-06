import { motion } from "framer-motion";
import { useLayoutEffect, useRef, type RefObject } from "react";
import { Clock3, FileText, Gauge, RadioTower } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useGreeting } from "@/lib/greeting";
import { formatLocalTime } from "@/lib/utils";
import type { BriefingMode, GeneratedBriefing } from "@/types/intel";

type DailyBriefHeroProps = {
  briefing: GeneratedBriefing | null;
  mode: BriefingMode;
};

export function DailyBriefHero({ briefing, mode }: DailyBriefHeroProps) {
  const generatedTime = briefing ? withDay(briefing.generatedAt) : "";
  const activeMode = briefing?.mode ?? mode;
  const briefStatus = briefing ? "Generated" : "Ready";
  const dataQuality = shortQuality(briefing?.dataQuality);
  const generatedLabel = briefing ? generatedTime : "Not yet";
  const { dayPart } = useGreeting();
  const dayPartLabel = dayPart.charAt(0).toUpperCase() + dayPart.slice(1);
  const ref = useRef<HTMLElement>(null);
  const extraRef = useRef<HTMLDivElement>(null);
  useFillToTabBar(ref, extraRef);
  const summary = briefing ? sectionText(briefing, "Executive Summary") : "";
  const watchItems = briefing ? sectionItems(briefing, "Action List For The Day").slice(0, 3) : [];

  return (
    <motion.section
      ref={ref}
      className="glass-card nexus-kerb relative flex flex-col overflow-hidden p-4 pl-5 sm:p-8 sm:pl-10"
      initial={{ opacity: 0, scale: 0.985 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.45 }}
    >
      <div aria-hidden className="pointer-events-none absolute -right-10 -top-10 h-56 w-80 bg-[repeating-linear-gradient(-62deg,rgba(255,30,45,0.14)_0_2px,transparent_2px_14px)] [mask-image:radial-gradient(closest-side,#000,transparent)]" />
      {/* min-h-0 and a shrinkable row let the summary area give up space instead of growing the block. */}
      <div className="grid min-h-0 min-w-0 flex-1 auto-rows-[minmax(0,1fr)] gap-4 sm:auto-rows-auto sm:gap-6 xl:grid-cols-[1.35fr_0.65fr]">
        <div className="flex min-h-0 min-w-0 flex-col">
          <div className="mb-3 flex flex-wrap items-center gap-2 sm:mb-4">
            <Badge>{dayPartLabel} brief</Badge>
            <Badge variant={briefing ? "default" : "secondary"}>{briefing ? "Brief generated" : "Ready to generate"}</Badge>
          </div>
          <h2 className="nexus-text-gradient break-words text-[1.65rem] uppercase leading-[0.95] sm:text-6xl">
            {briefing ? briefing.headline : "Start the Daily Command Brief."}
          </h2>
          {briefing ? null : (
            <p className="mt-3 max-w-3xl text-sm leading-6 text-muted-foreground sm:mt-4 sm:text-base">
              Generate the brief to see what changed, what matters, and the next action.
            </p>
          )}

          {/* Phones: the room left above the tab bar shows the summary and what to watch, faded at the
              bottom if it runs out of space (never cut mid-line without a fade). */}
          {briefing && (summary || watchItems.length) ? (
            <div
              ref={extraRef}
              className="relative mt-3 min-h-0 flex-1 overflow-hidden data-[clipped=true]:[mask-image:linear-gradient(to_bottom,#000_calc(100%-2.5rem),transparent)] sm:hidden"
            >
              {summary ? <p data-fit="summary" className="text-sm leading-6 text-foreground/85">{summary}</p> : null}
              {watchItems.length ? (
                <ul className="mt-2.5 grid gap-1.5">
                  {watchItems.map((item, index) => (
                    <li key={item} data-fit="item" className="flex gap-2 text-sm leading-5 text-muted-foreground">
                      <span aria-hidden className="mt-[0.45rem] size-1.5 shrink-0 bg-primary" />
                      <span className="min-w-0 truncate">
                        {index === 0 ? <span className="font-display font-semibold text-foreground">Today: </span> : null}
                        {item}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          {/* Phones: one quiet line instead of three tall rows. */}
          {/* mt-auto: when the block is stretched to the tab bar, this line sits at its bottom edge. */}
          <p className="mt-auto flex flex-wrap gap-x-3 gap-y-1 pt-2.5 font-display text-[0.8rem] font-semibold text-muted-foreground sm:hidden">
            <span>{briefing ? `Generated ${generatedTime}` : "Not generated yet"}</span>
            <span>{formatMode(activeMode)}</span>
            {briefing ? <span>Quality <span className="text-foreground">{dataQuality}</span></span> : null}
          </p>

          <div className="mt-5 hidden border border-nexus-line sm:mt-7 sm:grid sm:grid-cols-3">
            <SignalMetric icon={RadioTower} label="Brief Status" value={briefStatus} />
            <SignalMetric icon={Gauge} label="Mode" value={formatMode(activeMode)} />
            <SignalMetric icon={FileText} label="Data Quality" value={dataQuality} />
          </div>
        </div>

        <div className="hidden min-w-0 border border-nexus-line bg-[#07090d]/70 p-5 sm:block">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-display text-sm font-semibold text-muted-foreground">Last generated</p>
              <p className="mt-2 break-words font-display text-4xl font-bold italic text-white tabular sm:text-5xl">{generatedLabel}</p>
            </div>
            <div className="flex size-12 items-center justify-center border border-nexus-line text-muted-foreground">
              <Clock3 className="size-7" />
            </div>
          </div>
          <p className="mt-4 text-sm leading-6 text-muted-foreground">
            {briefing ? "The latest command brief is ready for review." : "Generate when you are ready. NEXUS never spends credits on its own."}
          </p>
        </div>
      </div>
    </motion.section>
  );
}

/**
 * Phones and tablets: stretches the block so its bottom edge meets the bottom tab bar exactly on the
 * first screen, whatever the phone's height. It only ever grows; taller content is left as it is.
 */
function useFillToTabBar(ref: RefObject<HTMLElement | null>, extraRef: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;

    const update = () => {
      // The bottom tab bar is the fixed "Sections" nav (the desktop sidebar shares the label).
      const bar = [...document.querySelectorAll<HTMLElement>('nav[aria-label="Sections"]')].find(
        (nav) => nav.offsetHeight > 0 && getComputedStyle(nav).position === "fixed",
      );
      const extra = extraRef.current;
      if (!bar) {
        element.style.height = "";
        extra?.removeAttribute("data-clipped");
        return;
      }
      // Page position from offsets, so the entrance animation's scale doesn't skew the numbers.
      let top = 0;
      for (let node: HTMLElement | null = element; node; node = node.offsetParent as HTMLElement | null) top += node.offsetTop;
      const space = Math.floor(bar.getBoundingClientRect().top - top);
      element.style.height = space > 0 ? `${space}px` : "";
      // If even the headline and info line don't fit, let the block take its natural height instead.
      if (element.scrollHeight > element.clientHeight + 1) element.style.height = "";
      if (extra) fitExtra(extra);
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(document.body);
    window.addEventListener("resize", update);
    window.visualViewport?.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
      window.visualViewport?.removeEventListener("resize", update);
      element.style.height = "";
    };
  }, [ref, extraRef]);
}

/**
 * Shows only whole watch items that fit (the first one carries the "Today" label). Only the
 * summary itself may be cut short (on small phones), and then its last line fades out.
 */
function fitExtra(extra: HTMLElement) {
  const limit = extra.clientHeight;
  const fits = (node: HTMLElement) => node.offsetTop + node.offsetHeight <= limit + 1;
  const items = [...extra.querySelectorAll<HTMLElement>('[data-fit="item"]')];
  items.forEach((item) => (item.style.visibility = fits(item) ? "" : "hidden"));
  const summary = extra.querySelector<HTMLElement>('[data-fit="summary"]');
  extra.dataset.clipped = String(Boolean(summary && !fits(summary)));
}

function sectionItems(briefing: GeneratedBriefing, title: string) {
  return briefing.sections.find((section) => section.title === title)?.items.filter(Boolean) ?? [];
}

function sectionText(briefing: GeneratedBriefing, title: string) {
  return sectionItems(briefing, title)
    .join(" ")
    .replace(/\s*Confidence\s*\/\s*Data Quality:[^.]*\.?/gi, "")
    .trim();
}

/** "19:13" today, "yesterday 19:13", or "Dec 4, 19:13", so an old brief never looks fresh. */
function withDay(value: string) {
  const date = new Date(value);
  const time = formatLocalTime(date);
  if (Number.isNaN(date.getTime())) return time;
  const startOfDay = (day: Date) => new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
  const daysAgo = Math.round((startOfDay(new Date()) - startOfDay(date)) / 86_400_000);
  if (daysAgo <= 0) return time;
  if (daysAgo === 1) return `yesterday ${time}`;
  return `${new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(date)}, ${time}`;
}

/** Short label only: older saved briefs stored a whole sentence here, which broke the layout. */
function shortQuality(value?: string) {
  if (!value) return "Pending";
  if (["High", "Medium", "Low"].includes(value)) return value;
  return value.length > 12 ? "Low" : value;
}

function formatMode(mode: BriefingMode) {
  if (mode === "deep") return "Deep";
  if (mode === "quick") return "Quick";
  return "Standard";
}

function SignalMetric({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value: string }) {
  return (
    <div className="flex min-w-0 items-center justify-between gap-3 border-b border-nexus-line bg-[#07090d]/60 px-3 py-2.5 last:border-b-0 sm:block sm:border-b-0 sm:border-r sm:p-4 sm:last:border-r-0">
      <div className="flex shrink-0 items-center gap-2 font-display text-sm font-semibold text-muted-foreground">
        <Icon className="size-4 text-muted-foreground" />
        <span className="min-w-0 break-words">{label}</span>
      </div>
      <p className="min-w-0 break-words text-right font-display text-base font-bold italic text-white sm:mt-2 sm:text-left sm:text-3xl">{value}</p>
    </div>
  );
}
