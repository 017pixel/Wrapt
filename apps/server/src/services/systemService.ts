import { hostname, loadavg } from "node:os";
import {
  serverMetricsSchema,
  serverSummarySchema,
  type ServerBlockedMetrics,
  type ServerDiskIoMetrics,
  type ServerMetricHistorySample,
  type ServerMetrics,
  type ServerSummary,
  type ServerTopProcess,
} from "@wrapt/contracts";
import systeminformation, { type Systeminformation } from "systeminformation";
import { readTailscaleStatus } from "../system/tailscale.js";
import { createAsyncCache } from "../utils/cache.js";
import { settings } from "../config/settings.js";
import { appendHistorySample, deriveHistorySampling } from "./systemHistory.js";
import { loadNetworkMetrics } from "./systemNetworkMetrics.js";
import {
  readLinuxCpuUsage,
  readLoadDetail,
  readPressureMetrics,
  readTmpfsMetrics,
} from "./systemProcMetrics.js";

async function loadSummary(): Promise<ServerSummary> {
  const [osInfo, tailscale] = await Promise.all([systeminformation.osInfo(), readTailscaleStatus()]);
  return serverSummarySchema.parse({
    serverName: hostname(),
    status: "online",
    operatingSystem: {
      platform: osInfo.platform,
      distro: osInfo.distro,
      release: osInfo.release,
      kernel: osInfo.kernel,
    },
    uptimeSeconds: systeminformation.time().uptime,
    tailscale,
    lastUpdated: new Date().toISOString(),
  });
}

const TEMPERATURE_CACHE_MILLISECONDS = 30_000;
const CPU_IDENTITY_CACHE_MILLISECONDS = 5 * 60_000;
const PROCESS_CACHE_MILLISECONDS = 10_000;
function clampPercent(value: number | null | undefined): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;
}

function nonNegativeNumber(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

function validTemperature(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

function nonNegativeInteger(value: number | null | undefined): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
}

interface CpuTemperatureSnapshot {
  main: number | null;
  cores: number[];
}

interface CpuIdentity {
  brand: string;
  cores: number;
  physicalCores: number;
}

/** Temperatur und Disks sind teuer (75–82 ms bzw. 9–16 ms) und ändern sich langsam. */
const temperatureCache = createAsyncCache<CpuTemperatureSnapshot>(TEMPERATURE_CACHE_MILLISECONDS, async () => {
  try {
    const temperature = await systeminformation.cpuTemperature();
    return {
      main: temperature.main,
      cores: Array.isArray(temperature.cores) ? temperature.cores : [],
    };
  } catch {
    return { main: null, cores: [] };
  }
});
const diskCache = createAsyncCache<Systeminformation.FsSizeData[]>(TEMPERATURE_CACHE_MILLISECONDS, async () => {
  try {
    return await systeminformation.fsSize();
  } catch {
    return [];
  }
});

/** Marke und Kernanzahl ändern sich nicht; die Abfrage läuft nur selten. */
const cpuIdentityCache = createAsyncCache<CpuIdentity>(CPU_IDENTITY_CACHE_MILLISECONDS, async () => {
  const cpu = await systeminformation.cpu();
  return {
    brand: typeof cpu.brand === "string" ? cpu.brand.trim() : "",
    cores: nonNegativeInteger(cpu.cores),
    physicalCores: nonNegativeInteger(cpu.physicalCores),
  };
});

type ProcessStateCode = NonNullable<ServerTopProcess["state"]>;

/** Bekannte Werkzeuge, damit ein Stau nach Aufgabe statt nach PID lesbar wird. */
const PROCESS_GROUPS: ReadonlyArray<{ label: string; pattern: RegExp }> = [
  { label: "Chromium", pattern: /chrom(?:e|ium)|playwright/i },
  { label: "Convex", pattern: /convex/i },
  { label: "Vite", pattern: /vite/i },
  { label: "esbuild", pattern: /esbuild/i },
  { label: "TypeScript", pattern: /(?:^|[/\s])tsc(?:\s|$)|typescript/i },
  { label: "Node", pattern: /node/i },
];

/** systeminformation liefert Wörter (sleeping, blocked, …), kein rohes Kürzel. */
function normalizeProcessState(state: string | undefined): ProcessStateCode {
  const normalized = state?.trim().toLowerCase();
  if (normalized === "running" || normalized === "r") return "R";
  if (normalized === "sleeping" || normalized === "s") return "S";
  if (normalized === "blocked" || normalized === "waiting" || normalized === "paging"
    || normalized === "d" || normalized === "w") return "D";
  if (normalized === "zombie" || normalized === "z") return "Z";
  if (normalized === "stopped" || normalized === "t") return "T";
  if (normalized === "idle" || normalized === "i") return "I";
  return "other";
}

function detectProcessGroup(name: string, command: string | undefined): string | null {
  const haystack = `${name} ${command ?? ""}`;
  return PROCESS_GROUPS.find((group) => group.pattern.test(haystack))?.label ?? null;
}

function selectTopProcesses(list: readonly Systeminformation.ProcessesProcessData[]): ServerTopProcess[] {
  return list
    .filter((entry) => Number.isFinite(entry.pid) && entry.pid > 0)
    .map((entry) => {
      const memoryKilobytes = nonNegativeNumber(entry.memRss) ?? 0;
      const name = entry.name?.trim() || `PID ${Math.trunc(entry.pid)}`;
      return {
        pid: Math.trunc(entry.pid),
        name,
        cpuPercent: nonNegativeNumber(entry.cpu) ?? 0,
        memoryBytes: memoryKilobytes * 1024,
        state: normalizeProcessState(entry.state),
        group: detectProcessGroup(name, entry.command),
      };
    })
    .sort((left, right) => right.cpuPercent - left.cpuPercent || right.memoryBytes - left.memoryBytes)
    .slice(0, 5);
}

interface BlockedSummary {
  count: number;
  top: ServerBlockedMetrics["top"];
}

/** Zählt D-State-Prozesse und fasst sie nach Werkzeuggruppe zusammen. */
function summarizeBlocked(list: readonly Systeminformation.ProcessesProcessData[]): BlockedSummary {
  const blocked = list.filter((entry) => normalizeProcessState(entry.state) === "D");
  const groups = new Map<string, BlockedSummary["top"][number]>();
  for (const entry of blocked) {
    const name = entry.name?.trim() || `PID ${Math.trunc(entry.pid)}`;
    const group = detectProcessGroup(name, entry.command);
    const label = group ?? name;
    const key = label.toLowerCase();
    const current = groups.get(key);
    if (current) current.count += 1;
    else groups.set(key, { name: label, group, count: 1 });
  }
  return {
    count: blocked.length,
    top: [...groups.values()]
      .sort((left, right) => right.count - left.count || left.name.localeCompare(right.name))
      .slice(0, 3),
  };
}

/** Die Prozessliste ist teuer (100+ ms) und reicht für das Dashboard kurz zwischengespeichert. */
const processCache = createAsyncCache<{ top: ServerTopProcess[]; blocked: BlockedSummary } | null>(PROCESS_CACHE_MILLISECONDS, async () => {
  try {
    const processes = await systeminformation.processes();
    const list = processes.list ?? [];
    return { top: selectTopProcesses(list), blocked: summarizeBlocked(list) };
  } catch {
    return null;
  }
});

async function loadDiskIo(): Promise<ServerDiskIoMetrics> {
  try {
    const stats = await systeminformation.fsStats();
    return {
      readBytesPerSecond: nonNegativeNumber(stats?.rx_sec),
      writeBytesPerSecond: nonNegativeNumber(stats?.wx_sec),
    };
  } catch {
    return { readBytesPerSecond: null, writeBytesPerSecond: null };
  }
}

async function loadMetrics(): Promise<ServerMetrics> {
  const [
    load,
    memory,
    fileSystems,
    temperature,
    cpuIdentity,
    network,
    diskIo,
    processSnapshot,
    procCpu,
    pressure,
    loadDetail,
    tmpfs,
  ] = await Promise.all([
    systeminformation.currentLoad(),
    systeminformation.mem(),
    diskCache.get(),
    temperatureCache.get(),
    cpuIdentityCache.get().catch(() => null),
    loadNetworkMetrics(),
    loadDiskIo(),
    processCache.get(),
    readLinuxCpuUsage(),
    readPressureMetrics(),
    readLoadDetail(),
    readTmpfsMetrics(),
  ]);
  const systemLoadAverage = loadavg();

  const physicalFileSystems = fileSystems
    .filter((fileSystem) => fileSystem.size > 0 && fileSystem.mount.startsWith("/") && fileSystem.type !== "tmpfs")
    .map((fileSystem) => ({
      mount: fileSystem.mount,
      usedBytes: fileSystem.used,
      totalBytes: fileSystem.size,
      availableBytes: Math.max(0, fileSystem.size - fileSystem.used),
      usedPercent: Math.min(100, Math.max(0, fileSystem.use)),
    }));

  const coreLoadPercent = (load.cpus ?? []).map((core) => clampPercent(core.load));
  const coreTemperatures = temperature.cores.map((value) => validTemperature(value));
  const hasCoreValues = coreLoadPercent.length > 0 || coreTemperatures.length > 0;
  const cpu = cpuIdentity || hasCoreValues
    ? {
        brand: cpuIdentity?.brand ?? "",
        cores: cpuIdentity?.cores ?? coreLoadPercent.length,
        physicalCores: cpuIdentity?.physicalCores ?? 0,
        coreLoadPercent,
        coreTemperatures,
      }
    : null;
  const swapTotal = nonNegativeNumber(memory.swaptotal);
  const swapUsed = nonNegativeNumber(memory.swapused);
  const blocked = processSnapshot
    ? {
        ...processSnapshot.blocked,
        running: loadDetail?.running ?? null,
        threads: loadDetail?.threads ?? null,
      }
    : null;

  return serverMetricsSchema.parse({
    // /proc/stat trennt iowait und steal von der Rechenzeit. Nur ohne diese
    // Quelle bleibt die alte systeminformation-Schätzung als Fallback.
    cpuPercent: clampPercent(procCpu?.cpuPercent ?? load.currentLoad),
    memory: {
      usedBytes: memory.active,
      totalBytes: memory.total,
      availableBytes: memory.available,
    },
    disks: physicalFileSystems,
    loadAverage: [systemLoadAverage[0] ?? 0, systemLoadAverage[1] ?? 0, systemLoadAverage[2] ?? 0],
    temperatureCelsius: validTemperature(temperature.main),
    ...(cpu ? { cpu } : {}),
    ...(procCpu ? { cpuBreakdown: procCpu.breakdown } : {}),
    ...(pressure ? { pressure } : {}),
    ...(swapTotal !== null && swapTotal > 0 && swapUsed !== null
      ? { swap: { usedBytes: Math.min(swapTotal, swapUsed), totalBytes: swapTotal } }
      : {}),
    ...(tmpfs ? { tmpfs } : {}),
    ...(blocked ? { blocked } : {}),
    network,
    diskIo,
    topProcesses: processSnapshot?.top ?? [],
    lastUpdated: new Date().toISOString(),
  });
}

const summaryCache = createAsyncCache(settings.summaryCacheMilliseconds, loadSummary);
const metricsCache = createAsyncCache(settings.metricsCacheMilliseconds, loadMetrics);
const historyMilliseconds = settings.dashboard.historyMilliseconds;

const historySampling = deriveHistorySampling(historyMilliseconds, settings.metricsCacheMilliseconds);
const historySampleMilliseconds = historySampling.sampleMilliseconds;
const maximumHistorySamples = historySampling.maximumSamples;
let metricsHistory: ServerMetricHistorySample[] = [];
let metricsHistoryTimer: NodeJS.Timeout | null = null;

function rememberMetrics(metrics: ServerMetrics): void {
  const relevantDisks = metrics.disks.filter((disk) => disk.totalBytes >= 1024 ** 3);
  const diskUsedPercent = relevantDisks.length
    ? Math.max(...relevantDisks.map((disk) => disk.usedPercent))
    : null;
  const cores = metrics.cpu?.cores ?? 0;
  const loadPerCore = cores > 0 ? metrics.loadAverage[0] / cores : null;
  const sample: ServerMetricHistorySample = {
    timestamp: metrics.lastUpdated,
    cpuPercent: metrics.cpuPercent,
    memoryPercent: metrics.memory.totalBytes > 0
      ? Math.min(100, Math.max(0, (metrics.memory.usedBytes / metrics.memory.totalBytes) * 100))
      : 0,
    networkReceivedBytesPerSecond: metrics.network?.receivedBytesPerSecond ?? null,
    networkTransmittedBytesPerSecond: metrics.network?.transmittedBytesPerSecond ?? null,
    diskReadBytesPerSecond: metrics.diskIo?.readBytesPerSecond ?? null,
    diskWriteBytesPerSecond: metrics.diskIo?.writeBytesPerSecond ?? null,
    temperatureCelsius: metrics.temperatureCelsius,
    diskUsedPercent,
    loadAverage: metrics.loadAverage,
    ...(loadPerCore !== null ? { loadPerCore } : {}),
    ...(metrics.cpuBreakdown ? { iowaitPercent: metrics.cpuBreakdown.iowaitPercent } : {}),
    ...(metrics.blocked ? { blockedCount: metrics.blocked.count } : {}),
    ...(metrics.pressure ? {
      pressureIoSomeAvg10: metrics.pressure.io?.some.avg10 ?? null,
      pressureMemoryFullAvg10: metrics.pressure.memory?.full?.avg10 ?? null,
    } : {}),
  };
  metricsHistory = appendHistorySample(
    metricsHistory,
    sample,
    Date.now(),
    historyMilliseconds,
    maximumHistorySamples,
  );
}

async function collectMetricsHistory(): Promise<void> {
  try {
    rememberMetrics(await metricsCache.get());
  } catch {
    // Ein temporärer Lesefehler lässt den letzten Verlauf stehen. Der nächste
    // Takt versucht die Messung erneut.
  }
}





export const systemService = {
  getSummary: () => summaryCache.get(),
  async getMetrics() {
    const metrics = await metricsCache.get();
    return serverMetricsSchema.parse({
      ...metrics,
      history: metricsHistory.slice(-25),
      historyExtended: metricsHistory,
    });
  },
  startMetricsHistory() {
    if (metricsHistoryTimer) return;
    void collectMetricsHistory();
    metricsHistoryTimer = setInterval(() => void collectMetricsHistory(), historySampleMilliseconds);
    metricsHistoryTimer.unref();
  },
  /** Erzwungener Refresh (z. B. Dashboard-Button) leert auch die langsamen Caches. */
  invalidateMetrics() {
    metricsCache.clear();
    temperatureCache.clear();
    diskCache.clear();
    processCache.clear();
  },
  stopMetricsHistory() {
    if (!metricsHistoryTimer) return;
    clearInterval(metricsHistoryTimer);
    metricsHistoryTimer = null;
  },
};
