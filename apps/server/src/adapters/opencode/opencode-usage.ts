import { DatabaseSync } from "node:sqlite";
import type { CodexbarCostPayload } from "../codexbar/codexbar-schemas.js";

/**
 * Ergebnis des lokalen OpenCode-Imports (D-014): Statt `null` für alles
 * unterscheidet der Aufruf „keine Datenbank" (normal, wenn OpenCode ungenutzt
 * ist) von „nicht lesbar" (gesperrt, korrupt — sichtbarer Sync-Fehler).
 */
export type OpenCodeUsageResult =
  | { ok: true; payload: CodexbarCostPayload }
  | { ok: false; reason: "missing" | "unreadable"; message: string };

type SessionTable = "session" | "session_v2";

type ModelPrice = { input: number; output: number; cacheRead: number; cacheWrite: number };
type PriceCatalog = Map<string, Map<string, ModelPrice>>;

type SessionRow = {
  date: string;
  model: string;
  providerId: string | null;
  directory: string | null;
  inputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  cacheReadTokens: number;
  cacheCreationTokens: number;
  totalTokens: number;
  reportedCost: number;
};

function failure(reason: "missing" | "unreadable", error: unknown): OpenCodeUsageResult {
  const message = error instanceof Error ? error.message : "Unbekannter Lesefehler";
  return { ok: false, reason, message: message.slice(0, 500) };
}

/**
 * OpenCode hat die Session-Tabelle mit einem Schemawechsel in `session_v2`
 * umbenannt. Neuere Datenbanken enthalten nur noch `session_v2`, ältere nur
 * `session`. Wenn beide existieren, gilt die neue Tabelle.
 */
function resolveSessionTable(db: DatabaseSync): SessionTable {
  const rows = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('session', 'session_v2')").all() as Array<{ name: string }>;
  const names = new Set(rows.map((row) => row.name));
  if (names.has("session_v2")) return "session_v2";
  if (names.has("session")) return "session";
  throw new Error("OpenCode-Datenbank enthält keine Session-Tabelle (session/session_v2)");
}

function numeric(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** Liest einen Preis aus dem neuen `{ text: { input: … } }`- oder alten `{ input: … }`-Format. */
function priceFromCost(value: unknown): ModelPrice | null {
  if (!value || typeof value !== "object") return null;
  const cost = value as Record<string, unknown>;
  const text = (cost.text && typeof cost.text === "object" ? cost.text : cost) as Record<string, unknown>;
  const inputNode = (text.input && typeof text.input === "object" ? text.input : {}) as Record<string, unknown>;
  const outputNode = (text.output && typeof text.output === "object" ? text.output : {}) as Record<string, unknown>;
  const cacheNode = (inputNode.cache && typeof inputNode.cache === "object" ? inputNode.cache : {}) as Record<string, unknown>;
  const writeValue = cacheNode.write;
  const writePrice = typeof writeValue === "number"
    ? writeValue
    : writeValue && typeof writeValue === "object"
      ? Math.min(...Object.values(writeValue as Record<string, unknown>).map(numeric).filter((item): item is number => item !== null))
      : numeric(cost.cache_write) ?? 0;
  const input = numeric(inputNode.price) ?? numeric(cost.input);
  const output = numeric(outputNode.price) ?? numeric(cost.output);
  const cacheRead = numeric(cacheNode.read) ?? numeric(cost.cache_read) ?? 0;
  if (input === null || output === null) return null;
  return { input, output, cacheRead, cacheWrite: Number.isFinite(writePrice) ? writePrice : input };
}

/**
 * OpenCode legt den models.dev-Katalog selbst in seiner SQLite-Datenbank ab.
 * Damit sind die Preise für bezahlte Modelle lokal verfügbar, auch wenn
 * `session.cost` (bei OpenCode Go) vom Anbieter nicht befüllt wird.
 */
function readPriceCatalog(db: DatabaseSync): PriceCatalog {
  const catalog: PriceCatalog = new Map();
  try {
    const row = db.prepare("SELECT value FROM kv WHERE key = 'models-dev:v4:catalog'").get() as { value?: string } | undefined;
    if (!row?.value) return catalog;
    const outer = JSON.parse(row.value) as { body?: unknown };
    const body = typeof outer.body === "string" ? JSON.parse(outer.body) as Record<string, unknown> : outer.body;
    if (!body || typeof body !== "object") return catalog;
    for (const [providerId, provider] of Object.entries(body as Record<string, unknown>)) {
      if (!provider || typeof provider !== "object") continue;
      const models = (provider as Record<string, unknown>).models;
      if (!models || typeof models !== "object") continue;
      const prices = new Map<string, ModelPrice>();
      for (const [modelId, model] of Object.entries(models as Record<string, unknown>)) {
        if (!model || typeof model !== "object") continue;
        const price = priceFromCost((model as Record<string, unknown>).cost);
        if (price) prices.set(modelId, price);
      }
      if (prices.size > 0) catalog.set(providerId, prices);
    }
  } catch {
    // Ältere OpenCode-Datenbanken haben keinen kv-Katalog. Der Fallback unten
    // deckt die gebräuchlichen Modelle ab; der Rest bleibt bei 0.
  }
  return catalog;
}

/**
 * Kleiner Fallback für den ersten Sync nach einer Neuinstallation, bevor
 * OpenCode seinen Katalog geschrieben hat. Preise in USD je Million Tokens.
 */
const fallbackPrices: Record<string, Record<string, ModelPrice>> = {
  "opencode-go": {
    "deepseek-v4.1-flash": { input: 0.15, output: 0.6, cacheRead: 0.003, cacheWrite: 0.15 },
    "gpt-6-luna": { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
    "gpt-6.2-sol": { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
    "gpt-6.1-terra": { input: 1, output: 5, cacheRead: 0.05, cacheWrite: 1.25 },
  },
  opencode: {
    "deepseek-v4.1-flash": { input: 0.12, output: 0.48, cacheRead: 0.0024, cacheWrite: 0.12 },
    "gpt-6-luna": { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
    "gpt-6.2-sol": { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
    "gpt-6.1-terra": { input: 1, output: 5, cacheRead: 0.05, cacheWrite: 1.25 },
  },
};

function priceFor(catalog: PriceCatalog, providerId: string | null, model: string): ModelPrice | null {
  const direct = providerId ? catalog.get(providerId)?.get(model) : undefined;
  if (direct) return direct;
  // Manche Sessions tragen nur die Modell-ID ohne Provider. Dann gilt der
  // erste passende Katalogeintrag; OpenCode Go hat Vorrang vor dem Basiskatalog.
  for (const provider of ["opencode-go", "opencode"]) {
    const price = catalog.get(provider)?.get(model);
    if (price) return price;
  }
  for (const prices of catalog.values()) {
    const price = prices.get(model);
    if (price) return price;
  }
  return (providerId ? fallbackPrices[providerId]?.[model] : undefined)
    ?? fallbackPrices["opencode-go"]?.[model]
    ?? fallbackPrices.opencode?.[model]
    ?? null;
}

function computedCost(row: SessionRow, price: ModelPrice | null): number {
  if (!price) return 0;
  // Reasoning-Tokens werden wie Output abgerechnet. Cache-Schreibvorgänge
  // fallen bei OpenCode Go derzeit nicht an, der Wert bleibt trotzdem korrekt.
  const input = row.inputTokens / 1_000_000 * price.input;
  const output = (row.outputTokens + row.reasoningTokens) / 1_000_000 * price.output;
  const cacheRead = row.cacheReadTokens / 1_000_000 * price.cacheRead;
  const cacheWrite = row.cacheCreationTokens / 1_000_000 * price.cacheWrite;
  return input + output + cacheRead + cacheWrite;
}

function costFor(row: SessionRow, catalog: PriceCatalog): number {
  if (row.reportedCost > 0) return row.reportedCost;
  return Math.round(computedCost(row, priceFor(catalog, row.providerId, row.model)) * 1_000_000) / 1_000_000;
}

/**
 * Liest die lokale OpenCode-SQLite-Datenbank (komplette Session-Historie) und
 * überführt Modell- und Projektnutzung in das gemeinsame Kostenformat. Die
 * Datenbank gehört dem laufenden OpenCode-Prozess und wird deshalb read-only
 * geöffnet.
 */
export function readOpenCodeUsage(databasePath: string): OpenCodeUsageResult {
  try {
    const db = new DatabaseSync(databasePath, { readOnly: true, timeout: 3_000 });
    try {
      const sessionTable = resolveSessionTable(db);
      const catalog = readPriceCatalog(db);
      const sessions = db.prepare(`
      SELECT date(time_created / 1000, 'unixepoch') AS date,
             json_extract(model, '$.id') AS model,
             json_extract(model, '$.providerID') AS providerId,
             directory,
             SUM(tokens_input) AS inputTokens,
             SUM(tokens_output) AS outputTokens,
             SUM(tokens_reasoning) AS reasoningTokens,
             SUM(tokens_cache_read) AS cacheReadTokens,
             SUM(tokens_cache_write) AS cacheCreationTokens,
             SUM(tokens_input + tokens_output + tokens_reasoning + tokens_cache_read + tokens_cache_write) AS totalTokens,
             SUM(cost) AS reportedCost
      FROM ${sessionTable}
      WHERE model IS NOT NULL AND model != '' AND json_extract(model, '$.id') IS NOT NULL
      GROUP BY date, model, providerId, directory
      ORDER BY date
    `).all() as SessionRow[];

      const dailyByDate = new Map<string, {
        date: string; inputTokens: number; outputTokens: number; cacheReadTokens: number;
        cacheCreationTokens: number; totalTokens: number; totalCost: number;
        modelBreakdowns: Map<string, { modelName: string; totalTokens: number; cost: number }>;
      }>();
      const projectByPath = new Map<string, { path: string; totalTokens: number; totalCost: number }>();

      for (const row of sessions) {
        const cost = costFor(row, catalog);
        const day = dailyByDate.get(row.date) ?? {
          date: row.date, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0,
          cacheCreationTokens: 0, totalTokens: 0, totalCost: 0, modelBreakdowns: new Map(),
        };
        day.inputTokens += row.inputTokens;
        day.outputTokens += row.outputTokens;
        day.cacheReadTokens += row.cacheReadTokens;
        day.cacheCreationTokens += row.cacheCreationTokens;
        day.totalTokens += row.totalTokens;
        day.totalCost += cost;
        const model = day.modelBreakdowns.get(row.model) ?? { modelName: row.model, totalTokens: 0, cost: 0 };
        model.totalTokens += row.totalTokens;
        model.cost += cost;
        day.modelBreakdowns.set(row.model, model);
        dailyByDate.set(row.date, day);

        if (row.directory) {
          const project = projectByPath.get(row.directory) ?? { path: row.directory, totalTokens: 0, totalCost: 0 };
          project.totalTokens += row.totalTokens;
          project.totalCost += cost;
          projectByPath.set(row.directory, project);
        }
      }

      return {
        ok: true,
        payload: {
          provider: "opencode",
          source: "local",
          updatedAt: new Date().toISOString(),
          daily: [...dailyByDate.values()].map((day) => ({
            ...day,
            modelBreakdowns: [...day.modelBreakdowns.values()],
          })),
          projects: [...projectByPath.values()].map((project) => ({
            project: project.path,
            projectPath: project.path,
            name: project.path.split("/").filter(Boolean).at(-1) ?? project.path,
            totalTokens: project.totalTokens,
            totalCost: project.totalCost,
          })),
        },
      };
    } catch (error) {
      return failure("unreadable", error);
    } finally {
      db.close();
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const reason = /ENOENT|no such file|unable to open/i.test(message) ? "missing" : "unreadable";
    return failure(reason, error);
  }
}
