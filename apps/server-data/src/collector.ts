import {
  arch as osArchitecture,
  hostname as osHostname,
  loadavg as osLoadAverage,
  platform as osPlatform,
  release as osRelease,
  uptime as osUptime,
} from "node:os";
import type { ServerDataConfig } from "./config.js";
import {
  serverDataSnapshotSchema,
  type ServerDataMemory,
  type ServerDataService,
  type ServerDataSnapshot,
  type ServerDataStorage,
} from "./contracts.js";
import {
  byteCount,
  clampPercent,
  finiteNumber,
  nonNegativeInteger,
  roundOneDecimal,
} from "./numbers.js";
import {
  createSystemInformationSource,
  fallbackCpuIdentity,
  type HostInfo,
  type MemoryInfo,
  type ServerDataSource,
} from "./source.js";
import { createServiceChecker, type ServiceChecker } from "./services.js";

const CPU_IDENTITY_CACHE_MILLISECONDS = 5 * 60_000;
const TEMPERATURE_CACHE_MILLISECONDS = 30_000;
const STORAGE_CACHE_MILLISECONDS = 30_000;
const SOURCE_TIMEOUT_MILLISECONDS = 5_000;

export interface Collector {
  getSnapshot(): Promise<ServerDataSnapshot>;
}

export interface CreateCollectorOptions {
  config: ServerDataConfig;
  source?: ServerDataSource;
  now?: () => Date;
  checkServices?: ServiceChecker;
  /** Gesamtdeadline je Messquelle; schützt vor hängendem `df`, `osInfo` oder `systemctl`. */
  sourceTimeoutMilliseconds?: number;
}

function fallbackHostInfo(): HostInfo {
  return {
    hostname: osHostname(),
    platform: osPlatform(),
    distro: "",
    release: "",
    kernel: osRelease(),
    architecture: osArchitecture(),
    uptimeSeconds: Math.max(0, Math.floor(osUptime())),
  };
}

function loadAverage(): [number, number, number] {
  const values = osLoadAverage();
  return [finiteNumber(values[0]) ?? 0, finiteNumber(values[1]) ?? 0, finiteNumber(values[2]) ?? 0];
}

interface TimedValue<T> {
  value: T;
  sampledAt: string;
}

function createCachedLoader<T>(
  ttlMilliseconds: number,
  nowMilliseconds: () => number,
  loader: () => Promise<T>,
  timeoutMilliseconds: number,
  label: string,
): () => Promise<T> {
  let value: T | undefined;
  let expiresAt = 0;
  let pending: Promise<T> | undefined;

  return () => {
    const current = nowMilliseconds();
    if (value !== undefined && current < expiresAt) return Promise.resolve(value);
    if (pending !== undefined) return pending;

    // Die Deadline sitzt im Cache-Loader selbst: Nur so wird `pending` auch
    // bei einer dauerhaft hängenden Quelle zurückgesetzt und der nächste
    // Aufruf startet einen neuen Versuch.
    const loading = withTimeout(loader(), timeoutMilliseconds, label)
      .then((loaded) => {
        value = loaded;
        expiresAt = nowMilliseconds() + ttlMilliseconds;
        return loaded;
      })
      .finally(() => {
        if (pending === loading) pending = undefined;
      });
    pending = loading;
    return loading;
  };
}

function withTimeout<T>(promise: Promise<T>, timeoutMilliseconds: number, label: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`${label}: Zeitüberschreitung`)), timeoutMilliseconds);
    timer.unref();
  });
  return Promise.race([promise, timeout]).finally(() => {
    if (timer !== undefined) clearTimeout(timer);
  });
}

async function settle<T>(promise: Promise<T>): Promise<T | null> {
  try {
    return await promise;
  } catch {
    return null;
  }
}

function normalizeMemory(value: MemoryInfo | null): Omit<ServerDataMemory, "sampledAt"> {
  return {
    totalBytes: value === null ? null : byteCount(value.totalBytes),
    usedBytes: value === null ? null : byteCount(value.usedBytes),
    availableBytes: value === null ? null : byteCount(value.availableBytes),
    swapTotalBytes: value === null ? null : byteCount(value.swapTotalBytes),
    swapUsedBytes: value === null ? null : byteCount(value.swapUsedBytes),
  };
}

function missingMounts(configured: readonly string[], entries: readonly ServerDataStorage[]): string[] {
  return configured.filter((mount) => !entries.some((entry) => entry.mount === mount));
}

export function createCollector(options: CreateCollectorOptions): Collector {
  const { config } = options;
  const now = options.now ?? (() => new Date());
  const nowMilliseconds = () => now().getTime();
  const sourceTimeoutMilliseconds = options.sourceTimeoutMilliseconds ?? SOURCE_TIMEOUT_MILLISECONDS;
  const source = options.source ?? createSystemInformationSource();
  const checkService = options.checkServices ?? createServiceChecker({ now });

  const hostInfo = createCachedLoader(
    CPU_IDENTITY_CACHE_MILLISECONDS,
    nowMilliseconds,
    () => source.readHostInfo(),
    sourceTimeoutMilliseconds,
    "Hostinformationen",
  );
  const cpuIdentity = createCachedLoader(
    CPU_IDENTITY_CACHE_MILLISECONDS,
    nowMilliseconds,
    () => source.readCpuIdentity(),
    sourceTimeoutMilliseconds,
    "CPU-Daten",
  );
  const temperature = createCachedLoader(
    TEMPERATURE_CACHE_MILLISECONDS,
    nowMilliseconds,
    () => source.readCpuTemperature(),
    sourceTimeoutMilliseconds,
    "CPU-Temperatur",
  );
  const storage = createCachedLoader(
    STORAGE_CACHE_MILLISECONDS,
    nowMilliseconds,
    () => source.readStorage(config.storage.mounts),
    sourceTimeoutMilliseconds,
    "Speicher",
  );
  const cpuUsage = createCachedLoader<TimedValue<number>>(
    config.refresh.metricsSeconds * 1_000,
    nowMilliseconds,
    async () => ({
      value: await source.readCpuUsagePercent(),
      sampledAt: now().toISOString(),
    }),
    sourceTimeoutMilliseconds,
    "CPU-Auslastung",
  );
  const memoryMetrics = createCachedLoader<TimedValue<MemoryInfo>>(
    config.refresh.metricsSeconds * 1_000,
    nowMilliseconds,
    async () => ({
      value: await source.readMemory(),
      sampledAt: now().toISOString(),
    }),
    sourceTimeoutMilliseconds,
    "Arbeitsspeicher",
  );
  const serviceChecks = createCachedLoader(
    config.refresh.servicesSeconds * 1_000,
    nowMilliseconds,
    () =>
      Promise.all(
        config.services.map((service) =>
          checkService(service).catch((): ServerDataService => ({
            id: service.id,
            name: service.name,
            type: service.type,
            state: "unknown",
            message: "Dienststatus konnte nicht gelesen werden.",
            checkedAt: now().toISOString(),
          })),
        ),
      ),
    sourceTimeoutMilliseconds,
    "Dienststatus",
  );

  return {
    async getSnapshot(): Promise<ServerDataSnapshot> {
      const sampledAt = now().toISOString();

      const [hostValue, identityValue, usageValue, temperatureValue, memoryValue, storageValue, servicesValue] =
        await Promise.all([
          settle(hostInfo()),
          settle(cpuIdentity()),
          settle(cpuUsage()),
          settle(temperature()),
          settle(memoryMetrics()),
          settle(storage()),
          settle(serviceChecks()),
        ]);

      const warnings: string[] = [];
      let degraded = false;

      const host = hostValue ?? fallbackHostInfo();
      if (hostValue === null) warnings.push("Hostinformationen konnten nicht vollständig gelesen werden.");

      const identity = identityValue ?? fallbackCpuIdentity();
      if (identityValue === null) {
        warnings.push("CPU-Daten konnten nicht vollständig gelesen werden.");
        degraded = true;
      }

      const reportedUsage = usageValue === null ? null : finiteNumber(usageValue.value);
      const usagePercent = reportedUsage === null ? null : roundOneDecimal(clampPercent(reportedUsage));
      if (usagePercent === null) {
        warnings.push("CPU-Auslastung konnte nicht gelesen werden.");
        degraded = true;
      }

      const temperatureCelsius = temperatureValue === null ? null : finiteNumber(temperatureValue);

      const memoryInput = memoryValue?.value ?? null;
      const memory = normalizeMemory(memoryInput);
      if (memoryInput === null) {
        warnings.push("Arbeitsspeicher konnte nicht gelesen werden.");
        degraded = true;
      } else if (Object.values(memory).some((value) => value === null)) {
        warnings.push("Arbeitsspeicher konnte nicht vollständig gelesen werden.");
        degraded = true;
      }

      const storageEntries = storageValue ?? [];
      if (storageValue === null) {
        warnings.push("Speicher konnte nicht gelesen werden.");
        degraded = true;
      } else {
        const missing = missingMounts(config.storage.mounts, storageEntries);
        if (missing.length > 0) {
          warnings.push(`Speicher für ${missing.join(", ")} nicht gefunden.`);
          degraded = true;
        } else if (storageEntries.length === 0) {
          warnings.push("Keine Speicherdaten für konfigurierte Einhängepunkte gefunden.");
          degraded = true;
        }
      }

      const services = servicesValue ?? [];
      if (servicesValue === null) warnings.push("Dienststatus konnte nicht gelesen werden.");

      const snapshot: ServerDataSnapshot = serverDataSnapshotSchema.parse({
        schemaVersion: 1,
        status: degraded ? "degraded" : "online",
        server: {
          id: config.serverId,
          name: config.displayName,
          hostname: host.hostname.trim() || osHostname(),
          platform: host.platform,
          distro: host.distro,
          release: host.release,
          kernel: host.kernel,
          architecture: host.architecture.trim() || osArchitecture(),
          uptimeSeconds: Math.max(0, Math.floor(finiteNumber(host.uptimeSeconds) ?? osUptime())),
        },
        cpu: {
          brand: identity.brand.trim() || "Unbekannt",
          physicalCores: nonNegativeInteger(identity.physicalCores) ?? 0,
          logicalCores: nonNegativeInteger(identity.logicalCores) ?? 0,
          usagePercent,
          loadAverage: loadAverage(),
          temperatureCelsius,
          sampledAt: usageValue?.sampledAt ?? sampledAt,
        },
        memory: { ...memory, sampledAt: memoryValue?.sampledAt ?? sampledAt },
        storage: storageEntries,
        services,
        generatedAt: now().toISOString(),
        refreshSeconds: config.refresh.metricsSeconds,
        staleAfterSeconds: config.refresh.staleAfterSeconds,
        warnings: [...new Set(warnings)].slice(0, 20),
      });

      return snapshot;
    },
  };
}
