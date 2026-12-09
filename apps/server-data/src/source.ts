import {
  cpus as osCpus,
  hostname as osHostname,
  release as osRelease,
  uptime as osUptime,
} from "node:os";
import systeminformation, { type Systeminformation } from "systeminformation";
import type { ServerDataStorage } from "./contracts.js";
import {
  byteCount,
  clampPercent,
  finiteNumber,
  positiveInteger,
  roundOneDecimal,
} from "./numbers.js";

export interface HostInfo {
  hostname: string;
  platform: string;
  distro: string;
  release: string;
  kernel: string;
  architecture: string;
  uptimeSeconds: number;
}

export interface CpuIdentity {
  brand: string;
  physicalCores: number;
  logicalCores: number;
}

export interface MemoryInfo {
  totalBytes: number;
  usedBytes: number;
  availableBytes: number;
  swapTotalBytes: number;
  swapUsedBytes: number;
}

export interface ServerDataSource {
  readHostInfo(): Promise<HostInfo>;
  readCpuIdentity(): Promise<CpuIdentity>;
  readCpuUsagePercent(): Promise<number>;
  readCpuTemperature(): Promise<number | null>;
  readMemory(): Promise<MemoryInfo>;
  readStorage(mounts: readonly string[]): Promise<ServerDataStorage[]>;
}

function cpuBrandFromOs(): string {
  return osCpus()[0]?.model?.trim() || "Unbekannt";
}

/**
 * `systeminformation.mem().used` zählt Buff/Cache mit. Für dieselbe Bedeutung
 * wie im Wrapt-Dashboard und im API-Beispiel zählt der aktive Speicher; fehlt
 * er, bleibt used = total - available.
 */
export function usedMemoryBytes(total: number | null, available: number | null, active: number | null): number | null {
  if (active !== null) return active;
  if (total !== null && available !== null) return Math.max(0, total - available);
  return null;
}

export function fallbackCpuIdentity(): CpuIdentity {
  const cores = Math.max(1, osCpus().length);
  return { brand: cpuBrandFromOs(), physicalCores: cores, logicalCores: cores };
}

function mapStorageEntry(entry: Systeminformation.FsSizeData, mount: string): ServerDataStorage | null {
  const totalBytes = byteCount(entry.size);
  const usedBytes = byteCount(entry.used);
  const availableBytes = byteCount(entry.available);
  if (totalBytes === null || usedBytes === null || availableBytes === null || totalBytes <= 0) return null;

  const reportedPercent = finiteNumber(entry.use);
  const usedPercent =
    reportedPercent ??
    (usedBytes + availableBytes > 0 ? (usedBytes / (usedBytes + availableBytes)) * 100 : 0);
  return {
    mount,
    filesystem: typeof entry.fs === "string" ? entry.fs.trim() : "",
    type: typeof entry.type === "string" ? entry.type.trim() : "",
    totalBytes,
    usedBytes,
    availableBytes,
    usedPercent: roundOneDecimal(clampPercent(usedPercent)),
  };
}

async function safeOsInfo(): Promise<Systeminformation.OsData | null> {
  try {
    return await systeminformation.osInfo();
  } catch {
    return null;
  }
}

/** Standardquelle über node:os und systeminformation. */
export function createSystemInformationSource(): ServerDataSource {
  return {
    async readHostInfo(): Promise<HostInfo> {
      const info = await safeOsInfo();
      return {
        hostname: info?.hostname?.trim() || osHostname(),
        platform: info?.platform?.trim() || process.platform,
        distro: info?.distro?.trim() ?? "",
        release: info?.release?.trim() ?? "",
        kernel: info?.kernel?.trim() || osRelease(),
        architecture: info?.arch?.trim() || process.arch,
        uptimeSeconds: Math.max(0, Math.floor(osUptime())),
      };
    },

    async readCpuIdentity(): Promise<CpuIdentity> {
      try {
        const cpu = await systeminformation.cpu();
        return {
          brand: typeof cpu.brand === "string" && cpu.brand.trim() !== "" ? cpu.brand.trim() : cpuBrandFromOs(),
          physicalCores: positiveInteger(cpu.physicalCores) ?? osCpus().length,
          logicalCores: positiveInteger(cpu.cores) ?? osCpus().length,
        };
      } catch {
        return fallbackCpuIdentity();
      }
    },

    async readCpuUsagePercent(): Promise<number> {
      const load = await systeminformation.currentLoad();
      const value = finiteNumber(load.currentLoad);
      if (value === null) throw new Error("CPU-Auslastung nicht lesbar");
      return roundOneDecimal(clampPercent(value));
    },

    async readCpuTemperature(): Promise<number | null> {
      try {
        const temperature = await systeminformation.cpuTemperature();
        const value = finiteNumber(temperature.main);
        return value !== null && value > 0 ? roundOneDecimal(value) : null;
      } catch {
        return null;
      }
    },

    async readMemory(): Promise<MemoryInfo> {
      const memory = await systeminformation.mem();
      const totalBytes = byteCount(memory.total);
      const availableBytes = byteCount(memory.available) ?? byteCount(memory.free);
      // `used` in systeminformation ist total - free und enthält Buff/Cache.
      // Für dieselbe Bedeutung wie im Wrapt-Dashboard und im API-Beispiel
      // zählt der aktive Speicher; fehlt er, ist used = total - available.
      const usedBytes = usedMemoryBytes(totalBytes, availableBytes, byteCount(memory.active));
      if (totalBytes === null || usedBytes === null || availableBytes === null) {
        throw new Error("Arbeitsspeicherdaten unvollständig");
      }
      return {
        totalBytes,
        usedBytes,
        availableBytes,
        swapTotalBytes: byteCount(memory.swaptotal) ?? 0,
        swapUsedBytes: byteCount(memory.swapused) ?? 0,
      };
    },

    async readStorage(mounts: readonly string[]): Promise<ServerDataStorage[]> {
      const entries = await systeminformation.fsSize();
      const result: ServerDataStorage[] = [];
      for (const mount of new Set(mounts)) {
        const entry = entries.find((candidate) => candidate.mount === mount);
        if (entry === undefined) continue;
        const mapped = mapStorageEntry(entry, mount);
        if (mapped !== null) result.push(mapped);
      }
      return result;
    },
  };
}
