// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SettingsAbout } from "./SettingsAbout";
import { defaultIntroPreferences, useIntroPreferences } from "../../stores/introPreferences";

function resetStore() {
  useIntroPreferences.setState({
    ...defaultIntroPreferences(),
    welcomeOpen: false,
  });
}

beforeEach(() => {
  localStorage.clear();
  resetStore();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  resetStore();
});

describe("Über Wrapt", () => {
  it("zeigt die persönliche Karte und den Schalter", () => {
    render(<SettingsAbout />);

    expect(screen.getByText("Über Wrapt")).toBeInTheDocument();
    expect(screen.getByText(/Wrapt von Benjamin/)).toBeInTheDocument();
    expect(screen.getByRole("switch")).toHaveAttribute("aria-checked", "true");
  });

  it("schaltet die Seitentipps um", () => {
    render(<SettingsAbout />);

    fireEvent.click(screen.getByRole("switch"));

    expect(useIntroPreferences.getState().pageTipsEnabled).toBe(false);
    expect(screen.getByRole("switch")).toHaveAttribute("aria-checked", "false");
  });

  it("öffnet die Einführung erneut", () => {
    useIntroPreferences.getState().completeWelcome();
    render(<SettingsAbout />);

    fireEvent.click(screen.getByRole("button", { name: "Einführung erneut anzeigen" }));

    expect(useIntroPreferences.getState().welcomeOpen).toBe(true);
  });

  it("setzt die Seitentipps zurück und bestätigt es", () => {
    useIntroPreferences.getState().markPageSeen("/projects");
    render(<SettingsAbout />);

    fireEvent.click(screen.getByRole("button", { name: "Seitentipps zurücksetzen" }));

    expect(useIntroPreferences.getState().seenPages).toEqual([]);
    expect(screen.getByRole("status")).toHaveTextContent(/Seitentipps werden/);
  });

  it("erklärt den Reset, wenn die Seitentipps ausgeschaltet sind", () => {
    useIntroPreferences.getState().setPageTipsEnabled(false);
    useIntroPreferences.getState().markPageSeen("/projects");
    render(<SettingsAbout />);

    fireEvent.click(screen.getByRole("button", { name: "Seitentipps zurücksetzen" }));

    expect(useIntroPreferences.getState().seenPages).toEqual([]);
    expect(screen.getByRole("status")).toHaveTextContent(/Seitentipps sind aus/);
  });
});
