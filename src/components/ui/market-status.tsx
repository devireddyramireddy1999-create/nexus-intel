import { useEffect, useState } from "react";
import { getMarketStatus, type MarketState } from "@/lib/marketHours";
import { cn } from "@/lib/utils";

const DOT: Record<MarketState, string> = {
  open: "bg-nexus-good",
  always: "bg-nexus-good",
  pre: "bg-nexus-ember",
  closed: "bg-muted-foreground/60",
};

type MarketStatusProps = {
  asset: Parameters<typeof getMarketStatus>[0];
  className?: string;
};

/** "Open", "Opens 09:30 ET", "Closed: Friday's close" or "Trades 24/7", re-checked every minute. */
export function MarketStatus({ asset, className }: MarketStatusProps) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  const status = getMarketStatus(asset, now);

  return (
    <span className={cn("inline-flex items-center gap-1.5 font-display text-xs font-semibold text-muted-foreground", className)}>
      <span className={cn("h-1.5 w-1.5 shrink-0", DOT[status.state])} aria-hidden />
      {status.label}
    </span>
  );
}
