import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";
import { UsageDatabase } from "./database.js";

const databases: UsageDatabase[] = [];
afterEach(() => { for (const database of databases.splice(0)) database.close(); });

function costPayload(provider: string, date: string, totalTokens: number, totalCost: number) {
  return {
    provider,
    source: "local",
    updatedAt: `${date}T10:00:00Z`,
    projects: [],
    daily: [{ date, inputTokens: totalTokens, outputTokens: 0, cacheReadTokens: 0, cacheCreationTokens: 0, totalTokens, totalCost, modelBreakdowns: [] }],
  };
}

describe("Nutzungsverlauf", () => {
  it("importiert Tageskosten idempotent und summiert Provider je Tag", () => {
    const database = new UsageDatabase(":memory:"); databases.push(database);
    const today = new Date().toISOString().slice(0, 10);
    const payload = [costPayload("codex", today, 100, 0.25)];
    database.importCost(payload); database.importCost(payload);
    database.importCost([costPayload("claude", today, 200, 1)]);
    const dashboard = database.dashboard();
    expect(dashboard.daily).toHaveLength(1);
    expect(dashboard.daily[0]).toMatchObject({ totalTokens: 300, totalCost: 1.25 });
    expect(dashboard.totals).toMatchObject({ totalTokens: 300, totalCost: 1.25, todayTokens: 300 });
  });

  it("zeigt nur die letzten 30 Tage", () => {
    const database = new UsageDatabase(":memory:"); databases.push(database);
    const today = new Date();
    const date = (daysAgo: number) => new Date(today.getTime() - daysAgo * 86_400_000).toISOString().slice(0, 10);
    database.importCost([
      costPayload("codex", date(0), 300, 3),
      costPayload("codex", date(10), 200, 2),
      costPayload("codex", date(45), 900, 9),
    ]);
    const dashboard = database.dashboard();
    expect(dashboard.daily.map((point) => point.totalTokens)).toEqual([200, 300]);
    expect(dashboard.totals).toMatchObject({ totalTokens: 500, totalCost: 5, todayTokens: 300 });
  });

  it("entfernt die frühere Account-Registry ohne die Tageskosten anzutasten", () => {
    const path = join(mkdtempSync(join(tmpdir(), "wrapt-usage-")), "usage.sqlite");
    const legacy = new DatabaseSync(path);
    legacy.exec(`
      CREATE TABLE accounts (id TEXT PRIMARY KEY);
      CREATE TABLE active_accounts (provider TEXT PRIMARY KEY, account_id TEXT NOT NULL);
      CREATE TABLE account_activation_journal (provider TEXT PRIMARY KEY);
    `);
    legacy.close();

    const database = new UsageDatabase(path); databases.push(database);
    const today = new Date().toISOString().slice(0, 10);
    database.importCost([costPayload("codex", today, 100, 0.25)]);
    expect(database.dashboard().totals.totalTokens).toBe(100);

    const check = new DatabaseSync(path);
    const tables = check.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as Array<{ name: string }>;
    check.close();
    expect(tables.map((table) => table.name)).not.toEqual(expect.arrayContaining(["accounts", "active_accounts", "account_activation_journal"]));
  });
});
