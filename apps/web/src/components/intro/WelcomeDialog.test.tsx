// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WelcomeDialog } from "./WelcomeDialog";

function renderDialog() {
  const onClose = vi.fn();
  const onComplete = vi.fn();
  const onOpenSettings = vi.fn();
  const view = render(
    <WelcomeDialog
      open
      onClose={onClose}
      onComplete={onComplete}
      onOpenSettings={onOpenSettings}
    />,
  );
  return { ...view, onClose, onComplete, onOpenSettings };
}

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  vi.spyOn(window.history, "back").mockImplementation(() => {
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  document.body.style.overflow = "";
  window.history.replaceState(null, "", "/");
});

describe("Willkommensdialog", () => {
  it("führt durch drei Schritte und schließt mit Fertig", () => {
    const { onClose, onComplete } = renderDialog();

    expect(screen.getByRole("dialog", { name: "Willkommen bei Wrapt." })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Einführung starten" }));
    expect(screen.getByRole("heading", { name: "Dein Server. Deine Arbeit. Auf einen Blick." })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Weiter" }));
    expect(screen.getByRole("heading", { name: "Alle Werkzeuge. Deine Reihenfolge." })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Zurück" }));
    expect(screen.getByRole("heading", { name: "Dein Server. Deine Arbeit. Auf einen Blick." })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Weiter" }));
    fireEvent.click(screen.getByRole("button", { name: "Fertig" }));

    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("schließt über das X und die Browser-Historie", () => {
    const { onClose } = renderDialog();

    fireEvent.click(screen.getByRole("button", { name: "Einführung schließen" }));

    expect(window.history.back).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("schließt mit Escape und ignoriert einen zweiten Tastendruck", () => {
    const { onClose } = renderDialog();

    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.keyDown(document, { key: "Escape" });

    expect(window.history.back).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("schließt über den Hintergrund", () => {
    const { onClose } = renderDialog();
    const backdrop = document.querySelector(".modal-backdrop");
    expect(backdrop).not.toBeNull();

    fireEvent.pointerDown(backdrop!);

    expect(window.history.back).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("öffnet die Navigationseinstellungen", () => {
    const { onClose, onOpenSettings } = renderDialog();

    fireEvent.click(screen.getByRole("button", { name: "Einführung starten" }));
    fireEvent.click(screen.getByRole("button", { name: "Weiter" }));
    fireEvent.click(screen.getByRole("button", { name: "Navigation einstellen" }));

    expect(onOpenSettings).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("sperrt das Scrollen und gibt es beim Schließen frei", () => {
    const { unmount } = renderDialog();

    expect(document.body.style.overflow).toBe("hidden");

    unmount();

    expect(document.body.style.overflow).toBe("");
  });
});
