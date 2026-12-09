import { execFile } from "node:child_process";
import type {
  ServerDataHttpServiceConfig,
  ServerDataServiceConfig,
  ServerDataSystemdServiceConfig,
} from "./config.js";
import type { ServerDataService, ServerDataServiceState } from "./contracts.js";

export interface ServiceCheckResult {
  state: ServerDataServiceState;
  message: string | null;
}

export interface CommandResult {
  stdout: string;
  failed: boolean;
}

export type CommandRunner = (file: string, args: string[], timeoutMilliseconds: number) => Promise<CommandResult>;

export type FetchLike = (
  url: string,
  init: { method: "GET"; redirect: "manual"; signal: AbortSignal },
) => Promise<{ status: number; body?: { cancel(): Promise<void> } | null }>;

const SYSTEMD_TIMEOUT_MILLISECONDS = 3_000;
const HTTP_TIMEOUT_MILLISECONDS = 5_000;

const defaultCommandRunner: CommandRunner = (file, args, timeoutMilliseconds) =>
  new Promise((resolvePromise) => {
    execFile(file, args, { timeout: timeoutMilliseconds, shell: false }, (error, stdout) => {
      resolvePromise({ stdout: typeof stdout === "string" ? stdout : "", failed: error !== null });
    });
  });

const defaultFetch: FetchLike = (url, init) => fetch(url, init);

function isTimeoutError(error: unknown): boolean {
  return error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
}

export interface SystemdCheckDependencies {
  platform?: NodeJS.Platform;
  runCommand?: CommandRunner;
  timeoutMilliseconds?: number;
}

export async function checkSystemdService(
  service: ServerDataSystemdServiceConfig,
  dependencies: SystemdCheckDependencies = {},
): Promise<ServiceCheckResult> {
  const platform = dependencies.platform ?? process.platform;
  if (platform !== "linux") {
    return { state: "unknown", message: "systemd ist nur unter Linux verfügbar." };
  }

  const args = service.scope === "system" ? ["is-active", service.unit] : ["--user", "is-active", service.unit];
  const runCommand = dependencies.runCommand ?? defaultCommandRunner;

  let result: CommandResult;
  try {
    result = await runCommand("systemctl", args, dependencies.timeoutMilliseconds ?? SYSTEMD_TIMEOUT_MILLISECONDS);
  } catch {
    return { state: "unknown", message: "systemd: Abfrage fehlgeschlagen." };
  }

  const state = result.stdout.trim().split("\n", 1)[0]?.trim() ?? "";
  if (state === "active") return { state: "active", message: null };
  if (state === "inactive" || state === "deactivating") return { state: "inactive", message: `systemd: ${state}` };
  if (state === "failed") return { state: "error", message: "systemd: failed" };
  if (state === "") return { state: "unknown", message: "systemd: Abfrage fehlgeschlagen." };
  return { state: "unknown", message: `systemd: ${state}` };
}

export interface HttpCheckDependencies {
  fetchImpl?: FetchLike;
  timeoutMilliseconds?: number;
}

export async function checkHttpService(
  service: ServerDataHttpServiceConfig,
  dependencies: HttpCheckDependencies = {},
): Promise<ServiceCheckResult> {
  const fetchImpl = dependencies.fetchImpl ?? defaultFetch;
  const timeoutMilliseconds = dependencies.timeoutMilliseconds ?? HTTP_TIMEOUT_MILLISECONDS;

  try {
    const response = await fetchImpl(service.url, {
      method: "GET",
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMilliseconds),
    });
    // Der Status genügt; den Body freigeben, damit Undici die Verbindung
    // wiederverwenden kann und keine Sockets bis Keep-Alive offen bleiben.
    await response.body?.cancel().catch(() => {});
    if (response.status >= 200 && response.status < 400) return { state: "active", message: null };
    return { state: "error", message: `HTTP ${response.status}` };
  } catch (error) {
    if (isTimeoutError(error)) {
      return { state: "unknown", message: `Zeitüberschreitung nach ${Math.round(timeoutMilliseconds / 1_000)} s.` };
    }
    return { state: "error", message: "Dienst nicht erreichbar." };
  }
}

export interface ServiceCheckerOptions {
  platform?: NodeJS.Platform;
  runCommand?: CommandRunner;
  fetchImpl?: FetchLike;
  now?: () => Date;
  systemdTimeoutMilliseconds?: number;
  httpTimeoutMilliseconds?: number;
}

export type ServiceChecker = (service: ServerDataServiceConfig) => Promise<ServerDataService>;

export function createServiceChecker(options: ServiceCheckerOptions = {}): ServiceChecker {
  const now = options.now ?? (() => new Date());

  return async (service: ServerDataServiceConfig): Promise<ServerDataService> => {
    const checkedAt = now().toISOString();
    const base = { id: service.id, name: service.name, type: service.type, checkedAt };

    try {
      const result =
        service.type === "systemd"
          ? await checkSystemdService(service, {
              ...(options.platform === undefined ? {} : { platform: options.platform }),
              ...(options.runCommand === undefined ? {} : { runCommand: options.runCommand }),
              ...(options.systemdTimeoutMilliseconds === undefined
                ? {}
                : { timeoutMilliseconds: options.systemdTimeoutMilliseconds }),
            })
          : await checkHttpService(service, {
              ...(options.fetchImpl === undefined ? {} : { fetchImpl: options.fetchImpl }),
              ...(options.httpTimeoutMilliseconds === undefined
                ? {}
                : { timeoutMilliseconds: options.httpTimeoutMilliseconds }),
            });
      return { ...base, state: result.state, message: result.message };
    } catch {
      return { ...base, state: "unknown", message: "Dienststatus konnte nicht gelesen werden." };
    }
  };
}
