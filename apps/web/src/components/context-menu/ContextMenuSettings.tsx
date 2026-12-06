import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  contextMenuConfigSurfaces,
  defaultContextMenuConfig,
  type ContextMenuConfig,
  type ContextMenuConfigResponse,
  type ContextMenuConfigSurface,
} from "@wrapt/contracts";
import { Card } from "../Card";
import { apiClient } from "../../lib/apiClient";
import { wraptQueries } from "../../lib/queryOptions";

const surfaceLabels: Record<ContextMenuConfigSurface, string> = {
  "host.context-menu.project": "Sidebar: Projekte",
  "host.context-menu.file": "Dateibaum: Dateien",
  "host.context-menu.directory": "Dateibaum: Ordner",
  "host.context-menu.terminal": "Terminal-Sidebar",
  "host.context-menu.git": "Git",
  "host.context-menu.agent-session": "Agent-Sitzungen",
  "host.context-menu.tool": "Werkzeuge und Panels",
  "host.context-menu.statusbar": "Statusleiste",
  "host.context-menu.extensions": "Plugins und Extensions",
};

export function ContextMenuSettings() {
  const queryClient = useQueryClient();
  const query = useQuery(wraptQueries.contextMenu());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const config = query.data?.contextMenu ?? defaultContextMenuConfig;

  const save = async (next: ContextMenuConfig) => {
    setSaving(true);
    setError("");
    try {
      const response = await apiClient.saveContextMenu(next);
      if (response) queryClient.setQueryData<ContextMenuConfigResponse>(wraptQueries.contextMenu().queryKey, response);
    } catch {
      setError("Die Rechtsklick-Einstellungen konnten nicht gespeichert werden.");
    } finally {
      setSaving(false);
    }
  };

  return <div className="context-menu-settings">
    <Card title="Rechtsklick-Menüs">
      <button type="button" className="settings-toggle-row" disabled={saving} onClick={() => void save({ ...config, enabled: !config.enabled })}>
        <span><strong>Globale Menüs</strong></span>
        <span className={`settings-toggle-switch ${config.enabled ? "is-on" : ""}`} role="switch" aria-checked={config.enabled}><span className="settings-toggle-thumb" /></span>
      </button>
    </Card>

    <Card title="Bereiche">
      <div className="context-menu-surface-list">
        {contextMenuConfigSurfaces.map((surface) => {
          const enabled = config.surfaces[surface]?.enabled ?? true;
          return <button key={surface} type="button" className="settings-toggle-row" disabled={saving || !config.enabled} onClick={() => void save({ ...config, surfaces: { ...config.surfaces, [surface]: { enabled: !enabled } } })}>
            <span><strong>{surfaceLabels[surface]}</strong></span>
            <span className={`settings-toggle-switch ${enabled ? "is-on" : ""}`} role="switch" aria-checked={enabled}><span className="settings-toggle-thumb" /></span>
          </button>;
        })}
      </div>
    </Card>
    {error ? <p className="context-menu-settings-message text-bad" role="alert">{error}</p> : null}
  </div>;
}
