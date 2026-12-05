import { Link } from "react-router";
import { Card } from "../../components/Card";
import { HERMES_V2_PATH } from "../../lib/hermesV2Routes";
import { useAppPreferences } from "../../stores/appPreferences";
import { useHostCapabilities } from "../../lib/hostCapabilities";

/**
 * Einstellung für die experimentelle Hermes-V2-Oberfläche. Der Schalter persistiert
 * über die vorhandene App-Präferenz; beim Deaktivieren fällt die Hermes-
 * Oberfläche sofort vollständig auf die klassische UI zurück.
 */
export function HermesV2Settings() {
  const enabled = useAppPreferences((state) => state.hermesV2Enabled);
  const setHermesV2Enabled = useAppPreferences((state) => state.setHermesV2Enabled);
  const unavailable = !useHostCapabilities().hermes;

  return (
    <Card>
      <div id="settings-hermes-v2" className="settings-plain">
        <button
          type="button"
          className="settings-toggle-row"
          role="switch"
          aria-checked={enabled}
          disabled={unavailable}
          onClick={() => setHermesV2Enabled(!enabled)}
        >
          <span className="text-left">
            <strong>Hermes V2 aktivieren</strong>
          </span>
          <span className={`settings-toggle-switch ${enabled ? "is-on" : ""}`} aria-hidden="true">
            <span className="settings-toggle-thumb" />
          </span>
        </button>
        {enabled && !unavailable ? (
          <div className="flex flex-wrap gap-2">
            <Link className="quiet-button" to={HERMES_V2_PATH}>Hermes V2 öffnen</Link>
          </div>
        ) : null}
      </div>
    </Card>
  );
}
