// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import {
  INTRO_STORAGE_KEY,
  defaultIntroPreferences,
  sanitizeIntroPreferences,
  useIntroPreferences,
} from "./introPreferences";

function resetStore() {
  useIntroPreferences.setState({ ...defaultIntroPreferences(), welcomeOpen: false });
}

afterEach(() => {
  localStorage.clear();
  resetStore();
});

describe("Einführungs-Präferenzen", () => {
  it("startet mit sinnvollen Defaults", () => {
    const state = useIntroPreferences.getState();
    expect(state.welcomeSeen).toBe(false);
    expect(state.pageTipsEnabled).toBe(true);
    expect(state.seenPages).toEqual([]);
    expect(state.welcomeOpen).toBe(false);
  });

  it("markiert eine Seite nur einmal und ignoriert leere Schlüssel", () => {
    useIntroPreferences.getState().markPageSeen("/projects");
    useIntroPreferences.getState().markPageSeen("/projects");
    useIntroPreferences.getState().markPageSeen("  ");
    useIntroPreferences.getState().markPageSeen("/terminal");
    expect(useIntroPreferences.getState().seenPages).toEqual(["/projects", "/terminal"]);
  });

  it("schließt den Willkommensdialog beim Abschluss dauerhaft", () => {
    useIntroPreferences.getState().openWelcome();
    expect(useIntroPreferences.getState().welcomeOpen).toBe(true);
    useIntroPreferences.getState().completeWelcome();
    expect(useIntroPreferences.getState()).toMatchObject({ welcomeSeen: true, welcomeOpen: false });
  });

  it("kann die Einführung und die Seitentipps zurücksetzen", () => {
    useIntroPreferences.getState().completeWelcome();
    useIntroPreferences.getState().markPageSeen("/files");
    useIntroPreferences.getState().resetWelcome();
    useIntroPreferences.getState().resetPageTips();
    expect(useIntroPreferences.getState().welcomeSeen).toBe(false);
    expect(useIntroPreferences.getState().seenPages).toEqual([]);
  });

  it("schaltet Seitentipps ab, ohne gesehene Seiten zu verlieren", () => {
    useIntroPreferences.getState().markPageSeen("/notizen");
    useIntroPreferences.getState().setPageTipsEnabled(false);
    expect(useIntroPreferences.getState().pageTipsEnabled).toBe(false);
    expect(useIntroPreferences.getState().seenPages).toEqual(["/notizen"]);
  });

  it("persistiert keine flüchtigen Dialogzustände", async () => {
    useIntroPreferences.getState().openWelcome();
    await Promise.resolve();
    const stored = JSON.parse(localStorage.getItem(INTRO_STORAGE_KEY) ?? "null") as {
      state?: Record<string, unknown>;
    } | null;
    expect(stored?.state).toBeDefined();
    expect(stored?.state).not.toHaveProperty("welcomeOpen");
  });

  it("verwirft beschädigte oder unbekannte Werte", () => {
    expect(sanitizeIntroPreferences(null)).toEqual(defaultIntroPreferences());
    expect(sanitizeIntroPreferences({ welcomeSeen: "ja", pageTipsEnabled: "nein", seenPages: [1, "", "/projects", "/projects"] })).toEqual({
      welcomeSeen: false,
      pageTipsEnabled: true,
      seenPages: ["/projects"],
    });
  });

  it("liest gültige Einstellungen bei der Rehydrierung", async () => {
    localStorage.setItem(INTRO_STORAGE_KEY, JSON.stringify({
      state: { welcomeSeen: true, pageTipsEnabled: false, seenPages: ["/projects", "/projects", 3] },
      version: 1,
    }));

    await useIntroPreferences.persist.rehydrate();

    expect(useIntroPreferences.getState()).toMatchObject({
      welcomeSeen: true,
      pageTipsEnabled: false,
      seenPages: ["/projects"],
      welcomeOpen: false,
    });
  });

  it("behandelt beschädigtes JSON wie fehlende Daten", async () => {
    localStorage.setItem(INTRO_STORAGE_KEY, "{kaputt");

    await useIntroPreferences.persist.rehydrate();

    expect(useIntroPreferences.getState()).toMatchObject(defaultIntroPreferences());
    expect(useIntroPreferences.getState().welcomeOpen).toBe(false);
  });

  it("übernimmt Änderungen aus einem anderen Tab, ohne den Dialog zu schließen", () => {
    useIntroPreferences.getState().openWelcome();

    window.dispatchEvent(new StorageEvent("storage", {
      key: INTRO_STORAGE_KEY,
      newValue: JSON.stringify({
        state: { welcomeSeen: true, pageTipsEnabled: false, seenPages: ["/projects"] },
        version: 1,
      }),
    }));

    expect(useIntroPreferences.getState()).toMatchObject({
      welcomeSeen: true,
      pageTipsEnabled: false,
      seenPages: ["/projects"],
      welcomeOpen: true,
    });
  });

  it("öffnet nach dem Laden keinen gespeicherten Dialog", async () => {
    localStorage.setItem(INTRO_STORAGE_KEY, JSON.stringify({
      state: { welcomeSeen: false, pageTipsEnabled: true, seenPages: [], welcomeOpen: true },
      version: 1,
    }));

    await useIntroPreferences.persist.rehydrate();

    expect(useIntroPreferences.getState().welcomeOpen).toBe(false);
  });
});
