import { useEffect, useState } from "react";
import {
  appearanceThemeCatalog,
  appearanceThemePresetIds,
  appearanceThemePresets,
  type AppearanceColors,
  type AppearanceResponse,
  type AppearanceTheme,
  type AppearanceThemePresetId,
} from "@wrapt/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "../lib/apiClient";
import { wraptQueries } from "../lib/queryOptions";
import { applyAppearanceTheme, themeColorToHex } from "../lib/themeRuntime";
import { OverlayTransparencySettings } from "./OverlayTransparencySettings";

type ColorKey = keyof AppearanceColors;
type ColorGroup = {
  id: string;
  label: string;
  keys: readonly ColorKey[];
};

const colorLabels: Record<ColorKey, string> = {
  accent: "Akzent",
  accentContrast: "Akzenttext",
  background: "Grundfläche",
  surface: "Karte",
  surfaceRaised: "Erhöht",
  surfaceOverlay: "Overlay",
  sidebar: "Sidebar",
  topbar: "Topbar",
  bottomBar: "Bottom-Bar",
  text: "Text",
  muted: "Gedämpfter Text",
  faint: "Dezenter Text",
  border: "Rahmen",
  borderStrong: "Starker Rahmen",
  input: "Eingabe",
  hover: "Hover",
  selected: "Ausgewählt",
  focus: "Fokus",
  success: "Erfolg",
  warning: "Warnung",
  danger: "Fehler",
  info: "Info",
};

const colorGroups: readonly ColorGroup[] = [
  {
    id: "surfaces",
    label: "Flächen",
    keys: ["background", "surface", "surfaceRaised", "surfaceOverlay", "sidebar", "bottomBar"],
  },
  {
    id: "text",
    label: "Text",
    keys: ["text", "muted", "faint"],
  },
  {
    id: "interaction",
    label: "Interaktion",
    keys: ["accent", "accentContrast", "hover", "selected", "focus", "border", "borderStrong", "input"],
  },
  {
    id: "status",
    label: "Status",
    keys: ["success", "warning", "danger", "info"],
  },
];

export function AppearanceSettings() {
  const queryClient = useQueryClient();
  const appearanceQuery = wraptQueries.appearance();
  const appearance = useQuery(appearanceQuery);
  const [theme, setTheme] = useState<AppearanceTheme | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (appearance.data?.theme) setTheme(appearance.data.theme);
  }, [appearance.data?.theme]);

  useEffect(() => {
    if (theme) applyAppearanceTheme(theme);
  }, [theme]);

  if (appearance.isError) return <p className="appearance-message is-error" role="alert">Die Theme-Einstellungen konnten nicht geladen werden.</p>;
  if (!theme) return <div className="settings-notification-skeleton"><span /><span /><span /></div>;

  const publishTheme = (next: AppearanceTheme) => {
    setTheme(next);
    queryClient.setQueryData<AppearanceResponse>(appearanceQuery.queryKey, (current) => current ? { ...current, theme: next } : current);
  };

  const selectPreset = (preset: AppearanceThemePresetId | "custom") => {
    if (preset === "custom") {
      publishTheme({ ...theme, preset });
      setMessage(null);
      return;
    }
    publishTheme({ preset, colors: appearanceThemePresets[preset] });
    setMessage(null);
  };

  const updateColor = (key: ColorKey, value: string) => {
    publishTheme({ preset: "custom", colors: { ...theme.colors, [key]: value } });
    setMessage(null);
  };

  const save = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const result = await apiClient.saveAppearance(theme);
      if (result) {
        setTheme(result.theme);
        applyAppearanceTheme(result.theme);
        queryClient.setQueryData(appearanceQuery.queryKey, result);
      }
      setMessage("Theme gespeichert.");
    } catch {
      setMessage("Das Theme konnte nicht gespeichert werden.");
    } finally {
      setSaving(false);
    }
  };

  const selectedPreset = appearanceThemePresetIds.includes(theme.preset as AppearanceThemePresetId)
    ? theme.preset
    : null;

  return (
    <div className="appearance-settings">
      <OverlayTransparencySettings />
      <section id="settings-design-themes" className="appearance-theme-section" aria-labelledby="appearance-theme-title">
        <header className="appearance-section-heading">
          <h3 id="appearance-theme-title">Vorgefertigte Themes</h3>
        </header>
        {(["T3 Code", "VS Code inspiriert", "Wrapt entworfen"] as const).map((group) => (
          <div className="appearance-theme-group" key={group}>
            <h4>{group}</h4>
            <div className="appearance-theme-grid">
              {appearanceThemeCatalog.filter((item) => item.group === group).map((item) => {
                const colors = appearanceThemePresets[item.id];
                const isSelected = selectedPreset === item.id;
                return (
                  <button
                    type="button"
                    className={`appearance-theme-card ${isSelected ? "is-selected" : ""}`}
                    key={item.id}
                    data-theme-id={item.id}
                    aria-label={item.label}
                    aria-pressed={isSelected}
                    onClick={() => selectPreset(item.id)}
                  >
                    <span className="appearance-theme-swatch" aria-hidden="true">
                      <span style={{ backgroundColor: colors.background }} />
                      <span style={{ backgroundColor: colors.surface }} />
                      <span style={{ backgroundColor: colors.accent }} />
                    </span>
                    <span className="appearance-theme-copy">
                      <strong>{item.label}</strong>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
        <button type="button" className={`appearance-custom-option ${theme.preset === "custom" ? "is-selected" : ""}`} aria-label="Eigene Farben" aria-pressed={theme.preset === "custom"} onClick={() => selectPreset("custom")}>
          <strong>Eigene Farben</strong>
        </button>
      </section>

      <section id="settings-design-colors" className="appearance-customizer" aria-labelledby="appearance-customizer-title">
        <header className="appearance-section-heading">
          <h3 id="appearance-customizer-title">Theme anpassen</h3>
        </header>
        <div className="appearance-color-groups">
          {colorGroups.map((group) => (
            <section className="appearance-color-group" key={group.id} aria-labelledby={`appearance-group-${group.id}`}>
              <header><h4 id={`appearance-group-${group.id}`}>{group.label}</h4></header>
              <div className="appearance-color-grid">
                {group.keys.map((key) => {
                  const color = theme.colors[key];
                  const label = colorLabels[key];
                  return (
                    <label className="appearance-color-field" key={key}>
                      <span><strong>{label}</strong></span>
                      <span className="appearance-color-control">
                        <input type="color" value={themeColorToHex(color) ?? "#000000"} onChange={(event) => updateColor(key, event.target.value)} aria-label={`${label} ändern`} />
                        <code>{color}</code>
                      </span>
                    </label>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </section>

      <div className="appearance-actions">
        <button type="button" className="quiet-button-primary" disabled={saving} onClick={() => void save()}>{saving ? "Speichert …" : "Theme speichern"}</button>
        <button type="button" className="quiet-button" disabled={saving} onClick={() => selectPreset("t3-code")}>T3 Code laden</button>
        {message ? <span className={message.includes("konnte") ? "is-error" : ""} role="status">{message}</span> : null}
      </div>
    </div>
  );
}
