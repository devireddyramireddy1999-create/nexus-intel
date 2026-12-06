import { motion, useReducedMotion } from "framer-motion";
import type { LucideIcon } from "lucide-react";

type PageHeaderProps = {
  eyebrow: string;
  title: string;
  /** Shown from tablet width up; phones show the title alone, the same on every page. */
  description?: string;
  icon: LucideIcon;
  /** A short tag (string), or a live element such as a freshness indicator (shown on phones too). */
  badge?: React.ReactNode;
};

export function PageHeader({ eyebrow, title, description, icon: Icon, badge }: PageHeaderProps) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.header
      className="relative mb-5 flex min-w-0 flex-col gap-3 overflow-hidden pb-1 sm:flex-row sm:items-end sm:justify-between"
      initial={reduceMotion ? false : { opacity: 0, x: -24 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.4, ease: [0.2, 0.8, 0.2, 1] }}
    >
      <div className="min-w-0">
        {/* Phones: the live status sits on the same line as the red tag, so it needs no row of its own. */}
        {/* min-h keeps this line the same height on pages without a live status (Reports, Settings). */}
        <div className="mb-3 flex min-h-[1.8rem] min-w-0 items-center justify-between gap-3">
          {/* ml-2: the slanted tag's lower corner leans left, so it is nudged in off the edge. */}
          <div className="ml-2 inline-flex min-w-0 items-center gap-2 bg-primary px-3 py-1 text-white nexus-skew">
            <span className="flex min-w-0 items-center gap-2 font-display text-xs font-bold tracking-wide">
              <Icon className="size-3.5 shrink-0" />
              <span className="truncate">{eyebrow}</span>
            </span>
          </div>
          {badge && typeof badge !== "string" ? <div className="shrink-0 sm:hidden">{badge}</div> : null}
        </div>
        <h1 className="break-words font-display text-2xl font-extrabold italic uppercase leading-[0.95] tracking-tight text-white sm:text-4xl">
          {title}
        </h1>
        {description ? (
          <p className="mt-2 hidden max-w-2xl text-sm leading-6 text-muted-foreground sm:block">{description}</p>
        ) : null}
      </div>
      {badge && typeof badge !== "string" ? <div className="hidden shrink-0 sm:block">{badge}</div> : null}
      {typeof badge === "string" ? (
        <span className="hidden shrink-0 border border-nexus-line bg-nexus-panel px-3 py-1.5 font-display text-xs font-semibold text-muted-foreground sm:inline-flex">
          {badge}
        </span>
      ) : null}
    </motion.header>
  );
}
