import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type * as NodeFsPromises from "node:fs/promises";
import type * as NodeOs from "node:os";
import type { ServerMetricHistorySample } from "@wrapt/contracts";
import { appendHistorySample, deriveHistorySampling } from "./systemHistory.js";

const proc = vi.hoisted(() => ({
  network: "",
  stat: "cpu  100 0 50 850 0 0 0 0 0 0",
  loadavg: "0.93 2.03 3.61 3/1112 3865944",
  pressureCpu: "some avg10=5.00 avg60=4.00 avg300=3.00 total=1\n",
  pressureIo: "some avg10=95.78 avg60=40.00 avg300=20.00 total=1\nfull avg10=60.00 avg60=30.00 avg300=10.00 total=1\n",
  pressureMemory: "some avg10=40.00 avg60=20.00 avg300=10.00 total=1\nfull avg10=32.00 avg60=16.00 avg300=8.00 total=1\n",
  mounts: "tmpfs /tmp tmpfs rw,nosuid 0 0\n",
}));
const defaultProc = { ...proc };

vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof NodeFsPromises>();
  return {
    ...actual,
    readFile: async (path: string | URL, options?: unknown) => {
      const name = String(path);
      if (name === "/proc/net/dev") return proc.network;
      if (name === "/proc/stat") return proc.stat;
      if (name === "/proc/loadavg") return proc.loadavg;
      if (name === "/proc/pressure/cpu") return proc.pressureCpu;
      if (name === "/proc/pressure/io") return proc.pressureIo;
      if (name === "/proc/pressure/memory") return proc.pressureMemory;
      if (name === "/proc/mounts") return proc.mounts;
      return actual.readFile(path, options as never);
    },
  };
});

const counters = { temperature: 0, disks: 0, network: 0, diskIo: 0, processes: 0, cpu: 0 };
const failures = { cpu: false, network: false, diskIo: false, processes: false, temperature: false, disks: false };
const sampleProcesses = [
  { pid: 101, name: "alpha", command: "alpha", cpu: 4.5, memRss: 100, state: "sleeping" },
  { pid: 102, name: "beta", command: "node .../vite/bin/vite.js", cpu: 22.5, memRss: 200, state: "running" },
  { pid: 103, name: "gamma", command: "convex dev", cpu: 12, memRss: 300, state: "blocked" },
  { pid: 104, name: "delta", command: "chromium --type=renderer", cpu: 22.5, memRss: 400, state: "blocked" },
  { pid: 105, name: "epsilon", command: "esbuild --service", cpu: 1, memRss: 50, state: "blocked" },
  { pid: 106, name: "zeta", command: "zeta", cpu: 0, memRss: 10, state: "sleeping" },
];
const sampleNetwork: Array<{
  iface: string;
  rx_sec: number | null | undefined;
  tx_sec: number | null | undefined;
  rx_bytes?: number;
  tx_bytes?: number;
}> = [
  { iface: "eth0", rx_sec: 1024, tx_sec: 2048, rx_bytes: 1_000, tx_bytes: 2_000 },
  { iface: "wlan0", rx_sec: null, tx_sec: 512, rx_bytes: 500, tx_bytes: 1_000 },
];

vi.mock("node:os", async (importOriginal) => {
  const actual = await importOriginal<typeof NodeOs>();
  return { ...actual, loadavg: () => [1.2, 0.8, 0.5] as [number, number, number] };
});

vi.mock("systeminformation", () => ({
  default: {
    osInfo: async () => ({ platform: "linux", distro: "Test", release: "1", kernel: "1" }),
    time: () => ({ uptime: 1 }),
    currentLoad: async () => ({ currentLoad: 10, cpus: [{ load: 12.5 }, { load: 87.5 }] }),
    mem: async () => ({ active: 1, total: 4, available: 3, swaptotal: 8, swapused: 2 }),
    fsSize: async () => {
      counters.disks += 1;
      if (failures.disks) throw new Error("fsSize");
      return [{ size: 100, used: 50, mount: "/", type: "ext4", use: 50 }];
    },
    cpuTemperature: async () => {
      counters.temperature += 1;
      if (failures.temperature) throw new Error("temperature");
      return { main: 42, cores: [41, 55, -1] };
    },
    cpu: async () => {
      counters.cpu += 1;
      if (failures.cpu) throw new Error("cpu");
      return { brand: "Test CPU", cores: 4, physicalCores: 2 };
    },
    networkStats: async () => {
      counters.network += 1;
      if (failures.network) throw new Error("network");
      return sampleNetwork;
    },
    fsStats: async () => {
      counters.diskIo += 1;
      if (failures.diskIo) throw new Error("fsStats");
      return { rx_sec: 512, wx_sec: 256 };
    },
    processes: async () => {
      counters.processes += 1;
      if (failures.processes) throw new Error("processes");
      return { list: sampleProcesses };
    },
  },
}));

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetModules();
  for (const key of Object.keys(counters) as Array<keyof typeof counters>) counters[key] = 0;
  for (const key of Object.keys(failures) as Array<keyof typeof failures>) failures[key] = false;
  Object.assign(proc, defaultProc);
});
afterEach(() => vi.useRealTimers());

async function loadService() {
  return (await import("./systemService.js")).systemService;
}

it("lädt Temperatur und Disks höchstens alle 30 Sekunden neu, Prozesse kurz", async () => {
  const systemService = await loadService();
  await systemService.getMetrics();
  expect(counters.temperature).toBe(1);
  expect(counters.disks).toBe(1);
  expect(counters.network).toBe(1);
  expect(counters.diskIo).toBe(1);
  expect(counters.processes).toBe(1);
  expect(counters.cpu).toBe(1);

  await vi.advanceTimersByTimeAsync(6_000);
  await systemService.getMetrics();
  expect(counters.temperature).toBe(1);
  expect(counters.disks).toBe(1);
  expect(counters.network).toBe(2);
  expect(counters.diskIo).toBe(2);
  expect(counters.processes).toBe(1);
  expect(counters.cpu).toBe(1);

  await vi.advanceTimersByTimeAsync(5_000);
  await systemService.getMetrics();
  expect(counters.processes).toBe(2);

  await vi.advanceTimersByTimeAsync(21_000);
  await systemService.getMetrics();
  expect(counters.temperature).toBe(2);
  expect(counters.disks).toBe(2);
  expect(counters.processes).toBe(3);

  systemService.invalidateMetrics();
  await systemService.getMetrics();
  expect(counters.temperature).toBe(3);
  expect(counters.disks).toBe(3);
  expect(counters.processes).toBe(4);
  expect(counters.cpu).toBe(1);
});

it("liefert Kerne, Temperaturen, Netzwerk, Disk-I/O und die fünf stärksten Prozesse", async () => {
  const systemService = await loadService();
  systemService.startMetricsHistory();
  await vi.advanceTimersByTimeAsync(0);
  const metrics = await systemService.getMetrics();

  expect(metrics.cpu).toEqual({
    brand: "Test CPU",
    cores: 4,
    physicalCores: 2,
    coreLoadPercent: [12.5, 87.5],
    coreTemperatures: [41, 55, null],
  });
  expect(metrics.network).toEqual({
    receivedBytesPerSecond: 1024,
    transmittedBytesPerSecond: 2560,
    interfaces: [
      { name: "eth0", receivedBytesPerSecond: 1024, transmittedBytesPerSecond: 2048 },
      { name: "wlan0", receivedBytesPerSecond: null, transmittedBytesPerSecond: 512 },
    ],
  });
  expect(metrics.diskIo).toEqual({ readBytesPerSecond: 512, writeBytesPerSecond: 256 });
  expect(metrics.cpuPercent).toBe(15);
  expect(metrics.cpuBreakdown).toEqual({
    userPercent: 10,
    systemPercent: 5,
    iowaitPercent: 0,
    stealPercent: 0,
    idlePercent: 85,
  });
  expect(metrics.pressure?.io?.some.avg10).toBe(95.78);
  expect(metrics.pressure?.memory?.full?.avg10).toBe(32);
  expect(metrics.swap).toEqual({ usedBytes: 2, totalBytes: 8 });
  expect(metrics.blocked).toMatchObject({ count: 3, running: 3, threads: 1112 });
  expect(metrics.blocked?.top.map((entry) => entry.name)).toEqual(["Chromium", "Convex", "esbuild"]);
  expect(metrics.topProcesses).toHaveLength(5);
  expect(metrics.topProcesses[0]).toEqual({
    pid: 104,
    name: "delta",
    cpuPercent: 22.5,
    memoryBytes: 400 * 1024,
    state: "D",
    group: "Chromium",
  });
  expect(metrics.topProcesses.some((process) => process.pid === 106)).toBe(false);
  expect(metrics.history.at(-1)).toMatchObject({
    networkReceivedBytesPerSecond: 1024,
    networkTransmittedBytesPerSecond: 2560,
    diskReadBytesPerSecond: 512,
    diskWriteBytesPerSecond: 256,
    temperatureCelsius: 42,
    loadPerCore: 1.2 / 4,
    iowaitPercent: 0,
    blockedCount: 3,
    pressureIoSomeAvg10: 95.78,
    pressureMemoryFullAvg10: 32,
  });

  await vi.advanceTimersByTimeAsync(5_000);
  const next = await systemService.getMetrics();
  expect(next.history).toHaveLength(2);
  systemService.stopMetricsHistory();
});

it("leitet Netzwerkraten aus den Zählern ab, wenn rx_sec fehlt", async () => {
  const original = sampleNetwork.map((entry) => ({ ...entry }));
  sampleNetwork[0] = { iface: "eth0", rx_sec: undefined, tx_sec: undefined, rx_bytes: 1_000, tx_bytes: 2_000 };
  try {
    const systemService = await loadService();
    expect((await systemService.getMetrics()).network?.receivedBytesPerSecond).toBeNull();

    sampleNetwork[0] = { iface: "eth0", rx_sec: undefined, tx_sec: undefined, rx_bytes: 6_000, tx_bytes: 12_000 };
    await vi.advanceTimersByTimeAsync(5_000);
    expect((await systemService.getMetrics()).network).toMatchObject({
      receivedBytesPerSecond: 1_000,
      transmittedBytesPerSecond: 2_512,
    });
  } finally {
    sampleNetwork.splice(0, sampleNetwork.length, ...original);
  }
});

it("nutzt die Linux-Kernelzähler, wenn systeminformation ausfällt", async () => {
  failures.network = true;
  proc.network = "Inter-| Receive | Transmit\n face |bytes packets errs drop fifo frame compressed multicast|bytes packets errs drop fifo colls carrier compressed\n  eth0: 1000 0 0 0 0 0 0 0 2000 0 0 0 0 0 0 0\n";
  const systemService = await loadService();
  expect((await systemService.getMetrics()).network?.interfaces[0]).toEqual({
    name: "eth0",
    receivedBytesPerSecond: null,
    transmittedBytesPerSecond: null,
  });

  proc.network = "Inter-| Receive | Transmit\n face |bytes packets errs drop fifo frame compressed multicast|bytes packets errs drop fifo colls carrier compressed\n  eth0: 6000 0 0 0 0 0 0 0 12000 0 0 0 0 0 0 0\n";
  await vi.advanceTimersByTimeAsync(5_000);
  expect((await systemService.getMetrics()).network).toMatchObject({
    receivedBytesPerSecond: 1_000,
    transmittedBytesPerSecond: 2_000,
    interfaces: [{ name: "eth0" }],
  });
});

it("liefert bei fehlenden Messwerten null beziehungsweise leere Listen", async () => {
  failures.cpu = true;
  failures.network = true;
  failures.diskIo = true;
  failures.processes = true;
  failures.temperature = true;
  const systemService = await loadService();
  const metrics = await systemService.getMetrics();

  expect(metrics.cpu).toEqual({
    brand: "",
    cores: 2,
    physicalCores: 0,
    coreLoadPercent: [12.5, 87.5],
    coreTemperatures: [],
  });
  expect(metrics.temperatureCelsius).toBeNull();
  expect(metrics.network).toEqual({ receivedBytesPerSecond: null, transmittedBytesPerSecond: null, interfaces: [] });
  expect(metrics.diskIo).toEqual({ readBytesPerSecond: null, writeBytesPerSecond: null });
  expect(metrics.topProcesses).toEqual([]);
  expect(metrics.blocked).toBeUndefined();
});

it("begrenzt den Verlauf auf 720 Punkte", () => {
  const start = Date.parse("2026-01-01T00:00:00.000Z");
  const at = (index: number) => new Date(start + index * 5_000).toISOString();
  const sample = (index: number): ServerMetricHistorySample => ({
    timestamp: at(index),
    cpuPercent: 10,
    memoryPercent: 20,
  });
  let history: ServerMetricHistorySample[] = [];
  for (let index = 0; index < 725; index += 1) {
    history = appendHistorySample(history, sample(index), start + index * 5_000, 3_600_000, 720);
  }
  expect(history).toHaveLength(720);
  expect(history.at(0)?.timestamp).toBe(at(5));
  expect(history.at(-1)?.timestamp).toBe(at(724));

  expect(appendHistorySample(history, sample(724), start + 724 * 5_000, 3_600_000, 720)).toHaveLength(720);
});

it("verteilt 720 Punkte auf ein langes Verlaufsfenster", () => {
  const oneHour = deriveHistorySampling(3_600_000, 5_000);
  const oneDay = deriveHistorySampling(86_400_000, 5_000);

  expect(oneHour).toEqual({ sampleMilliseconds: 5_000, maximumSamples: 720 });
  expect(oneDay).toEqual({ sampleMilliseconds: 120_000, maximumSamples: 720 });
  expect(oneDay.sampleMilliseconds * oneDay.maximumSamples).toBe(86_400_000);
});

it("erweitert den Verlauf nicht bei wiederholten Messabfragen", async () => {
  const systemService = await loadService();
  await systemService.getMetrics();
  await systemService.getMetrics();
  await systemService.getMetrics();

  expect((await systemService.getMetrics()).history).toHaveLength(0);
});

it("verwendet für Prozesse ohne Namen nur die PID, nie die Kommandozeile", async () => {
  const original = [...sampleProcesses];
  sampleProcesses.splice(0, sampleProcesses.length, { pid: 107, name: "", command: "geheim --flag", cpu: 99, memRss: 10, state: "running" });
  try {
    const systemService = await loadService();
    const metrics = await systemService.getMetrics();
    expect(metrics.topProcesses[0]?.name).toBe("PID 107");
    expect(JSON.stringify(metrics.topProcesses)).not.toContain("geheim");
  } finally {
    sampleProcesses.splice(0, sampleProcesses.length, ...original);
  }
});

it("versucht cpu() nach einem Fehler erneut statt null zu cachen", async () => {
  failures.cpu = true;
  const systemService = await loadService();
  const first = await systemService.getMetrics();
  expect(first.cpu?.brand).toBe("");

  failures.cpu = false;
  await vi.advanceTimersByTimeAsync(5_000);
  const second = await systemService.getMetrics();
  expect(second.cpu?.brand).toBe("Test CPU");
  expect(counters.cpu).toBe(2);
});

it("liefert bei einem fsSize-Fehler eine leere Laufwerksliste statt 500", async () => {
  failures.disks = true;
  const systemService = await loadService();
  const metrics = await systemService.getMetrics();

  expect(metrics.disks).toEqual([]);
});
