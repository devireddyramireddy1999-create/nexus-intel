import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipProps,
} from "recharts";
import { cn } from "@/lib/utils";
import type { TrendPoint } from "@/types/intel";

/**
 * Telemetry-style price trace, modelled on F1 car telemetry overlays:
 * a crisp linear trace on a faint grid, a dashed start-of-window baseline, a glowing "now" marker,
 * and a sector strip that splits the window into thirds and colours each one like a timing screen
 * (purple = strongest third, green = rose, red = fell).
 */

type MarketChartProps = {
  data: TrendPoint[];
  color?: string;
  height?: number;
  maxPoints?: number;
  normalize?: boolean;
  variant?: "area" | "line" | "bar";
  className?: string;
  /** Show the three-sector strip under the trace. On by default for traces. */
  sectors?: boolean;
};

type DisplayPoint = TrendPoint & {
  rawValue: number;
};

const COLORS = {
  up: "#22E07A",
  down: "#FF3B5C",
  flat: "#FFC81F",
  best: "#A855F7",
  grid: "#1A2029",
  baseline: "#3A4352",
};

const SECTOR_STRIP_H = 14;

export function MarketChart({
  data,
  color = "#A855F7",
  height = 96,
  maxPoints = 48,
  normalize = true,
  variant = "area",
  className,
  sectors = variant !== "bar",
}: MarketChartProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const visible = useHasSize(boxRef);
  const displayData = useMemo(() => prepareDisplayData(data, { maxPoints, normalize }), [data, maxPoints, normalize]);
  const chartColor = normalize ? getSeriesColor(data) : color;
  const sectorResults = useMemo(() => (sectors ? getSectors(displayData) : []), [displayData, sectors]);

  if (displayData.length < 2) {
    return (
      <div
        className={cn(
          "flex min-w-0 w-full items-center justify-center border border-nexus-line bg-[#090c11]/70 px-3 text-center font-display text-[0.8rem] text-muted-foreground",
          className,
        )}
        style={{ height }}
      >
        No trace yet. Showing the latest quote only.
      </div>
    );
  }

  const last = displayData[displayData.length - 1];
  const barMax = Math.max(...displayData.map((point) => point.value));
  const traceHeight = sectorResults.length ? height - SECTOR_STRIP_H : height;
  const baseline = normalize ? 0 : displayData[0].value;
  const dividers = sectorResults.slice(1).map((sector) => displayData[sector.start]?.time).filter(Boolean);

  return (
    <div className={cn("min-w-0 w-full overflow-hidden border border-nexus-line bg-[#080a0e]", className)} style={{ height }}>
      <div ref={boxRef} style={{ height: traceHeight }} className="relative">
        {/* Only draw when the chart is on screen: charts on hidden dashboard tabs have no size. */}
        {visible ? (
        <ResponsiveContainer width="100%" height="100%">
          {variant === "bar" ? (
            <BarChart data={displayData} margin={{ bottom: 4, left: 8, right: 8, top: 22 }} barCategoryGap="30%">
              <CartesianGrid vertical={false} stroke={COLORS.grid} strokeDasharray="2 4" />
              <XAxis
                dataKey="time"
                axisLine={{ stroke: COLORS.baseline }}
                tickLine={false}
                tick={{ fill: "#8B94A3", fontSize: 11, fontFamily: "Saira Semi Condensed, Barlow, sans-serif", fontWeight: 600 }}
                interval={0}
              />
              {/* Bars start at zero so the smallest value is still visible and comparable. */}
              <YAxis hide domain={[0, (max: number) => max * 1.08]} />
              <Tooltip cursor={{ fill: "rgba(255,255,255,0.04)" }} content={<TelemetryTooltip normalize={normalize} />} />
              <Bar dataKey="value" radius={0} animationDuration={600}>
                {displayData.map((point) => (
                  <Cell key={point.time} fill={point.value === barMax ? color : COLORS.baseline} />
                ))}
                <LabelList
                  dataKey="value"
                  position="top"
                  formatter={(value: number) => (normalize ? `${value.toFixed(1)}%` : Math.round(value))}
                  style={{ fill: "#EEF1F6", fontSize: 13, fontStyle: "italic", fontWeight: 700, fontFamily: "Saira Semi Condensed, Barlow, sans-serif" }}
                />
              </Bar>
            </BarChart>
          ) : (
            <LineChart data={displayData} margin={{ bottom: 6, left: 0, right: 10, top: 8 }}>
              <CartesianGrid vertical={false} stroke={COLORS.grid} strokeDasharray="2 4" />
              <XAxis dataKey="time" hide />
              <YAxis hide domain={["dataMin", "dataMax"]} />
              {dividers.map((time) => (
                <ReferenceLine key={time} x={time} stroke={COLORS.grid} strokeWidth={1} />
              ))}
              <ReferenceLine y={baseline} stroke={COLORS.baseline} strokeDasharray="3 3" strokeWidth={1} />
              <Tooltip
                cursor={{ stroke: "rgba(238,241,246,0.35)", strokeWidth: 1 }}
                content={<TelemetryTooltip normalize={normalize} />}
                isAnimationActive={false}
              />
              <Line
                type="linear"
                dataKey="value"
                stroke={chartColor}
                strokeWidth={1.75}
                strokeLinejoin="round"
                dot={(props) => {
                  // Recharts passes `key` inside props; React wants it set directly.
                  const { key, ...rest } = props as typeof props & { key?: string };
                  return <NowMarker key={key} {...rest} lastIndex={displayData.length - 1} color={chartColor} />;
                }}
                activeDot={{ r: 3, fill: "#ffffff", stroke: chartColor, strokeWidth: 2 }}
                animationDuration={700}
                animationEasing="ease-out"
                isAnimationActive
              />
            </LineChart>
          )}
        </ResponsiveContainer>
        ) : null}
        <span className="sr-only">
          {`Trend ${normalize ? `${last.value >= 0 ? "up" : "down"} ${Math.abs(last.value).toFixed(2)}% over the period` : `latest ${last.value}`}.`}
        </span>
      </div>

      {sectorResults.length ? <SectorStrip sectors={sectorResults} /> : null}
    </div>
  );
}

/** True once the element has a real width and height (false while inside a hidden tab). */
function useHasSize(ref: React.RefObject<HTMLDivElement | null>) {
  const [hasSize, setHasSize] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const check = () => setHasSize(element.clientWidth > 0 && element.clientHeight > 0);
    check();
    const observer = new ResizeObserver(check);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return hasSize;
}

/** The latest point: a solid dot with a soft ring, like the car marker on a live track map. */
function NowMarker(props: { cx?: number; cy?: number; index?: number; lastIndex: number; color: string }) {
  const { cx, cy, index, lastIndex, color } = props;
  if (index !== lastIndex || typeof cx !== "number" || typeof cy !== "number") return <g key={`dot-${index}`} />;
  return (
    <g key="now-marker">
      <circle cx={cx} cy={cy} r={6} fill={color} opacity={0.18} />
      <circle cx={cx} cy={cy} r={2.75} fill={color} stroke="#080a0e" strokeWidth={1} />
    </g>
  );
}

type Sector = { label: string; start: number; end: number; change: number; best: boolean };

/** Splits the window into three equal sectors and measures the move inside each. */
function getSectors(points: DisplayPoint[]): Sector[] {
  if (points.length < 6) return [];
  const bounds = [0, Math.round((points.length - 1) / 3), Math.round(((points.length - 1) * 2) / 3), points.length - 1];
  const sectors = [0, 1, 2].map((index) => {
    const from = points[bounds[index]].rawValue;
    const to = points[bounds[index + 1]].rawValue;
    const change = from ? ((to - from) / Math.abs(from)) * 100 : 0;
    return { label: `S${index + 1}`, start: bounds[index], end: bounds[index + 1], change, best: false };
  });
  const top = sectors.reduce((best, sector) => (sector.change > best.change ? sector : best), sectors[0]);
  if (top.change > 0.05) top.best = true;
  return sectors;
}

function SectorStrip({ sectors }: { sectors: Sector[] }) {
  return (
    <div className="flex items-center gap-[3px] border-t border-nexus-line px-1.5" style={{ height: SECTOR_STRIP_H }}>
      {sectors.map((sector) => {
        const tone = sector.best ? COLORS.best : sector.change > 0.05 ? COLORS.up : sector.change < -0.05 ? COLORS.down : COLORS.flat;
        const sign = sector.change > 0 ? "+" : "";
        return (
          <div
            key={sector.label}
            className="flex min-w-0 flex-1 items-center gap-1"
            title={`${sector.label}: ${sign}${sector.change.toFixed(2)}%${sector.best ? " (strongest third)" : ""}`}
          >
            <span className="font-display text-[0.55rem] font-bold italic leading-none text-muted-foreground">{sector.label}</span>
            <span className="h-[3px] flex-1" style={{ background: tone }} />
          </div>
        );
      })}
    </div>
  );
}

/** Hover readout styled as a timing-screen box: red tab, time, value. */
function TelemetryTooltip({ active, payload, label, normalize }: TooltipProps<number, string> & { normalize: boolean }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload as DisplayPoint;
  const value = Number(payload[0].value);
  const tone = !normalize ? "#EEF1F6" : value > 0.05 ? COLORS.up : value < -0.05 ? COLORS.down : COLORS.flat;

  return (
    <div className="border border-nexus-line border-l-2 border-l-primary bg-[#090c11]/95 px-2 py-1 shadow-panel">
      <p className="font-display text-[0.65rem] font-semibold leading-tight text-muted-foreground">{formatTime(label)}</p>
      <p className="font-display text-sm font-bold italic leading-tight tabular" style={{ color: tone }}>
        {normalize ? `${value > 0 ? "+" : ""}${value.toFixed(2)}%` : value.toFixed(2)}
      </p>
      {normalize && Number.isFinite(point.rawValue) ? (
        <p className="text-[0.65rem] leading-tight text-muted-foreground tabular">{formatRaw(point.rawValue)}</p>
      ) : null}
    </div>
  );
}

function formatTime(label: unknown) {
  const text = String(label ?? "");
  const date = new Date(text);
  if (!text || Number.isNaN(date.getTime()) || /^\d{1,2}:\d{2}/.test(text)) return text;
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(date);
}

function formatRaw(value: number) {
  return value >= 1000 ? value.toLocaleString(undefined, { maximumFractionDigits: 0 }) : value.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function prepareDisplayData(data: TrendPoint[], { maxPoints, normalize }: { maxPoints: number; normalize: boolean }): DisplayPoint[] {
  const cleanData = data
    .map((point) => ({
      rawValue: Number(point.value),
      time: String(point.time ?? ""),
      value: Number(point.value),
    }))
    .filter((point) => point.time && Number.isFinite(point.rawValue));

  const thinnedData = thinSeries(cleanData, maxPoints);
  if (!normalize) return thinnedData;

  const firstValue = thinnedData[0]?.rawValue;
  if (!Number.isFinite(firstValue) || firstValue === 0) return [];

  return thinnedData.map((point) => ({
    ...point,
    value: Number((((point.rawValue - firstValue) / Math.abs(firstValue)) * 100).toFixed(4)),
  }));
}

function thinSeries<T>(series: T[], maxPoints: number) {
  if (series.length <= maxPoints) return series;

  const interval = (series.length - 1) / (maxPoints - 1);
  return Array.from({ length: maxPoints }, (_, index) => series[Math.round(index * interval)]).filter(Boolean);
}

function getSeriesColor(data: TrendPoint[]) {
  const cleanValues = data.map((point) => Number(point.value)).filter(Number.isFinite);
  const firstValue = cleanValues[0];
  const lastValue = cleanValues.at(-1);

  if (
    typeof firstValue !== "number" ||
    typeof lastValue !== "number" ||
    !Number.isFinite(firstValue) ||
    !Number.isFinite(lastValue) ||
    firstValue === 0
  ) return COLORS.flat;

  const percentChange = ((lastValue - firstValue) / Math.abs(firstValue)) * 100;
  if (percentChange > 0.05) return COLORS.up;
  if (percentChange < -0.05) return COLORS.down;
  return COLORS.flat;
}
