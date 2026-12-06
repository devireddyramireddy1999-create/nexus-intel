import { FormEvent, useState } from "react";
import { motion } from "framer-motion";
import { ArrowUpRight, ChevronDown, Command, Loader2, RefreshCw, SlidersHorizontal, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { BriefingMode } from "@/types/intel";

type CommandBarProps = {
  isLoading?: boolean;
  mode: BriefingMode;
  onGenerateMorning: () => void | Promise<void>;
  onModeChange: (mode: BriefingMode) => void;
  onRefreshBrief: () => void | Promise<void>;
  onSubmit: (command: string) => void | Promise<void>;
  hasBriefing?: boolean;
};

const modes: { key: BriefingMode; label: string; shortLabel: string }[] = [
  { key: "quick", label: "Quick Brief", shortLabel: "Quick" },
  { key: "standard", label: "Standard Brief", shortLabel: "Standard" },
  { key: "deep", label: "Deep Dive", shortLabel: "Deep" },
];

export function CommandBar({
  hasBriefing = false,
  isLoading = false,
  mode,
  onGenerateMorning,
  onModeChange,
  onRefreshBrief,
  onSubmit,
}: CommandBarProps) {
  const [value, setValue] = useState("");
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    await onSubmit(value);
    setValue("");
  };


  return (
    <motion.section
      className="glass-card panel-line rounded-[2px] p-2.5 sm:p-4"
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
    >
      <div className="flex min-w-0 flex-col gap-2 sm:gap-3">
        <div className="flex min-w-0 flex-col gap-2 sm:gap-3 lg:flex-row lg:flex-wrap lg:items-center">
          <div className="grid min-w-0 grid-cols-[1fr_auto] gap-2 lg:flex lg:shrink-0">
            <Button type="button" className="h-11 min-w-0 whitespace-normal lg:h-10" onClick={onGenerateMorning} disabled={isLoading}>
              {isLoading ? <Loader2 className="animate-spin" /> : <Sparkles />}
              Generate Brief
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="h-11 min-w-0 whitespace-normal px-4 lg:h-10"
              onClick={onRefreshBrief}
              disabled={!hasBriefing || isLoading}
            >
              <RefreshCw className={isLoading ? "animate-spin" : ""} />
              Refresh
            </Button>
          </div>

          {/* Mode and Advanced share one row. */}
          <div className="flex min-w-0 items-center gap-2 lg:w-auto">
            <div className="flex min-w-0 flex-1 items-center justify-between gap-2 border border-nexus-line bg-[#090c11]/55 py-1 pl-2.5 pr-1 lg:flex-none">
              <span className="flex shrink-0 items-center gap-2 font-display text-[0.8rem] tracking-wide text-muted-foreground">
                <SlidersHorizontal className="size-3.5 shrink-0" />
                Mode
              </span>
              <select
                value={mode}
                onChange={(event) => onModeChange(event.target.value as BriefingMode)}
                className="h-8 min-w-0 border border-nexus-line bg-[#090c11] px-2 text-sm font-medium text-nexus-platinum outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden"
                aria-label="Briefing mode"
                disabled={isLoading}
              >
                {modes.map((item) => (
                  <option key={item.key} value={item.key}>
                    {item.shortLabel}
                  </option>
                ))}
              </select>
              <div role="group" aria-label="Briefing mode" className="hidden min-w-0 border border-nexus-line bg-[#07090d] p-0.5 md:grid md:grid-cols-3">
                {modes.map((item) => {
                  const active = mode === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      className={cn(
                        "h-8 min-w-0 whitespace-nowrap px-3 font-display text-xs font-semibold text-muted-foreground transition",
                        "hover:bg-white/[0.035] hover:text-nexus-platinum",
                        active && "bg-primary text-white hover:bg-primary hover:text-white",
                      )}
                      onClick={() => onModeChange(item.key)}
                      disabled={isLoading}
                      aria-pressed={active}
                    >
                      {item.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>
            <Button
              type="button"
              variant="secondary"
              className="h-10 shrink-0 gap-1.5 px-3"
              onClick={() => setAdvancedOpen((open) => !open)}
              aria-expanded={advancedOpen}
            >
              <Command />
              Advanced
              <ChevronDown className={cn("hidden transition-transform sm:block", advancedOpen && "rotate-180")} />
            </Button>
          </div>
        </div>

        {advancedOpen ? (
          <motion.form
            className="flex min-w-0 flex-col gap-2 border-t border-nexus-line pt-3 lg:flex-row lg:items-center"
            onSubmit={handleSubmit}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
          >
            <div className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-[2px] border border-nexus-line bg-[#090c11]/70 px-3 lg:min-h-10">
              <Command className="size-4 shrink-0 text-muted-foreground" />
              <Input
                className="h-10 min-w-0 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
                value={value}
                onChange={(event) => setValue(event.target.value)}
                placeholder="Custom prompt"
                aria-label="NEXUS custom prompt input"
                disabled={isLoading}
              />
            </div>
            <Button
              type="submit"
              variant="secondary"
              className="h-11 min-w-0 whitespace-normal lg:h-10 lg:w-auto"
              disabled={isLoading}
            >
              {isLoading ? (
                <>
                  <Loader2 className="animate-spin" />
                  Generating
                </>
              ) : (
                <>
                  Run Command
                  <ArrowUpRight />
                </>
              )}
            </Button>
          </motion.form>
        ) : null}
      </div>
    </motion.section>
  );
}
