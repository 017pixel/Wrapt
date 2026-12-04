// Ergänzt die Screenshot-Fixture um einen plausiblen Messverlauf. Die Fixture
// läuft im Testmodus und sammelt keinen Verlauf; ohne diese Daten bliebe das
// Dashboard in öffentlichen Aufnahmen leer.
export function synthesizeMetricsHistory(payload) {
  if (!payload || typeof payload !== "object") return payload;
  if (!Array.isArray(payload.history) || payload.history.length >= 20) return payload;

  const now = Date.now();
  const cpuBase = Number.isFinite(payload.cpuPercent) ? payload.cpuPercent : 18;
  const memoryBase = payload.memory?.totalBytes > 0
    ? (payload.memory.usedBytes / payload.memory.totalBytes) * 100
    : 52;
  const diskBase = Array.isArray(payload.disks) && payload.disks.length > 0
    ? Math.max(...payload.disks.map((disk) => Number(disk.usedPercent) || 0))
    : 41;

  const history = Array.from({ length: 25 }, (_, index) => {
    const wave = Math.sin(index / 2.6);
    return {
      timestamp: new Date(now - (24 - index) * 12_000).toISOString(),
      cpuPercent: Math.max(0, Math.min(100, cpuBase + wave * 5 + (index % 3))),
      memoryPercent: Math.max(0, Math.min(100, memoryBase + Math.sin(index / 4) * 1.5)),
      networkReceivedBytesPerSecond: 68_000 + wave * 22_000,
      networkTransmittedBytesPerSecond: 31_000 + Math.cos(index / 3) * 12_000,
      diskReadBytesPerSecond: 640_000 + wave * 240_000,
      diskWriteBytesPerSecond: 280_000 + Math.cos(index / 2) * 120_000,
      temperatureCelsius: 39 + Math.sin(index / 5),
      diskUsedPercent: diskBase,
      loadAverage: [0.6 + wave * 0.2, 0.7, 0.8],
    };
  });

  payload.history = history;
  payload.historyExtended = history;
  return payload;
}
