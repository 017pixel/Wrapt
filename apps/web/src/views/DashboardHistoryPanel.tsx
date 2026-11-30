import { useState } from "react";
import type { ServerMetrics } from "@wrapt/contracts";
import { TrendChart, type ChartSeries } from "../components/charts";
import { TrendChartHover } from "../components/TrendChartHover";
import { ActivityIcon } from "../components/icons";
import { Panel, PanelError, PanelSkeleton, queryMessage, type DashboardQuery as Query } from "./DashboardPanels";
import { dashboardHistory, type DashboardHistoryPoint } from "./dashboardHistory";
import { decimal } from "./dashboardMetrics";
import { formatByteRate } from "./DashboardVitals";

type HistoryTab = "compute" | "network" | "disk" | "temperature";

const HISTORY_TABS: { id: HistoryTab; label: string }[] = [
  { id: "compute", label: "CPU / RAM" },
  { id: "network", label: "Netzwerk" },
  { id: "disk", label: "Disk-I/O" },
  { id: "temperature", label: "Temperatur" },
];

interface HistoryChartModel {
  series: ChartSeries[];
  points: DashboardHistoryPoint[];
  bounds?: { min: number; max: number };
  scaleHint?: string;
  emptyHint: string;
}

function formatRateReadout(value: number | null | undefined): string {
  const rate = formatByteRate(value);
  return rate === null ? "Nicht verfügbar" : `${rate.value} ${rate.unit}`;
}

function computeModel(points: DashboardHistoryPoint[]): HistoryChartModel {
  const last = points.at(-1);
  return {
    points,
    series: [
      {
        id: "cpu",
        label: "CPU",
        values: points.map((point) => point.cpuPercent),
        timestamps: points.map((point) => point.timestamp),
        tone: "accent",
        readout: last ? `${decimal.format(last.cpuPercent)} %` : "",
        formatValue: (value) => `${decimal.format(value)} %`,
      },
      {
        id: "memory",
        label: "Arbeitsspeicher",
        values: points.map((point) => point.memoryPercent),
        timestamps: points.map((point) => point.timestamp),
        tone: "ok",
        readout: last ? `${decimal.format(last.memoryPercent)} %` : "",
        formatValue: (value) => `${decimal.format(value)} %`,
      },
    ],
    bounds: { min: 0, max: 100 },
    scaleHint: "0–100 %",
    emptyHint: "Keine CPU- oder Speicherwerte vorhanden",
  };
}

interface RateSpec {
  primary: "received" | "diskRead";
  secondary: "transmitted" | "diskWrite";
  primaryLabel: string;
  secondaryLabel: string;
  emptyHint: string;
}

const RATE_SPECS: Record<"network" | "disk", RateSpec> = {
  network: {
    primary: "received",
    secondary: "transmitted",
    primaryLabel: "Empfangen",
    secondaryLabel: "Senden",
    emptyHint: "Für Netzwerk wurden noch keine Raten gespeichert",
  },
  disk: {
    primary: "diskRead",
    secondary: "diskWrite",
    primaryLabel: "Lesen",
    secondaryLabel: "Schreiben",
    emptyHint: "Für Festplatten wurden noch keine Raten gespeichert",
  },
};

/** Jede Richtung zeichnet nur echte Messpunkte auf einer gemeinsamen Zeitachse. */
function rateModel(points: DashboardHistoryPoint[], spec: RateSpec): HistoryChartModel {
  const selected = points.filter((point) => point[spec.primary] !== null || point[spec.secondary] !== null);
  const series: ChartSeries[] = [];
  const primaryPoints = selected.filter((point) => point[spec.primary] !== null);
  const primaryValues = primaryPoints.map((point) => point[spec.primary] as number);
  if (primaryValues.length) {
    series.push({
      id: spec.primary,
      label: spec.primaryLabel,
      values: primaryValues,
      timestamps: primaryPoints.map((point) => point.timestamp),
      tone: "accent",
      readout: formatRateReadout(primaryValues.at(-1)),
      formatValue: formatRateReadout,
    });
  }
  const secondaryPoints = selected.filter((point) => point[spec.secondary] !== null);
  const secondaryValues = secondaryPoints.map((point) => point[spec.secondary] as number);
  if (secondaryValues.length) {
    series.push({
      id: spec.secondary,
      label: spec.secondaryLabel,
      values: secondaryValues,
      timestamps: secondaryPoints.map((point) => point.timestamp),
      tone: "ok",
      readout: formatRateReadout(secondaryValues.at(-1)),
      formatValue: formatRateReadout,
    });
  }
  if (!series.length) return { series, points: selected, emptyHint: spec.emptyHint };
  const peak = Math.max(...series.flatMap((item) => [...item.values]));
  return {
    series,
    points: selected,
    bounds: { min: 0, max: peak > 0 ? peak * 1.1 : 1 },
    scaleHint: `Spitze ${formatRateReadout(peak)}`,
    emptyHint: spec.emptyHint,
  };
}

function temperatureModel(points: DashboardHistoryPoint[]): HistoryChartModel {
  const selected = points.filter((point) => point.temperatureCelsius !== null);
  const values = selected.map((point) => point.temperatureCelsius as number);
  const last = values.at(-1);
  return {
    points: selected,
    series: values.length ? [{
      id: "temperature",
      label: "Temperatur",
      values,
      timestamps: selected.map((point) => point.timestamp),
      tone: "warn",
      readout: last === undefined ? "" : `${decimal.format(last)} °C`,
      formatValue: (value) => `${decimal.format(value)} °C`,
    }] : [],
    bounds: { min: 0, max: Math.max(100, ...values.map((value) => value + 10)) },
    scaleHint: "°C",
    emptyHint: "Für Temperatur wurden noch keine Sensorwerte gespeichert",
  };
}

function buildModel(points: DashboardHistoryPoint[], tab: HistoryTab): HistoryChartModel {
  if (tab === "compute") return computeModel(points);
  if (tab === "temperature") return temperatureModel(points);
  return rateModel(points, RATE_SPECS[tab]);
}

function axisLabel(timestamp: number, span: number): string {
  const date = new Date(timestamp);
  if (!Number.isFinite(date.getTime())) return "—";
  if (span > 6 * 3_600_000) {
    return date.toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  }
  if (span < 10 * 60_000) {
    return date.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  }
  return date.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
}

function axisLabels(points: DashboardHistoryPoint[]): string[] {
  const start = points.at(0);
  const end = points.at(-1);
  if (!start || !end) return [];
  const span = end.timestamp - start.timestamp;
  if (span <= 0) return [axisLabel(start.timestamp, 0)];
  return [start.timestamp, start.timestamp + span / 2, end.timestamp]
    .map((timestamp) => axisLabel(timestamp, span));
}

export function DashboardHistoryPanel({
  metrics,
  showError = true,
}: {
  metrics: Query<ServerMetrics>;
  stale: boolean;
  showError?: boolean;
}) {
  const [tab, setTab] = useState<HistoryTab>("compute");
  const data = metrics.data;
  const history = dashboardHistory(data);
  const pending = metrics.isPending && !data;
  const model = history.length ? buildModel(history, tab) : null;

  return (
    <Panel
      title="Messverlauf"
      subtitle="Vom Server gesammelte Messpunkte"
      icon={<ActivityIcon className="h-4 w-4" />}
      name="history"
      className="dash-history-panel"
      meta={data ? <span className="dash-meta-time">{history.length} {history.length === 1 ? "Punkt" : "Punkte"}</span> : null}
    >
      {showError && metrics.isError ? (
        <PanelError message={queryMessage(metrics.error, "Messverlauf nicht verfügbar")} error={metrics.error} onRetry={() => void metrics.refetch()} />
      ) : null}

      {pending ? (
        <PanelSkeleton label="Messverlauf laden" rows={4} />
      ) : !data ? (
        <p className="dash-muted">Keine Messwerte verfügbar.</p>
      ) : !history.length ? (
        <div className="dash-history-empty" role="status">
          <span className="dash-skeleton-line" aria-hidden />
          <p>Noch keine Messpunkte im Verlauf</p>
          <small>Der Verlauf erscheint, sobald Messwerte vorliegen.</small>
        </div>
      ) : (
        <div className="dash-history-body">
          <div className="dash-history-toolbar">
            <div className="dash-history-tabs" role="group" aria-label="Messgröße">
              {HISTORY_TABS.map((item) => (
                <button key={item.id} type="button" className="dash-history-tab" aria-pressed={tab === item.id} onClick={() => setTab(item.id)}>
                  {item.label}
                </button>
              ))}
            </div>
            <span className="dash-history-hint">Hover oder Pfeiltasten für Details</span>
          </div>
          {model && model.points.length ? (
            <TrendChart
              series={model.series}
              axisLabels={axisLabels(model.points)}
              emptyHint={model.emptyHint}
              height={248}
              {...(model.bounds ? { bounds: model.bounds } : {})}
              {...(model.scaleHint ? { scaleHint: model.scaleHint } : {})}
            >
              <TrendChartHover series={model.series} />
            </TrendChart>
          ) : (
            <div className="dash-history-empty" role="status">
              <p>{model?.emptyHint ?? "Keine Werte für diesen Zeitraum."}</p>
              <small>Die Anzeige füllt sich automatisch mit den nächsten Messungen.</small>
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}
