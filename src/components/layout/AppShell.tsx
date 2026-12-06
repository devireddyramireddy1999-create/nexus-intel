import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Menu, RotateCcw, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useFreshness } from "@/services/liveRefresh";
import { trackVisits } from "@/services/awayService";
import { startPushSync } from "@/services/pushClient";
import { Freshness } from "@/components/ui/freshness";
import { PullToRefresh } from "@/components/layout/PullToRefresh";
import type { NavItem, PageKey } from "@/types/intel";

type AppShellProps = {
  activePage: PageKey;
  children: React.ReactNode;
  navItems: NavItem[];
  onNavigate: (page: PageKey) => void;
  statusIcon: React.ElementType;
};

export function AppShell({ activePage, children, navItems, onNavigate, statusIcon: StatusIcon }: AppShellProps) {
  const [open, setOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);

  // Remember prices whenever NEXUS goes to the background, from any page, for "While you were away".
  useEffect(() => trackVisits(), []);

  // Keep this device's notification settings (and watchlist) current on the server.
  useEffect(() => startPushSync(), []);

  // Each page remembers where you were: leaving saves the scroll position, coming back restores it
  // (a page you haven't opened yet starts at the top).
  const scrollMemory = useRef(new Map<PageKey, number>());
  const lastPage = useRef<PageKey>(activePage);
  const reduceMotion = useReducedMotion();

  useLayoutEffect(() => {
    const previous = lastPage.current;
    if (previous === activePage) return;
    lastPage.current = activePage;
    const target = scrollMemory.current.get(activePage) ?? 0;
    const restore = () => window.scrollTo({ top: target, left: 0, behavior: "auto" });
    restore();
    // Lazy pages render a frame later; restore again once they have height.
    const frame = window.requestAnimationFrame(restore);
    return () => window.cancelAnimationFrame(frame);
  }, [activePage]);

  const navigate = (page: PageKey) => {
    if (page === activePage) {
      // Tapping the current tab again scrolls back to the top, like native apps.
      window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
      setOpen(false);
      return;
    }
    scrollMemory.current.set(activePage, window.scrollY);
    onNavigate(page);
    setOpen(false);
  };

  return (
    <div className="nexus-shell min-h-screen min-h-dvh">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-72 border-r border-nexus-line bg-[#090c11]/95 backdrop-blur-xl lg:block">
        <Sidebar activePage={activePage} navItems={navItems} onNavigate={navigate} statusIcon={StatusIcon} />
      </aside>

      <header className="mobile-safe-top sticky top-0 z-30 border-b border-nexus-line bg-[#07090d]/92 backdrop-blur-xl lg:hidden">
        <div className="flex h-16 items-center justify-between px-4">
          <Brand statusIcon={StatusIcon} compact />
          <div className="flex items-center gap-3">
            <MobileClock />
            <Button variant="secondary" size="icon" aria-label="Open navigation" onClick={() => setOpen(true)}>
              <Menu />
            </Button>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {open ? (
          <motion.div
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm lg:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.aside
              className="mobile-safe-top h-full w-[min(88vw,20rem)] border-r border-nexus-line bg-[#090c11] pb-[var(--safe-bottom)] shadow-panel"
              initial={{ x: -320 }}
              animate={{ x: 0 }}
              exit={{ x: -320 }}
              transition={{ type: "spring", stiffness: 250, damping: 28 }}
            >
              <div className="flex h-16 items-center justify-between px-4">
                <Brand statusIcon={StatusIcon} compact />
                <Button variant="ghost" size="icon" aria-label="Close navigation" onClick={() => setOpen(false)}>
                  <X />
                </Button>
              </div>
              <Sidebar activePage={activePage} navItems={navItems} onNavigate={navigate} statusIcon={StatusIcon} mobile />
            </motion.aside>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <main ref={mainRef} className="nexus-app-main min-w-0 overflow-x-clip pb-[calc(var(--tabbar-h)+var(--tabbar-pad-bottom)+1.25rem)] lg:pb-0 lg:pl-72">
        <div className="mx-auto flex min-h-screen min-h-dvh w-full min-w-0 max-w-[1560px] flex-col px-3 py-4 sm:px-6 lg:px-8 lg:py-7">
          <TopStatus />
          {/* Quick fade-and-rise as a page arrives; skipped when the device asks for reduced motion. */}
          <motion.div
            key={activePage}
            className="flex min-w-0 flex-1 flex-col"
            initial={reduceMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
          >
            {children}
          </motion.div>
          <InstallHint />
        </div>
      </main>

      <PullToRefresh />
      <MobileBottomNav activePage={activePage} navItems={navItems} onNavigate={navigate} />
      <PhoneLandscapeGuard />
    </div>
  );
}

type SidebarProps = {
  activePage: PageKey;
  navItems: NavItem[];
  onNavigate: (page: PageKey) => void;
  statusIcon: React.ElementType;
  mobile?: boolean;
};

function Sidebar({ activePage, navItems, onNavigate, statusIcon: StatusIcon, mobile = false }: SidebarProps) {
  return (
    <div className={cn("flex h-full flex-col py-5", mobile && "h-[calc(100%-4rem)] py-3")}>
      {!mobile ? (
        <div className="px-5">
          <Brand statusIcon={StatusIcon} />
        </div>
      ) : null}

      <nav aria-label="Sections" className="mt-8 flex flex-col border-y border-nexus-line">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = item.key === activePage;
          return (
            <button
              key={item.key}
              type="button"
              aria-current={active ? "page" : undefined}
              className={cn(
                "group relative flex h-12 min-w-0 items-center gap-3 border-b border-nexus-line/70 pl-6 pr-4 text-left font-display text-[0.95rem] font-semibold text-muted-foreground transition-colors last:border-b-0",
                "hover:bg-white/[0.03] hover:text-foreground focus-visible:-outline-offset-2",
                active && "bg-gradient-to-r from-primary/[0.18] to-transparent text-white",
              )}
              onClick={() => onNavigate(item.key)}
            >
              <span
                aria-hidden
                className={cn(
                  "absolute inset-y-0 left-0 w-[3px] bg-transparent transition-colors",
                  active ? "bg-primary" : "group-hover:bg-nexus-line",
                )}
              />
              <Icon className={cn("size-4 shrink-0", active ? "text-nexus-champagne" : "text-muted-foreground/70")} />
              <span className="min-w-0 truncate">{item.label}</span>
              {active ? <span aria-hidden className="ml-auto h-1.5 w-1.5 bg-primary" /> : null}
            </button>
          );
        })}
      </nav>

      <div className="mt-auto px-5">
        <SessionPanel />
      </div>
    </div>
  );
}

function SessionPanel() {
  const now = useClock();
  return (
    <div className="border border-nexus-line bg-nexus-panel">
      <div className="flex items-center justify-between border-b border-nexus-line px-3 py-2">
        <Freshness feeds={["markets", "crypto", "news"]} refreshable className="-my-1" />
        <span className="font-display text-xs text-muted-foreground">{now.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" })}</span>
      </div>
      <p className="px-3 py-2.5 text-xs leading-5 text-muted-foreground">
        Prices refresh every 90 seconds and news every 5 minutes while NEXUS is open. Briefs only run when you ask.
      </p>
    </div>
  );
}

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

/** Header brand: red tile with the white icon, then NEXUS in full. (The Slipstream N is the app icon.) */
function Brand({ statusIcon: StatusIcon, compact = false }: { statusIcon: React.ElementType; compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div
        className={cn(
          "flex shrink-0 items-center justify-center bg-primary text-white [clip-path:polygon(0_0,100%_0,100%_70%,70%_100%,0_100%)]",
          compact ? "size-9" : "size-10",
        )}
      >
        <StatusIcon className={compact ? "size-4" : "size-5"} />
      </div>
      {/* Line boxes trimmed to the letters, so "Intel" sits just under NEXUS and the pair centres on the tile. */}
      <div className="flex flex-col justify-center leading-none">
        {/* leading after the size class: text-xl carries its own line height and would otherwise win. */}
        <p className={cn("font-display font-extrabold italic tracking-tight text-white", compact ? "text-xl" : "text-2xl", "leading-[0.8]")}>
          NEXUS
        </p>
        <p className="mt-1 font-display text-[0.7rem] font-semibold leading-[0.8] tracking-wide text-muted-foreground">Intel</p>
      </div>
    </div>
  );
}

/** Phone version of the desktop race-control clock: live light, HH:MM:SS, and the time zone. */
function MobileClock() {
  const now = useClock();
  const freshness = useFreshness("markets", "crypto", "news");
  const offline = freshness.status === "offline";
  const zone =
    new Intl.DateTimeFormat([], { timeZoneName: "short" }).formatToParts(now).find((part) => part.type === "timeZoneName")?.value ?? "";

  return (
    <div className="text-right leading-none" aria-label={`${offline ? "Offline" : "Live"}, local time ${now.toLocaleTimeString([], { hourCycle: "h23" })}`}>
      <p className="font-display text-lg font-bold italic leading-[0.8] text-white tabular" aria-hidden>
        {now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" })}
      </p>
      <p className="mt-1 flex items-center justify-end gap-1.5 font-display text-[0.65rem] font-semibold leading-[0.8] text-muted-foreground" aria-hidden>
        <span className={cn("h-1.5 w-1.5 shrink-0", offline ? "bg-nexus-danger" : "nexus-live-dot bg-primary")} />
        {offline ? "Offline" : zone}
      </p>
    </div>
  );
}

function TopStatus() {
  const now = useClock();
  const freshness = useFreshness("markets", "crypto", "news");
  const offline = freshness.status === "offline";
  return (
    <div className="mb-6 hidden h-10 items-stretch border border-nexus-line bg-[#090c11]/90 text-sm lg:flex">
      <span className={cn("flex items-center gap-2 px-4 font-display text-xs font-bold text-white", offline ? "bg-nexus-raised" : "bg-primary")}>
        <span className={cn("h-2 w-2", offline ? "bg-nexus-danger" : "nexus-live-dot bg-white")} />
        {offline ? "Offline" : "Live"}
      </span>
      <span className="flex items-center border-r border-nexus-line px-4">
        <Freshness feeds={["markets", "crypto"]} label="Prices" />
      </span>
      <span className="flex items-center border-r border-nexus-line px-4">
        <Freshness feeds={["news"]} label="News" />
      </span>
      <div className="ml-auto flex items-stretch">
        <span className="flex items-center border-l border-nexus-line px-4 font-display text-xs text-muted-foreground">
          {Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, " ")}
        </span>
        <span className="flex w-28 items-center justify-center border-l border-nexus-line font-display text-base font-bold italic text-white tabular">
          {now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" })}
        </span>
      </div>
    </div>
  );
}

function InstallHint() {
  // Once NEXUS is opened from the Home Screen it is installed; the hint is only for the browser tab.
  const installed =
    typeof window !== "undefined" &&
    (window.matchMedia?.("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true);
  if (installed) return null;

  return (
    <p className="mt-8 border-t border-nexus-line pt-4 text-center text-xs leading-5 text-muted-foreground lg:hidden">
      Install from Safari: Share → Add to Home Screen
    </p>
  );
}

function MobileBottomNav({ activePage, navItems, onNavigate }: Pick<AppShellProps, "activePage" | "navItems" | "onNavigate">) {
  const mobileItems = navItems.slice(0, 5);
  const activeMobilePage = mobileItems.some((item) => item.key === activePage) ? activePage : null;

  return (
    <nav aria-label="Sections" className="fixed inset-x-0 bottom-0 z-40 border-t border-nexus-line bg-[#07090d]/96 px-2 pb-[var(--tabbar-pad-bottom)] backdrop-blur-xl lg:hidden">
      <div className="mx-auto grid h-[var(--tabbar-h)] max-w-md grid-cols-5 gap-1">
        {mobileItems.map((item) => {
          const Icon = item.icon;
          const active = item.key === activeMobilePage;

          return (
            <button
              key={item.key}
              type="button"
              className={cn(
                "relative flex min-w-0 flex-col items-center justify-center gap-1 px-1 font-display text-[0.7rem] font-semibold leading-none text-muted-foreground transition-colors",
                "hover:text-foreground",
                "before:absolute before:inset-x-3 before:top-0 before:h-[3px] before:bg-transparent",
                active && "text-white before:bg-primary",
              )}
              onClick={() => onNavigate(item.key)}
              aria-current={active ? "page" : undefined}
            >
              <Icon className={cn("size-4 shrink-0", active && "text-nexus-champagne")} />
              <span className="max-w-full truncate">{getMobileLabel(item.label)}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

function PhoneLandscapeGuard() {
  return (
    <div className="phone-landscape-guard" role="status" aria-live="polite">
      <div className="flex max-w-sm flex-col items-center text-center">
        <div className="mb-4 flex size-12 items-center justify-center bg-primary text-white">
          <RotateCcw className="size-6" />
        </div>
        <p className="font-display text-sm font-bold text-nexus-champagne">Portrait only</p>
        <p className="mt-3 font-display text-lg font-semibold text-foreground">Rotate your phone to portrait to use NEXUS Intel.</p>
      </div>
    </div>
  );
}

function getMobileLabel(label: string) {
  if (label === "Dashboard") return "Home";
  if (label === "Geopolitics") return "World";
  if (label === "AI & Tech") return "AI";
  return label;
}
