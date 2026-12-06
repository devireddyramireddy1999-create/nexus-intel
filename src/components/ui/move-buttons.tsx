import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";

type MoveButtonsProps = {
  /** What is being moved, for screen readers, e.g. "NVDA". */
  label: string;
  index: number;
  count: number;
  onMove: (delta: -1 | 1) => void;
  /** "grid": cards sit side by side on wider screens, so arrows point left/right there. "list": always up/down. */
  layout?: "grid" | "list";
  className?: string;
};

/** Earlier / later buttons shown on a card while the page is in Arrange mode. */
export function MoveButtons({ label, index, count, onMove, layout = "grid", className }: MoveButtonsProps) {
  const first = index === 0;
  const last = index === count - 1;
  const button =
    "flex size-9 items-center justify-center border border-nexus-line bg-[#090c11] text-foreground hover:border-primary/70 hover:text-white disabled:pointer-events-none disabled:opacity-30";

  return (
    <div role="group" aria-label={`Move ${label}`} className={cn("flex shrink-0 items-center gap-1", className)}>
      <span className="mr-1 font-display text-xs font-semibold tabular text-muted-foreground" aria-hidden>
        {index + 1}/{count}
      </span>
      <button type="button" className={button} disabled={first} onClick={() => onMove(-1)} aria-label={`Move ${label} earlier`}>
        <ChevronUp className={cn("size-4", layout === "grid" && "sm:hidden")} />
        {layout === "grid" ? <ChevronLeft className="hidden size-4 sm:block" /> : null}
      </button>
      <button type="button" className={button} disabled={last} onClick={() => onMove(1)} aria-label={`Move ${label} later`}>
        <ChevronDown className={cn("size-4", layout === "grid" && "sm:hidden")} />
        {layout === "grid" ? <ChevronRight className="hidden size-4 sm:block" /> : null}
      </button>
    </div>
  );
}
