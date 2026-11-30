import { useSyncExternalStore } from "react";
import { hostCapabilitiesSchema, type HostCapabilities } from "@wrapt/contracts";
import { request } from "./apiClient/transport";

/**
 * Optionale Host-Funktionen. Der Server entscheidet, welche Werkzeuge tatsächlich
 * existieren. Bis die Antwort da ist, gilt der sichere Zustand: alles Optionale ist aus.
 */
let current: HostCapabilities = Object.freeze({ opencodeWeb: false, hermes: false });
const listeners = new Set<() => void>();

export function getHostCapabilities(): HostCapabilities {
  return current;
}

export function hasHostCapability(name: keyof HostCapabilities): boolean {
  return current[name];
}

export function subscribeHostCapabilities(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useHostCapabilities(): HostCapabilities {
  return useSyncExternalStore(subscribeHostCapabilities, getHostCapabilities);
}

/** Setzt den Stand neu und aktualisiert registrierte optionale Werkzeuge sofort. */
export function applyHostCapabilities(next: HostCapabilities): void {
  const parsed = hostCapabilitiesSchema.parse(next);
  if (parsed.opencodeWeb === current.opencodeWeb && parsed.hermes === current.hermes) return;
  current = Object.freeze(parsed);
  for (const listener of listeners) listener();
}

/** Holt den Stand vor dem Registrieren der Built-ins. Ein Fehler blockiert den Start nicht. */
export async function loadHostCapabilities(): Promise<void> {
  try {
    applyHostCapabilities(await request("/system/capabilities", hostCapabilitiesSchema, AbortSignal.timeout(2_000)));
  } catch {
    applyHostCapabilities({ opencodeWeb: false, hermes: false });
  }
}
