import { useState } from "react";
import benjaminPortrait from "../../assets/intro/benjamin.png";
import { Card } from "../../components/Card";
import { ExternalLinkIcon, InfoIcon } from "../../components/icons";
import { useIntroPreferences } from "../../stores/introPreferences";
import "./settings-about.css";

/**
 * Persönliche Über-Karte mit den beiden Onboarding-Aktionen. Die Einführung
 * selbst liegt im AppShell; hier wird nur der bestehende Store angesprochen.
 */
export function SettingsAbout() {
  const pageTipsEnabled = useIntroPreferences((state) => state.pageTipsEnabled);
  const setPageTipsEnabled = useIntroPreferences((state) => state.setPageTipsEnabled);
  const openWelcome = useIntroPreferences((state) => state.openWelcome);
  const resetPageTips = useIntroPreferences((state) => state.resetPageTips);
  const [notice, setNotice] = useState<string | null>(null);

  const showWelcome = () => {
    setNotice(null);
    openWelcome();
  };

  const resetTips = () => {
    resetPageTips();
    setNotice(pageTipsEnabled
      ? "Seitentipps werden beim nächsten Seitenbesuch wieder angezeigt."
      : "Seitentipps sind aus. Beim Einschalten erscheinen sie wieder.");
  };

  return (
    <div id="settings-general-about">
      <Card title="Über Wrapt" action={<InfoIcon className="h-4 w-4 text-faint" />}>
        <div className="settings-about">
          <div className="settings-about-person">
            <img
              className="settings-about-portrait"
              src={benjaminPortrait}
              alt="Benjamin, Pixelporträt"
            />
            <div className="settings-about-copy">
              <strong>Wrapt von Benjamin · 017pixel</strong>
              <p>
                Open Source unter MIT. Inspiriert von T3 Code – danke an Theo und das
                T3-Team.
              </p>
              <a
                className="settings-about-link"
                href="https://github.com/017pixel/Wrapt"
                target="_blank"
                rel="noreferrer"
              >
                GitHub öffnen
                <ExternalLinkIcon className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          <button
            type="button"
            className="settings-toggle-row settings-about-toggle"
            role="switch"
            aria-checked={pageTipsEnabled}
            onClick={() => {
              setNotice(null);
              setPageTipsEnabled(!pageTipsEnabled);
            }}
          >
            <span className="settings-about-toggle-copy">
              <strong>Seitentipps anzeigen</strong>
              <small>
                Beim ersten Besuch einer Seite erscheint ein kurzer Hinweis. Einmal pro
                Browser und jederzeit abschaltbar.
              </small>
            </span>
            <span
              className={`settings-toggle-switch ${pageTipsEnabled ? "is-on" : ""}`}
              aria-hidden="true"
            >
              <span className="settings-toggle-thumb" />
            </span>
          </button>

          <div className="settings-about-actions">
            <button type="button" className="quiet-button" onClick={showWelcome}>
              Einführung erneut anzeigen
            </button>
            <button type="button" className="quiet-button" onClick={resetTips}>
              Seitentipps zurücksetzen
            </button>
          </div>

          {notice ? (
            <p className="settings-about-notice" role="status">
              {notice}
            </p>
          ) : null}
        </div>
      </Card>
    </div>
  );
}
