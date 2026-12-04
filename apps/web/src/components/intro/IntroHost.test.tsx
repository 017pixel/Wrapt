// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IntroHost } from "./IntroHost";
import { pageTips } from "./introContent";
import { defaultIntroPreferences, useIntroPreferences } from "../../stores/introPreferences";

function renderAt(path: string) {
  return render(
    <StrictMode>
      <MemoryRouter initialEntries={[path]}>
        <IntroHost />
      </MemoryRouter>
    </StrictMode>,
  );
}

function resetStore(patch: Partial<ReturnType<typeof defaultIntroPreferences>> = {}) {
  useIntroPreferences.setState({
    ...defaultIntroPreferences(),
    ...patch,
    welcomeOpen: false,
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  resetStore();
});

afterEach(() => {
  cleanup();
  vi.clearAllTimers();
  vi.useRealTimers();
  localStorage.clear();
  resetStore();
});

describe("Einführungs-Host", () => {
  it("zeigt den Willkommensdialog nach dem ersten Start", () => {
    renderAt("/");
    expect(screen.queryByRole("dialog", { name: "Willkommen bei Wrapt." })).toBeNull();

    act(() => { vi.advanceTimersByTime(400); });

    expect(screen.getByRole("dialog", { name: "Willkommen bei Wrapt." })).toBeInTheDocument();
    expect(useIntroPreferences.getState().welcomeOpen).toBe(true);
  });

  it("zeigt den Dialog nicht, wenn die Einführung bereits gesehen wurde", () => {
    resetStore({ welcomeSeen: true });
    renderAt("/");

    act(() => { vi.advanceTimersByTime(400); });

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(useIntroPreferences.getState().welcomeOpen).toBe(false);
  });

  it("zeigt einen Seitentipp genau einmal pro Browser", () => {
    resetStore({ welcomeSeen: true });
    const first = renderAt("/projects");

    expect(screen.getByRole("dialog", { name: pageTips["/projects"]!.title })).toBeInTheDocument();
    expect(useIntroPreferences.getState().seenPages).toContain("/projects");

    fireEvent.click(screen.getByRole("button", { name: "Seitentipp schließen" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    first.unmount();

    renderAt("/projects");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("setzt beim Schrittwechsel den Fokus auf die neue Überschrift", () => {
    renderAt("/");
    act(() => { vi.advanceTimersByTime(400); });

    fireEvent.click(screen.getByRole("button", { name: "Einführung starten" }));
    act(() => { vi.advanceTimersByTime(0); });
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: "Dein Server. Deine Arbeit. Auf einen Blick." }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Weiter" }));
    act(() => { vi.advanceTimersByTime(0); });
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: "Alle Werkzeuge. Deine Reihenfolge." }),
    );
  });

  it("kündigt den Seitentipp über eine dauerhafte Live-Region an", () => {
    resetStore({ welcomeSeen: true });
    renderAt("/projects");

    const live = document.querySelector('p[aria-live="polite"]');
    expect(live).toHaveTextContent(`Tipp: ${pageTips["/projects"]!.title}`);
  });

  it("zeigt den Projekte-Tipp auch auf einer Projekt-Unterseite", () => {
    resetStore({ welcomeSeen: true });
    renderAt("/projects/team");

    expect(screen.getByRole("dialog", { name: pageTips["/projects"]!.title })).toBeInTheDocument();
    expect(useIntroPreferences.getState().seenPages).toContain("/projects");
  });

  it("zeigt den Projekte-Tipp auch bei einem abschließenden Schrägstrich", () => {
    resetStore({ welcomeSeen: true });
    renderAt("/projects/");

    expect(screen.getByRole("dialog", { name: pageTips["/projects"]!.title })).toBeInTheDocument();
  });

  it("zeigt keinen Seitentipp, wenn sie abgeschaltet sind", () => {
    resetStore({ welcomeSeen: true, pageTipsEnabled: false });
    renderAt("/projects");

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(useIntroPreferences.getState().seenPages).toEqual([]);
  });
});
