import { describe, expect, it, vi } from "vitest";
import type { UsageResponse } from "@wrapt/contracts";
import type { CodexbarClient } from "../adapters/codexbar/codexbar-client.js";
import type { CodexbarUsageService } from "../adapters/codexbar/codexbar-cache.js";
import type { UsageDatabase } from "./database.js";
import { UsageAnalyticsService } from "./usage-service.js";

const liveResponse: UsageResponse = {
  providers: [],
  fetchedAt: "2026-07-15T10:00:00Z",
  lastSuccessfulFetchAt: "2026-07-15T10:00:00Z",
  cached: false,
};

function createService() {
  const importCost = vi.fn();
  const getCost = vi.fn(async (provider: string) => [{ provider, source: "local", updatedAt: "2026-07-15T10:00:00Z", projects: [], daily: [] }]);
  const getUsage = vi.fn(async () => liveResponse);
  const database = { importCost, dashboard: () => ({ daily: [], totals: { totalTokens: 0, totalCost: 0, todayTokens: 0 } }) } as unknown as UsageDatabase;
  const service = new UsageAnalyticsService({
    database,
    client: { getCost } as unknown as CodexbarClient,
    live: { getUsage } as unknown as CodexbarUsageService,
    intervalMilliseconds: 60_000,
  });
  return { service, importCost, getCost, getUsage };
}

describe("UsageAnalyticsService", () => {
  it("importiert Tageskosten aller drei Werkzeuge", async () => {
    const { service, importCost, getCost } = createService();
    await service.sync();
    expect(getCost.mock.calls.map(([provider]) => provider)).toEqual(["codex", "opencodego", "claude"]);
    expect(importCost).toHaveBeenCalledTimes(3);
  });

  it("importiert die übrigen Werkzeuge weiter, wenn einer fehlschlägt", async () => {
    const { service, importCost, getCost } = createService();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    getCost.mockImplementation(async (provider: string) => {
      if (provider === "opencodego") throw new Error("CLI fehlt");
      return [{ provider, source: "local", updatedAt: "2026-07-15T10:00:00Z", projects: [], daily: [] }];
    });

    await service.sync();

    expect(importCost).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("opencode-cost"));
    warn.mockRestore();
  });

  it("liefert Live-Limits und den Tagesverlauf gemeinsam aus", async () => {
    const { service, getUsage } = createService();
    await expect(service.dashboard()).resolves.toEqual({
      live: liveResponse,
      daily: [],
      totals: { totalTokens: 0, totalCost: 0, todayTokens: 0 },
    });
    expect(getUsage).toHaveBeenCalledTimes(1);
  });
});
