import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/**
 * Persönliche Einführung: Willkommensdialog und kurze Tipps pro Seite.
 *
 * Der dauerhafte Stand wird zwischen den Geräten abgeglichen. `welcomeOpen`
 * bleibt bewusst flüchtig und wird nicht gespeichert, damit ein Neuladen
 * keinen Dialog aufreißt. Unbekannte oder beschädigte Werte fallen auf die
 * Defaults zurück.
 */

export const INTRO_STORAGE_KEY = "wrapt.intro.v1";
export const INTRO_VERSION = 1;

export interface IntroPreferencesState {
  /** Der Willkommensdialog wurde vollständig gesehen oder bewusst beendet. */
  welcomeSeen: boolean;
  /** Seitentipps sind eingeschaltet. */
  pageTipsEnabled: boolean;
  /** Pfade, deren Seitentipp bereits gezeigt wurde. */
  seenPages: string[];
  /** Flüchtig: Dialog ist gerade geöffnet (auch aus den Einstellungen). */
  welcomeOpen: boolean;
  openWelcome: () => void;
  closeWelcome: () => void;
  completeWelcome: () => void;
  resetWelcome: () => void;
  markPageSeen: (key: string) => void;
  resetPageTips: () => void;
  setPageTipsEnabled: (enabled: boolean) => void;
}

export type IntroPreferencesData = Pick<
  IntroPreferencesState,
  "welcomeSeen" | "pageTipsEnabled" | "seenPages"
>;

export function defaultIntroPreferences(): IntroPreferencesData {
  return { welcomeSeen: false, pageTipsEnabled: true, seenPages: [] };
}

/** Validierte Daten aus einem beliebigen persistierten Wert. */
export function sanitizeIntroPreferences(raw: unknown): IntroPreferencesData {
  const defaults = defaultIntroPreferences();
  if (typeof raw !== "object" || raw === null) return defaults;
  const value = raw as Record<string, unknown>;
  const seenPages = Array.isArray(value.seenPages)
    ? [...new Set(value.seenPages.filter((entry): entry is string => typeof entry === "string" && entry.length > 0))]
    : defaults.seenPages;
  return {
    welcomeSeen: value.welcomeSeen === true,
    pageTipsEnabled: value.pageTipsEnabled !== false,
    seenPages,
  };
}

/** Fallback für Umgebungen ohne localStorage (Headless, Tests): No-op. */
const memoryOnlyStorage: Storage = {
  get length() { return 0; },
  clear: () => undefined,
  getItem: () => null,
  key: () => null,
  removeItem: () => undefined,
  setItem: () => undefined,
};

function browserStorage(): Storage {
  if (typeof window === "undefined") return memoryOnlyStorage;
  try {
    return window.localStorage ?? memoryOnlyStorage;
  } catch {
    // Safari im privaten Modus oder blockierte Cookies: Der Store läuft flüchtig weiter.
    return memoryOnlyStorage;
  }
}

// Beim Übernehmen eines `storage`-Events aus einem anderen Tab darf der
// persist-Middleware nicht sofort zurückschreiben, sonst schaukeln sich beide
// Tabs gegenseitig mit Storage-Events auf.
let suppressPersistWrite = false;

const safeStorage = (): Storage => {
  const storage = browserStorage();
  return {
    get length() { return storage.length; },
    clear: () => { try { storage.clear(); } catch { /* ignore */ } },
    getItem: (key) => {
      try {
        const raw = storage.getItem(key);
        if (raw === null) return null;
        // Beschädigte Einführungsdaten werden wie fehlende Daten behandelt.
        JSON.parse(raw);
        return raw;
      } catch {
        return null;
      }
    },
    key: (index) => { try { return storage.key(index); } catch { return null; } },
    removeItem: (key) => { try { storage.removeItem(key); } catch { /* ignore */ } },
    setItem: (key, value) => {
      if (suppressPersistWrite) return;
      try { storage.setItem(key, value); } catch { /* ignore */ }
    },
  };
};

export const useIntroPreferences = create<IntroPreferencesState>()(
  persist(
    (set) => ({
      ...defaultIntroPreferences(),
      welcomeOpen: false,
      openWelcome: () => set({ welcomeOpen: true }),
      closeWelcome: () => set({ welcomeOpen: false }),
      completeWelcome: () => set({ welcomeSeen: true, welcomeOpen: false }),
      resetWelcome: () => set({ welcomeSeen: false }),
      markPageSeen: (key) =>
        set((state) => {
          const page = key.trim();
          if (!page || state.seenPages.includes(page)) return {};
          return { seenPages: [...state.seenPages, page] };
        }),
      resetPageTips: () => set({ seenPages: [] }),
      setPageTipsEnabled: (pageTipsEnabled) => set({ pageTipsEnabled }),
    }),
    {
      name: INTRO_STORAGE_KEY,
      version: INTRO_VERSION,
      storage: createJSONStorage(safeStorage),
      partialize: (state) => ({
        welcomeSeen: state.welcomeSeen,
        pageTipsEnabled: state.pageTipsEnabled,
        seenPages: state.seenPages,
      }),
      migrate: (persisted) => sanitizeIntroPreferences(persisted),
      merge: (persisted, current) => ({
        ...current,
        ...sanitizeIntroPreferences(persisted),
        // Ein gespeicherter Dialogzustand darf nie einen Dialog öffnen.
        welcomeOpen: false,
      }),
    },
  ),
);

// Offene Tabs teilen den localStorage, erhalten aber kein `storage`-Event im
// schreibenden Tab. Dieser Listener hält bereits offene Tabs aktuell, ohne
// einen dort gerade geöffneten Willkommensdialog zu schließen.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== INTRO_STORAGE_KEY || !event.newValue) return;
    try {
      const parsed = JSON.parse(event.newValue) as { state?: unknown };
      const next = sanitizeIntroPreferences(parsed.state);
      suppressPersistWrite = true;
      try {
        useIntroPreferences.setState({
          ...next,
          welcomeOpen: useIntroPreferences.getState().welcomeOpen,
        });
      } finally {
        suppressPersistWrite = false;
      }
    } catch {
      // Beschädigte Werte aus anderen Tabs werden ignoriert.
    }
  });
}
