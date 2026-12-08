import { describe, expect, it } from "vitest";
import {
  deriveCpuUsage,
  parseLoadDetail,
  parsePressure,
  parseProcStat,
  parseTmpfsMounts,
} from "./systemProcMetrics.js";

describe("Linux-Kernelmetriken", () => {
  it("liest die CPU-Zähler aus /proc/stat", () => {
    const ticks = parseProcStat("cpu  100 10 50 800 40 5 5 3 0 0\ncpu0 1 2 3 4 5 6 7 8 0 0\n");
    expect(ticks).toEqual({
      user: 100,
      nice: 10,
      system: 50,
      idle: 800,
      iowait: 40,
      irq: 5,
      softirq: 5,
      steal: 3,
    });
    expect(parseProcStat("cpu  1 2")).toBeNull();
  });

  it("trennt Rechenlast von iowait und steal", () => {
    const previous = {
      user: 100, nice: 0, system: 50, idle: 800, iowait: 0, irq: 0, softirq: 0, steal: 0,
    };
    const current = {
      user: 200, nice: 0, system: 100, idle: 1_250, iowait: 300, irq: 0, softirq: 0, steal: 100,
    };
    const usage = deriveCpuUsage(previous, current);
    expect(usage?.cpuPercent).toBeCloseTo(15);
    expect(usage?.breakdown).toEqual({
      userPercent: 10,
      systemPercent: 5,
      iowaitPercent: 30,
      stealPercent: 10,
      idlePercent: 45,
    });
  });

  it("nutzt beim ersten Messpunkt den Stand seit dem Boot", () => {
    const usage = deriveCpuUsage(null, {
      user: 100, nice: 0, system: 50, idle: 850, iowait: 0, irq: 0, softirq: 0, steal: 0,
    });
    expect(usage?.cpuPercent).toBe(15);
    expect(usage?.breakdown.idlePercent).toBe(85);
  });

  it("liest PSI some und full defensiv", () => {
    const pressure = parsePressure(
      "some avg10=95.78 avg60=40.00 avg300=20.00 total=1\nfull avg10=60.00 avg60=30.00 avg300=10.00 total=2\n",
    );
    expect(pressure?.some).toEqual({ avg10: 95.78, avg60: 40, avg300: 20 });
    expect(pressure?.full).toEqual({ avg10: 60, avg60: 30, avg300: 10 });
    expect(parsePressure("some avg10=1.00 avg60=2.00\n")).toBeNull();
  });

  it("liest lauffähige Threads und Gesamtzahl aus /proc/loadavg", () => {
    expect(parseLoadDetail("0.93 2.03 3.61 3/1112 3865944\n")).toEqual({ running: 3, threads: 1112 });
    expect(parseLoadDetail("kaputt")).toBeNull();
  });

  it("findet tmpfs-Mounts ohne Duplikate", () => {
    const mounts = "tmpfs /tmp tmpfs rw 0 0\ntmpfs /tmp tmpfs rw 0 1\next4 / ext4 rw 0 0\nproc /proc proc rw 0 0\n";
    expect(parseTmpfsMounts(mounts)).toEqual(["/tmp"]);
  });
});
