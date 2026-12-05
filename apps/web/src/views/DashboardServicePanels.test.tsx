// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Service, ServicesResponse, UsageDashboardResponse } from "@wrapt/contracts";
import type { DashboardQuery } from "./DashboardPanels";
import { ServicesPanel, UsagePanel } from "./DashboardServicePanels";

function query<T>(data: T): DashboardQuery<T> {
  return {
    data,
    isPending: false,
    isError: false,
    isFetching: false,
    refetch: vi.fn(async () => ({}) as never),
  } as unknown as DashboardQuery<T>;
}

const usage: UsageDashboardResponse = {
  live: {
    providers: [],
    fetchedAt: "2026-11-27T06:00:00.000Z",
    lastSuccessfulFetchAt: "2026-11-27T06:00:00.000Z",
    cached: false,
  },
  range: "30d",
  daily: [
    { date: "2026-11-26", inputTokens: 100, outputTokens: 50, cacheReadTokens: 0, cacheCreationTokens: 0, totalTokens: 150, totalCost: 1 },
    { date: "2026-11-27", inputTokens: 200, outputTokens: 100, cacheReadTokens: 0, cacheCreationTokens: 0, totalTokens: 300, totalCost: 2 },
  ],
  projects: [],
  projectRange: "all",
  models: [],
  forecasts: [],
  resetCredits: {},
  currency: { code: "EUR", eurPerUsd: 0.92 },
  totals: {
    totalTokens: 450,
    totalCost: 3,
    todayTokens: 300,
    projected30DayTokens: 900,
    projected30DayCost: 6,
  },
  historyStartedAt: "2026-11-26T00:00:00.000Z",
};

const servicesResponse: ServicesResponse = {
  services: [
    {
      id: "t3-code" as Service["id"],
      name: "T3 Code",
      mode: "hybrid",
      state: "active",
      publicUrl: "https://example.test/t3",
      lastChecked: "2026-11-27T16:59:00.000Z",
    },
    {
      id: "tailscale" as Service["id"],
      name: "Tailscale",
      mode: "external",
      state: "active",
      publicUrl: null,
      lastChecked: "2026-11-27T16:59:00.000Z",
    },
    {
      id: "wrapt-backend" as Service["id"],
      name: "Wrapt Backend",
      mode: "external",
      state: "active",
      publicUrl: null,
      lastChecked: "2026-11-27T16:59:00.000Z",
    },
  ],
};

afterEach(cleanup);

describe("ServicesPanel", () => {
  it("zeigt für Dienste ohne Oberfläche einen Hinweis statt eines Links", () => {
    render(
      <MemoryRouter>
        <ServicesPanel services={query(servicesResponse)} />
      </MemoryRouter>,
    );

    expect(screen.getByRole("link", { name: "T3 Code öffnen" })).toBeTruthy();
    const info = screen.getByRole("button", { name: "Hinweis zu Tailscale" });
    expect(screen.queryByRole("link", { name: "Tailscale öffnen" })).toBeNull();

    fireEvent.click(info);

    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText("Externer Dienst")).toBeTruthy();
    expect(screen.getByText(/läuft außerhalb von Wrapt/)).toBeTruthy();
  });

  it("erklärt das Wrapt-Backend als Backend-Dienst", () => {
    render(
      <MemoryRouter>
        <ServicesPanel services={query(servicesResponse)} />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Hinweis zu Wrapt Backend" }));

    expect(screen.getByText("Backend-Dienst")).toBeTruthy();
    expect(screen.getByText(/Backend der Workbench/)).toBeTruthy();
  });
});

describe("UsagePanel", () => {
  it("füllt die Nutzungsübersicht mit einem echten Token-Verlauf", () => {
    const { container } = render(
      <MemoryRouter>
        <UsagePanel usage={query(usage)} />
      </MemoryRouter>,
    );

    expect(screen.getByText("Token-Verlauf")).toBeTruthy();
    expect(screen.getByText("450")).toBeTruthy();
    expect(screen.getByText("300")).toBeTruthy();
    expect(container.querySelector(".dash-usage-trend .chart")).not.toBeNull();
    expect(container.querySelectorAll(".dash-usage-overview .dash-facts > div")).toHaveLength(3);
  });
});
