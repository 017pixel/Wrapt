import { persistHermesEnabled } from "../config/hermes-config.js";
import { settings } from "../config/settings.js";
import { applyHermesServiceState } from "./service-control.js";

interface HermesRuntimeOptions {
  initialEnabled: boolean;
  persist: (enabled: boolean) => void;
  applyServices: (enabled: boolean) => Promise<void>;
}

/** Laufzeit-Schalter für Hermes. Config, Dienste, Proxys und UI lesen denselben Stand. */
export class HermesRuntime {
  private enabled: boolean;
  private readonly listeners = new Set<() => void>();
  private queue: Promise<void> = Promise.resolve();

  constructor(private readonly options: HermesRuntimeOptions) {
    this.enabled = options.initialEnabled;
  }

  isEnabled(): boolean { return this.enabled; }
  readonly getSnapshot = (): boolean => this.enabled;
  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  setEnabled(enabled: boolean): Promise<void> {
    const transition = this.queue.then(async () => {
      if (enabled === this.enabled) return;
      const previous = this.enabled;
      try {
        await this.options.applyServices(enabled);
        this.options.persist(enabled);
      } catch (error) {
        try { await this.options.applyServices(previous); }
        catch { /* Der ursprüngliche Fehler bleibt die aussagekräftigere Meldung. */ }
        throw error;
      }
      this.enabled = enabled;
      for (const listener of this.listeners) listener();
    });
    this.queue = transition.catch(() => undefined);
    return transition;
  }

  /** Beim Boot aufräumen, damit ein deaktiviertes Feature keine alten Units weiterlaufen lässt. */
  async ensureDisabledAtBoot(): Promise<void> {
    if (this.enabled) return;
    await this.options.applyServices(false);
  }
}

export const hermesRuntime = new HermesRuntime({
  initialEnabled: settings.hermes.enabled,
  persist: (enabled) => persistHermesEnabled(settings.configDirectory, enabled),
  applyServices: settings.runtimeMode === "test"
    ? async () => undefined
    : (enabled) => applyHermesServiceState(enabled),
});
