import type { ServerMetrics } from "@wrapt/contracts";
import { formatBytes } from "../lib/format";
import { decimal, percentOf } from "./dashboardMetrics";

export type BottleneckKind = "memory" | "io" | "cpu" | "disk" | "load";

export interface Bottleneck {
  kind: BottleneckKind;
  tone: "warn" | "bad";
  label: string;
  detail: string;
}

export interface MetricsAssessment {
  tone: "ok" | "warn" | "bad";
  bottleneck: Bottleneck | null;
}

const CPU_SATURATED = 90;
const CPU_HIGH = 75;
const MEMORY_CRITICAL = 92;
const MEMORY_HIGH = 80;
const DISK_CRITICAL = 92;
const DISK_HIGH = 82;
const IO_STALL_PRESSURE = 25;
const IO_STALL_WAIT = 15;
const BLOCKED_STALL = 4;
const SWAP_CRITICAL = 50;
const SWAP_ELEVATED = 25;
const MEMORY_PRESSURE_FULL = 20;
const MEMORY_PRESSURE_SOME = 10;

function loadText(load1: number, cores: number, perCore: number | null): string {
  if (cores <= 0 || perCore === null) return `Load ${decimal.format(load1)}`;
  return `Load ${decimal.format(load1)} / ${cores} = ${decimal.format(perCore)}`;
}

function busiestDisk(metrics: ServerMetrics): ServerMetrics["disks"][number] | null {
  return metrics.disks
    .filter((disk) => disk.totalBytes >= 1024 ** 3)
    .reduce<ServerMetrics["disks"][number] | null>(
      (fullest, disk) => !fullest || disk.usedPercent > fullest.usedPercent ? disk : fullest,
      null,
    );
}

/**
 * Bestimmt zuerst den Engpass und daraus die Meldung. Wichtig: `cpuPercent`
 * enthält keine iowait-Zeit. Warten Prozesse (D-State) oder meldet PSI Druck,
 * entsteht daraus ein I/O- oder Speicherhinweis statt eines CPU-Alarms.
 */
export function assessMetrics(metrics: ServerMetrics): MetricsAssessment {
  const cores = metrics.cpu?.cores ?? 0;
  const load1 = metrics.loadAverage[0] ?? 0;
  const loadPerCore = cores > 0 ? load1 / cores : null;
  const memoryPercent = percentOf(metrics.memory.usedBytes, metrics.memory.totalBytes);
  const swap = metrics.swap;
  const swapPercent = swap && swap.totalBytes > 0 ? percentOf(swap.usedBytes, swap.totalBytes) : 0;
  const iowait = metrics.cpuBreakdown?.iowaitPercent ?? null;
  const pressureIo = metrics.pressure?.io?.some.avg10 ?? null;
  const pressureMemoryFull = metrics.pressure?.memory?.full?.avg10 ?? null;
  const pressureMemorySome = metrics.pressure?.memory?.some.avg10 ?? null;
  const blocked = metrics.blocked?.count ?? 0;

  const cpuSaturated = metrics.cpuPercent >= CPU_SATURATED;
  const ioStalled = (pressureIo !== null && pressureIo >= IO_STALL_PRESSURE)
    || (iowait !== null && iowait >= IO_STALL_WAIT)
    || blocked >= BLOCKED_STALL;
  const memoryCritical = memoryPercent >= MEMORY_CRITICAL
    || (pressureMemoryFull !== null && pressureMemoryFull >= MEMORY_PRESSURE_FULL)
    || swapPercent >= SWAP_CRITICAL;
  // Ausgelagertes Altlast-Memory ist für sich kein Alarm. Swap zählt erst mit
  // RAM-Füllstand, Speicherdruck oder wartenden Prozessen als Engpass.
  const swapElevated = swapPercent >= SWAP_ELEVATED
    && (memoryPercent >= 60 || blocked > 0 || (pressureMemorySome ?? 0) >= MEMORY_PRESSURE_SOME);
  const memoryElevated = memoryPercent >= MEMORY_HIGH
    || (pressureMemorySome !== null && pressureMemorySome >= MEMORY_PRESSURE_SOME)
    || swapElevated;

  // Speicher und I/O stehen vor der CPU: Ein wartender Prozess verbraucht
  // keine Rechenzeit und darf nicht als CPU-Sättigung erscheinen.
  if (ioStalled || memoryCritical) {
    const label = ioStalled
      ? (blocked >= BLOCKED_STALL || memoryElevated || (swap?.usedBytes ?? 0) > 0 ? "I/O-/Speicherstau" : "I/O-Stau")
      : "Speicherdruck";
    const parts: string[] = [];
    if (blocked > 0) parts.push(`${blocked} ${blocked === 1 ? "Prozess wartet" : "Prozesse warten"}`);
    if (pressureIo !== null && pressureIo >= IO_STALL_PRESSURE) parts.push(`I/O-Druck ${decimal.format(pressureIo)} %`);
    else if (iowait !== null && iowait >= 3) parts.push(`I/O-Warte ${decimal.format(iowait)} %`);
    if (swap && swap.usedBytes > 0) parts.push(`${formatBytes(swap.usedBytes)} Swap`);
    if (pressureMemoryFull !== null && pressureMemoryFull >= 5) {
      parts.push(`Speicherdruck ${decimal.format(pressureMemoryFull)} %`);
    } else if (memoryCritical) {
      parts.push(`${memoryPercent.toFixed(0)} % RAM belegt`);
    }
    const load = loadText(load1, cores, loadPerCore);
    if (load) parts.push(load);
    return {
      tone: "bad",
      bottleneck: { kind: ioStalled ? "io" : "memory", tone: "bad", label, detail: parts.slice(0, 4).join(" · ") },
    };
  }

  if (cpuSaturated) {
    const parts = [`CPU ${decimal.format(metrics.cpuPercent)} %`];
    if (iowait !== null && iowait >= 5) parts.push(`Warten ${decimal.format(iowait)} %`);
    const load = loadText(load1, cores, loadPerCore);
    if (load) parts.push(load);
    return {
      tone: "bad",
      bottleneck: { kind: "cpu", tone: "bad", label: "CPU-Sättigung", detail: parts.join(" · ") },
    };
  }

  const disk = busiestDisk(metrics);
  // Ein kritisches Laufwerk darf nicht hinter einer bloßen CPU-Warnung verschwinden.
  if (disk && disk.usedPercent >= DISK_CRITICAL) {
    return {
      tone: "bad",
      bottleneck: {
        kind: "disk",
        tone: "bad",
        label: "Datenträger nahezu voll",
        detail: `${disk.mount} · ${disk.usedPercent.toFixed(0)} % belegt · ${formatBytes(disk.availableBytes)} frei`,
      },
    };
  }

  if (memoryElevated) {
    const parts = [`${memoryPercent.toFixed(0)} % RAM belegt`];
    if (swap && swap.usedBytes > 0) parts.push(`${formatBytes(swap.usedBytes)} Swap`);
    return {
      tone: "warn",
      bottleneck: { kind: "memory", tone: "warn", label: "Speicher wird knapp", detail: parts.join(" · ") },
    };
  }

  if (metrics.cpuPercent >= CPU_HIGH) {
    return {
      tone: "warn",
      bottleneck: {
        kind: "cpu",
        tone: "warn",
        label: "Hohe CPU-Last",
        detail: `CPU ${decimal.format(metrics.cpuPercent)} % · ${loadText(load1, cores, loadPerCore)}`,
      },
    };
  }

  if (disk && disk.usedPercent >= DISK_HIGH) {
    return {
      tone: "warn",
      bottleneck: {
        kind: "disk",
        tone: "warn",
        label: "Datenträger füllt sich",
        detail: `${disk.mount} · ${disk.usedPercent.toFixed(0)} % belegt · ${formatBytes(disk.availableBytes)} frei`,
      },
    };
  }

  if (loadPerCore !== null && loadPerCore >= 2) {
    return {
      tone: "warn",
      bottleneck: {
        kind: "load",
        tone: "warn",
        label: "Hohe Systemlast",
        detail: `${loadText(load1, cores, loadPerCore)}${blocked > 0 ? ` · ${blocked} ${blocked === 1 ? "Prozess wartet" : "Prozesse warten"}` : ""}`,
      },
    };
  }

  return { tone: "ok", bottleneck: null };
}

/** Nur die CPU-Wartezeit für die Vitals-Karte, unabhängig vom restlichen Zustand. */
export function cpuWaitPercent(metrics: ServerMetrics | undefined): number | null {
  const value = metrics?.cpuBreakdown?.iowaitPercent;
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
