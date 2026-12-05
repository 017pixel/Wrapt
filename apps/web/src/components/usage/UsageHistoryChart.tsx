import { useEffect, useMemo, useRef, useState } from "react";
import type { UsageCurrency, UsageDailyPoint, UsageRange } from "@wrapt/contracts";
import { formatUsageCost } from "../../lib/usageMoney";

const number = new Intl.NumberFormat("de-DE", { notation: "compact", maximumFractionDigits: 1 });
const fullNumber = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 0 });

type ChartPoint = UsageDailyPoint & { x: number; y: number };

function parseDay(day: string): Date {
  return new Date(`${day}T12:00:00`);
}

function dateKey(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

const rangeDays: Record<Exclude<UsageRange, "all">, number> = { "7d": 7, "30d": 30, "90d": 90, "365d": 365 };

/** Füllt fehlende Kalendertage mit Null, damit die Kurve zeitlich korrekt bleibt. */
function buildSeries(data: UsageDailyPoint[], range: UsageRange): UsageDailyPoint[] {
  if (data.length === 0) return [];
  const known = new Map(data.map((point) => [point.date, point]));
  const end = parseDay(dateKey(new Date()));
  const start = range === "all"
    ? parseDay(data[0]!.date)
    : (() => {
        const value = new Date(end);
        value.setDate(value.getDate() - (rangeDays[range] - 1));
        return value;
      })();
  const series: UsageDailyPoint[] = [];
  for (let cursor = new Date(start); cursor <= end; cursor.setDate(cursor.getDate() + 1)) {
    const key = dateKey(cursor);
    series.push(known.get(key) ?? {
      date: key,
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheCreationTokens: 0,
      totalTokens: 0,
      totalCost: 0,
    });
  }
  return series;
}

function niceCeil(value: number): number {
  if (value <= 0) return 1;
  const exponent = Math.floor(Math.log10(value));
  const base = 10 ** exponent;
  const step = value / base;
  const factor = step <= 1 ? 1 : step <= 2 ? 2 : step <= 5 ? 5 : 10;
  return factor * base;
}

/** Weiche Linie durch alle Tagespunkte (Catmull-Rom, auf den Plotbereich begrenzt). */
function smoothPath(points: ChartPoint[], plotTop: number, plotBottom: number): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0]!.x} ${points[0]!.y}`;
  const clamp = (value: number) => Math.min(plotBottom, Math.max(plotTop, value));
  let path = `M ${points[0]!.x} ${points[0]!.y}`;
  for (let index = 0; index < points.length - 1; index += 1) {
    const before = points[index - 1] ?? points[index]!;
    const current = points[index]!;
    const next = points[index + 1]!;
    const after = points[index + 2] ?? next;
    const controlOneX = current.x + (next.x - before.x) / 6;
    const controlOneY = clamp(current.y + (next.y - before.y) / 6);
    const controlTwoX = next.x - (after.x - current.x) / 6;
    const controlTwoY = clamp(next.y - (after.y - current.y) / 6);
    path += ` C ${controlOneX} ${controlOneY}, ${controlTwoX} ${controlTwoY}, ${next.x} ${next.y}`;
  }
  return path;
}

function useElementWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(900);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => setWidth(Math.max(320, element.clientWidth));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

export function UsageHistoryChart({ data, range, currency }: { data: UsageDailyPoint[]; range: UsageRange; currency: UsageCurrency }) {
  const { ref, width } = useElementWidth<HTMLDivElement>();
  const [hovered, setHovered] = useState<number | null>(null);
  const compact = width < 620;
  const height = compact ? 280 : 360;
  const padding = { top: 30, right: compact ? 12 : 20, bottom: 52, left: compact ? 48 : 62 };
  const plotWidth = Math.max(1, width - padding.left - padding.right);
  const plotHeight = Math.max(1, height - padding.top - padding.bottom);
  const plotBottom = padding.top + plotHeight;
  const series = useMemo(() => buildSeries(data, range), [data, range]);

  const totals = useMemo(() => {
    const totalTokens = data.reduce((sum, point) => sum + point.totalTokens, 0);
    const totalCost = data.reduce((sum, point) => sum + point.totalCost, 0);
    const peak = data.reduce<UsageDailyPoint | null>((best, point) => best === null || point.totalTokens > best.totalTokens ? point : best, null);
    return { totalTokens, totalCost, peak };
  }, [data]);

  const points = useMemo<ChartPoint[]>(() => {
    if (series.length === 0) return [];
    const max = niceCeil(Math.max(1, ...series.map((point) => point.totalTokens)));
    return series.map((point, index) => ({
      ...point,
      x: padding.left + (series.length === 1 ? plotWidth / 2 : index / (series.length - 1) * plotWidth),
      y: padding.top + (1 - point.totalTokens / max) * plotHeight,
    }));
  }, [series, padding.left, padding.top, plotHeight, plotWidth]);

  const yMax = niceCeil(Math.max(1, ...series.map((point) => point.totalTokens)));
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((fraction) => ({ value: yMax * fraction, y: padding.top + (1 - fraction) * plotHeight }));
  const xTicks = useMemo(() => {
    if (series.length === 0) return [];
    const target = Math.max(2, Math.min(compact ? 4 : 6, Math.floor(plotWidth / (compact ? 84 : 110))));
    const step = Math.max(1, Math.ceil((series.length - 1) / Math.max(1, target - 1)));
    const indices = new Set<number>();
    for (let index = 0; index < series.length; index += step) indices.add(index);
    indices.add(series.length - 1);
    return [...indices].map((index) => ({
      index,
      x: padding.left + (series.length === 1 ? plotWidth / 2 : index / (series.length - 1) * plotWidth),
      label: parseDay(series[index]!.date).toLocaleDateString("de-DE", series.length > 90
        ? { month: "short", year: "2-digit" }
        : { day: "2-digit", month: "2-digit" }),
    }));
  }, [compact, series, padding.left, plotWidth]);

  const linePath = smoothPath(points, padding.top, plotBottom);
  const areaPath = points.length > 0
    ? `${linePath} L ${points.at(-1)!.x} ${plotBottom} L ${points[0]!.x} ${plotBottom} Z`
    : "";
  const seriesKey = series.length > 0 ? `${series[0]!.date}-${series.at(-1)!.date}-${series.length}` : "empty";
  const hoveredPoint = hovered === null ? null : points[hovered] ?? null;

  if (data.length === 0) {
    return <p className="usage-empty">Für diesen Zeitraum liegen noch keine Tokenwerte vor.</p>;
  }

  return (
    <>
      <div className="usage-history-summary">
        <div><span>Gesamt</span><strong>{number.format(totals.totalTokens)} Tokens</strong></div>
        <div><span>Kosten</span><strong>{formatUsageCost(totals.totalCost, currency)}</strong></div>
        <div><span>Stärkster Tag</span><strong>{totals.peak ? parseDay(totals.peak.date).toLocaleDateString("de-DE", { day: "2-digit", month: "short" }) : "–"}</strong></div>
      </div>
      <div className="usage-history-chart-wrap" ref={ref}>
        <svg
          className="usage-history-chart"
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label="Tokenverbrauch nach Tag als Verlaufskurve"
          onPointerMove={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            const x = (event.clientX - rect.left) * (width / rect.width);
            let nearest = 0;
            for (let index = 1; index < points.length; index += 1) {
              if (Math.abs(points[index]!.x - x) < Math.abs(points[nearest]!.x - x)) nearest = index;
            }
            setHovered(nearest);
          }}
          onPointerLeave={() => setHovered(null)}
        >
          <text className="usage-history-axis-title" x={0} y={12}>Tokens</text>
          <text className="usage-history-axis-title" x={width} y={height - 6} textAnchor="end">Datum</text>
          {yTicks.map((tick) => (
            <g key={tick.value}>
              <line className="usage-history-grid" x1={padding.left} x2={padding.left + plotWidth} y1={tick.y} y2={tick.y} />
              <text className="usage-history-axis" x={padding.left - 10} y={tick.y + 3} textAnchor="end">{number.format(tick.value)}</text>
            </g>
          ))}
          {xTicks.map((tick) => (
            <text className="usage-history-axis" key={`${tick.index}-${tick.label}`} x={tick.x} y={plotBottom + 26} textAnchor="middle">{tick.label}</text>
          ))}
          <g key={seriesKey}>
            <path className="usage-history-area" d={areaPath} />
            <path className="usage-history-line" d={linePath} pathLength={1} />
            {points.length <= 60 ? points.filter((point) => point.totalTokens > 0).map((point) => <circle className="usage-history-dot" key={point.date} cx={point.x} cy={point.y} r={2.2} />) : null}
          </g>
          {hoveredPoint ? (
            <g className="usage-history-hover">
              <line x1={hoveredPoint.x} x2={hoveredPoint.x} y1={padding.top} y2={plotBottom} />
              <circle cx={hoveredPoint.x} cy={hoveredPoint.y} r={4} />
            </g>
          ) : null}
        </svg>
        {hoveredPoint ? (
          <div
            className="usage-history-tooltip"
            style={{ left: `${Math.min(88, Math.max(12, hoveredPoint.x / width * 100))}%`, top: `${hoveredPoint.y / height * 100}%` }}
            aria-live="polite"
          >
            <strong>{parseDay(hoveredPoint.date).toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "long" })}</strong>
            <span>{fullNumber.format(hoveredPoint.totalTokens)} Tokens</span>
            <small>{formatUsageCost(hoveredPoint.totalCost, currency)}</small>
          </div>
        ) : null}
      </div>
    </>
  );
}
