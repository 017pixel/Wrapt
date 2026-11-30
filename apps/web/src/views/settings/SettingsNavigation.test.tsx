// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { bootstrapLegacyDashboardSections } from "../../extensions/legacyDashboardSections";
import { defaultDashboardSectionOrder, useDashboardPreferences } from "../../stores/dashboardPreferences";
import { SettingsNavigation } from "./SettingsNavigation";

beforeAll(() => bootstrapLegacyDashboardSections());

beforeEach(() => {
  useDashboardPreferences.setState({
    hiddenSections: new Set(),
    sectionOrder: [...defaultDashboardSectionOrder],
  });
  Object.defineProperty(document, "elementFromPoint", {
    configurable: true,
    value: vi.fn(),
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function dashboardList() {
  return screen.getByRole("list", { name: "Dashboard-Bereiche" });
}

function sectionOrder() {
  return within(dashboardList()).getAllByRole("switch").map((entry) => entry.getAttribute("aria-label"));
}

function rowBounds(top = 100, height = 80): DOMRect {
  return { top, bottom: top + height, height, left: 0, right: 400, width: 400, x: 0, y: top, toJSON: () => ({}) };
}

describe("Dashboard-Bereiche einstellen", () => {
  it("zeigt die Bereiche luftig mit Ziehgriff und Sortierhinweis", () => {
    render(<SettingsNavigation config={undefined} />);

    expect(screen.getByText("Bereiche ziehen oder mit Alt + ↑/↓ verschieben.")).not.toBeNull();
    expect(within(dashboardList()).getAllByRole("listitem")).toHaveLength(9);
    expect(screen.getByRole("button", { name: "Kennzahlen ziehen, um die Reihenfolge zu ändern" })).not.toBeNull();
  });

  it("verschiebt einen Bereich per Ziehen an die untere Kante eines Ziels", () => {
    render(<SettingsNavigation config={undefined} />);
    const rows = within(dashboardList()).getAllByRole("listitem");
    const handle = within(rows[0]!).getByRole("button", { name: /ziehen/ });
    vi.mocked(document.elementFromPoint).mockReturnValue(rows[1]!);
    vi.spyOn(rows[1]!, "getBoundingClientRect").mockReturnValue(rowBounds());

    fireEvent.pointerDown(handle, { pointerId: 1, pointerType: "mouse", button: 0, isPrimary: true, clientX: 20, clientY: 120 });
    fireEvent.pointerMove(handle, { pointerId: 1, pointerType: "mouse", clientX: 24, clientY: 170 });

    expect(rows[1]!.getAttribute("data-drop-position")).toBe("after");
    fireEvent.pointerUp(handle, { pointerId: 1, pointerType: "mouse", clientX: 24, clientY: 170 });

    expect(sectionOrder().slice(0, 2)).toEqual(["Server", "Kennzahlen"]);
    expect(useDashboardPreferences.getState().sectionOrder.slice(0, 2)).toEqual(["server", "metrics"]);
  });

  it("sortiert auf Touch nach langem Drücken", () => {
    vi.useFakeTimers();
    render(<SettingsNavigation config={undefined} />);
    const rows = within(dashboardList()).getAllByRole("listitem");
    const handle = within(rows[0]!).getByRole("button", { name: /ziehen/ });
    vi.mocked(document.elementFromPoint).mockReturnValue(rows[2]!);
    vi.spyOn(rows[2]!, "getBoundingClientRect").mockReturnValue(rowBounds(200));

    fireEvent.pointerDown(handle, { pointerId: 2, pointerType: "touch", button: 0, isPrimary: true, clientX: 20, clientY: 120 });
    act(() => vi.advanceTimersByTime(321));
    fireEvent.pointerMove(handle, { pointerId: 2, pointerType: "touch", clientX: 20, clientY: 260 });
    fireEvent.pointerUp(handle, { pointerId: 2, pointerType: "touch", clientX: 20, clientY: 260 });

    expect(sectionOrder().slice(0, 3)).toEqual(["Server", "Laufende Arbeit", "Kennzahlen"]);
  });

  it("bietet Alt und Pfeiltasten als sichtbare Alternative", () => {
    render(<SettingsNavigation config={undefined} />);
    const rows = within(dashboardList()).getAllByRole("listitem");
    const handle = within(rows[0]!).getByRole("button", { name: /ziehen/ });

    fireEvent.keyDown(handle, { key: "ArrowDown", altKey: true });

    expect(sectionOrder().slice(0, 2)).toEqual(["Server", "Kennzahlen"]);
  });
});
