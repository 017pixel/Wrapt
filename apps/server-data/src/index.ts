#!/usr/bin/env node
import { existsSync } from "node:fs";
import { config as loadEnv } from "dotenv";
import {
  SERVER_DATA_VERSION,
  defaultServerDataConfigPath,
  defaultServerDataEnvPath,
  isLoopbackBindHost,
  loadServerDataConfig,
  resolveServerDataToken,
  type ServerDataConfig,
} from "./config.js";
import { createServer } from "./server.js";

const envPath = process.env.WRAPT_SERVER_DATA_ENV_FILE?.trim()
  || process.env.WRAPT_SERVER_DATA_ENV?.trim()
  || defaultServerDataEnvPath();
if (existsSync(envPath)) {
  loadEnv({ path: envPath, override: false, quiet: true });
}

function configPath(): string {
  return process.env.WRAPT_SERVER_DATA_CONFIG?.trim() || defaultServerDataConfigPath();
}

function resolveStartup(): { config: ServerDataConfig; token: string } {
  const config = loadServerDataConfig(configPath());
  const token = resolveServerDataToken(config);
  return { config, token };
}

let startup: { config: ServerDataConfig; token: string };
try {
  startup = resolveStartup();
} catch (error) {
  console.error(error instanceof Error ? error.message : "Serverdaten-Dienst konnte nicht konfiguriert werden.");
  process.exit(1);
}

const { config, token } = startup;

const app = await createServer({
  config,
  token,
  version: SERVER_DATA_VERSION,
  logger: {
    level: process.env.WRAPT_SERVER_DATA_LOG_LEVEL?.trim() || process.env.LOG_LEVEL?.trim() || "info",
    redact: {
      paths: ["req.headers.authorization", "req.headers.cookie"],
      censor: "[redacted]",
    },
    // Query-Strings können versehentlich ein Token enthalten. Sie gehören
    // nicht ins Journal; protokolliert wird nur der Pfad.
    serializers: {
      req: (request) => {
        const path = (request.url ?? "").split("?")[0] ?? "";
        const remoteAddress = request.socket?.remoteAddress;
        return {
          method: request.method,
          url: path,
          ...(remoteAddress === undefined ? {} : { remoteAddress }),
        };
      },
    },
  },
});

if (!isLoopbackBindHost(config.bind.host)) {
  app.log.warn(
    { host: config.bind.host },
    "Serverdaten-Dienst bindet an eine nicht-lokale Adresse. Der Zugriff ist nur durch das Bearer-Token geschützt.",
  );
}

let shuttingDown = false;

const shutdown = async (signal: string, exitCode = 0): Promise<void> => {
  if (shuttingDown) return;
  shuttingDown = true;
  app.log.info({ signal }, "Serverdaten-Dienst wird beendet");
  const forced = setTimeout(() => {
    app.log.warn({ signal }, "Sauberes Beenden dauerte zu lange — Prozess wird hart beendet");
    process.exit(exitCode);
  }, 10_000);
  forced.unref();
  try {
    await app.close();
  } catch (error) {
    app.log.error({ err: error }, "Fehler beim Beenden");
  }
  process.exit(exitCode);
};

process.once("SIGINT", () => void shutdown("SIGINT"));
process.once("SIGTERM", () => void shutdown("SIGTERM"));

process.on("uncaughtException", (error, origin) => {
  app.log.fatal({ err: error, origin }, "Unbehandelte Ausnahme — Prozess wird neu gestartet");
  void shutdown("uncaughtException", 1);
});

process.on("unhandledRejection", (reason) => {
  app.log.error({ err: reason }, "Nicht abgefangenes Promise");
});

try {
  await app.listen({ host: config.bind.host, port: config.bind.port });
} catch (error) {
  app.log.fatal({ err: error }, "Serverdaten-Dienst konnte nicht gestartet werden");
  process.exit(1);
}
