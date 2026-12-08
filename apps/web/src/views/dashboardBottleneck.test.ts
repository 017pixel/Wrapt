import { describe, expect, it } from "vitest";
import type { ServerMetrics } from "@wrapt/contracts";
import { assessMetrics } from "./dashboardBottleneck";

const GIGABYTE = 1024 ** 3;

function metrics(overrides: Partial<ServerMetrics> = {}): ServerMetrics {
  return {
    cpuPercent: 20,
    memory: {
      usedBytes: 4 * GIGABYTE,
      totalBytes: 16 * GIGABYTE,
      availableBytes: 12 * GIGABYTE,
    },
    disks: [{
      mount: "/",
      usedBytes: 200 * GIGABYTE,
      totalBytes: 500 * GIGABYTE,
      availableBytes: 300 * GIGABYTE,
      usedPercent: 40,
    }],
    loadAverage: [1, 0.8, 0.5],
    temperatureCelsius: 45,
    cpu: {
      brand: "Test CPU",
      cores: 6,
      physicalCores: 6,
      coreLoadPercent: [],
      coreTemperatures: [],
    },
    cpuBreakdown: {
      userPercent: 12,
      systemPercent: 8,
      iowaitPercent: 0,
      stealPercent: 0,
      idlePercent: 80,
    },
    pressure: {
      cpu: { some: { avg10: 1, avg60: 1, avg300: 1 }, full: null },
      io: { some: { avg10: 0, avg60: 0, avg300: 0 }, full: { avg10: 0, avg60: 0, avg300: 0 } },
      memory: {
        some: { avg10: 0, avg60: 0, avg300: 0 },
        full: { avg10: 0, avg60: 0, avg300: 0 },
      },
    },
    swap: { usedBytes: 0, totalBytes: 8 * GIGABYTE },
    blocked: { count: 0, running: 1, threads: 100, top: [] },
    topProcesses: [],
    history: [],
    historyExtended: [],
    lastUpdated: "2026-12-07T21:39:00.000Z",
    ...overrides,
  };
}

describe("Engpass-Ableitung", () => {
  it("meldet hohe Rechenlast ohne I/O-Wartezeit als CPU-Sättigung", () => {
    const result = assessMetrics(metrics({
      cpuPercent: 96,
      cpuBreakdown: {
        userPercent: 60,
        systemPercent: 36,
        iowaitPercent: 0,
        stealPercent: 0,
        idlePercent: 4,
      },
    }));

    expect(result.tone).toBe("bad");
    expect(result.bottleneck?.kind).toBe("cpu");
    expect(result.bottleneck?.label).toBe("CPU-Sättigung");
    expect(result.bottleneck?.detail).toContain("CPU 96,0 %");
  });

  it("meldet niedrige CPU mit hohem iowait als I/O-Stau statt als CPU-Alarm", () => {
    const result = assessMetrics(metrics({
      cpuPercent: 8,
      cpuBreakdown: {
        userPercent: 5,
        systemPercent: 3,
        iowaitPercent: 45,
        stealPercent: 0,
        idlePercent: 47,
      },
      pressure: {
        cpu: { some: { avg10: 2, avg60: 1, avg300: 1 }, full: null },
        io: { some: { avg10: 60, avg60: 50, avg300: 30 }, full: { avg10: 20, avg60: 10, avg300: 5 } },
        memory: { some: { avg10: 1, avg60: 1, avg300: 1 }, full: { avg10: 0, avg60: 0, avg300: 0 } },
      },
    }));

    expect(result.tone).toBe("bad");
    expect(result.bottleneck?.kind).toBe("io");
    expect(result.bottleneck?.label).toBe("I/O-Stau");
    expect(result.bottleneck?.detail).toContain("I/O-Druck 60,0 %");
    expect(result.bottleneck?.label).not.toContain("CPU");
  });

  it("erkennt Swap und wartende Prozesse als I/O- und Speicherstau", () => {
    const result = assessMetrics(metrics({
      cpuPercent: 10,
      memory: {
        usedBytes: 12 * GIGABYTE,
        totalBytes: 16 * GIGABYTE,
        availableBytes: 4 * GIGABYTE,
      },
      swap: { usedBytes: 3 * GIGABYTE, totalBytes: 8 * GIGABYTE },
      loadAverage: [9, 8, 7],
      blocked: {
        count: 6,
        running: 3,
        threads: 1_112,
        top: [
          { name: "Chromium", group: "Chromium", count: 4 },
          { name: "Convex", group: "Convex", count: 2 },
        ],
      },
    }));

    expect(result.tone).toBe("bad");
    expect(result.bottleneck?.label).toBe("I/O-/Speicherstau");
    expect(result.bottleneck?.detail).toContain("6 Prozesse warten");
    expect(result.bottleneck?.detail).toContain("Swap");
    expect(result.bottleneck?.detail).toContain("Load 9,0 / 6 = 1,5");
  });

  it("meldet vollen Arbeitsspeicher als Speicherdruck", () => {
    const result = assessMetrics(metrics({
      cpuPercent: 30,
      memory: {
        usedBytes: 15.5 * GIGABYTE,
        totalBytes: 16 * GIGABYTE,
        availableBytes: 0.5 * GIGABYTE,
      },
    }));

    expect(result.tone).toBe("bad");
    expect(result.bottleneck?.kind).toBe("memory");
    expect(result.bottleneck?.label).toBe("Speicherdruck");
  });

  it("meldet ein volles Laufwerk mit dem Mountpfad", () => {
    const result = assessMetrics(metrics({
      disks: [{
        mount: "/",
        usedBytes: 475 * GIGABYTE,
        totalBytes: 500 * GIGABYTE,
        availableBytes: 25 * GIGABYTE,
        usedPercent: 95,
      }],
    }));

    expect(result.tone).toBe("bad");
    expect(result.bottleneck?.kind).toBe("disk");
    expect(result.bottleneck?.label).toBe("Datenträger nahezu voll");
    expect(result.bottleneck?.detail).toContain("/");
  });

  it("lässt ein kritisches Laufwerk nicht hinter einer CPU-Warnung verschwinden", () => {
    const result = assessMetrics(metrics({
      cpuPercent: 82,
      disks: [{
        mount: "/",
        usedBytes: 475 * GIGABYTE,
        totalBytes: 500 * GIGABYTE,
        availableBytes: 25 * GIGABYTE,
        usedPercent: 95,
      }],
    }));

    expect(result.tone).toBe("bad");
    expect(result.bottleneck?.kind).toBe("disk");
  });

  it("bleibt bei normalen Werten ohne Engpass", () => {
    expect(assessMetrics(metrics())).toEqual({ tone: "ok", bottleneck: null });
  });

  it("wertet ausgelagertes Altlast-Memory nicht als Speicheralarm", () => {
    const result = assessMetrics(metrics({
      memory: {
        usedBytes: 6.9 * GIGABYTE,
        totalBytes: 14.9 * GIGABYTE,
        availableBytes: 8 * GIGABYTE,
      },
      swap: { usedBytes: 1.6 * GIGABYTE, totalBytes: 8 * GIGABYTE },
    }));

    expect(result).toEqual({ tone: "ok", bottleneck: null });
  });

  it("kommt ohne die neuen Messfelder eines älteren Servers zurecht", () => {
    const legacy = metrics();
    delete legacy.cpuBreakdown;
    delete legacy.pressure;
    delete legacy.swap;
    delete legacy.blocked;

    expect(assessMetrics(legacy)).toEqual({ tone: "ok", bottleneck: null });
  });
});
