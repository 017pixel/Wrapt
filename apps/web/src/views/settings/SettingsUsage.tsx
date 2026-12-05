import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { UsageMonitoring, UsageProviderId } from "@wrapt/contracts";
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
    <div id="settings-usage">
      <Card title="Limitüberwachung">
        <UsageControls />
      </Card>
    </div>
  );
}

function UsageControls() {
  const queryClient = useQueryClient();
  const monitoring = useQuery(wraptQueries.usageMonitoring());
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const current = monitoring.data?.monitoring;

  const save = async (next: UsageMonitoring) => {
    setSaving(true);
    setMessage("");
    try {
      const response = await apiClient.saveUsageMonitoring(next);
      if (response) queryClient.setQueryData(wraptQueries.usageMonitoring().queryKey, response);
      setMessage("Die Limitüberwachung wurde gespeichert.");
      void queryClient.invalidateQueries({ queryKey: ["usage"] });
    } catch {
      setMessage("Die Limitüberwachung konnte nicht gespeichert werden.");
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
      {message ? <p className="text-[12px] text-muted" role="status">{message}</p> : null}
    </div>
    )}</QueryBoundary>
  );
}
