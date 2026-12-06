import {
  settingsSocketEventSchema,
  sharedConfigSettingKeys,
  type SharedConfigSettingKey,
  type UiSettingEntry,
  type UiSettingKey,
  type UiSettingValue,
} from "@wrapt/contracts";
import { apiClient } from "../apiClient";
import { flushSettingsKeepalive } from "./keepalive";
import { pushSettingChanges } from "./push.js";
import { settingsAdaptersByKey, type SettingsAdapter } from "./adapters";
import { readMeta, serializeSetting, writeMeta } from "./meta";
import { createSettingsSocket } from "./socket";

const PUSH_DELAY_MS = 400;
const POLL_INTERVAL_MS = 45_000;
const RETRY_MIN_MS = 2_000;
const RETRY_MAX_MS = 30_000;

interface PendingChange {
  value: UiSettingValue;
  serialized: string;
  changedAt: number;
}

export interface SettingsSyncOptions {
  onSharedConfigChanged(keys: SharedConfigSettingKey[]): void;
  /** Sichtbarer Sync-Fehler; `null` löscht die Meldung. */
  onSyncError?(message: string | null): void;
}

/**
 * Hält die clientweiten Einstellungen mit dem Server und den übrigen Clients
 * synchron. Der lokale Speicher bleibt schnelle Erstquelle; der Server ist die
 * gemeinsame Quelle für alle Geräte.
 */
export function createSettingsSync(options: SettingsSyncOptions) {
  const clientId = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `client-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const meta = readMeta();
  const known = new Map<UiSettingKey, string>();
  const pending = new Map<UiSettingKey, PendingChange>();
  const applying = new Set<UiSettingKey>();
  const subscriptions: Array<() => void> = [];

  let started = false;
  let stopped = false;
  let pushTimer: number | null = null;
  let syncRetryTimer: number | null = null;
  let retryDelay = RETRY_MIN_MS;
  let pollTimer: number | null = null;
  let syncing = false;
  let pushing = false;
  let syncedOnce = false;
  let applyChain: Promise<void> = Promise.resolve();
  const socket = createSettingsSocket({ onMessage: (raw) => handleSocketMessage(raw) });

  for (const key of settingsAdaptersByKey.keys()) {
    const adapter = settingsAdaptersByKey.get(key);
    if (!adapter) continue;
    const serialized = serializeSetting(adapter.read());
    known.set(key, serialized);
    if (meta.pending[key] !== undefined) {
      pending.set(key, { value: adapter.read(), serialized, changedAt: meta.pending[key]! });
    }
  }

  const persistMeta = () => {
    meta.pending = {};
    for (const [key, change] of pending) meta.pending[key] = change.changedAt;
    writeMeta(meta);
  };

  const markPending = (key: UiSettingKey, adapter: SettingsAdapter) => {
    const value = adapter.read();
    const serialized = serializeSetting(value);
    if (serialized === known.get(key)) return;
    known.set(key, serialized);
    pending.set(key, { value, serialized, changedAt: Date.now() });
    persistMeta();
    schedulePush(PUSH_DELAY_MS);
  };

  /**
   * Ein offener lokaler Stand gewinnt nur, solange er nicht älter als der
   * Serverstand ist. Sonst hat ein anderes Gerät inzwischen bewusst etwas
   * geändert, und der alte lokale Rest darf es nicht überschreiben.
   */
  const serverEntryIsNewer = (entry: UiSettingEntry, change: PendingChange): boolean => {
    const serverAt = Date.parse(entry.updatedAt);
    if (!Number.isFinite(serverAt)) return false;
    return serverAt > change.changedAt + 1_000;
  };

  const applyRemote = (key: UiSettingKey, entry: UiSettingEntry): Promise<void> => {
    applyChain = applyChain.then(async () => {
      const adapter = settingsAdaptersByKey.get(key);
      if (!adapter) return;
      const serialized = serializeSetting(entry.value);
      if (serializeSetting(adapter.read()) !== serialized) {
        applying.add(key);
        try {
          await adapter.apply(entry.value);
        } finally {
          applying.delete(key);
        }
      }
      const afterApply = serializeSetting(adapter.read());
      known.set(key, afterApply);
      meta.revisions[key] = entry.revision;
      if (afterApply !== serialized) {
        // Eine lokale Änderung fiel genau in das Anwenden des Serverwerts.
        // Sie bleibt als letzte Nutzeraktion erhalten und wird nachgereicht.
        pending.set(key, { value: adapter.read(), serialized: afterApply, changedAt: Date.now() });
      } else {
        delete meta.pending[key];
      }
      persistMeta();
    }).catch(() => {
      // Ein fehlerhaftes Adapter-Update darf die Kette für alle weiteren
      // Schlüssel nicht dauerhaft blockieren.
    });
    return applyChain;
  };

  const clearSavedPending = (key: UiSettingKey, serialized: string) => {
    const current = pending.get(key);
    if (current && current.serialized !== serialized) return;
    pending.delete(key);
    delete meta.pending[key];
  };

  const syncFromServer = async (): Promise<void> => {
    if (syncing || stopped) return;
    syncing = true;
    try {
      const document = await apiClient.uiSettings();
      for (const key of settingsAdaptersByKey.keys()) {
        const adapter = settingsAdaptersByKey.get(key);
        if (!adapter) continue;
        const entry = document.entries[key];
        const serialized = serializeSetting(adapter.read());
        if (!known.has(key)) known.set(key, serialized);
        if (!entry) {
          // Erster Start nach dem Update: vorhandene lokale Einstellungen
          // einmalig auf den Server heben, damit andere Clients sie erhalten.
          if (adapter.hasLocalValue() && !pending.has(key)) {
            const value = adapter.read();
            pending.set(key, { value, serialized: serializeSetting(value), changedAt: Date.now() });
            persistMeta();
          }
          continue;
        }
        const localRevision = meta.revisions[key] ?? -1;
        const pendingChange = pending.get(key);
        const isPending = pendingChange !== undefined || meta.pending[key] !== undefined;
        if (isPending) {
          if (pendingChange && serverEntryIsNewer(entry, pendingChange) && serializeSetting(entry.value) !== serialized) {
            // Ein anderes Gerät war nach der lokalen Änderung aktiv. Der
            // Serverstand gewinnt, der alte lokale Rest wird verworfen.
            pending.delete(key);
            delete meta.pending[key];
            known.set(key, serialized);
            await applyRemote(key, entry);
            continue;
          }
          if (serializeSetting(entry.value) === serialized) {
            clearSavedPending(key, serialized);
            meta.revisions[key] = entry.revision;
          } else {
            meta.revisions[key] = entry.revision;
          }
          continue;
        }
        if (entry.revision <= localRevision) {
          // Lokal geänderter Wert, dessen Revisionsmarke verloren ging: Der
          // lokale Stand ist die letzte Nutzeraktion und wird nachgereicht.
          if (serializeSetting(entry.value) !== serialized) {
            const value = adapter.read();
            pending.set(key, { value, serialized: serializeSetting(value), changedAt: Date.now() });
          }
          continue;
        }
        if (serializeSetting(entry.value) === serialized) {
          meta.revisions[key] = entry.revision;
          known.set(key, serialized);
          continue;
        }
        await applyRemote(key, entry);
      }
      persistMeta();
      if (pending.size > 0) schedulePush(PUSH_DELAY_MS);
      // Ohne offenen WebSocket ist der Poll die einzige Chance, serverweite
      // Config-Änderungen anderer Clients mitzubekommen. Beim allerersten
      // Laden sind die Queries ohnehin frisch.
      if (syncedOnce && !socket.isOpen()) options.onSharedConfigChanged([...sharedConfigSettingKeys]);
      syncedOnce = true;
    } catch {
      if (syncRetryTimer === null) {
        syncRetryTimer = window.setTimeout(() => {
          syncRetryTimer = null;
          void syncFromServer();
        }, 5_000);
      }
    } finally {
      syncing = false;
    }
  };

  function schedulePush(delay: number): void {
    if (pushTimer !== null) window.clearTimeout(pushTimer);
    pushTimer = window.setTimeout(() => {
      pushTimer = null;
      void pushPending();
    }, delay);
  }

  const dropPending = (key: UiSettingKey) => { pending.delete(key); delete meta.pending[key]; };

  const pushPending = async (): Promise<void> => {
    if (pushing || pending.size === 0 || stopped) return;
    pushing = true;
    const batch = [...pending.entries()];
    try {
      const outcome = await pushSettingChanges(
        clientId,
        batch.map(([key, change]) => {
          const baseRevision = meta.revisions[key];
          return {
            key,
            value: change.value,
            serialized: change.serialized,
            ...(baseRevision === undefined ? {} : { baseRevision }),
          };
        }),
        (key, serialized, revision) => {
          clearSavedPending(key, serialized);
          if (revision !== null) meta.revisions[key] = revision;
        },
        dropPending,
      );
      if (outcome.kind === "conflict") {
        // Ein anderes Gerät war schneller. Erst den Serverstand holen und
        // dabei veraltete lokale Reste verwerfen; danach mit der neuen
        // Basisrevision erneut senden.
        void syncFromServer();
        schedulePush(retryDelay);
        retryDelay = Math.min(RETRY_MAX_MS, retryDelay * 2);
      } else if (outcome.kind === "retryable") {
        schedulePush(retryDelay);
        retryDelay = Math.min(RETRY_MAX_MS, retryDelay * 2);
      } else if (outcome.kind === "rejected") {
        retryDelay = RETRY_MIN_MS;
        options.onSyncError?.(outcome.keys.length > 0 ? `Diese Einstellung wurde vom Server abgelehnt: ${outcome.keys.join(", ")}.` : null);
      } else {
        retryDelay = RETRY_MIN_MS;
        options.onSyncError?.(null);
      }
      persistMeta();
    } finally {
      pushing = false;
      if (pending.size > 0 && pushTimer === null) schedulePush(PUSH_DELAY_MS);
    }
  };

  const handleSocketMessage = (raw: string) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw) as unknown;
    } catch {
      return;
    }
    const event = settingsSocketEventSchema.safeParse(parsed);
    if (!event.success) return;
    if (event.data.type === "settings.sync") {
      options.onSharedConfigChanged([...sharedConfigSettingKeys]);
      void syncFromServer();
      return;
    }
    if (event.data.type === "settings.config-changed") {
      options.onSharedConfigChanged(event.data.keys);
      return;
    }
    if (event.data.clientId === clientId) return;
    for (const [key, entry] of Object.entries(event.data.entries)) {
      if (!entry) continue;
      const typedKey = key as UiSettingKey;
      const pendingChange = pending.get(typedKey);
      if (pendingChange) {
        if (!serverEntryIsNewer(entry, pendingChange)) {
          // Die lokale Änderung ist neuer. Die Serverrevision trotzdem
          // übernehmen, damit der nächste Push keine veraltete Basis sendet.
          meta.revisions[typedKey] = entry.revision;
          persistMeta();
          continue;
        }
        // Der Serverstand ist neuer als die lokale offene Änderung: übernehmen
        // und den alten lokalen Rest verwerfen.
        pending.delete(typedKey);
        delete meta.pending[typedKey];
        persistMeta();
      } else if (entry.revision <= (meta.revisions[typedKey] ?? -1)) {
        continue;
      }
      void applyRemote(typedKey, entry);
    }
  };

  const handleStorage = (event: StorageEvent) => {
    if (stopped || event.key === null) return;
    for (const [key, adapter] of settingsAdaptersByKey) {
      if (event.key !== adapter.storageKey) continue;
      if (event.newValue === null) return;
      try {
        const value = JSON.parse(event.newValue) as UiSettingValue;
        known.set(key, serializeSetting(value));
        if (!applying.has(key)) {
          applying.add(key);
          void Promise.resolve(adapter.apply(value))
            .then(() => { if (!pending.has(key)) known.set(key, serializeSetting(adapter.read())); })
            .finally(() => applying.delete(key));
        }
      } catch {
        // Fremde oder beschädigte Speicherwerte ignorieren.
      }
      return;
    }
  };

  const flushKeepalive = () => flushSettingsKeepalive(clientId, pending);

  const handleVisibility = () => {
    if (document.visibilityState === "visible") void syncFromServer();
  };

  return {
    start() {
      if (started) return;
      started = true;
      stopped = false;
      for (const [key, adapter] of settingsAdaptersByKey) {
        known.set(key, serializeSetting(adapter.read()));
        subscriptions.push(adapter.subscribe(() => {
          if (applying.has(key)) return;
          markPending(key, adapter);
        }));
      }
      window.addEventListener("storage", handleStorage);
      window.addEventListener("pagehide", flushKeepalive);
      document.addEventListener("visibilitychange", handleVisibility);
      pollTimer = window.setInterval(() => void syncFromServer(), POLL_INTERVAL_MS);
      void syncFromServer();
      socket.connect();
    },
    /** Nutzeraktion „Erneut versuchen": Backoff und Blockade zurücksetzen. */
    retry() {
      retryDelay = RETRY_MIN_MS;
      options.onSyncError?.(null);
      if (pending.size > 0) schedulePush(0);
    },
    stop() {
      if (!started) return;
      stopped = true;
      started = false;
      for (const unsubscribe of subscriptions.splice(0)) unsubscribe();
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("pagehide", flushKeepalive);
      document.removeEventListener("visibilitychange", handleVisibility);
      if (pollTimer !== null) window.clearInterval(pollTimer);
      if (pushTimer !== null) window.clearTimeout(pushTimer);
      if (syncRetryTimer !== null) window.clearTimeout(syncRetryTimer);
      pollTimer = null;
      pushTimer = null;
      syncRetryTimer = null;
      socket.close();
    },
  };
}

export type SettingsSync = ReturnType<typeof createSettingsSync>;
