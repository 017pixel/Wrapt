import type { ServerMetricHistorySample, ServerMetrics } from "@wrapt/contracts";

export interface DashboardHistoryPoint {
  timestamp: number;
  cpuPercent: number;
  memoryPercent: number;
  diskUsedPercent: number | null;
  loadAverage: [number, number, number] | null;
  loadPerCore: number | null;
  iowaitPercent: number | null;
  blockedCount: number | null;
  pressureIoSome: number | null;
  pressureMemoryFull: number | null;
  temperatureCelsius: number | null;
  received: number | null;
  transmitted: number | null;
  diskRead: number | null;
  diskWrite: number | null;
}

function finiteOrNull(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function loadAverage(value: [number, number, number] | null | undefined): [number, number, number] | null {
  return value && value.every((entry) => Number.isFinite(entry)) ? value : null;
}

/** Echte Messpunkte in Zeitreihenfolge. Ungültige Zeitstempel fallen weg. */
export function parseDashboardHistory(history: readonly ServerMetricHistorySample[]): DashboardHistoryPoint[] {
  return history
    .flatMap((sample): DashboardHistoryPoint[] => {
      const timestamp = Date.parse(sample.timestamp);
      if (!Number.isFinite(timestamp)) return [];
      return [{
        timestamp,
        cpuPercent: sample.cpuPercent,
        memoryPercent: sample.memoryPercent,
        diskUsedPercent: finiteOrNull(sample.diskUsedPercent),
        loadAverage: loadAverage(sample.loadAverage),
        loadPerCore: finiteOrNull(sample.loadPerCore),
        iowaitPercent: finiteOrNull(sample.iowaitPercent),
        blockedCount: finiteOrNull(sample.blockedCount),
        pressureIoSome: finiteOrNull(sample.pressureIoSomeAvg10),
        pressureMemoryFull: finiteOrNull(sample.pressureMemoryFullAvg10),
        temperatureCelsius: finiteOrNull(sample.temperatureCelsius),
        received: finiteOrNull(sample.networkReceivedBytesPerSecond),
        transmitted: finiteOrNull(sample.networkTransmittedBytesPerSecond),
        diskRead: finiteOrNull(sample.diskReadBytesPerSecond),
        diskWrite: finiteOrNull(sample.diskWriteBytesPerSecond),
      }];
    })
    .sort((left, right) => left.timestamp - right.timestamp);
}

export function dashboardHistory(metrics: ServerMetrics | undefined): DashboardHistoryPoint[] {
  const source = metrics?.historyExtended?.length ? metrics.historyExtended : metrics?.history;
  return source ? parseDashboardHistory(source) : [];
}

export interface DashboardTrend {
  direction: "up" | "down" | "flat";
  label: string;
  value: number;
}

/** Vergleich der letzten beiden Messungen, ohne fehlende Werte zu erfinden. */
export function dashboardTrend(values: readonly (number | null)[], formatDifference: (value: number) => string): DashboardTrend | null {
  const valid = values.filter((value): value is number => value !== null && Number.isFinite(value));
  if (valid.length < 2) return null;
  const difference = valid.at(-1)! - valid.at(-2)!;
  if (Math.abs(difference) < 0.05) return { direction: "flat", label: "Stabil", value: 0 };
  return {
    direction: difference > 0 ? "up" : "down",
    label: `${difference > 0 ? "+" : "−"}${formatDifference(Math.abs(difference))}`,
    value: difference,
  };
}
