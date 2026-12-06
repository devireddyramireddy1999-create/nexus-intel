import { lazy, Suspense, type ComponentProps } from "react";

/**
 * MarketChart, loaded on demand: the chart library (~110 KB) downloads only when a chart first
 * appears, not with the first screen. Holds the chart's exact height meanwhile, so nothing jumps.
 */
const Chart = lazy(() => import("@/components/charts/MarketChart").then((m) => ({ default: m.MarketChart })));

type Props = ComponentProps<typeof Chart>;

export function MarketChart(props: Props) {
  return (
    <Suspense fallback={<div className={`nexus-shimmer w-full ${props.className ?? ""}`} style={{ height: props.height ?? 96 }} aria-hidden />}>
      <Chart {...props} />
    </Suspense>
  );
}
