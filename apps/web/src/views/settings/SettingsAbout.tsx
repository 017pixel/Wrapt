import benjaminPortrait from "../../assets/intro/benjamin.png";
import "./settings-about.css";

export function SettingsAbout() {
  return (
    <section id="settings-general-about" className="settings-about" aria-label="Über Wrapt">
      <div className="settings-about-person">
        <img
          className="settings-about-portrait"
          src={benjaminPortrait}
          alt="Benjamin, Pixelporträt"
        />
        <div className="settings-about-copy">
          <strong>Wrapt von Benjamin · 017pixel</strong>
          <p>Open Source unter MIT. Inspiriert von T3 Code – danke an Theo und das T3-Team.</p>
          <a
            className="settings-about-link"
            href="https://github.com/017pixel/Wrapt"
            target="_blank"
            rel="noreferrer"
          >
            GitHub öffnen
          </a>
        </div>
      </div>
    </section>
  );
}
