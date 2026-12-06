import * as React from "react";
import { cn } from "@/lib/utils";
import { SIGNAL_HEX, riskLevel } from "@/lib/signalColors";

export interface ProgressProps extends React.HTMLAttributes<HTMLDivElement> {
  value: number;
  /** "risk": green → yellow → red as the value rises. "level" (default): one neutral colour, no judgement implied. */
  tone?: "risk" | "level";
}

const Progress = React.forwardRef<HTMLDivElement, ProgressProps>(({ className, value, tone = "level", ...props }, ref) => (
  <div ref={ref} className={cn("h-1.5 w-full overflow-hidden bg-nexus-line", className)} {...props}>
    <div
      className="h-full transition-all duration-700 motion-reduce:transition-none"
      style={{
        width: `${Math.max(0, Math.min(100, value))}%`,
        // Timing-screen semantics for risk: green is clear, yellow is caution, red is pressure.
        background: tone === "risk" ? SIGNAL_HEX[riskLevel(value)] : "#A855F7",
      }}
    />
  </div>
));
Progress.displayName = "Progress";

export { Progress };
