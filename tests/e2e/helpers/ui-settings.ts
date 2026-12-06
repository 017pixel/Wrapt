import { request } from "@playwright/test";
import { e2eOrigin } from "./environment";

const identity = { "tailscale-user-login": process.env.WRAPT_E2E_USER ?? "user@example.com" };

/**
 * Setzt die serverseitig synchronisierte Sidebar-Präferenz auf die Vorgaben
 * zurück. Mehrere Chromium-Specs teilen sich eine Testinstanz; ohne Reset
 * leakt eine ausgeblendete Seite in den nächsten Test.
 */
export async function resetSidebarPreferences(): Promise<void> {
  const api = await request.newContext({ baseURL: e2eOrigin, extraHTTPHeaders: identity });
  try {
    const response = await api.put("/api/v1/settings/ui", {
      data: {
        clientId: "e2e-sidebar-reset",
        changes: [{ key: "sidebarPreferences", value: { version: 5, state: {} } }],
      },
    });
    if (!response.ok()) {
      throw new Error(`Sidebar-Einstellung konnte nicht zurückgesetzt werden: ${response.status()} ${await response.text()}`);
    }
  } finally {
    await api.dispose();
  }
}

/**
 * Setzt die serverseitig synchronisierte Notizen-Ansicht zurück. Die
 * Abschnittsreihenfolge und eingeklappte Bereiche leaken sonst aus
 * vorherigen Specs in den nächsten Test.
 */
export async function resetNotesPreferences(login = process.env.WRAPT_E2E_USER ?? "user@example.com"): Promise<void> {
  const api = await request.newContext({ baseURL: e2eOrigin, extraHTTPHeaders: { "tailscale-user-login": login } });
  try {
    const response = await api.put("/api/v1/settings/ui", {
      data: {
        clientId: "e2e-notes-reset",
        changes: [{
          key: "notesPreferences",
          value: { version: 3, state: { expanded: {}, collapsedSections: { trash: true }, sectionOrder: ["all", "favorites", "trash"], favoriteOrder: [] } },
        }],
      },
    });
    if (!response.ok()) {
      throw new Error(`Notizen-Einstellung konnte nicht zurückgesetzt werden: ${response.status()} ${await response.text()}`);
    }
  } finally {
    await api.dispose();
  }
}

/** Setzt die serverseitig synchronisierte Transparenz für Glasflächen. */
export async function setOverlayTransparency(intensity: number): Promise<void> {
  const api = await request.newContext({ baseURL: e2eOrigin, extraHTTPHeaders: identity });
  try {
    const response = await api.put("/api/v1/settings/ui", {
      data: {
        clientId: "e2e-overlay-reset",
        changes: [{ key: "overlayTransparency", value: intensity }],
      },
    });
    if (!response.ok()) {
      throw new Error(`Transparenz konnte nicht gesetzt werden: ${response.status()} ${await response.text()}`);
    }
  } finally {
    await api.dispose();
  }
}
