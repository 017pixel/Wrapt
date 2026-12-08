// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ServerMetrics } from "@wrapt/contracts";
import type { DashboardQuery } from "./DashboardPanels";
import { VitalsBand } from "./DashboardVitals";

function query<T>(data: T | undefined, overrides: Partial<DashboardQuery<T>> = {}): DashboardQuery<T> {
  return {
    data,
    isPending: data === undefined,
    isError: false,
    isFetching: false,
    refetch: vi.fn(async () => ({}) as never),
    ...overrides,
  } as unknown as DashboardQuery<T>;
}

function serverMetrics(overrides: Partial<ServerMetrics> = {}): ServerMetrics {
  return {
    cpuPercent: 21.5,
    memory: {
      usedBytes: 2 * 1024 ** 3,
      totalBytes: 8 * 1024 ** 3,
      availableBytes: 6 * 1024 ** 3,
    },
    disks: [{
      mount: "/",
      usedBytes: 400 * 1024 ** 3,
      totalBytes: 500 * 1024 ** 3,
      availableBytes: 100 * 1024 ** 3,
      usedPercent: 80,
    }],
    loadAverage: [1.2, 0.8, 0.5],
    temperatureCelsius: 45.5,
    cpu: {
      brand: "Test CPU",
      cores: 6,
      physicalCores: 6,
      coreLoadPercent: [],
      coreTemperatures: [],
    },
    network: {
      receivedBytesPerSecond: 1024 ** 2,
      transmittedBytesPerSecond: 512 * 1024,
      interfaces: [],
    },
    diskIo: { readBytesPerSecond: 2 * 1024 ** 2, writeBytesPerSecond: 1024 ** 2 },
    topProcesses: [],
    history: [],
    historyExtended: [],
    lastUpdated: "2026-01-01T10:00:00.000Z",
    ...overrides,
  };
}

afterEach(() => {
  cleanup();
});

describe("VitalsBand", () => {
  it("zeigt sechs Kennzahlen mit Netzwerk statt Serverlaufzeit", () => {
    render(<VitalsBand metrics={query(serverMetrics())} showMetrics metricsStale={false} />);

    expect(screen.getAllByRole("article").length).toBe(6);
    expect(screen.queryByText("Serverlaufzeit")).toBeNull();

    const network = screen.getByRole("article", { name: "Netzwerk" });
    expect(network.textContent).toContain("Empfangen");
    expect(network.textContent).toContain("Senden");
    expect(network.textContent).toContain("1,0MB/s");
    expect(network.textContent).toContain("512,0KB/s");
    expect(network.textContent).toContain("Aktuelle Übertragung");

    const systemLoad = screen.getByRole("article", { name: "Systemlast" });
    expect(systemLoad.textContent).toContain("1 Min.");
    expect(systemLoad.textContent).toContain("1,2");
    expect(systemLoad.textContent).toContain("0,8");
    expect(systemLoad.textContent).toContain("0,5");
    expect(screen.getByText("45,5")).toBeTruthy();
  });

  it("zeigt Trendpfeile aus echten Messpunkten und keine wiederholte Veraltet-Meldung", () => {
    const history = [
      { timestamp: "2026-01-01T09:55:00.000Z", cpuPercent: 20, memoryPercent: 40, diskUsedPercent: 70, loadAverage: [1, 1, 1] as [number, number, number], temperatureCelsius: 45, networkReceivedBytesPerSecond: 1024, networkTransmittedBytesPerSecond: 512 },
      { timestamp: "2026-01-01T10:00:00.000Z", cpuPercent: 30, memoryPercent: 41, diskUsedPercent: 72, loadAverage: [1.5, 1.2, 1] as [number, number, number], temperatureCelsius: 46, networkReceivedBytesPerSecond: 2048, networkTransmittedBytesPerSecond: 1024 },
    ];
    render(<VitalsBand metrics={query(serverMetrics({ history, historyExtended: history }))} showMetrics metricsStale />);

    const cpu = screen.getByRole("article", { name: "CPU" });
    expect(within(cpu).getByText("+10,0 Prozentpunkte")).toBeTruthy();
    expect(cpu.textContent).toContain("↑");
    expect(screen.queryByText("veraltet")).toBeNull();
  });

  it("kündigt Ladezustand für Screenreader an", () => {
    render(<VitalsBand metrics={query<ServerMetrics>(undefined)} showMetrics metricsStale={false} />);

    expect(screen.getByText("CPU wird geladen")).toBeTruthy();
    expect(screen.getByText("Netzwerk wird geladen")).toBeTruthy();
  });

  it("meldet fehlende Netzwerkwerte neutral statt als Null", () => {
    render(<VitalsBand
      metrics={query(serverMetrics({
        network: { receivedBytesPerSecond: null, transmittedBytesPerSecond: null, interfaces: [] },
      }))}
      showMetrics
      metricsStale={false}
    />);

    const network = screen.getByRole("article", { name: "Netzwerk" });
    expect(network.textContent).toContain("Nicht verfügbar");
    expect(network.textContent).not.toContain("0,0MB/s");
  });

  it("trennt CPU-Last von I/O-Wartezeit und zeigt blockierte Prozesse", () => {
    render(<VitalsBand
      metrics={query(serverMetrics({
        cpuPercent: 12.3,
        cpuBreakdown: {
          userPercent: 8,
          systemPercent: 4.3,
          iowaitPercent: 45.6,
          stealPercent: 0,
          idlePercent: 54.4,
        },
        loadAverage: [21.4, 20, 19],
        swap: { usedBytes: 2.3 * 1024 ** 3, totalBytes: 8 * 1024 ** 3 },
        blocked: {
          count: 8,
          running: 3,
          threads: 1_112,
          top: [
            { name: "Chromium", group: "Chromium", count: 5 },
            { name: "Convex", group: "Convex", count: 3 },
          ],
        },
        pressure: {
          cpu: { some: { avg10: 2, avg60: 1, avg300: 1 }, full: null },
          io: { some: { avg10: 95.8, avg60: 60, avg300: 30 }, full: null },
          memory: { some: { avg10: 40, avg60: 20, avg300: 10 }, full: { avg10: 32, avg60: 16, avg300: 8 } },
        },
      }))}
      showMetrics
      metricsStale={false}
    />);

    const cpu = screen.getByRole("article", { name: "CPU" });
    expect(cpu.textContent).toContain("davon Warten (I/O)");
    expect(within(cpu).getByText("45,6 %")).toBeTruthy();

    const stall = screen.getByLabelText("Blockiert");
    expect(stall.textContent).toContain("8");
    expect(stall.textContent).toContain("Chromium × 5");
    expect(stall.textContent).toContain("Convex × 3");
    expect(stall.textContent).toContain("95,8 %");

    const load = screen.getByRole("article", { name: "Systemlast" });
    expect(load.textContent).toContain("21,4 / 6 = 3,6");
  });
});
