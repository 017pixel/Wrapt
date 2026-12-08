import { readFile } from "node:fs/promises";
import type { ServerNetworkMetrics } from "@wrapt/contracts";
import systeminformation, { type Systeminformation } from "systeminformation";

interface NetworkCounters {
  at: number;
  interfaces: Map<string, { received: number; transmitted: number }>;
}

interface NetworkCounterSample {
  name: string;
  received: number;
  transmitted: number;
  receivedRate: number | null;
  transmittedRate: number | null;
}

let previousNetworkCounters: NetworkCounters | null = null;

function nonNegativeNumber(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

function isRelevantNetworkName(name: string): boolean {
  const normalized = name.trim().toLowerCase();
  return normalized.length > 0 && normalized !== "lo" && !normalized.startsWith("lo:")
    && !normalized.startsWith("docker") && !normalized.startsWith("br-")
    && !normalized.startsWith("veth") && !normalized.startsWith("virbr")
    && !normalized.startsWith("tailscale");
}

function relevantNetworkInterfaces(stats: readonly Systeminformation.NetworkStatsData[]): Systeminformation.NetworkStatsData[] {
  return stats.filter((entry) => typeof entry.iface === "string" && isRelevantNetworkName(entry.iface));
}

function counterRate(current: number, previous: number | undefined, elapsedSeconds: number): number | null {
  if (previous === undefined || elapsedSeconds <= 0 || current < previous) return null;
  return (current - previous) / elapsedSeconds;
}

function networkMetricsFromCounters(samples: readonly NetworkCounterSample[]): ServerNetworkMetrics {
  const at = Date.now();
  const elapsedSeconds = previousNetworkCounters ? (at - previousNetworkCounters.at) / 1_000 : 0;
  const counters: NetworkCounters = { at, interfaces: new Map() };
  const interfaces = samples.map((sample) => {
    const previous = previousNetworkCounters?.interfaces.get(sample.name);
    counters.interfaces.set(sample.name, { received: sample.received, transmitted: sample.transmitted });
    return {
      name: sample.name,
      receivedBytesPerSecond: sample.receivedRate ?? counterRate(sample.received, previous?.received, elapsedSeconds),
      transmittedBytesPerSecond: sample.transmittedRate ?? counterRate(sample.transmitted, previous?.transmitted, elapsedSeconds),
    };
  });
  previousNetworkCounters = counters;
  return {
    receivedBytesPerSecond: interfaces.reduce<number | null>(
      (total, entry) => entry.receivedBytesPerSecond === null ? total : (total ?? 0) + entry.receivedBytesPerSecond,
      null,
    ),
    transmittedBytesPerSecond: interfaces.reduce<number | null>(
      (total, entry) => entry.transmittedBytesPerSecond === null ? total : (total ?? 0) + entry.transmittedBytesPerSecond,
      null,
    ),
    interfaces,
  };
}

/** Linux-Kernelzähler als robuster Fallback, besonders innerhalb von systemd. */
async function readLinuxNetworkCounters(): Promise<NetworkCounterSample[]> {
  const content = await readFile("/proc/net/dev", "utf8");
  return content.trim().split("\n").slice(2).flatMap((line): NetworkCounterSample[] => {
    const separator = line.indexOf(":");
    if (separator < 0) return [];
    const name = line.slice(0, separator).trim();
    if (!isRelevantNetworkName(name)) return [];
    const fields = line.slice(separator + 1).trim().split(/\s+/);
    const received = Number(fields[0]);
    const transmitted = Number(fields[8]);
    if (!Number.isFinite(received) || !Number.isFinite(transmitted) || received < 0 || transmitted < 0) return [];
    return [{ name, received, transmitted, receivedRate: null, transmittedRate: null }];
  });
}

export async function loadNetworkMetrics(): Promise<ServerNetworkMetrics> {
  try {
    const stats = relevantNetworkInterfaces(await systeminformation.networkStats());
    if (stats.length) {
      const samples = stats.flatMap((entry): NetworkCounterSample[] => {
        const received = nonNegativeNumber(entry.rx_bytes);
        const transmitted = nonNegativeNumber(entry.tx_bytes);
        if (received === null || transmitted === null) return [];
        return [{
          name: entry.iface.trim(),
          received,
          transmitted,
          receivedRate: nonNegativeNumber(entry.rx_sec),
          transmittedRate: nonNegativeNumber(entry.tx_sec),
        }];
      });
      if (samples.length) return networkMetricsFromCounters(samples);
    }
  } catch {
    // Der Kernel-Fallback unten übernimmt auch Sandbox- und Berechtigungsfehler.
  }
  if (process.platform === "linux") {
    try {
      const samples = await readLinuxNetworkCounters();
      if (samples.length) return networkMetricsFromCounters(samples);
    } catch {
      // Ohne lesbare Zähler bleiben die Werte neutral nicht verfügbar.
    }
  }
  return { receivedBytesPerSecond: null, transmittedBytesPerSecond: null, interfaces: [] };
}
