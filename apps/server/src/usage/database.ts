import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { UsageDailyPoint } from "@wrapt/contracts";
import type { CodexbarCostPayload } from "../adapters/codexbar/codexbar-schemas.js";

/**
 * Nutzungsdatenbank für den Tagesverlauf der Dashboard-Kachel. Accounts,
 * Limitfenster, Prognosen und Projektaufschlüsselungen werden hier nicht mehr
 * gespeichert; die Live-Limits kommen direkt aus CodexBar.
 */
export class UsageDatabase {
  private readonly db: DatabaseSync;

  constructor(path: string) {
    mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    // synchronous=NORMAL wie überall: Mit WAL absturzsicher, ohne fsync pro Commit (P-010).
    this.db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000");
    this.migrate();
  }

  close() { this.db.close(); }

  private migrate() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS daily_usage (
        provider TEXT NOT NULL, date TEXT NOT NULL, input_tokens INTEGER NOT NULL,
        output_tokens INTEGER NOT NULL, cache_read_tokens INTEGER NOT NULL,
        cache_creation_tokens INTEGER NOT NULL, total_tokens INTEGER NOT NULL,
        total_cost REAL NOT NULL, updated_at TEXT NOT NULL,
        PRIMARY KEY(provider, date)
      );
      INSERT OR IGNORE INTO schema_migrations(version, applied_at) VALUES (1, datetime('now'));
    `);
    // Der Lookup-Index wurde von keiner Query referenziert; Forecasts nutzen
    // usage_snapshots_resets. Additive Migration, keine Datenänderung.
    this.db.exec("DROP INDEX IF EXISTS usage_snapshot_lookup; INSERT OR IGNORE INTO schema_migrations(version, applied_at) VALUES (3, datetime('now'))");
    // Die Nutzungsseite ist entfernt. Limitfenster, Modelle, Projekte und
    // Reset-Guthaben aus der Datenbank werden von keiner Oberfläche mehr gelesen.
    this.db.exec(`
      DROP TABLE IF EXISTS usage_snapshots;
      DROP TABLE IF EXISTS model_usage;
      DROP TABLE IF EXISTS project_usage;
      DROP TABLE IF EXISTS reset_credits;
      INSERT OR IGNORE INTO schema_migrations(version, applied_at) VALUES (4, datetime('now'));
    `);
    // Die Account-Verwaltung ist entfernt. Die eigentlichen Logins bleiben im
    // Dateisystem; nur die Wrapt-Registry und ihr Aktivierungsjournal entfallen.
    this.db.exec(`
      DROP TABLE IF EXISTS account_activation_journal;
      DROP TABLE IF EXISTS active_accounts;
      DROP TABLE IF EXISTS accounts;
      INSERT OR IGNORE INTO schema_migrations(version, applied_at) VALUES (5, datetime('now'));
    `);
  }

  /** Importiert die Tageskosten. Bewusst kumulativ statt löschen und neu importieren. */
  importCost(payloads: CodexbarCostPayload[]) {
    const daily = this.db.prepare(`INSERT INTO daily_usage VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(provider,date) DO UPDATE SET input_tokens=excluded.input_tokens,
      output_tokens=excluded.output_tokens, cache_read_tokens=excluded.cache_read_tokens,
      cache_creation_tokens=excluded.cache_creation_tokens, total_tokens=excluded.total_tokens,
      total_cost=excluded.total_cost, updated_at=excluded.updated_at`);
    this.db.exec("BEGIN IMMEDIATE");
    try {
      for (const payload of payloads) {
        for (const point of payload.daily) {
          daily.run(payload.provider, point.date, point.inputTokens, point.outputTokens, point.cacheReadTokens, point.cacheCreationTokens, point.totalTokens, point.totalCost, payload.updatedAt);
        }
      }
      this.db.exec("COMMIT");
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  /** Tagesverlauf und Summen der letzten 30 Tage für die Dashboard-Kachel. */
  dashboard() {
    const daily = this.db.prepare(`SELECT date, SUM(input_tokens) inputTokens, SUM(output_tokens) outputTokens,
      SUM(cache_read_tokens) cacheReadTokens, SUM(cache_creation_tokens) cacheCreationTokens,
      SUM(total_tokens) totalTokens, SUM(total_cost) totalCost FROM daily_usage
      WHERE date >= date('now', '-29 days') GROUP BY date ORDER BY date`).all() as UsageDailyPoint[];
    const totals = daily.reduce((sum, point) => ({ tokens: sum.tokens + point.totalTokens, cost: sum.cost + point.totalCost }), { tokens: 0, cost: 0 });
    const todayTokens = daily.find((point) => point.date === new Date().toISOString().slice(0, 10))?.totalTokens ?? 0;
    return {
      daily,
      totals: { totalTokens: totals.tokens, totalCost: totals.cost, todayTokens },
    };
  }
}
