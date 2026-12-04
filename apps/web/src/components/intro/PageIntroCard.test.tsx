// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DashboardIcon } from "../icons";
import { PageIntroCard } from "./PageIntroCard";
import type { PageTip } from "./introContent";

const tip: PageTip = {
  path: "/projects",
  title: "Projekte bündeln deine Arbeit.",
  lead: "Öffne ein Projekt und arbeite direkt weiter.",
  bullets: ["Projekt wählen", "Arbeitsfläche öffnen"],
  icon: DashboardIcon,
};

afterEach(cleanup);

describe("Seitentipp", () => {
  it("schließt mit Escape", () => {
    const onDismiss = vi.fn();
    render(<PageIntroCard tip={tip} onDismiss={onDismiss} />);

    fireEvent.keyDown(document, { key: "Escape" });

    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("lässt Escape in Eingabefeldern unangetastet", () => {
    const onDismiss = vi.fn();
    render(
      <>
        <PageIntroCard tip={tip} onDismiss={onDismiss} />
        <input aria-label="Testfeld" />
      </>,
    );

    const input = screen.getByRole("textbox", { name: "Testfeld" });
    input.focus();
    fireEvent.keyDown(input, { key: "Escape" });

    expect(onDismiss).not.toHaveBeenCalled();
  });

  it("schließt über X und den mobilen Abschluss", () => {
    const onDismiss = vi.fn();
    render(<PageIntroCard tip={tip} onDismiss={onDismiss} />);

    fireEvent.click(screen.getByRole("button", { name: "Seitentipp schließen" }));
    fireEvent.click(screen.getByRole("button", { name: "Alles klar" }));

    expect(onDismiss).toHaveBeenCalledTimes(2);
  });
});
