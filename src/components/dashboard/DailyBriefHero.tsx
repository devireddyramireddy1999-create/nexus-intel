import { motion } from "framer-motion";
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
  const generatedTime = briefing ? formatLocalTime(briefing.generatedAt) : "";
  const activeMode = briefing?.mode ?? mode;
  const briefStatus = briefing ? "Generated" : "Ready";
  const dataQuality = briefing?.dataQuality ?? "Pending";
  const generatedLabel = briefing ? generatedTime : "Not yet";
  const { dayPart } = useGreeting();
  const dayPartLabel = dayPart.charAt(0).toUpperCase() + dayPart.slice(1);

  return (
    <motion.section
      className="glass-card nexus-kerb relative overflow-hidden p-5 pl-6 sm:p-8 sm:pl-10"
      initial={{ opacity: 0, scale: 0.985 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.45 }}
    >
      <div aria-hidden className="pointer-events-none absolute -right-10 -top-10 h-56 w-80 bg-[repeating-linear-gradient(-62deg,rgba(255,30,45,0.14)_0_2px,transparent_2px_14px)] [mask-image:radial-gradient(closest-side,#000,transparent)]" />
      <div className="grid min-w-0 gap-4 sm:gap-6 xl:grid-cols-[1.35fr_0.65fr]">
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center gap-2 sm:mb-4">
            <Badge>{dayPartLabel} brief</Badge>
            <Badge variant={briefing ? "default" : "secondary"}>{briefing ? "Brief generated" : "Ready to generate"}</Badge>
          </div>
          <h2 className="nexus-text-gradient break-words text-3xl uppercase leading-[0.95] sm:text-6xl">
            {briefing ? briefing.headline : "Start the Daily Command Brief."}
          </h2>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-muted-foreground sm:mt-4 sm:text-base">
            {briefing
              ? `Generated at ${generatedTime} in ${briefing.mode.replace("-", " ")} mode.`
              : "Generate the brief to see what changed, what matters, and the next action."}
          </p>

          <div className="mt-5 grid border border-nexus-line sm:mt-7 sm:grid-cols-3">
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

function formatMode(mode: BriefingMode) {
  if (mode === "deep") return "Deep";
  if (mode === "quick") return "Quick";
  return "Standard";
}

function SignalMetric({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value: string }) {
  return (
    <div className="flex min-w-0 items-center justify-between gap-3 border-b border-nexus-line bg-[#07090d]/60 px-3 py-2.5 last:border-b-0 sm:block sm:border-b-0 sm:border-r sm:p-4 sm:last:border-r-0">
      <div className="flex min-w-0 items-center gap-2 font-display text-sm font-semibold text-muted-foreground">
        <Icon className="size-4 text-muted-foreground" />
        <span className="min-w-0 break-words">{label}</span>
      </div>
      <p className="shrink-0 font-display text-base font-bold italic text-white sm:mt-2 sm:text-3xl">{value}</p>
    </div>
  );
}
