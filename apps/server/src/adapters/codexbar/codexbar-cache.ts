import type { ProviderUsage, UsageMonitoring, UsageResponse } from "@wrapt/contracts";
import type { CodexbarClient } from "./codexbar-client.js";
import { CodexbarError } from "./codexbar-errors.js";
import { mergeCodexPrimaryWindows } from "./codex-oauth-primary-window.js";
import type { CodexOAuthPrimaryWindowFallback } from "./codex-oauth-primary-window.js";
import { disabledUsage, normalizeProviderUsage, unavailableUsage } from "./normalize-usage.js";
import type { CodexbarPayload } from "./codexbar-schemas.js";

interface CodexbarCacheOptions {
  ttlMilliseconds: number;
  client: CodexbarClient;
  primaryWindowFallback?: CodexOAuthPrimaryWindowFallback;
  monitoring?: () => UsageMonitoring;
  /** Claude-Anmeldeverzeichnisse; leer bedeutet: nur das gemeinsame Standardprofil abfragen. */
  claudeProfilePaths?: () => Promise<string[]>;
  /**
   * Takt, in dem ein abgelaufener Cache auch ohne Request im Hintergrund
   * aktualisiert wird. Default: halbe TTL, mindestens 15 Sekunden.
   */
  refreshIntervalMilliseconds?: number;
}

export interface CodexbarUsageService {
  getUsage(): Promise<UsageResponse>;
  /** Erzwingt einen Refresh und liefert den frischen Stand. Läuft bereits einer, wird dieser abgewartet. */
  refresh(): Promise<UsageResponse>;
  invalidate(): void;
  /** Erhält nach jedem erfolgreichen Refresh den neuen Stand. Rückgabe beendet das Abonnement. */
  subscribe(listener: () => void): () => void;
  /** Startet den Hintergrund-Takt, damit der Cache warm bleibt. */
  start(): void;
  stop(): void;
}

/** Fehlgeschlagene Refreshes erst nach dieser Pause erneut versuchen. */
function retryDelayMilliseconds(ttlMilliseconds: number): number {
  return Math.max(15_000, Math.min(ttlMilliseconds, 60_000));
}

function staleProvider(provider: ProviderUsage): ProviderUsage {
  if (provider.status === "unavailable" || provider.status === "disabled") return provider;
  return {
    ...provider,
    status: "partial",
    error: { code: "CACHED_DATA", message: "Die zuletzt erfolgreichen Daten werden angezeigt." },
  };
}

/**
 * Ein bereits gecachter Stand kann älter sein als die aktuelle
 * Limitüberwachung. Die Sichtbarkeit muss trotzdem sofort dem gespeicherten
 * Schalter folgen, ohne auf den Hintergrund-Refresh oder einen Reload zu warten.
 * Neu aktivierte Anbieter melden bis zum Refresh ehrlich „keine Daten“ statt
 * weiterhin „deaktiviert“.
 */
function applyMonitoring(response: UsageResponse, monitoring: UsageMonitoring | undefined): UsageResponse {
  if (!monitoring) return response;
  return {
    ...response,
    providers: response.providers.map((provider) => {
      if (!monitoring[provider.providerId]) {
        return provider.status === "disabled" ? provider : disabledUsage(provider.providerId);
      }
      if (provider.status !== "disabled") return provider;
      return {
        ...provider,
        status: "unavailable" as const,
        updatedAt: null,
        accounts: [],
        error: {
          code: "MONITORING_ENABLED",
          message: "Die Limitüberwachung wurde aktiviert. Die Nutzungsdaten werden geladen.",
        },
      };
    }),
  };
}

export function createCodexbarUsageService(options: CodexbarCacheOptions): CodexbarUsageService {
  let expiresAt = 0;
  let cached: UsageResponse | undefined;
  let pending: Promise<UsageResponse> | undefined;
  let timer: NodeJS.Timeout | undefined;
  let generation = 0;
  /** Nach einer bewussten Monitoring-Änderung nicht den alten Stand ausliefern. */
  let forceFresh = false;
  const listeners = new Set<() => void>();

  const refreshIntervalMilliseconds = options.refreshIntervalMilliseconds
    ?? Math.max(15_000, Math.floor(options.ttlMilliseconds / 2));

  const notify = () => {
    for (const listener of [...listeners]) {
      try {
        listener();
      } catch {
        // Ein fehlerhaftes Abonnement darf den Refresh nicht abbrechen.
      }
    }
  };

  const startRefresh = (): Promise<UsageResponse> => {
    const loadingGeneration = generation;
    pending = refresh()
      .then((fresh) => {
        if (loadingGeneration !== generation) return fresh;
        cached = fresh;
        expiresAt = Date.now() + options.ttlMilliseconds;
        forceFresh = false;
        notify();
        return fresh;
      })
      .catch((error: unknown) => {
        if (cached) {
          if (loadingGeneration !== generation) return cached;
          // Fehler bei vorhandenen Daten: letzten erfolgreichen Stand mit
          // stale-Markierung liefern, statt den Cache zu verwerfen. Der neue
          // Versuch wartet eine Pause, damit ein Ausfall nicht bei jedem
          // Request erneut alle Anbieter abfragt.
          expiresAt = Date.now() + retryDelayMilliseconds(options.ttlMilliseconds);
          cached = { ...cached, providers: cached.providers.map(staleProvider), cached: true };
          forceFresh = false;
          return cached;
        }
        const code = errorCode(error);
        const now = new Date().toISOString();
        const monitoring = options.monitoring?.() ?? { codex: true, opencode: true, claude: true };
        const unavailable = (provider: "codex" | "opencode" | "claude") => monitoring[provider]
          ? unavailableUsage(provider, code, "CodexBar ist momentan nicht erreichbar.")
          : disabledUsage(provider);
        const allUnavailable: UsageResponse = {
          providers: [unavailable("codex"), unavailable("opencode"), unavailable("claude")],
          fetchedAt: now,
          lastSuccessfulFetchAt: null,
          cached: false,
        };
        if (loadingGeneration === generation) {
          cached = allUnavailable;
          expiresAt = Date.now() + options.ttlMilliseconds;
          forceFresh = false;
        }
        return allUnavailable;
      })
      .finally(() => {
        pending = undefined;
        if (loadingGeneration !== generation) void startRefresh();
      });
    return pending;
  };

  const refresh = async (): Promise<UsageResponse> => {
    const monitoring = options.monitoring?.() ?? { codex: true, opencode: true, claude: true };
    // Deaktivierte Anbieter werden gar nicht erst abgefragt und als "disabled" gemeldet.
    const codex = monitoring.codex
      ? options.client.getUsage("codex")
          .then(async (payloads) => enrichCodexPrimaryWindow(payloads, options.primaryWindowFallback))
          .then((payloads) => normalizeProviderUsage("codex", payloads))
          .catch((reason: unknown) => unavailableUsage("codex", errorCode(reason), "CodexBar ist für Codex momentan nicht erreichbar."))
      : Promise.resolve(disabledUsage("codex"));
    const opencode = monitoring.opencode
      ? (options.client.getOpenCodeGoUsage?.() ?? options.client.getUsage("opencodego"))
          .then((payloads) => normalizeProviderUsage("opencode", payloads))
          .catch((reason: unknown) => unavailableUsage("opencode", errorCode(reason), "OpenCode Go konnte nicht über die API geladen werden (API-Schlüssel prüfen)."))
      : Promise.resolve(disabledUsage("opencode"));
    // Mehrere Claude-Profile werden isoliert über CLAUDE_CONFIG_DIR abgefragt.
    // Ohne gefundene Profile bleibt der bisherige Einzelabruf als Fallback.
    const claude = monitoring.claude
      ? (async () => {
          const profilePaths = options.claudeProfilePaths ? await options.claudeProfilePaths() : [];
          if (profilePaths.length > 0) {
            const profiles = await options.client.getClaudeUsageForProfiles(profilePaths);
            return normalizeProviderUsage("claude", profiles.map((profile) => profile.payload));
          }
          return normalizeProviderUsage("claude", await options.client.getUsage("claude"));
        })()
          .catch((reason: unknown) => unavailableUsage("claude", errorCode(reason), "CodexBar ist für Claude Code momentan nicht erreichbar."))
      : Promise.resolve(disabledUsage("claude"));
    const providers = await Promise.all([codex, opencode, claude]);
    // Nur nicht-deaktivierte Anbieter zählen für den Ausfall. Sind alle drei bewusst
    // deaktiviert, ist das kein CodexBar-Fehler.
    const active = providers.filter((provider) => provider.status !== "disabled");
    if (active.length > 0 && active.every((provider) => provider.status === "unavailable")) {
      throw new CodexbarError("CODEXBAR_UNAVAILABLE", "CodexBar ist momentan nicht erreichbar.");
    }
    const now = new Date().toISOString();
    return { providers, fetchedAt: now, lastSuccessfulFetchAt: now, cached: false };
  };

  // Hält den Cache auch ohne Anfragen warm: Beim Öffnen der Seite liegen die
  // Limitdaten dann bereits vor, statt erst einen Kaltstart auszulösen.
  const backgroundTick = () => {
    if (pending || Date.now() < expiresAt) return;
    void startRefresh();
  };

  return {
    invalidate() {
      generation += 1;
      // Nach einer bewussten Monitoring-Änderung wartet der nächste Abruf auf
      // frische Daten, statt den alten Stand mit der vorherigen Auswahl zu
      // liefern. Schlägt der Refresh fehl, bleibt der letzte Stand als Fallback.
      expiresAt = 0;
      forceFresh = true;
      if (cached && !pending) void startRefresh();
    },
    async refresh() {
      // Für den ausdrücklichen Sync: immer ein frischer Stand. Ein bereits
      // laufender Refresh wird abgewartet, statt doppelt abzufragen.
      if (pending) return pending;
      return startRefresh();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start() {
      if (timer) return;
      timer = setInterval(backgroundTick, refreshIntervalMilliseconds);
      timer.unref();
    },
    stop() {
      if (!timer) return;
      clearInterval(timer);
      timer = undefined;
    },
    async getUsage() {
      // Stale-while-revalidate: Liegt ein Cache vor, wird er sofort geliefert.
      // Ein abgelaufener Cache stößt den Refresh im Hintergrund an, statt den
      // Request zu blockieren. Nur ohne jede Vorgeschichte wird einmal geladen.
      if (cached) {
        if (forceFresh) {
          return (pending ?? startRefresh()).then((response) => applyMonitoring(response, options.monitoring?.()));
        }
        if (Date.now() >= expiresAt && !pending) void startRefresh();
        return { ...applyMonitoring(cached, options.monitoring?.()), cached: true };
      }
      if (pending) return pending.then((response) => applyMonitoring(response, options.monitoring?.()));
      return startRefresh().then((response) => applyMonitoring(response, options.monitoring?.()));
    },
  };
}

function errorCode(error: unknown): string {
  return error instanceof CodexbarError ? error.code : "CODEXBAR_UNAVAILABLE";
}

async function enrichCodexPrimaryWindow(
  payloads: CodexbarPayload[],
  fallback: CodexOAuthPrimaryWindowFallback | undefined,
): Promise<CodexbarPayload[]> {
  if (!fallback || payloads.every((payload) => payload.usage?.primary?.usedPercent !== undefined)) return payloads;
  try {
    return mergeCodexPrimaryWindows(payloads, await fallback.getPrimaryWindows());
  } catch {
    return payloads;
  }
}
