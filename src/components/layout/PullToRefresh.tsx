import { RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { refreshAll } from "@/services/liveRefresh";

const TRIGGER = 64; // px of (dampened) pull needed to refresh
const MAX_PULL = 110;

/**
 * Pull-to-refresh for phones. The installed iPhone app has no browser pull-to-refresh, so this adds
 * one: pull down at the very top of a page, release past the trigger, and every feed refreshes.
 * Listeners are passive, so normal scrolling is never blocked.
 */
export function PullToRefresh() {
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const start = useRef<{ y: number; x: number } | null>(null);
  const pullRef = useRef(0);

  useEffect(() => {
    if (!window.matchMedia?.("(pointer: coarse)").matches) return;

    const onStart = (event: TouchEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      // Not while a menu is open or when the touch starts in a sideways-scrolling strip.
      if (window.scrollY > 0 || document.querySelector('[aria-label="Close navigation"]') || target?.closest("[role=tablist], .overflow-x-auto")) {
        start.current = null;
        return;
      }
      start.current = { y: event.touches[0].clientY, x: event.touches[0].clientX };
    };

    const onMove = (event: TouchEvent) => {
      if (!start.current) return;
      const dy = event.touches[0].clientY - start.current.y;
      const dx = Math.abs(event.touches[0].clientX - start.current.x);
      if (dy <= 0 || dx > dy || window.scrollY > 0) {
        if (pullRef.current) {
          pullRef.current = 0;
          setPull(0);
        }
        return;
      }
      const next = Math.min(MAX_PULL, dy * 0.5);
      pullRef.current = next;
      setPull(next);
    };

    const onEnd = () => {
      if (!start.current) return;
      start.current = null;
      if (pullRef.current >= TRIGGER) {
        setRefreshing(true);
        refreshAll();
        window.setTimeout(() => setRefreshing(false), 1000);
      }
      pullRef.current = 0;
      setPull(0);
    };

    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd, { passive: true });
    window.addEventListener("touchcancel", onEnd, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
    };
  }, []);

  const visible = refreshing || pull > 4;
  const progress = refreshing ? 1 : Math.min(1, pull / TRIGGER);
  const offset = refreshing ? 18 : pull * 0.6;

  return (
    <div
      aria-hidden={!visible}
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 z-30 flex justify-center lg:hidden"
      style={{ top: "calc(var(--mobile-header-h) + var(--safe-top))" }}
    >
      <div
        className={cn(
          "flex size-9 items-center justify-center border bg-[#090c11] shadow-panel",
          progress >= 1 ? "border-primary text-white" : "border-nexus-line text-muted-foreground",
          !pull && "transition-[transform,opacity] duration-200",
        )}
        style={{ opacity: visible ? Math.max(progress, 0.3) : 0, transform: `translateY(${offset - 12}px)` }}
      >
        <RefreshCw
          className={cn("size-4", refreshing && "animate-spin motion-reduce:animate-none")}
          style={refreshing ? undefined : { transform: `rotate(${progress * 270}deg)` }}
        />
        <span className="sr-only">{refreshing ? "Refreshing" : progress >= 1 ? "Release to refresh" : "Pull to refresh"}</span>
      </div>
    </div>
  );
}
