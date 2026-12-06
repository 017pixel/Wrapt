import { access, readdir, readFile, realpath, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

export interface ClaudeProfileDiscoveryOptions {
  readonly homeDirectory?: string;
  /** Frühere Wrapt-Anmeldespeicher; bleiben lesbar, auch wenn die Verwaltung entfernt ist. */
  readonly profilesRoot?: string;
  /** T3-Provider-Instanzen liefern zusätzliche Claude-Homes, sofern konfiguriert. */
  readonly t3SettingsPath?: string;
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function directories(path: string, prefix?: string): Promise<string[]> {
  try {
    const entries = await readdir(path, { withFileTypes: true });
    return entries
      .filter((entry) => (entry.isDirectory() || entry.isSymbolicLink()) && (prefix === undefined || entry.name.startsWith(prefix)))
      .map((entry) => join(path, entry.name));
  } catch {
    return [];
  }
}

/**
 * Sammelt Claude-Anmeldeverzeichnisse für die Limitabfrage. Die Profile werden
 * nur gelesen; Wrapt verwaltet sie nicht mehr. Doppelte Pfade (etwa über einen
 * Symlink) werden anhand ihres realen Pfads zusammengefasst.
 */
export async function discoverClaudeProfilePaths(
  options: ClaudeProfileDiscoveryOptions = {},
): Promise<string[]> {
  const home = options.homeDirectory ?? homedir();
  const candidates = [join(home, ".claude"), ...(await directories(home, ".claude-"))];

  if (options.profilesRoot) {
    candidates.push(...(await directories(join(options.profilesRoot, "claude"))));
  }

  if (options.t3SettingsPath) {
    try {
      const settings = JSON.parse(await readFile(options.t3SettingsPath, "utf8")) as {
        providerInstances?: Record<string, { driver?: string; homePath?: string }>;
      };
      for (const instance of Object.values(settings.providerInstances ?? {})) {
        if (instance.driver === "claudeAgent" && typeof instance.homePath === "string" && instance.homePath.startsWith("/")) {
          candidates.push(instance.homePath);
        }
      }
    } catch {
      // Eine fehlende oder unlesbare T3-Konfiguration ist kein Fehler.
    }
  }

  const result: string[] = [];
  const seen = new Set<string>();
  for (const candidate of candidates) {
    if (!(await exists(candidate))) continue;
    try {
      const real = await realpath(candidate);
      if (seen.has(real) || !(await stat(real)).isDirectory()) continue;
      seen.add(real);
      result.push(real);
    } catch {
      // Ein Profil kann zwischen Prüfung und Auflösung verschwinden.
    }
  }
  return result;
}
