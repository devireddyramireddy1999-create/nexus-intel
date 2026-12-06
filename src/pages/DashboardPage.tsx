import { useEffect, useRef, useState } from "react";
import { CalendarDays, ChartCandlestick, Flag, MoonStar, Newspaper, Pause, Play, Scale, Siren, Square, Sun, Sunrise } from "lucide-react";
import { BriefAudioPlayer } from "@/components/dashboard/BriefAudioPlayer";
import { BriefingOutput } from "@/components/dashboard/BriefingOutput";
import { CommandBar } from "@/components/dashboard/CommandBar";
import { DailyBriefHero } from "@/components/dashboard/DailyBriefHero";
import { CarryForwardCard, EndOfDayDebriefCard } from "@/components/dashboard/EndOfDayDebriefCard";
import { MarketSnapshot } from "@/components/dashboard/MarketSnapshot";
import { NexusJudgmentCard } from "@/components/dashboard/NexusJudgmentCard";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { PersonalReadCard } from "@/components/dashboard/PersonalReadCard";
import { RiskMeter } from "@/components/dashboard/RiskMeter";
import { SmartAlertsCard } from "@/components/dashboard/SmartAlertsCard";
import { TopStories } from "@/components/dashboard/TopStories";
import { cn, formatLocalTime } from "@/lib/utils";
import { briefingService } from "@/services/briefingService";
import { useBriefingSpeech, type BriefingSpeech } from "@/services/briefingSpeech";
import { CHANGE_INTELLIGENCE_EVENT, getChangeInsights } from "@/services/changeIntelligenceService";
import { getPersonalContext } from "@/services/personalContextService";
import type { BriefingMode, ChangeInsight, GeneratedBriefing } from "@/types/intel";
import { Freshness } from "@/components/ui/freshness";
import { WatchlistPanel } from "@/components/dashboard/WatchlistPanel";
import { WhileAwayCard } from "@/components/dashboard/WhileAwayCard";
import { CalendarPanel, NextUpStrip } from "@/components/dashboard/CalendarPanel";
import { getGreeting, useGreeting, type DayPart } from "@/lib/greeting";

const savedBriefingKey = "nexus-intel-last-briefing";

export function DashboardPage() {
  const [mode, setMode] = useState<BriefingMode>(() => readSavedBriefing()?.mode ?? "standard");
  const [briefing, setBriefing] = useState<GeneratedBriefing | null>(() => readSavedBriefing());
  const [commandError, setCommandError] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSavedBriefing, setIsSavedBriefing] = useState(() => Boolean(readSavedBriefing()));
  const [copied, setCopied] = useState(false);
  const [changeInsights, setChangeInsights] = useState<ChangeInsight[]>(() => getChangeInsights());
  const [section, setSection] = useDashboardSection();
  const { greeting, dayPart, dateLabel } = useGreeting();

  useEffect(() => {
    const handleChangeIntelligence = () => {
      setChangeInsights(getChangeInsights());
    };

    window.addEventListener(CHANGE_INTELLIGENCE_EVENT, handleChangeIntelligence);
    return () => window.removeEventListener(CHANGE_INTELLIGENCE_EVENT, handleChangeIntelligence);
  }, []);

  const generateBriefing = async (command: string, options: { localGreeting?: string } = {}) => {
    setIsGenerating(true);
    setCommandError("");
    setCopied(false);

    try {
      const nextBriefing = await briefingService.generateDailyBriefing({
        mode,
        command,
        localGreeting: options.localGreeting,
        personalContext: getPersonalContext(),
      });
      setBriefing(nextBriefing);
      setIsSavedBriefing(false);
      saveBriefing(nextBriefing);
    } catch {
      setCommandError("The briefing service could not generate a briefing from the current data source.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCommand = async (command: string) => {
    const normalized = normalizeCommand(command);
    if (!normalized) {
      await handleGenerateMorningBrief();
      return;
    }

    await generateBriefing(command.trim(), { localGreeting: getLocalGreeting() });
  };

  const handleGenerateMorningBrief = async () => {
    await generateBriefing("Generate Morning Brief", { localGreeting: getLocalGreeting() });
  };

  const handleRefresh = async () => {
    await generateBriefing("Refresh Brief", { localGreeting: getLocalGreeting() });
  };

  const handleClearBrief = () => {
    clearSavedBriefing();
    setBriefing(null);
    setIsSavedBriefing(false);
    setCopied(false);
    setCommandError("");
  };

  const handleCopyBrief = async () => {
    if (!briefing) return;

    try {
      await navigator.clipboard.writeText(formatBriefingForClipboard(briefing, changeInsights));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCommandError("The brief could not be copied to the clipboard.");
    }
  };

  const topChangeInsights = selectCommandBriefInsights(changeInsights);
  const hasBriefing = Boolean(briefing);
  const speech = useBriefingSpeech(briefing, topChangeInsights);
  const commandBar = (
    <CommandBar
      hasBriefing={hasBriefing}
      mode={mode}
      onGenerateMorning={handleGenerateMorningBrief}
      onModeChange={setMode}
      onRefreshBrief={handleRefresh}
      onSubmit={handleCommand}
      isLoading={isGenerating}
    />
  );

  return (
    <>
      <PageHeader
        // The date sits in the red tag; the old one-line intro is gone so the brief starts higher on phones.
        eyebrow={dateLabel}
        title={greeting}
        icon={dayPartIcons[dayPart]}
        badge={<Freshness feeds={["markets", "crypto", "news"]} refreshable />}
      />

      <SectionTabs active={section} onChange={setSection} speech={speech} />

      <SectionPanel id="brief" active={section}>
        {/* Generate controls first, the player right under them, then the brief itself. */}
        {commandBar}
        {hasBriefing ? <BriefAudioPlayer speech={speech} /> : null}
        <WhileAwayCard />
        <DailyBriefHero briefing={briefing} mode={mode} />
        {hasBriefing || isGenerating || commandError ? (
          <BriefingOutput
            briefing={briefing}
            changeInsights={changeInsights}
            error={commandError}
            isLoading={isGenerating}
            isSavedBriefing={isSavedBriefing}
            onClear={handleClearBrief}
            copied={copied}
            onCopy={handleCopyBrief}
            onRefresh={handleRefresh}
          />
        ) : null}
        <WhatChanged insights={topChangeInsights} />
        <NextUpStrip onOpen={() => setSection("calendar")} />
      </SectionPanel>

      <SectionPanel id="judgment" active={section}>
        <NexusJudgmentCard changeInsights={changeInsights} />
        <PersonalReadCard changeInsights={changeInsights} />
      </SectionPanel>

      <SectionPanel id="alerts" active={section}>
        <SmartAlertsCard changeInsights={changeInsights} />
        <RiskMeter />
      </SectionPanel>

      <SectionPanel id="markets" active={section}>
        <WatchlistPanel compact />
        <MarketSnapshot />
      </SectionPanel>

      <SectionPanel id="news" active={section}>
        <TopStories />
      </SectionPanel>

      <SectionPanel id="calendar" active={section}>
        <CalendarPanel />
      </SectionPanel>

      <SectionPanel id="debrief" active={section}>
        <CarryForwardCard />
        <EndOfDayDebriefCard />
      </SectionPanel>
    </>
  );
}

// Ordered by urgency when the app opens: start of day, what needs attention now, what to do,
// prices, the world, what's coming, and the end-of-day loop last.
const sections = [
  { id: "brief", label: "Brief", icon: Flag },
  { id: "alerts", label: "Alerts", icon: Siren },
  { id: "judgment", label: "Judgment", icon: Scale },
  { id: "markets", label: "Markets", icon: ChartCandlestick },
  { id: "news", label: "News", icon: Newspaper },
  { id: "calendar", label: "Calendar", icon: CalendarDays },
  { id: "debrief", label: "Debrief", icon: MoonStar },
] as const;

type SectionId = (typeof sections)[number]["id"];

function readSectionFromHash(): SectionId {
  const hash = window.location.hash.replace("#", "");
  return sections.some((item) => item.id === hash) ? (hash as SectionId) : "brief";
}

function useDashboardSection() {
  const [section, setSectionState] = useState<SectionId>(() => readSectionFromHash());

  useEffect(() => {
    const onHash = () => setSectionState(readSectionFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const setSection = (next: SectionId) => {
    setSectionState(next);
    window.history.replaceState(null, "", `#${next}`);
    // Keep the tab strip in view: if you'd scrolled past it, the new tab opens right under it
    // instead of jumping all the way back to the greeting.
    const strip = document.querySelector<HTMLElement>("[data-section-strip]");
    const stripTop = strip ? strip.getBoundingClientRect().top + window.scrollY - (parseFloat(getComputedStyle(strip).top) || 0) : 0;
    if (window.scrollY > stripTop) window.scrollTo({ top: stripTop, behavior: "auto" });
  };

  return [section, setSection] as const;
}

function SectionTabs({ active, onChange, speech }: { active: SectionId; onChange: (id: SectionId) => void; speech: BriefingSpeech }) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  // On narrow screens the tab strip scrolls sideways; keep the selected tab fully visible.
  useEffect(() => {
    const tab = refs.current[sections.findIndex((item) => item.id === active)];
    const strip = tab?.parentElement;
    if (!tab || !strip) return;
    const left = tab.offsetLeft - strip.offsetLeft;
    if (left < strip.scrollLeft || left + tab.offsetWidth > strip.scrollLeft + strip.clientWidth) {
      strip.scrollTo({ left: Math.max(0, left - 16), behavior: "auto" });
    }
  }, [active]);

  const onKeyDown = (event: React.KeyboardEvent, index: number) => {
    const last = sections.length - 1;
    const nextIndex =
      event.key === "ArrowRight" ? (index === last ? 0 : index + 1)
      : event.key === "ArrowLeft" ? (index === 0 ? last : index - 1)
      : event.key === "Home" ? 0
      : event.key === "End" ? last
      : null;
    if (nextIndex === null) return;
    event.preventDefault();
    onChange(sections[nextIndex].id);
    refs.current[nextIndex]?.focus();
  };

  return (
    <div data-section-strip className="sticky top-[calc(var(--mobile-header-h)+var(--safe-top))] z-20 -mx-3 mb-6 border-y border-nexus-line bg-[#07090d]/95 px-3 backdrop-blur-xl sm:-mx-6 sm:px-6 lg:top-0 lg:mx-0 lg:border lg:px-0">
      <div className="flex min-w-0 items-stretch">
      <div role="tablist" aria-label="Dashboard sections" className="flex min-w-0 flex-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {sections.map((item, index) => {
          const Icon = item.icon;
          const selected = item.id === active;
          return (
            <button
              key={item.id}
              ref={(node) => {
                refs.current[index] = node;
              }}
              type="button"
              role="tab"
              id={`tab-${item.id}`}
              aria-selected={selected}
              aria-controls={`panel-${item.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(item.id)}
              onKeyDown={(event) => onKeyDown(event, index)}
              className={cn(
                // Quiet highlight: white label and a thin red underline inset to the text. No glow, no fill.
                "relative flex h-12 shrink-0 items-center gap-2 px-4 font-display text-sm font-semibold sm:px-5",
                "after:absolute after:inset-x-4 after:bottom-0 after:h-[2px] after:bg-transparent focus-visible:-outline-offset-2 sm:after:inset-x-5",
                selected ? "text-white after:bg-primary" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className={cn("size-4", selected ? "text-white" : "text-muted-foreground/70")} />
              {item.label}
            </button>
          );
        })}
      </div>
      {active !== "brief" && (speech.status === "playing" || speech.status === "loading" || speech.status === "paused") ? (
        <NowReading speech={speech} onOpen={() => onChange("brief")} />
      ) : null}
      </div>
    </div>
  );
}

/** Keeps the brief's audio controllable from any tab, so speech never plays without a visible control. */
function NowReading({ speech, onOpen }: { speech: BriefingSpeech; onOpen: () => void }) {
  const playing = speech.status === "playing" || speech.status === "loading";
  return (
    <div className="flex shrink-0 items-center gap-1 border-l border-nexus-line pl-2 lg:pr-2">
      <button
        type="button"
        onClick={playing ? speech.pause : speech.play}
        aria-label={playing ? "Pause reading" : "Resume reading"}
        className="flex size-8 items-center justify-center bg-primary text-white"
      >
        {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
      </button>
      <button
        type="button"
        onClick={onOpen}
        className="hidden max-w-[9rem] truncate px-1 text-left font-display text-xs font-semibold text-muted-foreground hover:text-white sm:block"
      >
        {speech.segments[speech.currentSegment]?.title ?? "Brief"}
      </button>
      <button
        type="button"
        onClick={speech.stop}
        aria-label="Stop reading"
        className="flex size-8 items-center justify-center text-muted-foreground hover:text-white"
      >
        <Square className="size-3.5" />
      </button>
    </div>
  );
}


function SectionPanel({ id, active, children }: { id: SectionId; active: SectionId; children: React.ReactNode }) {
  const selected = id === active;
  return (
    <section
      role="tabpanel"
      id={`panel-${id}`}
      aria-labelledby={`tab-${id}`}
      hidden={!selected}
      // nexus-enter replays each time the panel is shown (display none → grid restarts the animation).
      className={cn("min-w-0 gap-5", selected ? "grid nexus-enter" : "hidden")}
    >
      {children}
    </section>
  );
}

function WhatChanged({ insights }: { insights: CommandBriefInsight[] }) {
  return (
    <div className="glass-card min-w-0 p-4 sm:p-5">
      <h2 className="mb-3 font-display text-lg font-semibold text-foreground">What changed since the last snapshot</h2>
      {insights.length ? (
        <ul className="grid min-w-0 border border-nexus-line lg:grid-cols-3">
          {insights.map((insight) => (
            <li
              key={`${insight.classification}-${insight.text}`}
              className="min-w-0 border-b border-nexus-line p-3 text-sm leading-6 last:border-b-0 lg:border-b-0 lg:border-r lg:last:border-r-0"
            >
              <p className="mb-1 font-display text-sm font-semibold text-foreground">{insight.label}</p>
              <p className="min-w-0 break-words text-muted-foreground">{insight.text}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm leading-6 text-muted-foreground">
          Nothing to compare yet. Changes appear here after the first live snapshot.
        </p>
      )}
    </div>
  );
}

type CommandBriefInsight = ChangeInsight & {
  label: string;
};

function selectCommandBriefInsights(insights: ChangeInsight[]): CommandBriefInsight[] {
  const ranked = insights
    .map((insight, index) => ({
      ...formatCommandBriefInsight(insight),
      score: scoreChangeInsight(insight) - index * 0.01,
    }))
    .sort((a, b) => b.score - a.score);

  const useful = ranked.filter((insight) => !isLowValueChangeInsight(insight));
  const selected = uniqueChangeInsights(useful.length ? useful : ranked);

  return selected.slice(0, 3).map(({ score: _score, ...insight }) => insight);
}

function formatCommandBriefInsight(insight: ChangeInsight): CommandBriefInsight {
  return {
    ...insight,
    label: getCommandBriefLabel(insight),
    text: sharpenChangeInsightText(insight.text),
  };
}

function scoreChangeInsight(insight: ChangeInsight) {
  let score = 0;

  if (insight.classification === "Worsened") score += 100;
  if (insight.classification === "Improved") score += 95;
  if (insight.classification === "Repeated theme") score += 90;
  if (insight.classification === "New") score += 80;
  if (insight.classification === "Unchanged") score += 45;

  if (isMarketConfirmationInsight(insight.text)) score += 28;
  if (isRiskSignalInsight(insight.text)) score += 22;
  if (isLowValueChangeInsight(insight)) score -= 80;

  return score;
}

function getCommandBriefLabel(insight: ChangeInsight) {
  if (isMarketConfirmationInsight(insight.text)) return "Market confirmation";
  if (isRiskSignalInsight(insight.text)) return "Risk signal";
  if (insight.classification === "Repeated theme") return "Repeated theme";
  return insight.classification;
}

function sharpenChangeInsightText(text: string) {
  const cleaned = text.replace(/\s+/g, " ").trim();

  if (/^crypto improved; confirm btc and eth before adding risk\.?$/i.test(cleaned)) {
    return "Crypto improved, but wait for BTC/ETH confirmation before adding risk.";
  }

  if (/^no dominant repeated theme yet\.?$/i.test(cleaned)) {
    return "No dominant repeated theme yet; treat headline noise as background until price action confirms.";
  }

  if (/^nexus will compare the next refresh against this state\.?$/i.test(cleaned)) {
    return "Baseline is set; the next refresh will show what materially changed.";
  }

  return cleaned;
}

function isMarketConfirmationInsight(text: string) {
  return /\b(market confirmation|not confirming|price confirmation|price action|risk appetite|equities|spy|qqq|btc|eth|crypto|oil|gold)\b/i.test(text);
}

function isRiskSignalInsight(text: string) {
  return /\b(risk rose|risk eased|risk is|signal quality|directional|geopolitical|usd\/inr|dollar pressure|safe-haven)\b/i.test(text);
}

function isLowValueChangeInsight(insight: Pick<ChangeInsight, "classification" | "text">) {
  const text = insight.text.toLowerCase();
  if (/no dominant repeated theme yet/.test(text)) return true;
  if (/nexus will compare the next refresh/.test(text)) return true;
  if (insight.classification === "Unchanged" && /saved for the next comparison|current market, crypto, risk/.test(text)) return true;
  return false;
}

function uniqueChangeInsights<T extends Pick<ChangeInsight, "classification" | "text">>(insights: T[]) {
  const seen = new Set<string>();
  return insights.filter((insight) => {
    const key = `${insight.classification}:${insight.text}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function normalizeCommand(command: string) {
  return command.trim().replace(/\s+/g, " ").toLowerCase();
}

const dayPartIcons: Record<DayPart, typeof Sun> = {
  morning: Sunrise,
  afternoon: Sun,
  evening: MoonStar,
};

function getLocalGreeting(date = new Date()) {
  return `${getGreeting(date)}.`;
}

function readSavedBriefing() {
  try {
    const raw = window.localStorage.getItem(savedBriefingKey);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as GeneratedBriefing;
    if (!parsed?.generatedAt || !parsed.headline || !Array.isArray(parsed.sections)) return null;

    return parsed;
  } catch {
    return null;
  }
}

function saveBriefing(briefing: GeneratedBriefing) {
  try {
    window.localStorage.setItem(savedBriefingKey, JSON.stringify(briefing));
  } catch {
    // localStorage may be unavailable in private or restricted browser modes.
  }
}

function clearSavedBriefing() {
  window.localStorage.removeItem(savedBriefingKey);
}

function formatBriefingForClipboard(briefing: GeneratedBriefing, changeInsights: ChangeInsight[] = []) {
  const changes = changeInsights.length
    ? `What Changed\n${changeInsights.map((insight) => `- ${insight.classification}: ${insight.text}`).join("\n")}`
    : "";
  const sections = briefing.sections
    .map((section) => {
      const items = section.items.map((item) => `- ${item}`).join("\n");
      return `${section.title}\n${items}`;
    })
    .join("\n\n");

  return [
    `NEXUS Daily Brief`,
    `Generated: ${formatLocalTime(briefing.generatedAt)}`,
    `Mode: ${briefing.mode}`,
    briefing.dataQuality ? `Data quality: ${briefing.dataQuality}` : "",
    briefing.headline,
    changes,
    sections,
  ]
    .filter(Boolean)
    .join("\n\n");
}
