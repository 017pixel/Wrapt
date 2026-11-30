import { InfoIcon, RefreshIcon } from "../components/icons";
import type { DashboardSystemState } from "./DashboardSystemPanels";

export function DashboardStatus({
  state,
  staleSources,
  unavailableSources,
  refreshing,
  onRetry,
}: {
  state: DashboardSystemState;
  staleSources: readonly string[];
  unavailableSources: readonly string[];
  refreshing: boolean;
  onRetry: () => void;
}) {
  const unavailable = unavailableSources.length > 0;
  const stale = staleSources.length > 0;
  const needsRetry = unavailable || stale;
  const detail = unavailable
    ? `${unavailableSources.join(", ")} ${unavailableSources.length === 1 ? "ist" : "sind"} gerade nicht erreichbar. Vorhandene Werte bleiben sichtbar.`
    : stale
      ? "Die Daten sind veraltet. Warte kurz, die Anzeige aktualisiert sich automatisch."
      : state.detail;

  return (
    <section className="dash-status" data-tone={state.tone} aria-label="Systemstatus" aria-live="polite">
      <InfoIcon className="h-4 w-4 shrink-0" aria-hidden />
      <div className="dash-status-copy">
        <strong>{state.label}</strong>
        {detail ? <span>{detail}</span> : null}
      </div>
      {needsRetry ? (
        <button type="button" className="quiet-button min-h-11 shrink-0 px-4" onClick={onRetry} disabled={refreshing}>
          <RefreshIcon className="h-4 w-4" />
          {refreshing ? "Wird aktualisiert" : "Erneut versuchen"}
        </button>
      ) : null}
    </section>
  );
}
