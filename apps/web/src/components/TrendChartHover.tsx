import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { ChartSeries } from "./charts";

const numberFormat = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1 });

const TOOLTIP_WIDTH = 260;

function formatTimestamp(timestamp: number): string {
  return new Date(timestamp).toLocaleString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function nearestIndex(timestamps: readonly number[], target: number): number {
  let nearest = 0;
  let distance = Infinity;
  for (let index = 0; index < timestamps.length; index += 1) {
    const nextDistance = Math.abs(timestamps[index]! - target);
    if (nextDistance >= distance) continue;
    distance = nextDistance;
    nearest = index;
  }
  return nearest;
}

/** Hover- und Tastaturdetails für echte Zeitpunkte eines Verlaufsdiagramms. */
export function TrendChartHover({ series, label = "Messverlauf" }: { series: readonly ChartSeries[]; label?: string }) {
  const plotRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const timestamps = useMemo(() => [...new Set(
    series.flatMap((item) => [...(item.timestamps ?? [])]).filter(Number.isFinite),
  )].sort((left, right) => left - right), [series]);
  const start = timestamps[0] ?? 0;
  const end = timestamps.at(-1) ?? start;
  const span = end - start;
  const activeTimestamp = activeIndex === null ? null : timestamps[activeIndex] ?? null;
  const position = activeTimestamp === null || span <= 0
    ? 100
    : ((activeTimestamp - start) / span) * 100;

  const move = (event: PointerEvent<HTMLDivElement>) => {
    const rect = plotRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || timestamps.length === 0) return;
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    setActiveIndex(nearestIndex(timestamps, start + ratio * span));
  };

  const keyboard = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight" && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    if (event.key === "Home") { setActiveIndex(0); return; }
    if (event.key === "End") { setActiveIndex(timestamps.length - 1); return; }
    const current = activeIndex ?? timestamps.length - 1;
    setActiveIndex(Math.max(0, Math.min(timestamps.length - 1, current + (event.key === "ArrowRight" ? 1 : -1))));
  };

  if (timestamps.length === 0) return null;

  const readouts = activeTimestamp === null ? [] : series.flatMap((item) => {
    if (!item.timestamps?.length || !item.values.length) return [];
    const index = item.timestamps.indexOf(activeTimestamp);
    if (index < 0) return [];
    const value = item.values[index];
    if (typeof value !== "number" || !Number.isFinite(value)) return [];
    return [{
      id: item.id,
      label: item.label,
      tone: item.tone,
      value: item.formatValue ? item.formatValue(value) : numberFormat.format(value),
    }];
  });

  return (
    <div
      ref={plotRef}
      className="chart-hover-layer"
      role="img"
      tabIndex={0}
      aria-label={`${label}. Mit den Pfeiltasten lassen sich die Messpunkte abfragen.`}
      onPointerMove={move}
      onPointerLeave={() => setActiveIndex(null)}
      onFocus={() => setActiveIndex(timestamps.length - 1)}
      onBlur={() => setActiveIndex(null)}
      onKeyDown={keyboard}
    >
      {activeTimestamp !== null ? (
        <>
          <span className="chart-hover-line" style={{ left: `${position}%` }} aria-hidden />
          <div className="chart-tooltip" style={{ left: `clamp(0px, calc(${position}% - ${TOOLTIP_WIDTH / 2}px), calc(100% - ${TOOLTIP_WIDTH}px))` }} aria-live="polite">
            <time dateTime={new Date(activeTimestamp).toISOString()}>{formatTimestamp(activeTimestamp)}</time>
            <dl>
              {readouts.map((readout) => (
                <div key={readout.id}>
                  <dt><i className={`chart-swatch is-${readout.tone}`} aria-hidden />{readout.label}</dt>
                  <dd>{readout.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </>
      ) : null}
    </div>
  );
}
