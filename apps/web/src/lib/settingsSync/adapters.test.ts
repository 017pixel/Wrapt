// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { defaultShortcuts, normalizeShortcuts } from "../../config/shortcuts";
import { uiSettingsKeys } from "@wrapt/contracts";
import { useAppPreferences } from "../../stores/appPreferences";
import { useNotesPreferences } from "../../stores/notesPreferences";
import { settingsAdapters, settingsAdaptersByKey } from "./adapters";

beforeEach(() => {
  window.localStorage.clear();
  useAppPreferences.setState({ defaultPage: "dashboard", hermesV2Enabled: false, shortcuts: normalizeShortcuts(defaultShortcuts) });
});

describe("Einstellungs-Adapter", () => {
  it("registriert jeden Vertragsschlüssel genau einmal", () => {
    expect(settingsAdapters.map((adapter) => adapter.key).sort()).toEqual([...uiSettingsKeys].sort());
    expect(settingsAdapters).toHaveLength(uiSettingsKeys.length);
  });

  it("liest Zustand-Stores als versioniertes Serverformat", () => {
    useAppPreferences.setState({ defaultPage: "settings", hermesV2Enabled: true });
    expect(settingsAdaptersByKey.get("appPreferences")?.read()).toEqual({
      state: { defaultPage: "settings", hermesV2Enabled: true, shortcuts: defaultShortcuts },
      version: 7,
    });
  });

  it("wendet einen Serverwert auf den Store an", async () => {
    await settingsAdaptersByKey.get("appPreferences")?.apply({
      state: { defaultPage: "settings", hermesV2Enabled: true },
      version: 2,
    });
    expect(useAppPreferences.getState().defaultPage).toBe("settings");
    expect(useAppPreferences.getState().hermesV2Enabled).toBe(true);
  });

  it("gleicht eigene und deaktivierte Kürzel zwischen Clients ab", async () => {
    const shortcuts = normalizeShortcuts(defaultShortcuts);
    shortcuts.bindings.plugins = null;
    shortcuts.bindings.settings = { ctrl: true, alt: true, shift: false, meta: false, code: "KeyJ" };
    await settingsAdaptersByKey.get("appPreferences")?.apply({ state: { shortcuts }, version: 6 });
    expect(useAppPreferences.getState().shortcuts).toEqual(shortcuts);
    expect(settingsAdaptersByKey.get("appPreferences")?.read()).toMatchObject({ state: { shortcuts }, version: 7 });
  });

  it("gleicht bei Notizen nur die gemeinsamen Ansichtsoptionen ab", async () => {
    useNotesPreferences.setState({
      sidebarWidth: 330,
      sidebarCollapsed: true,
      lastOpenedNoteId: "note-1",
      expanded: { "note-1": true },
      collapsedSections: { trash: true, all: false },
      sectionOrder: ["all", "favorites", "trash"],
      favoriteOrder: ["note-1"],
    });
    const adapter = settingsAdaptersByKey.get("notesPreferences");
    const read = adapter?.read() as {
      state: Record<string, unknown>;
      version: number;
    };
    expect(read.version).toBe(3);
    expect(read.state).toEqual({
      expanded: { "note-1": true },
      collapsedSections: { trash: true, all: false },
      sectionOrder: ["all", "favorites", "trash"],
      favoriteOrder: ["note-1"],
    });

    await adapter?.apply({
      state: {
        expanded: { "note-2": true },
        collapsedSections: { trash: false, all: false },
        sectionOrder: ["all"],
        favoriteOrder: [],
      },
      version: 3,
    });
    expect(useNotesPreferences.getState().expanded).toEqual({ "note-2": true });
    expect(useNotesPreferences.getState().sectionOrder).toEqual(["all"]);
    expect(useNotesPreferences.getState().sidebarWidth).toBe(330);
    expect(useNotesPreferences.getState().sidebarCollapsed).toBe(true);
    expect(useNotesPreferences.getState().lastOpenedNoteId).toBe("note-1");
  });

  it("gleicht die Transparenz als Zahl ab und wendet sie sofort an", async () => {
    await settingsAdaptersByKey.get("overlayTransparency")?.apply(175);
    expect(settingsAdaptersByKey.get("overlayTransparency")?.read()).toBe(175);
    expect(document.documentElement.style.getPropertyValue("--glass-intensity")).toBe("1.75");
  });
});
