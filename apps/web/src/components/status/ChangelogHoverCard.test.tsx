// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChangelogHoverCard } from "./ChangelogHoverCard";

const { fixtureVersion } = vi.hoisted(() => ({ fixtureVersion: "2.4.0" }));

// Der Rendering-Test verwendet einen festen Changelog-Eintrag mit Inline-Code.
vi.mock("../../../../../CHANGELOG.md?raw", () => ({
  default: "## [" + fixtureVersion + "] - 2026-10-14\n\n### Verändert\n- Öffnet `src/main.tsx` im Editor.\n",
}));

afterEach(cleanup);

function renderCard(version: string | null = fixtureVersion) {
  const anchor = document.createElement("button");
  document.body.append(anchor);
  render(
    <ChangelogHoverCard
      anchor={anchor}
      version={version}
      onPointerEnter={vi.fn()}
      onPointerLeave={vi.fn()}
      onBlur={vi.fn()}
    />,
  );
  return screen.getByTestId("changelog-card");
}

describe("ChangelogHoverCard", () => {
  it("zeigt den Changelog mit der laufenden Version", () => {
    const card = renderCard();
    expect(card.getAttribute("aria-label")).toBe("Changelog");
    expect(card.textContent).toContain("Changelog");
    expect(card.textContent).toContain(fixtureVersion);
  });

  it("rendert Stichpunkte mit Code-Stellen als Code-Element", () => {
    const card = renderCard();
    expect(card.querySelector("code")).not.toBeNull();
    expect(card.querySelectorAll(".chc-entry").length).toBeGreaterThan(0);
  });

  it("lässt Einträge neuer als die laufende Version aus", () => {
    const card = renderCard("0.1.0");
    expect(card.querySelectorAll(".chc-entry").length).toBe(0);
  });

  it("hält den Inhalt auch bei einem fehlgeschlagenen Hintergrundmotiv sichtbar", () => {
    const card = renderCard();
    const image = card.querySelector("img")!;
    expect(image.getAttribute("aria-hidden")).toBe("true");
    fireEvent.load(image);
    expect(image.getAttribute("decoding")).toBe("sync");
    expect(image.hidden).toBe(false);
    fireEvent.error(image);
    expect(image.hidden).toBe(true);
    expect(card.querySelectorAll(".chc-entry").length).toBeGreaterThan(0);
    expect(card.querySelector(".chc-stars")?.getAttribute("aria-hidden")).toBe("true");
  });
});
