import type { ServerMetricHistorySample } from "@wrapt/contracts";

/** Obergrenze des Verlaufs; die tatsächliche Punktzahl folgt aus dashboard.historyMilliseconds. */
const MAXIMUM_HISTORY_SAMPLES = 720;

/**
 * Der Verlauf verteilt höchstens 720 Punkte auf das konfigurierte Fenster.
 * Bei kurzen Abfragen und langen Fenstern wird deshalb seltener gesammelt,
 * damit die Achse nicht auf eine Stunde gestaucht wird.
 */
export function deriveHistorySampling(windowMilliseconds: number, cacheMilliseconds: number) {
  const window = Math.max(cacheMilliseconds, windowMilliseconds);
  const sampleMilliseconds = Math.max(cacheMilliseconds, Math.ceil(window / MAXIMUM_HISTORY_SAMPLES));
  return {
    sampleMilliseconds,
    maximumSamples: Math.max(2, Math.min(MAXIMUM_HISTORY_SAMPLES, Math.floor(window / sampleMilliseconds))),
  };
}

/** Hängt einen Messpunkt an und hält Fenster und Obergrenze ein. */
export function appendHistorySample(
  history: readonly ServerMetricHistorySample[],
  sample: ServerMetricHistorySample,
  now: number,
  windowMilliseconds: number,
  maximumSamples: number,
): ServerMetricHistorySample[] {
  if (history.at(-1)?.timestamp === sample.timestamp) return [...history];
  return [...history, sample]
    .filter((entry) => Date.parse(entry.timestamp) >= now - windowMilliseconds)
    .slice(-maximumSamples);
}
