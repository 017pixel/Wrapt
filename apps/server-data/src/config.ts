import { readFileSync } from "node:fs";
import { isIP } from "node:net";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

function readVersion(): string {
  try {
    const parsed = JSON.parse(readFileSync(join(repositoryRoot(), "package.json"), "utf8")) as { version?: unknown };
    return typeof parsed.version === "string" && parsed.version.trim() !== "" ? parsed.version.trim() : "0.0.0";
  } catch {
    return "0.0.0";
  }
}

export const SERVER_DATA_VERSION = readVersion();
export const SERVER_DATA_TOKEN_MIN_LENGTH = 24;
export const SERVER_DATA_DEFAULT_PORT = 4010;

// Erlaubt einzelne Hostnamen, FQDNs und IP-Adressen. Die Prüfung ist bewusst
// streng, weil ein Tippfehler den Dienst sonst an einer falschen Adresse öffnet.
const HOSTNAME_PATTERN = /^(?=.{1,253}$)[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;

function isValidBindHost(value: string): boolean {
  return isIP(value) !== 0 || HOSTNAME_PATTERN.test(value);
}

function isHttpUrl(value: string): boolean {
  try {
    const protocol = new URL(value).protocol;
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

// CORS erwartet eine Origin (Schema, Host, Port), niemals Pfad, Query oder
// Fragment. Eine URL mit Pfad würde nie zu einem Browser-Origin passen.
function isOriginUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:")
      && url.pathname === "/"
      && url.search === ""
      && url.hash === ""
      && url.username === ""
      && url.password === "";
  } catch {
    return false;
  }
}

const httpUrlSchema = z.url().max(2_048).refine(isHttpUrl, {
  message: "Nur absolute http- oder https-URLs sind erlaubt.",
});

const originUrlSchema = z
  .url()
  .max(2_048)
  .refine(isOriginUrl, {
    message: "cors.allowedOrigins enthält nur Origins ohne Pfad, Query oder Fragment.",
  })
  // Browser senden kanonische Origins (kleingeschriebener Host, ohne
  // Default-Port und ohne abschließenden Schrägstrich). Genau so speichern.
  .transform((value) => new URL(value).origin);

const serviceIdSchema = z
  .string()
  .max(64)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Service-IDs bestehen aus Kleinbuchstaben, Zahlen und Bindestrichen.");

const systemdServiceSchema = z.object({
  id: serviceIdSchema,
  name: z.string().trim().min(1).max(80),
  type: z.literal("systemd"),
  unit: z
    .string()
    .max(128)
    .regex(/^[A-Za-z0-9@._:-]+\.service$/, "systemd-Units enden auf .service und enthalten nur erlaubte Zeichen."),
  scope: z.enum(["user", "system"]).default("user"),
}).strict();

const httpServiceSchema = z.object({
  id: serviceIdSchema,
  name: z.string().trim().min(1).max(80),
  type: z.literal("http"),
  url: httpUrlSchema,
}).strict();

const servicesSchema = z
  .array(z.discriminatedUnion("type", [systemdServiceSchema, httpServiceSchema]))
  .max(20)
  .superRefine((services, context) => {
    const seen = new Set<string>();
    services.forEach((service, index) => {
      if (seen.has(service.id)) {
        context.addIssue({
          code: "custom",
          message: `Doppelte Service-ID: ${service.id}`,
          path: [index, "id"],
        });
      }
      seen.add(service.id);
    });
  })
  .prefault([]);

export const serverDataConfigSchema = z.object({
  serverId: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/, "serverId besteht aus Kleinbuchstaben, Zahlen und Bindestrichen."),
  displayName: z.string().trim().min(1).max(80),
  bind: z
    .object({
      host: z
        .string()
        .trim()
        .min(1)
        .max(253)
        .refine(isValidBindHost, { message: "bind.host muss ein gültiger Hostname oder eine IP-Adresse sein." })
        .default("127.0.0.1"),
      port: z.number().int().min(1).max(65_535).default(SERVER_DATA_DEFAULT_PORT),
    })
    .strict()
    .prefault({}),
  auth: z
    .object({
      tokenEnv: z
        .string()
        .regex(/^[A-Z][A-Z0-9_]*$/, "auth.tokenEnv muss ein gültiger ENV-Name sein.")
        .default("WRAPT_SERVER_DATA_TOKEN"),
    })
    .strict()
    .prefault({}),
  cors: z
    .object({
      allowedOrigins: z.array(originUrlSchema).default([]),
    })
    .strict()
    .prefault({}),
  refresh: z
    .object({
      metricsSeconds: z.number().int().min(1).max(60).default(2),
      servicesSeconds: z.number().int().min(2).max(300).default(10),
      staleAfterSeconds: z.number().int().min(5).max(3_600).default(30),
    })
    .strict()
    .prefault({}),
  storage: z
    .object({
      mounts: z
        .array(
          z.string().max(4_096).refine((value) => isAbsolute(value), {
            message: "storage.mounts darf nur absolute Pfade enthalten.",
          }),
        )
        .max(20)
        .default(["/"]),
    })
    .strict()
    .prefault({}),
  services: servicesSchema,
  rateLimit: z
    .object({
      max: z.number().int().min(10).max(10_000).default(240),
      windowSeconds: z.number().int().min(10).max(3_600).default(60),
    })
    .strict()
    .prefault({}),
}).strict();

export type ServerDataConfig = z.infer<typeof serverDataConfigSchema>;
export type ServerDataServiceConfig = ServerDataConfig["services"][number];
export type ServerDataSystemdServiceConfig = Extract<ServerDataServiceConfig, { type: "systemd" }>;
export type ServerDataHttpServiceConfig = Extract<ServerDataServiceConfig, { type: "http" }>;

function repositoryRoot(): string {
  // config.ts liegt in src/ oder dist/; drei Ebenen nach oben ist die Repo-Wurzel.
  return resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
}

export function defaultServerDataConfigPath(): string {
  return join(repositoryRoot(), "config/server-data.local.json");
}

export function defaultServerDataEnvPath(): string {
  return join(repositoryRoot(), "config/server-data.env");
}

export function loadServerDataConfig(configPath: string = defaultServerDataConfigPath()): ServerDataConfig {
  let raw: string;
  try {
    raw = readFileSync(configPath, "utf8");
  } catch {
    throw new Error(`Serverdaten-Konfiguration nicht gefunden: ${configPath}. Vorlage: config/server-data.example.json`);
  }

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new Error(`Serverdaten-Konfiguration ist kein gültiges JSON: ${configPath}`);
  }

  const parsed = serverDataConfigSchema.safeParse(json);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.length > 0 ? issue.path.join(".") : "config"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Serverdaten-Konfiguration ist ungültig: ${details}`);
  }
  return parsed.data;
}

export function resolveServerDataToken(config: ServerDataConfig, env: NodeJS.ProcessEnv = process.env): string {
  const raw = env[config.auth.tokenEnv];
  const token = typeof raw === "string" ? raw.trim() : "";
  if (token.length < SERVER_DATA_TOKEN_MIN_LENGTH) {
    throw new Error(
      `Umgebungsvariable ${config.auth.tokenEnv} fehlt oder ist kürzer als ${SERVER_DATA_TOKEN_MIN_LENGTH} Zeichen.`,
    );
  }
  const hasControlCharacter = [...token].some((character) => {
    const code = character.codePointAt(0) ?? 0;
    return code < 0x20 || code === 0x7f;
  });
  if (/\s/.test(token) || hasControlCharacter) {
    throw new Error(`Umgebungsvariable ${config.auth.tokenEnv} darf keine Leerzeichen oder Steuerzeichen enthalten.`);
  }
  return token;
}

export function isLoopbackBindHost(host: string): boolean {
  const normalized = host.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (normalized === "localhost") return true;
  const family = isIP(normalized);
  if (family === 4) return normalized.startsWith("127.");
  if (family === 6) return normalized === "::1" || normalized === "0:0:0:0:0:0:0:1";
  return false;
}
