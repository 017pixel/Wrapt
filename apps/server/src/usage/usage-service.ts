import type { UsageDashboardResponse, UsageResponse } from "@wrapt/contracts";
import type { CodexbarClient } from "../adapters/codexbar/codexbar-client.js";
import type { CodexbarUsageService } from "../adapters/codexbar/codexbar-cache.js";
import type { UsageDatabase } from "./database.js";
import { readOpenCodeUsage } from "../adapters/opencode/opencode-usage.js";

/**
 * Hält den Tagesverlauf der Dashboard-Kachel aktuell. Live-Limits kommen aus
 * dem separaten Codexbar-Cache; hier werden nur Kosten und Tokens importiert.
 */
export class UsageAnalyticsService {
  private timer?: NodeJS.Timeout;
  private syncing: Promise<void> | undefined;
  constructor(private readonly options: { database: UsageDatabase; client: CodexbarClient; live: CodexbarUsageService; intervalMilliseconds: number; opencodeUsagePath?: string }) {}

  start() { void this.sync(); this.timer = setInterval(() => void this.sync(), this.options.intervalMilliseconds); this.timer.unref(); }
  async stop() { if (this.timer) clearInterval(this.timer); await this.syncing; }

  async sync() {
    if (this.syncing) return this.syncing;
    this.syncing = this.runSync().finally(() => { this.syncing = undefined; });
    return this.syncing;
  }

  private noteSyncError(key: string, error: unknown): void {
    const message = (error instanceof Error ? error.message : "Unbekannter Sync-Fehler").slice(0, 500);
    console.warn(`Wrapt: Nutzungs-Sync ${key} fehlgeschlagen: ${message}`);
  }

  private async runSync() {
    const branches = await Promise.allSettled([
      this.options.client.getCost("codex"),
      this.options.client.getCost("opencodego"),
      this.options.client.getCost("claude"),
    ]);
    const branchKeys = ["codex-cost", "opencode-cost", "claude-cost"] as const;
    branches.forEach((result, index) => {
      const key = branchKeys[index];
      if (!key) return;
      if (result.status === "rejected") this.noteSyncError(key, result.reason);
      else this.options.database.importCost(result.value);
    });
    // OpenCode Go liefert in CodexBar keine Kostenstatistik. Die lokale
    // OpenCode-Datenbank führt Sessiondaten mit Modell, Tokens und Kosten;
    // daraus wird der Tagesverlauf gespeist. „missing" ist normal, „unreadable"
    // (gesperrt, korrupt) wird als sichtbarer Sync-Fehler protokolliert.
    if (this.options.opencodeUsagePath) {
      const openCodeLocal = readOpenCodeUsage(this.options.opencodeUsagePath);
      if (openCodeLocal.ok) this.options.database.importCost([openCodeLocal.payload]);
      else if (openCodeLocal.reason === "unreadable") this.noteSyncError("opencode-local", new Error(openCodeLocal.message));
    }
  }

  async dashboard(): Promise<UsageDashboardResponse> {
    const live: UsageResponse = await this.options.live.getUsage();
    return { live, ...this.options.database.dashboard() };
  }
}
