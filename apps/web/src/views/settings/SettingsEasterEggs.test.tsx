// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultDashboardArtworkId } from "../../lib/dashboardArtwork";
import { useDashboardPreferences } from "../../stores/dashboardPreferences";
import { SettingsEasterEggs } from "./SettingsEasterEggs";

const mocks = vi.hoisted(() => ({
  getMascot: vi.fn(),
  saveMascot: vi.fn(),
  codexResetHistorySettings: vi.fn(),
  saveCodexResetHistorySettings: vi.fn(),
}));

vi.mock("../../lib/apiClient", () => ({
  apiClient: {
    getMascot: mocks.getMascot,
    saveMascot: mocks.saveMascot,
    codexResetHistorySettings: mocks.codexResetHistorySettings,
    saveCodexResetHistorySettings: mocks.saveCodexResetHistorySettings,
  },
}));

function renderSettings() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <SettingsEasterEggs />
    </QueryClientProvider>,
  );
}

describe("SettingsEasterEggs", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    window.localStorage.removeItem("wrapt.dashboard-preferences.v1");
    document.head.querySelector("link[data-dashboard-artwork]")?.remove();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    useDashboardPreferences.setState({
      hiddenSections: new Set(),
      artworkEnabled: false,
      artworkId: defaultDashboardArtworkId,
    });
    window.localStorage.removeItem("wrapt.dashboard-preferences.v1");
    mocks.getMascot.mockResolvedValue({ mascot: { enabled: false, scale: 1 } });
    mocks.saveMascot.mockImplementation(async (mascot: { enabled: boolean; scale: number }) => ({ mascot }));
    mocks.codexResetHistorySettings.mockResolvedValue({ settings: { enabled: false } });
    mocks.saveCodexResetHistorySettings.mockImplementation(async (settings: { enabled: boolean }) => ({ settings }));
  });

  it("zeigt den Schalter als zugängliche Switch-Zeile und bietet eine testbare Vorschau", async () => {
    renderSettings();

    const toggle = await screen.findByRole("switch", { name: /Maskottchen anzeigen/ });
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    expect(screen.getByRole("button", { name: "Capybara testen" })).toBeTruthy();

    fireEvent.click(toggle);
    await waitFor(() => expect(mocks.saveMascot).toHaveBeenCalledWith({ enabled: true, scale: 1 }));
    expect(toggle.getAttribute("aria-checked")).toBe("true");
  });

  it("zeigt einen verständlichen Fehler, wenn das Speichern scheitert", async () => {
    mocks.saveMascot.mockRejectedValueOnce(new Error("offline"));
    renderSettings();

    fireEvent.click(await screen.findByRole("switch", { name: /Maskottchen anzeigen/ }));
    expect(await screen.findByText("Die Einstellung konnte nicht gespeichert werden.")).toBeTruthy();
  });

  it("skaliert die Vorschau über den Größenregler und speichert beim Loslassen", async () => {
    renderSettings();

    const slider = await screen.findByRole("slider", { name: "Größe" });
    expect((slider as HTMLInputElement).value).toBe("100");
    expect(screen.getByText("100 %")).toBeTruthy();

    fireEvent.change(slider, { target: { value: "150" } });
    expect(screen.getByText("150 %")).toBeTruthy();
    // Die Vorschau folgt sofort, gespeichert wird erst beim Loslassen.
    expect(mocks.saveMascot).not.toHaveBeenCalled();

    fireEvent.pointerUp(slider);
    await waitFor(() => expect(mocks.saveMascot).toHaveBeenCalledWith({ enabled: false, scale: 1.5 }));
    expect(screen.queryByText(/Das Capybara läuft jetzt/)).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("blendet die Tibo-Historie standardmäßig aus und schaltet sie hier", async () => {
    renderSettings();

    const toggle = await screen.findByRole("switch", { name: "Tibo-Reset-Historie anzeigen" });
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    mocks.codexResetHistorySettings.mockResolvedValue({ settings: { enabled: true } });
    fireEvent.click(toggle);
    await waitFor(() => expect(mocks.saveCodexResetHistorySettings).toHaveBeenCalledWith({ enabled: true }));
    await waitFor(() => expect(toggle.getAttribute("aria-checked")).toBe("true"));
  });

  it("speichert den gewählten Doku-Hintergrund und aktiviert ihn separat", async () => {
    renderSettings();

    const toggle = screen.getByRole("switch", { name: "Dashboard-Hintergrund anzeigen" });
    const artwork = screen.getByRole("radio", { name: "Arbeitsbereich" }) as HTMLInputElement;
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    expect(screen.getAllByRole("radio")).toHaveLength(17);

    fireEvent.click(artwork);
    fireEvent.click(toggle);

    expect(artwork.checked).toBe(true);
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    const stored = JSON.parse(window.localStorage.getItem("wrapt.dashboard-preferences.v1") ?? "{}");
    expect(stored.version).toBe(4);
    expect(stored.state).toMatchObject({ artworkEnabled: true, artworkId: "hero-arbeitsbereich" });
  });

  it("zeigt kleine Vorschauen statt der vollen Hintergrunddateien", () => {
    renderSettings();

    const thumbnails = screen
      .getAllByRole("radio")
      .map((radio) => radio.parentElement?.querySelector("img")?.getAttribute("src") ?? "");
    expect(thumbnails).toHaveLength(17);
    for (const source of thumbnails) expect(source).toMatch(/-thumb\.webp$/);
  });

  it("lädt ein gewähltes Motiv sofort, damit es nach dem Aktivieren da ist", async () => {
    renderSettings();

    expect(document.head.querySelector("link[data-dashboard-artwork]")).toBeNull();

    fireEvent.click(screen.getByRole("radio", { name: "Arbeitsbereich" }));

    const link = document.head.querySelector<HTMLLinkElement>("link[data-dashboard-artwork]");
    await waitFor(() => expect(link?.getAttribute("href")).toMatch(/hero-arbeitsbereich-bg\.webp$/));
  });

  it("zeigt Konfetti, solange die Party läuft", async () => {
    renderSettings();
    const preview = await screen.findByRole("button", { name: "Capybara testen" });
    expect(preview.querySelector(".capy-confetti")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Party" }));
    await waitFor(() => expect(preview.querySelectorAll(".capy-confetti-piece")).toHaveLength(3));

    fireEvent.click(screen.getByRole("button", { name: "Nickerchen" }));
    await waitFor(() => expect(preview.querySelector(".capy-confetti")).toBeNull());
  });

  it("löst Gähnen, Party und Nickerchen direkt in der Vorschau aus", async () => {
    renderSettings();
    const preview = await screen.findByRole("button", { name: "Capybara testen" });
    expect(preview.getAttribute("data-sleeping")).toBe("false");

    fireEvent.click(screen.getByRole("button", { name: "Gähnen" }));
    await waitFor(() => expect(preview.getAttribute("data-action")).toBe("wake"));

    fireEvent.click(screen.getByRole("button", { name: "Party" }));
    await waitFor(() => expect(preview.getAttribute("data-frame")).toBe("party"));

    fireEvent.click(screen.getByRole("button", { name: "Nickerchen" }));
    await waitFor(() => expect(preview.getAttribute("data-sleeping")).toBe("true"));
    expect(preview.getAttribute("data-frame")).toBe("sleep");
  });

  it.each([
    ["Strecken", "stretch"],
    ["Schnuppern", "sniff"],
    ["Winken", "wave"],
    ["Verbeugen", "bow"],
    ["Wackeln", "wiggle"],
  ] as const)("löst %s in der Vorschau aus", async (label, action) => {
    renderSettings();
    const preview = await screen.findByRole("button", { name: "Capybara testen" });
    fireEvent.click(screen.getByRole("button", { name: label }));
    await waitFor(() => expect(preview.getAttribute("data-action")).toBe(action));
  });
});
