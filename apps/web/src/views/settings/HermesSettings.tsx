import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card } from "../../components/Card";
import { HermesIcon, LoaderIcon, WarningIcon } from "../../components/icons";
import { apiClient } from "../../lib/apiClient";
import { wraptQueries } from "../../lib/queryOptions";
import { applyHostCapabilities, getHostCapabilities } from "../../lib/hostCapabilities";

export function HermesSettings() {
  const queryClient = useQueryClient();
  const settings = useQuery(wraptQueries.hermesSettings());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const enabled = settings.data?.enabled ?? false;

  const toggle = async () => {
    if (saving || settings.data === undefined) return;
    setSaving(true);
    setError("");
    try {
      const updated = await apiClient.saveHermesSettings({ enabled: !enabled });
      if (!updated) throw new Error("Hermes konnte nicht umgeschaltet werden.");
      queryClient.setQueryData(wraptQueries.hermesSettings().queryKey, updated);
      applyHostCapabilities({ ...getHostCapabilities(), hermes: updated.enabled });
      void queryClient.invalidateQueries({ queryKey: ["hermes", "status"] });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Hermes konnte nicht umgeschaltet werden.");
      void settings.refetch();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card
      title="Hermes Agent"
      subtitle="Optional. Ohne Aktivierung laufen keine Hermes-Dienste."
      action={<HermesIcon className="h-4 w-4 text-faint" />}
    >
      <div id="settings-hermes">
        <button
          type="button"
          className="settings-toggle-row"
          role="switch"
          aria-checked={enabled}
          disabled={saving || settings.data === undefined}
          onClick={() => void toggle()}
        >
          <span className="grid min-w-0 gap-[2px] text-left">
            <strong className="flex items-center gap-2">
              {saving ? <LoaderIcon className="h-3.5 w-3.5 animate-spin" /> : null}
              Hermes aktivieren
            </strong>
            <small className="text-xs font-normal text-faint">
              {enabled
                ? "Aktiv. Chat, Verwaltung und Dienste sind verfügbar."
                : "Aus. Keine Hermes-Prozesse, Routen oder Update-Timer."}
            </small>
          </span>
          <span className={`settings-toggle-switch ${enabled ? "is-on" : ""}`} aria-hidden="true">
            <span className="settings-toggle-thumb" />
          </span>
        </button>
        {error ? <p className="flex items-start gap-2 pt-3 text-[12px] text-bad" role="alert">
          <WarningIcon className="h-3.5 w-3.5 shrink-0" />{error}
        </p> : null}
      </div>
    </Card>
  );
}
