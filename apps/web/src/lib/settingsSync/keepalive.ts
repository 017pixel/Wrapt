import type { UiSettingKey, UiSettingValue } from "@wrapt/contracts";

const KEEPALIVE_MAX_BYTES = 60_000;

/**
 * Letzter Schreibversuch beim Schließen der Seite. `keepalive` überlebt den
 * Seitenabbau; zu große Payloads werden bewusst ausgelassen, weil der nächste
 * Start über die gespeicherte Markierung ohnehin abgleicht.
 */
export function flushSettingsKeepalive(
  clientId: string,
  pending: ReadonlyMap<UiSettingKey, { value: UiSettingValue }>,
): void {
  if (pending.size === 0) return;
  const body = JSON.stringify({
    clientId,
    changes: [...pending.entries()].map(([key, change]) => ({ key, value: change.value })),
  });
  if (body.length > KEEPALIVE_MAX_BYTES || new TextEncoder().encode(body).length > KEEPALIVE_MAX_BYTES) return;
  try {
    void fetch("/api/v1/settings/ui", {
      method: "PUT",
      keepalive: true,
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body,
    }).catch(() => undefined);
  } catch {
    // Der nächste Start gleicht über die gespeicherte Markierung ab.
  }
}
