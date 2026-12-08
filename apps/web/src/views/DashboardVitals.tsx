import type { ReactNode } from "react";
import type { ServerMetrics } from "@wrapt/contracts";
import { Meter, Sparkline, loadTone, type ChartTone } from "../components/charts";
import { formatBytes } from "../lib/format";
import { PanelError, queryMessage, type DashboardQuery as Query } from "./DashboardPanels";
import { dashboardHistory, dashboardTrend, type DashboardTrend } from "./dashboardHistory";
import { decimal, formatByteRate, percentOf, realDisks } from "./dashboardMetrics";
import { cpuWaitPercent } from "./dashboardBottleneck";

type VitalTone = "normal" | "elevated" | "high" | "missing";

const toneLabels: Record<VitalTone, string> = {
  normal: "Normal",
  elevated: "Erhöht",
  high: "Hoch",
  missing: "Keine Werte",
};

function loadLevel(value: number, elevated: number, high: number): VitalTone {
  if (value >= high) return "high";
  if (value >= elevated) return "elevated";
  return "normal";
}

function Trend({ trend, directionLabel }: { trend: DashboardTrend | null; directionLabel: string }) {
  if (!trend) return <p className="dash-vital-trend is-pending">Verlauf baut sich auf</p>;
  const arrow = trend.direction === "up" ? "↑" : trend.direction === "down" ? "↓" : "→";
  const direction = trend.direction === "up" ? "Steigend" : trend.direction === "down" ? "Fallend" : "Stabil";
  return (
    <p className={`dash-vital-trend is-${trend.direction}`}>
      <span aria-hidden>{arrow}</span>
      <span>{trend.label}</span>
      <span className="sr-only">{directionLabel}: {direction}</span>
    </p>
  );
}

function Vital({
  label,
  value,
  unit,
  display,
  detail,
  caption,
  tone = "normal",
  trend,
  directionLabel,
  band,
  pending = false,
}: {
  label: string;
  value: string;
  unit?: string | undefined;
  display?: ReactNode | undefined;
  detail?: ReactNode | undefined;
  caption: string;
  tone?: VitalTone | undefined;
  trend: DashboardTrend | null;
  directionLabel: string;
  band?: ReactNode | undefined;
  pending?: boolean;
}) {
  return (
    <article className="dash-vital" aria-label={label} aria-busy={pending || undefined}>
      <header>
        <span>{label}</span>
        <span className="dash-vital-status" data-tone={tone}>{pending ? "Lädt" : toneLabels[tone]}</span>
      </header>
      <div className={`dash-vital-value${label === "Systemlast" ? " is-load" : ""}`}>
        {pending ? (
          <><span className="dash-vital-placeholder dash-skeleton-line" aria-hidden /><span className="sr-only">{label} wird geladen</span></>
        ) : display ?? <>{value}{unit ? <span className="dash-vital-unit">{unit}</span> : null}</>}
      </div>
      {!pending && detail ? <div className="dash-vital-detail">{detail}</div> : null}
      <p className="dash-vital-caption">{pending ? <span className="dash-skeleton-line" aria-hidden /> : caption}</p>
      <Trend trend={pending ? null : trend} directionLabel={directionLabel} />
      {band ? <div className="dash-vital-band">{band}</div> : null}
    </article>
  );
}

function StallStrip({ metrics }: { metrics: ServerMetrics | undefined }) {
  const blocked = metrics?.blocked;
  if (!metrics || !blocked) return null;
  const waiters = blocked.top.length
    ? blocked.top.map((entry) => entry.count > 1 ? `${entry.name} × ${entry.count}` : entry.name).join(" · ")
    : "Keine Prozesse im Wartezustand";
  const swap = metrics.swap;
  const pressureIo = metrics.pressure?.io?.some.avg10 ?? null;
  const tone = blocked.count >= 6 ? "high" : blocked.count >= 3 ? "elevated" : "normal";

  return (
    <div className="dash-stall" data-tone={tone} role="group" aria-label="Blockiert">
      <div className="dash-stall-count">
        <span>Blockiert</span>
        <strong>{blocked.count}</strong>
        <small>D-State</small>
      </div>
      <div className="dash-stall-waiters">
        <span>Top-Wartende</span>
        <p>{waiters}</p>
      </div>
      <dl className="dash-stall-facts">
        <div><dt>Lauffähig</dt><dd>{blocked.running ?? "—"}</dd></div>
        <div><dt>Swap</dt><dd>{swap ? formatBytes(swap.usedBytes) : "—"}</dd></div>
        <div><dt>I/O-Druck</dt><dd>{pressureIo === null ? "—" : `${decimal.format(pressureIo)} %`}</dd></div>
      </dl>
    </div>
  );
}

function NetworkValue({ value }: { value: number | null | undefined }) {
  const rate = formatByteRate(value);
  return rate === null
    ? <span className="dash-vital-missing">Nicht verfügbar</span>
    : <>{rate.value}<span className="dash-vital-unit">{rate.unit}</span></>;
}

function historyBand(values: readonly (number | null)[], current: number, tone: ChartTone = "accent") {
  const valid = values.filter((value): value is number => value !== null);
  return valid.length >= 2
    ? <Sparkline values={valid} tone={tone} height={26} />
    : <Meter value={current} tone={loadTone(current)} label="Aktueller Wert" />;
}

function rateDifference(value: number): string {
  const rate = formatByteRate(value);
  return rate ? `${rate.value} ${rate.unit}` : "0 KB/s";
}

export function VitalsBand({
  metrics,
  showMetrics,
  showError = true,
}: {
  metrics: Query<ServerMetrics>;
  showMetrics: boolean;
  metricsStale: boolean;
  showError?: boolean;
}) {
  if (!showMetrics) return null;

  const data = metrics.data;
  const history = dashboardHistory(data);
  const pending = metrics.isPending && !data;
  const unavailable = !data && !pending;
  const memoryPercent = data ? percentOf(data.memory.usedBytes, data.memory.totalBytes) : 0;
  const temperature = data?.temperatureCelsius ?? null;
  const busiestDisk = data
    ? realDisks(data.disks).reduce<ServerMetrics["disks"][number] | undefined>((fullest, disk) =>
      !fullest || disk.usedPercent > fullest.usedPercent ? disk : fullest,
    undefined)
    : undefined;
  const received = data?.network?.receivedBytesPerSecond ?? null;
  const transmitted = data?.network?.transmittedBytesPerSecond ?? null;
  const networkAvailable = received !== null || transmitted !== null;
  const networkTotal = networkAvailable ? (received ?? 0) + (transmitted ?? 0) : null;
  const coreCount = data?.cpu?.cores ?? 0;
  const load = data?.loadAverage[0] ?? 0;
  const loadPerCore = coreCount > 0 ? load / coreCount : null;
  const wait = cpuWaitPercent(data);
  const pressureIo = data?.pressure?.io?.some.avg10 ?? null;
  const memoryCaption = data
    ? [
        `${formatBytes(data.memory.usedBytes)} von ${formatBytes(data.memory.totalBytes)}`,
        data.swap && data.swap.usedBytes > 0 ? `Swap ${formatBytes(data.swap.usedBytes)}` : null,
        data.tmpfs && data.tmpfs.usedBytes > 0 ? `tmpfs ${formatBytes(data.tmpfs.usedBytes)}` : null,
      ].filter((part): part is string => part !== null).join(" · ")
    : unavailable ? "Nicht verfügbar" : "";
  const percentPoints = (value: number) => `${decimal.format(value)} Prozentpunkte`;

  return (
    <>
    <section className="dash-vitals" aria-label="Systemkennzahlen">
      {showError && metrics.isError ? (
        <PanelError message={queryMessage(metrics.error, "Systemwerte nicht verfügbar")} error={metrics.error} onRetry={() => void metrics.refetch()} />
      ) : null}

      <Vital
        label="CPU"
        value={data ? decimal.format(data.cpuPercent) : "—"}
        unit={data ? "%" : undefined}
        detail={data ? (
          <dl className="dash-vital-detail-list">
            <div><dt>davon Warten (I/O)</dt><dd>{wait === null ? "Nicht verfügbar" : `${decimal.format(wait)} %`}</dd></div>
            {pressureIo === null || (pressureIo < 5 && Math.abs(pressureIo - (wait ?? 0)) < 5) ? null : (
              <div><dt>I/O-Druck (PSI)</dt><dd>{`${decimal.format(pressureIo)} %`}</dd></div>
            )}
          </dl>
        ) : undefined}
        caption={unavailable ? "Nicht verfügbar" : "Rechenlast ohne I/O-Wartezeit"}
        tone={data ? loadLevel(data.cpuPercent, 75, 90) : "missing"}
        trend={dashboardTrend(history.map((point) => point.cpuPercent), percentPoints)}
        directionLabel="CPU"
        pending={pending}
        band={data ? historyBand(history.map((point) => point.cpuPercent), data.cpuPercent) : undefined}
      />
      <Vital
        label="Arbeitsspeicher"
        value={data ? memoryPercent.toFixed(0) : "—"}
        unit={data ? "%" : undefined}
        caption={memoryCaption}
        tone={data ? loadLevel(memoryPercent, 80, 92) : "missing"}
        trend={dashboardTrend(history.map((point) => point.memoryPercent), percentPoints)}
        directionLabel="Arbeitsspeicher"
        pending={pending}
        band={data ? historyBand(history.map((point) => point.memoryPercent), memoryPercent, "ok") : undefined}
      />
      <Vital
        label="Vollstes Laufwerk"
        value={busiestDisk ? busiestDisk.usedPercent.toFixed(0) : "—"}
        unit={data ? "%" : undefined}
        caption={busiestDisk ? `${busiestDisk.mount} · ${formatBytes(busiestDisk.availableBytes)} frei` : data ? "Keine Laufwerke erkannt" : unavailable ? "Nicht verfügbar" : ""}
        tone={busiestDisk ? loadLevel(busiestDisk.usedPercent, 82, 92) : "missing"}
        trend={dashboardTrend(history.map((point) => point.diskUsedPercent), percentPoints)}
        directionLabel="Laufwerksbelegung"
        pending={pending}
        band={busiestDisk ? historyBand(history.map((point) => point.diskUsedPercent), busiestDisk.usedPercent) : undefined}
      />
      <Vital
        label="Netzwerk"
        value=""
        caption={!data ? "Nicht verfügbar" : networkAvailable ? "Aktuelle Übertragung" : "Keine Messwerte"}
        tone={networkAvailable ? "normal" : "missing"}
        trend={dashboardTrend(history.map((point) => point.received === null && point.transmitted === null
          ? null
          : (point.received ?? 0) + (point.transmitted ?? 0)), rateDifference)}
        directionLabel="Netzwerkübertragung"
        pending={pending}
        display={data?.network ? (
          <dl className="dash-vital-flow">
            <div><dt>Empfangen</dt><dd><NetworkValue value={received} /></dd></div>
            <div><dt>Senden</dt><dd><NetworkValue value={transmitted} /></dd></div>
          </dl>
        ) : "—"}
        band={networkTotal === null ? undefined : historyBand(history.map((point) =>
          point.received === null && point.transmitted === null ? null : (point.received ?? 0) + (point.transmitted ?? 0)), networkTotal, "ok")}
      />
      <Vital
        label="Temperatur"
        value={temperature === null ? "—" : decimal.format(temperature)}
        unit={temperature === null ? undefined : "°C"}
        caption={!data ? "Nicht verfügbar" : temperature === null ? "Kein Sensorwert" : "Aktueller Sensorwert"}
        tone={temperature === null ? "missing" : loadLevel(temperature, 70, 85)}
        trend={dashboardTrend(history.map((point) => point.temperatureCelsius), (value) => `${decimal.format(value)} °C`)}
        directionLabel="Temperatur"
        pending={pending}
        band={temperature === null ? undefined : historyBand(history.map((point) => point.temperatureCelsius), temperature, "warn")}
      />
      <Vital
        label="Systemlast"
        value=""
        detail={data ? (
          <><span>Last je Kern</span><strong>{`${decimal.format(load)} / ${coreCount || "—"} = ${loadPerCore === null ? "—" : decimal.format(loadPerCore)}`}</strong></>
        ) : undefined}
        caption={data ? "Durchschnittliche Last" : unavailable ? "Nicht verfügbar" : ""}
        tone={data ? loadPerCore === null ? "missing" : loadLevel(loadPerCore, 1, 2) : "missing"}
        trend={dashboardTrend(history.map((point) => point.loadAverage?.[0] ?? null), (value) => decimal.format(value))}
        directionLabel="Systemlast"
        pending={pending}
        display={data ? (
          <dl className="dash-load-values">
            {data.loadAverage.map((value, index) => (
              <div key={index}>
                <dt>{index === 0 ? 1 : index === 1 ? 5 : 15} Min.</dt>
                <dd>{decimal.format(value)}</dd>
              </div>
            ))}
          </dl>
        ) : undefined}
        band={data ? (
          <div className="dash-load-bars" aria-label="Systemlast der letzten 1, 5 und 15 Minuten">
            {data.loadAverage.map((value, index) => (
              <span key={index} title={`${index === 0 ? 1 : index === 1 ? 5 : 15} Minuten: ${decimal.format(value)}${coreCount > 0 ? ` (${decimal.format(value / coreCount)} pro Kern)` : ""}`}>
                <i style={{ width: `${coreCount > 0 ? Math.min(100, (value / coreCount) * 50) : 0}%` }} />
              </span>
            ))}
          </div>
        ) : undefined}
      />
    </section>
    <StallStrip metrics={data} />
    </>
  );
}
