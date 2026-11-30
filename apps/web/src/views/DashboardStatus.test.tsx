// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DashboardStatus } from "./DashboardStatus";

afterEach(cleanup);

describe("DashboardStatus", () => {
  it("zeigt veraltete Daten genau einmal zentral", () => {
    render(<DashboardStatus
      state={{ tone: "warn", label: "Daten veraltet", detail: "Messwerte veraltet" }}
      staleSources={["Messwerte"]}
      unavailableSources={[]}
      refreshing={false}
      onRetry={vi.fn()}
    />);

    expect(screen.getAllByText(/Die Daten sind veraltet/)).toHaveLength(1);
    expect(screen.queryByText("Messwerte veraltet")).toBeNull();
  });

  it("zeigt Fehler ruhig mit nächstem Schritt", () => {
    const retry = vi.fn();
    render(<DashboardStatus
      state={{ tone: "bad", label: "Daten nicht verfügbar", detail: "" }}
      staleSources={[]}
      unavailableSources={["Serverdaten", "Messwerte"]}
      refreshing={false}
      onRetry={retry}
    />);

    expect(screen.getByText(/Vorhandene Werte bleiben sichtbar/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Erneut versuchen" }));
    expect(retry).toHaveBeenCalledOnce();
  });
});
