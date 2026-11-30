import { loadWraptConfig, wraptConfigSchema } from "./wrapt-config.js";
import { persistLocalConfig } from "./config-persistence.js";

export function readHermesEnabled(configDirectory: string): boolean {
  return loadWraptConfig(configDirectory).hermes.enabled;
}

export function persistHermesEnabled(configDirectory: string, enabled: boolean): void {
  persistLocalConfig(configDirectory, (base) => ({
    ...base,
    hermes: { ...((base.hermes ?? {}) as Record<string, unknown>), enabled },
  }), (value) => wraptConfigSchema.parse(value));
}
