import { RefreshCw } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { refreshAll, useFreshness, type Feed } from "@/services/liveRefresh";

const SWATCH: Record<string, string> = {
  live: "bg-nexus-good",
  stale: "bg-nexus-ember",
  offline: "bg-nexus-danger",
  loading: "bg-muted-foreground/60",
};

const TEXT: Record<string, string> = {
  live: "text-muted-foreground",
  stale: "text-nexus-ember",
  offline: "text-nexus-danger",
  loading: "text-muted-foreground",
};

type FreshnessProps = {
  feeds: Feed[];
  /** Optional word before the time, e.g. "Prices" → "Prices updated 2 min ago". */
  label?: string;
  /** Show a refresh-now button next to the label. */
  refreshable?: boolean;
  className?: string;
};

/**
 * How current the data on screen is: a timing-light swatch plus "Updated 2 min ago".
 * Green is live, yellow is stale (older than expected), red is offline (showing saved data).
 */
export function Freshness({ feeds, label, refreshable = false, className }: FreshnessProps) {
  const freshness = useFreshness(...feeds);
  const [spinning, setSpinning] = useState(false);
  const text = label ? `${label} ${freshness.label.charAt(0).toLowerCase()}${freshness.label.slice(1)}` : freshness.label;

  const refresh = () => {
    refreshAll();
    setSpinning(true);
    window.setTimeout(() => setSpinning(false), 900);
  };

  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2", className)}>
      <span className={cn("h-2 w-2 shrink-0", SWATCH[freshness.status])} aria-hidden />
      <span className={cn("truncate font-display text-xs font-semibold", TEXT[freshness.status])} aria-live="polite">
        {text}
      </span>
      {refreshable ? (
        <button
          type="button"
          onClick={refresh}
          aria-label="Refresh now"
          title="Refresh now"
          className="flex size-7 shrink-0 items-center justify-center text-muted-foreground transition-colors hover:text-white"
        >
          <RefreshCw className={cn("size-3.5", spinning && "animate-spin motion-reduce:animate-none")} />
        </button>
      ) : null}
    </span>
  );
}
