import { describe, expect, it, vi } from "vitest";
import { createCollector } from "./collector.js";
import { serverDataConfigSchema, type ServerDataServiceConfig } from "./config.js";
import {
  serverDataSnapshotSchema,
  type ServerDataService,
  type ServerDataStorage,
} from "./contracts.js";
import type { HostInfo, MemoryInfo, ServerDataSource } from "./source.js";

const fixedTime = new Date("2026-12-09T12:00:00.000Z");

const hostInfo: HostInfo = {
  hostname: "server-a",
  platform: "linux",
  distro: "Debian GNU/Linux",
  release: "12",
  kernel: "6.1.0",
  architecture: "x64",
  uptimeSeconds: 86_400,
};

const memoryInfo: MemoryInfo = {
  totalBytes: 34_359_738_368,
  usedBytes: 12_884_901_888,
  availableBytes: 21_474_836_480,
  swapTotalBytes: 8_589_934_592,
  swapUsedBytes: 0,
};

const storageEntry: ServerDataStorage = {
  mount: "/",
  filesystem: "/dev/sda2",
  type: "ext4",
  totalBytes: 1_000_000_000_000,
  usedBytes: 400_000_000_000,
  availableBytes: 600_000_000_000,
  usedPercent: 40,
};

function createConfig(overrides: Record<string, unknown> = {}) {
  return serverDataConfigSchema.parse({
    serverId: "heimserver-3070",
    displayName: "Heimserver 3070",
    services: [{ id: "wrapt", name: "Wrapt", type: "systemd", unit: "wrapt.service" }],
    ...overrides,
  });
}

function createSource(overrides: Partial<ServerDataSource> = {}): ServerDataSource {
  return {
    readHostInfo: vi.fn(async () => hostInfo),
    readCpuIdentity: vi.fn(async () => ({ brand: "AMD Ryzen 7", physicalCores: 8, logicalCores: 16 })),
    readCpuUsagePercent: vi.fn(async () => 12.5),
    readCpuTemperature: vi.fn(async () => 48),
    readMemory: vi.fn(async () => memoryInfo),
    readStorage: vi.fn(async () => [storageEntry]),
    ...overrides,
  };
}

describe("Snapshot-Collector", () => {
  it("erzeugt einen vollständigen Snapshot", async () => {
    const collector = createCollector({
      config: createConfig(),
      source: createSource(),
      now: () => fixedTime,
      checkServices: async (service) => ({
        id: service.id,
        name: service.name,
        type: service.type,
        state: "active",
        message: null,
        checkedAt: fixedTime.toISOString(),
      }),
    });

    const snapshot = serverDataSnapshotSchema.parse(await collector.getSnapshot());

    expect(snapshot.schemaVersion).toBe(1);
    expect(snapshot.status).toBe("online");
    expect(snapshot.server).toMatchObject({ id: "heimserver-3070", name: "Heimserver 3070", hostname: "server-a" });
    expect(snapshot.cpu).toMatchObject({
      brand: "AMD Ryzen 7",
      physicalCores: 8,
      logicalCores: 16,
      usagePercent: 12.5,
      temperatureCelsius: 48,
      sampledAt: fixedTime.toISOString(),
    });
    expect(snapshot.cpu.loadAverage).toHaveLength(3);
    expect(snapshot.memory).toEqual({ ...memoryInfo, sampledAt: fixedTime.toISOString() });
    expect(snapshot.storage).toEqual([storageEntry]);
    expect(snapshot.services).toEqual([
      {
        id: "wrapt",
        name: "Wrapt",
        type: "systemd",
        state: "active",
        message: null,
        checkedAt: fixedTime.toISOString(),
      },
    ]);
    expect(snapshot.generatedAt).toBe(fixedTime.toISOString());
    expect(snapshot.refreshSeconds).toBe(2);
    expect(snapshot.staleAfterSeconds).toBe(30);
    expect(snapshot.warnings).toEqual([]);
  });

  it("markiert fehlende CPU- und RAM-Werte als degraded", async () => {
    const collector = createCollector({
      config: createConfig({ services: [] }),
      source: createSource({
        readCpuUsagePercent: async () => {
          throw new Error("CPU nicht lesbar");
        },
        readMemory: async () => {
          throw new Error("RAM nicht lesbar");
        },
      }),
      now: () => fixedTime,
    });

    const snapshot = await collector.getSnapshot();
    expect(snapshot.status).toBe("degraded");
    expect(snapshot.cpu.usagePercent).toBeNull();
    expect(snapshot.memory.totalBytes).toBeNull();
    expect(snapshot.memory.usedBytes).toBeNull();
    expect(snapshot.warnings).toContain("CPU-Auslastung konnte nicht gelesen werden.");
    expect(snapshot.warnings).toContain("Arbeitsspeicher konnte nicht gelesen werden.");
  });

  it("markiert fehlende CPU-Identität als degraded", async () => {
    const collector = createCollector({
      config: createConfig({ services: [] }),
      source: createSource({
        readCpuIdentity: async () => {
          throw new Error("CPU-Identität nicht lesbar");
        },
      }),
      now: () => fixedTime,
    });

    const snapshot = await collector.getSnapshot();
    expect(snapshot.status).toBe("degraded");
    expect(snapshot.cpu.brand.length).toBeGreaterThan(0);
    expect(snapshot.warnings).toContain("CPU-Daten konnten nicht vollständig gelesen werden.");
  });

  it("markiert leeren Speicher als degraded", async () => {
    const collector = createCollector({
      config: createConfig({ services: [] }),
      source: createSource({ readStorage: async () => [] }),
      now: () => fixedTime,
    });

    const snapshot = await collector.getSnapshot();
    expect(snapshot.status).toBe("degraded");
    expect(snapshot.storage).toEqual([]);
    expect(snapshot.warnings).toContain("Speicher für / nicht gefunden.");
  });

  it("lässt Dienstfehler den Hoststatus unberührt", async () => {
    const collector = createCollector({
      config: createConfig(),
      source: createSource(),
      now: () => fixedTime,
      checkServices: async () => {
        throw new Error("Dienstprüfung fehlgeschlagen");
      },
    });

    const snapshot = await collector.getSnapshot();
    expect(snapshot.status).toBe("online");
    expect(snapshot.services[0]).toMatchObject({ state: "unknown", message: "Dienststatus konnte nicht gelesen werden." });
  });

  it("cached langsame Quellen und erneuert sie nach Ablauf", async () => {
    let currentTime = new Date(fixedTime);
    const source = createSource();
    const collector = createCollector({
      config: createConfig({ services: [] }),
      source,
      now: () => currentTime,
    });

    await collector.getSnapshot();
    currentTime = new Date(fixedTime.getTime() + 10_000);
    await collector.getSnapshot();
    expect(source.readHostInfo).toHaveBeenCalledTimes(1);
    expect(source.readCpuIdentity).toHaveBeenCalledTimes(1);
    expect(source.readCpuTemperature).toHaveBeenCalledTimes(1);
    expect(source.readStorage).toHaveBeenCalledTimes(1);
    expect(source.readCpuUsagePercent).toHaveBeenCalledTimes(2);
    expect(source.readMemory).toHaveBeenCalledTimes(2);

    currentTime = new Date(fixedTime.getTime() + 31_000);
    await collector.getSnapshot();
    expect(source.readCpuIdentity).toHaveBeenCalledTimes(1);
    expect(source.readCpuTemperature).toHaveBeenCalledTimes(2);
    expect(source.readStorage).toHaveBeenCalledTimes(2);

    currentTime = new Date(fixedTime.getTime() + 301_000);
    await collector.getSnapshot();
    expect(source.readHostInfo).toHaveBeenCalledTimes(2);
    expect(source.readCpuIdentity).toHaveBeenCalledTimes(2);
  });

  it("cached Dienstprüfungen für servicesSeconds", async () => {
    let currentTime = new Date(fixedTime);
    const checkServices = vi.fn(
      async (service: ServerDataServiceConfig): Promise<ServerDataService> => ({
        id: service.id,
        name: service.name,
        type: service.type,
        state: "active",
        message: null,
        checkedAt: currentTime.toISOString(),
      }),
    );
    const collector = createCollector({
      config: createConfig(),
      source: createSource(),
      now: () => currentTime,
      checkServices,
    });

    await collector.getSnapshot();
    await collector.getSnapshot();
    expect(checkServices).toHaveBeenCalledTimes(1);

    currentTime = new Date(fixedTime.getTime() + 11_000);
    await collector.getSnapshot();
    expect(checkServices).toHaveBeenCalledTimes(2);
  });

  it("vergiftet den Cache nicht mit fehlgeschlagenen Läufen", async () => {
    let failing = true;
    const readCpuTemperature = vi.fn(async () => {
      if (failing) throw new Error("Temperatur nicht lesbar");
      return 42;
    });
    const source = createSource({ readCpuTemperature });
    const collector = createCollector({
      config: createConfig({ services: [] }),
      source,
      now: () => fixedTime,
    });

    const first = await collector.getSnapshot();
    expect(first.cpu.temperatureCelsius).toBeNull();

    failing = false;
    const second = await collector.getSnapshot();
    expect(second.cpu.temperatureCelsius).toBe(42);
    expect(readCpuTemperature).toHaveBeenCalledTimes(2);
  });

  it("meldet fehlende Einhängepunkte als degraded", async () => {
    const collector = createCollector({
      config: createConfig({ services: [], storage: { mounts: ["/", "/missing"] } }),
      source: createSource(),
      now: () => fixedTime,
    });

    const snapshot = await collector.getSnapshot();
    expect(snapshot.status).toBe("degraded");
    expect(snapshot.warnings).toContain("Speicher für /missing nicht gefunden.");
  });

  it("bricht hängende Messquellen nach der Deadline ab", async () => {
    const collector = createCollector({
      config: createConfig({ services: [] }),
      source: createSource({ readCpuUsagePercent: () => new Promise<number>(() => {}) }),
      now: () => fixedTime,
      sourceTimeoutMilliseconds: 20,
    });

    const snapshot = await collector.getSnapshot();
    expect(snapshot.status).toBe("degraded");
    expect(snapshot.cpu.usagePercent).toBeNull();
    expect(snapshot.warnings).toContain("CPU-Auslastung konnte nicht gelesen werden.");
  });

  it("versucht eine hängende Messquelle nach der Deadline erneut", async () => {
    let calls = 0;
    const collector = createCollector({
      config: createConfig({ services: [] }),
      source: createSource({
        readCpuUsagePercent: () => {
          calls += 1;
          return new Promise<number>(() => {});
        },
      }),
      now: () => fixedTime,
      sourceTimeoutMilliseconds: 20,
    });

    await collector.getSnapshot();
    await collector.getSnapshot();
    expect(calls).toBe(2);
  });
});
