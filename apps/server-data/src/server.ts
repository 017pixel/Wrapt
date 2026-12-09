import { randomUUID } from "node:crypto";
import rateLimit from "@fastify/rate-limit";
import Fastify, {
  type FastifyInstance,
  type FastifyReply,
  type FastifyRequest,
  type FastifyServerOptions,
} from "fastify";
import { createTokenVerifier } from "./auth.js";
import { createCollector, type Collector } from "./collector.js";
import type { ServerDataConfig } from "./config.js";
import {
  serverDataErrorSchema,
  serverDataHealthSchema,
  type ServerDataError,
  type ServerDataErrorCode,
  type ServerDataHealth,
} from "./contracts.js";

const ALLOWED_METHODS = "GET, HEAD, OPTIONS";

export interface CreateServerOptions {
  config: ServerDataConfig;
  token: string;
  version: string;
  logger?: FastifyServerOptions["logger"];
  collector?: Pick<Collector, "getSnapshot">;
}

function setSecurityHeaders(reply: FastifyReply): void {
  reply.header("Cache-Control", "no-store");
  reply.header("X-Content-Type-Options", "nosniff");
  reply.header("Referrer-Policy", "no-referrer");
  reply.header("Content-Security-Policy", "default-src 'none'");
}

function errorBody(request: FastifyRequest, code: ServerDataErrorCode, message: string): ServerDataError {
  return serverDataErrorSchema.parse({
    error: { code, message, requestId: String(request.id) },
  });
}

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

function isHealthRequest(url: string): boolean {
  return url === "/healthz" || url.startsWith("/healthz?");
}

export async function createServer(options: CreateServerOptions): Promise<FastifyInstance> {
  const { config } = options;
  const app = Fastify({
    logger: options.logger ?? false,
    genReqId: () => randomUUID(),
  });

  const verifier = createTokenVerifier(options.token);
  const collector = options.collector ?? createCollector({ config });
  const allowedOrigins = new Set(config.cors.allowedOrigins);

  const setCorsHeaders = (request: FastifyRequest, reply: FastifyReply): void => {
    const origin = request.headers.origin;
    if (typeof origin === "string" && origin !== "" && allowedOrigins.has(origin)) {
      reply.header("Access-Control-Allow-Origin", origin);
      reply.header("Vary", "Origin");
    }
  };

  // Zuerst registrieren und den Limiter im globalen Hook selbst aufrufen:
  // So zählt auch ein vor der Token- oder Methodenprüfung abgewiesener
  // Request (403/405/OPTIONS) zum Rate Limit.
  await app.register(rateLimit, {
    global: false,
    max: config.rateLimit.max,
    timeWindow: config.rateLimit.windowSeconds * 1_000,
    allowList: (request) => isHealthRequest(request.url),
  });
  const checkRateLimit = app.createRateLimit();

  // Sicherheitsheader, Rate Limit, CORS, Preflight und Methoden.
  app.addHook("onRequest", async (request, reply) => {
    setSecurityHeaders(reply);

    const limit = await checkRateLimit(request);
    if (!limit.isAllowed && limit.isExceeded) {
      reply.header("Retry-After", String(Math.max(1, limit.ttlInSeconds)));
      return reply.status(429).send({
        statusCode: 429,
        error: "Too Many Requests",
        message: "Zu viele Anfragen. Bitte später erneut versuchen.",
      });
    }

    const origin = request.headers.origin;
    const hasOrigin = typeof origin === "string" && origin !== "";
    if (hasOrigin) {
      if (!allowedOrigins.has(origin)) {
        return reply
          .status(403)
          .send(errorBody(request, "CORS_ORIGIN_FORBIDDEN", "Diese Herkunft ist für den Serverdaten-Dienst nicht freigegeben."));
      }
      setCorsHeaders(request, reply);
    }

    if (request.method === "OPTIONS") {
      if (hasOrigin) {
        reply.header("Access-Control-Allow-Methods", ALLOWED_METHODS);
        reply.header("Access-Control-Allow-Headers", "Authorization, Content-Type");
        reply.header("Access-Control-Max-Age", "600");
      }
      return reply.status(204).send();
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      reply.header("Allow", ALLOWED_METHODS);
      return reply
        .status(405)
        .send(errorBody(request, "METHOD_NOT_ALLOWED", "Diese Methode ist für den Serverdaten-Dienst nicht erlaubt."));
    }
    return undefined;
  });

  // Auch Antworten des Rate-Limiters und frühe Fehler brauchen Header/CORS.
  app.addHook("onSend", async (request, reply, payload) => {
    setSecurityHeaders(reply);
    setCorsHeaders(request, reply);
    return payload;
  });

  app.get("/healthz", async (_request, reply) => {
    const body: ServerDataHealth = serverDataHealthSchema.parse({
      status: "ok",
      version: options.version,
      uptimeSeconds: roundOneDecimal(process.uptime()),
      timestamp: new Date().toISOString(),
    });
    return reply.header("Cache-Control", "no-store").send(body);
  });

  app.get("/api/v1/status", async (request, reply) => {
    if (!verifier.verify(request.headers.authorization)) {
      reply.header("WWW-Authenticate", 'Bearer realm="wrapt-server-data"');
      return reply
        .status(401)
        .send(errorBody(request, "UNAUTHORIZED", "Für diesen Endpunkt ist ein gültiges Bearer-Token erforderlich."));
    }

    const snapshot = await collector.getSnapshot();
    return reply.header("Cache-Control", "no-store").send(snapshot);
  });

  app.setNotFoundHandler((request, reply) =>
    reply.status(404).send(errorBody(request, "NOT_FOUND", "Der Endpunkt wurde nicht gefunden.")),
  );

  app.setErrorHandler((error, request, reply) => {
    app.log.error({ err: error, requestId: request.id }, "Unbehandelter Fehler im Serverdaten-Dienst");
    return reply.status(500).send(errorBody(request, "INTERNAL", "Interner Fehler des Serverdaten-Dienstes."));
  });

  return app;
}
