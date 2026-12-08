import { readFile, statfs } from "node:fs/promises";
import type {
  ServerCpuBreakdown,
  ServerPressureMetrics,
  ServerPressureSample,
  ServerTmpfsMetrics,
} from "@wrapt/contracts";

/**
 * Linux-Kernelzähler für CPU, Druck (PSI), Warteschlange und tmpfs.
 *
 * Alles hier ist optional und defensiv: Fehlt eine Datei (alter Kernel,
 * Container, anderes Betriebssystem), bleibt der Wert null und die Anzeige
 * fällt auf die bisherigen Messquellen zurück.
 */

export interface CpuTicks {
  user: number;
  nice: number;
  system: number;
  idle: number;
  iowait: number;
  irq: number;
  softirq: number;
  steal: number;
}

export interface CpuUsage {
  /** Reine Rechenzeit ohne iowait, steal und idle. */
  cpuPercent: number;
  breakdown: ServerCpuBreakdown;
}

export interface PressureBranch {
  some: ServerPressureSample;
  full: ServerPressureSample | null;
}

export interface LoadDetail {
  running: number;
  threads: number;
}

function clampPercent(value: number): number {
  return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;
}

function nonNegative(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

function parseIntegerList(content: string): number[] | null {
  const values = content.trim().split(/\s+/).map(Number);
  return values.every((value) => Number.isFinite(value) && value >= 0) ? values : null;
}

/** Erste Zeile aus /proc/stat: cpu user nice system idle iowait irq softirq steal. */
export function parseProcStat(content: string): CpuTicks | null {
  const line = content.split("\n").find((entry) => entry.startsWith("cpu "));
  if (!line) return null;
  const values = parseIntegerList(line.slice(4));
  if (!values || values.length < 8) return null;
  return {
    user: values[0]!,
    nice: values[1]!,
    system: values[2]!,
    idle: values[3]!,
    iowait: values[4]!,
    irq: values[5]!,
    softirq: values[6]!,
    steal: values[7]!,
  };
}

/**
 * Rechnet die Differenz zweier /proc/stat-Snapshots. Beim ersten Aufruf gibt
 * es noch keinen Vorgänger; dann zählt der Stand seit dem Boot als Basis.
 */
export function deriveCpuUsage(previous: CpuTicks | null, current: CpuTicks): CpuUsage | null {
  const delta = (key: keyof CpuTicks): number => {
    const value = current[key] - (previous?.[key] ?? 0);
    return nonNegative(value);
  };
  const user = delta("user") + delta("nice");
  const system = delta("system") + delta("irq") + delta("softirq");
  const idle = delta("idle");
  const iowait = delta("iowait");
  const steal = delta("steal");
  const total = user + system + idle + iowait + steal;
  if (total <= 0) return null;
  const percent = (value: number) => clampPercent((value / total) * 100);
  const breakdown: ServerCpuBreakdown = {
    userPercent: percent(user),
    systemPercent: percent(system),
    iowaitPercent: percent(iowait),
    stealPercent: percent(steal),
    idlePercent: percent(idle),
  };
  return {
    cpuPercent: percent(user + system),
    breakdown,
  };
}

let previousCpuTicks: CpuTicks | null = null;

/** Liest die CPU-Aufteilung aus /proc/stat und merkt sich den letzten Stand. */
export async function readLinuxCpuUsage(): Promise<CpuUsage | null> {
  try {
    const current = parseProcStat(await readFile("/proc/stat", "utf8"));
    if (!current) return null;
    const usage = deriveCpuUsage(previousCpuTicks, current);
    previousCpuTicks = current;
    return usage;
  } catch {
    return null;
  }
}

function parsePressureSample(pairs: readonly string[]): ServerPressureSample | null {
  const values = new Map<string, number>();
  for (const pair of pairs) {
    const [key, raw] = pair.split("=");
    if (!key || raw === undefined) continue;
    const value = Number(raw);
    if (Number.isFinite(value)) values.set(key, value);
  }
  const avg10 = values.get("avg10");
  const avg60 = values.get("avg60");
  const avg300 = values.get("avg300");
  if (avg10 === undefined || avg60 === undefined || avg300 === undefined) return null;
  return {
    avg10: clampPercent(avg10),
    avg60: clampPercent(avg60),
    avg300: clampPercent(avg300),
  };
}

/** /proc/pressure/<cpu|io|memory>: je eine some- und optional full-Zeile. */
export function parsePressure(content: string): PressureBranch | null {
  let some: ServerPressureSample | null = null;
  let full: ServerPressureSample | null = null;
  for (const line of content.split("\n")) {
    const [kind, ...pairs] = line.trim().split(/\s+/);
    if (kind !== "some" && kind !== "full") continue;
    const sample = parsePressureSample(pairs);
    if (!sample) continue;
    if (kind === "some") some = sample;
    else full = sample;
  }
  return some ? { some, full } : null;
}

async function readPressureBranch(name: "cpu" | "io" | "memory"): Promise<PressureBranch | null> {
  try {
    return parsePressure(await readFile(`/proc/pressure/${name}`, "utf8"));
  } catch {
    return null;
  }
}

export async function readPressureMetrics(): Promise<ServerPressureMetrics | null> {
  const [cpu, io, memory] = await Promise.all([
    readPressureBranch("cpu"),
    readPressureBranch("io"),
    readPressureBranch("memory"),
  ]);
  if (!cpu && !io && !memory) return null;
  return { cpu, io, memory };
}

/** /proc/loadavg: "0.93 2.03 3.61 3/1112 3865944". */
export function parseLoadDetail(content: string): LoadDetail | null {
  const fields = content.trim().split(/\s+/);
  const queue = fields[3]?.split("/");
  if (!queue || queue.length !== 2) return null;
  const running = Number(queue[0]);
  const threads = Number(queue[1]);
  if (!Number.isFinite(running) || !Number.isFinite(threads)) return null;
  return {
    running: Math.max(0, Math.trunc(running)),
    threads: Math.max(0, Math.trunc(threads)),
  };
}

export async function readLoadDetail(): Promise<LoadDetail | null> {
  try {
    return parseLoadDetail(await readFile("/proc/loadavg", "utf8"));
  } catch {
    return null;
  }
}

/** tmpfs-Mounts aus /proc/mounts; Bind-Mounts werden nur einmal gezählt. */
export function parseTmpfsMounts(content: string): string[] {
  const mounts = new Set<string>();
  for (const line of content.split("\n")) {
    const fields = line.trim().split(/\s+/);
    if (fields.length < 3) continue;
    const mount = fields[1];
    const type = fields[2];
    if (type !== "tmpfs" || !mount?.startsWith("/")) continue;
    mounts.add(mount);
  }
  return [...mounts];
}

export async function readTmpfsMetrics(): Promise<ServerTmpfsMetrics | null> {
  try {
    const mounts = parseTmpfsMounts(await readFile("/proc/mounts", "utf8"));
    if (!mounts.length) return null;
    const sizes = await Promise.all(mounts.slice(0, 16).map(async (mount) => {
      try {
        const stats = await statfs(mount);
        const blockSize = nonNegative(stats.bsize);
        return {
          usedBytes: nonNegative((stats.blocks - stats.bfree) * blockSize),
          totalBytes: nonNegative(stats.blocks * blockSize),
        };
      } catch {
        return null;
      }
    }));
    const valid = sizes.filter((entry): entry is { usedBytes: number; totalBytes: number } =>
      entry !== null && entry.totalBytes > 0);
    if (!valid.length) return null;
    return valid.reduce(
      (total, entry) => ({
        usedBytes: total.usedBytes + entry.usedBytes,
        totalBytes: total.totalBytes + entry.totalBytes,
      }),
      { usedBytes: 0, totalBytes: 0 },
    );
  } catch {
    return null;
  }
}
