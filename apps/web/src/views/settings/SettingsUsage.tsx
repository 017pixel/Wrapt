import { useRef, useState, type CSSProperties } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  defaultContextMenuConfig,
  type ContextMenuConfig,
  type ContextMenuConfigResponse,
  type UsageMonitoring,
  type UsageProviderId,
} from "@wrapt/contracts";
import { Card } from "../../components/Card";
import { apiClient } from "../../lib/apiClient";
import { wraptQueries } from "../../lib/queryOptions";
import { QueryBoundary } from "../../components/QueryBoundary";

const usageMonitoringLabels: Record<UsageProviderId, string> = {
  codex: "Codex",
  opencode: "OpenCode Go",
  claude: "Claude Code",
};
const usageMonitoringOrder: UsageProviderId[] = ["opencode", "codex", "claude"];

export function SettingsUsage() {
  return (
    <div id="settings-usage" className="settings-stack">
      <Card title="Limitüberwachung">
        <UsageControls />
      </Card>
      <div id="settings-statusbar">
        <Card title="Statusleiste">
          <StatusBarFontSize />
        </Card>
      </div>
    </div>
  );
}

function UsageControls() {
  const queryClient = useQueryClient();
  const monitoring = useQuery(wraptQueries.usageMonitoring());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const current = monitoring.data?.monitoring;

  const save = async (next: UsageMonitoring) => {
    setSaving(true);
    setError("");
    try {
      const response = await apiClient.saveUsageMonitoring(next);
      if (response) queryClient.setQueryData(wraptQueries.usageMonitoring().queryKey, response);
      void queryClient.invalidateQueries({ queryKey: ["usage"] });
    } catch {
      setError("Die Limitüberwachung konnte nicht gespeichert werden.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <QueryBoundary
      isLoading={monitoring.isPending}
      isError={monitoring.isError}
      error={monitoring.error}
      data={current ? { current } : undefined}
      loadingLabel="Limitüberwachung wird geladen…"
      refetch={() => monitoring.refetch()}
    >{({ current }) => (
    <div className="notification-settings">
      {usageMonitoringOrder.map((provider) => (
        <button
          key={provider}
          type="button"
          className="settings-toggle-row"
          disabled={saving}
          onClick={() => void save({ ...current, [provider]: !current[provider] })}
        >
          <span>
            <strong>{usageMonitoringLabels[provider]}</strong>
          </span>
          <span
            className={`settings-toggle-switch ${current[provider] ? "is-on" : ""}`}
            role="switch"
            aria-checked={current[provider]}
            aria-label={`Limitüberwachung ${usageMonitoringLabels[provider]}`}
          >
            <span className="settings-toggle-thumb" />
          </span>
        </button>
      ))}
      {error ? <p className="text-[12px] text-bad" role="alert">{error}</p> : null}
    </div>
    )}</QueryBoundary>
  );
}

/**
 * Die Schriftgröße gehört zur Limit-Anzeige der Statusleiste. Sie wird erst
 * beim Loslassen oder Verlassen des Reglers gespeichert, damit ein Ziehen
 * nicht pro Pixel eine eigene Anfrage auslöst.
 */
function StatusBarFontSize() {
  const queryClient = useQueryClient();
  const configQuery = useQuery(wraptQueries.contextMenu());
  const config = configQuery.data?.contextMenu ?? defaultContextMenuConfig;
  const [draft, setDraft] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const savingRef = useRef(false);
  const value = draft ?? config.statusBar.fontSizePx;
  const progress = Math.min(100, Math.max(0, ((value - 10) / 10) * 100));

  const save = async (fontSizePx: number) => {
    if (savingRef.current) return;
    const current = queryClient.getQueryData<ContextMenuConfigResponse>(wraptQueries.contextMenu().queryKey)?.contextMenu ?? config;
    if (fontSizePx === current.statusBar.fontSizePx) {
      setDraft(null);
      return;
    }
    const next: ContextMenuConfig = {
      ...current,
      statusBar: { ...current.statusBar, fontSizePx },
    };
    savingRef.current = true;
    setSaving(true);
    setError("");
    try {
      const response = await apiClient.saveContextMenu(next);
      if (response) queryClient.setQueryData<ContextMenuConfigResponse>(wraptQueries.contextMenu().queryKey, response);
    } catch {
      setError("Die Schriftgröße konnte nicht gespeichert werden.");
    } finally {
      savingRef.current = false;
      setDraft(null);
      setSaving(false);
    }
  };

  const commit = () => {
    if (draft === null) return;
    void save(draft);
  };

  return (
    <div className="statusbar-font-size" aria-busy={saving}>
      <label htmlFor="statusbar-font-size">Schriftgröße</label>
      <div>
        <input
          id="statusbar-font-size"
          type="range"
          min={10}
          max={20}
          step={1}
          value={value}
          style={{ "--statusbar-font-size-progress": `${progress}%` } as CSSProperties}
          disabled={configQuery.isPending || saving}
          onChange={(event) => setDraft(Number(event.target.value))}
          onPointerUp={commit}
          onPointerCancel={commit}
          onKeyUp={commit}
          onBlur={commit}
          aria-label="Statusleisten-Schriftgröße"
        />
        <output htmlFor="statusbar-font-size">{value}px</output>
      </div>
      {error ? <p role="alert">{error}</p> : null}
    </div>
  );
}
