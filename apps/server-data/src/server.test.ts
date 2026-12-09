import type { FastifyInstance } from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import { createCollector } from "./collector.js";
import type { ServerDataSource } from "./source.js";
import { SERVER_DATA_VERSION, serverDataConfigSchema } from "./config.js";
import {
  serverDataErrorSchema,
  serverDataHealthSchema,
  serverDataSnapshotSchema,
  type ServerDataErrorCode,
} from "./contracts.js";
import { createServer } from "./server.js";

const allowedOrigin = "https://wrapt.example.ts.net";
const token = "t".repeat(32);
const fixedTime = new Date("2026-12-09T12:00:00.000Z");

const config = serverDataConfigSchema.parse({
  serverId: "heimserver-3070",
  displayName: "Heimserver 3070",
  cors: { allowedOrigins: [allowedOrigin] },
  services: [{ id: "wrapt", name: "Wrapt", type: "systemd", unit: "wrapt.service" }],
});

const source: ServerDataSource = {
  readHostInfo: async () => ({
    hostname: "server-a",
    platform: "linux",
    distro: "Debian GNU/Linux",
    release: "12",
    kernel: "6.1.0",
    architecture: "x64",
    uptimeSeconds: 86_400,
  }),
  readCpuIdentity: async () => ({ brand: "AMD Ryzen 7", physicalCores: 8, logicalCores: 16 }),
  readCpuUsagePercent: async () => 12.5,
  readCpuTemperature: async () => 48,
  readMemory: async () => ({
    totalBytes: 34_359_738_368,
    usedBytes: 12_884_901_888,
    availableBytes: 21_474_836_480,
    swapTotalBytes: 8_589_934_592,
    swapUsedBytes: 0,
  }),
  readStorage: async () => [
    {
      mount: "/",
      filesystem: "/dev/sda2",
      type: "ext4",
      totalBytes: 1_000_000_000_000,
      usedBytes: 400_000_000_000,
      availableBytes: 600_000_000_000,
      usedPercent: 40,
    },
  ],
};

const apps: FastifyInstance[] = [];

async function createTestApp(overrides: { rateLimitMax?: number } = {}): Promise<FastifyInstance> {
  const serverConfig =
    overrides.rateLimitMax === undefined
      ? config
      : serverDataConfigSchema.parse({ ...config, rateLimit: { max: overrides.rateLimitMax, windowSeconds: 60 } });
  const collector = createCollector({
    config: serverConfig,
    source,
    now: () => fixedTime,
    checkServices: async (service) => ({
      id: service.id,
      name: service.name,
      type: service.type,
      state: "active",
      message: null,
      checkedAt: fixedTime.toISOString(),
    }),
  });
  const server = await createServer({ config: serverConfig, token, version: SERVER_DATA_VERSION, collector });
  apps.push(server);
  return server;
}

function errorCode(response: { json: () => unknown }): ServerDataErrorCode {
  return serverDataErrorSchema.parse(response.json()).error.code;
}

afterEach(async () => {
  for (const server of apps.splice(0)) {
    await server.close();
  }
});

describe("Serverdaten-Dienst", () => {
  it("liefert /healthz ohne Authentifizierung und ohne Hostdaten", async () => {
    const response = await (await createTestApp()).inject({ method: "GET", url: "/healthz" });

    expect(response.statusCode).toBe(200);
    expect(serverDataHealthSchema.parse(response.json())).toMatchObject({
      status: "ok",
      version: SERVER_DATA_VERSION,
    });
    expect(response.body).not.toContain("server-a");
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["referrer-policy"]).toBe("no-referrer");
    expect(response.headers["content-security-policy"]).toBe("default-src 'none'");
    expect(response.headers["content-type"]).toContain("application/json");
  });

  it("verlangt für /api/v1/status ein gültiges Bearer-Token", async () => {
    const missing = await (await createTestApp()).inject({ method: "GET", url: "/api/v1/status" });
    expect(missing.statusCode).toBe(401);
    expect(missing.headers["www-authenticate"]).toBe('Bearer realm="wrapt-server-data"');
    expect(errorCode(missing)).toBe("UNAUTHORIZED");
    expect(serverDataErrorSchema.parse(missing.json()).error.requestId.length).toBeGreaterThan(0);

    const wrong = await (await createTestApp()).inject({
      method: "GET",
      url: "/api/v1/status",
      headers: { authorization: `Bearer ${"x".repeat(32)}` },
    });
    expect(wrong.statusCode).toBe(401);

    const multipleSpaces = await (await createTestApp()).inject({
      method: "GET",
      url: "/api/v1/status",
      headers: { authorization: `Bearer  ${token}` },
    });
    expect(multipleSpaces.statusCode).toBe(401);
  });

  it("liefert mit gültigem Token einen Snapshot", async () => {
    const response = await (await createTestApp()).inject({
      method: "GET",
      url: "/api/v1/status",
      headers: { authorization: `Bearer ${token}` },
    });

    expect(response.statusCode).toBe(200);
    const snapshot = serverDataSnapshotSchema.parse(response.json());
    expect(snapshot.server.id).toBe("heimserver-3070");
    expect(snapshot.services[0]?.state).toBe("active");
    expect(response.headers["cache-control"]).toBe("no-store");
  });

  it("erlaubt konfigurierte Origins und setzt Vary", async () => {
    const response = await (await createTestApp()).inject({
      method: "GET",
      url: "/healthz",
      headers: { origin: allowedOrigin },
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers["access-control-allow-origin"]).toBe(allowedOrigin);
    expect(response.headers.vary).toBe("Origin");
  });

  it("weist unbekannte Origins mit 403 zurück", async () => {
    const response = await (await createTestApp()).inject({
      method: "GET",
      url: "/healthz",
      headers: { origin: "https://fremd.example" },
    });

    expect(response.statusCode).toBe(403);
    expect(errorCode(response)).toBe("CORS_ORIGIN_FORBIDDEN");
  });

  it("beantwortet Preflight für erlaubte Origins", async () => {
    const response = await (await createTestApp()).inject({
      method: "OPTIONS",
      url: "/api/v1/status",
      headers: { origin: allowedOrigin },
    });

    expect(response.statusCode).toBe(204);
    expect(response.headers["access-control-allow-origin"]).toBe(allowedOrigin);
    expect(response.headers["access-control-allow-methods"]).toBe("GET, HEAD, OPTIONS");
    expect(response.headers["access-control-allow-headers"]).toBe("Authorization, Content-Type");
    expect(response.headers["access-control-max-age"]).toBe("600");
    expect(response.headers.vary).toBe("Origin");
  });

  it("weist Preflight für unbekannte Origins zurück", async () => {
    const response = await (await createTestApp()).inject({
      method: "OPTIONS",
      url: "/api/v1/status",
      headers: { origin: "https://fremd.example" },
    });

    expect(response.statusCode).toBe(403);
    expect(errorCode(response)).toBe("CORS_ORIGIN_FORBIDDEN");
  });

  it("lehnt andere Methoden mit 405 und Allow-Header ab", async () => {
    const response = await (await createTestApp()).inject({ method: "POST", url: "/api/v1/status" });

    expect(response.statusCode).toBe(405);
    expect(response.headers.allow).toBe("GET, HEAD, OPTIONS");
    expect(errorCode(response)).toBe("METHOD_NOT_ALLOWED");
    expect(response.headers["cache-control"]).toBe("no-store");
  });

  it("liefert für unbekannte Pfade einen Fehler im einheitlichen Format", async () => {
    const response = await (await createTestApp()).inject({ method: "GET", url: "/unbekannt" });

    expect(response.statusCode).toBe(404);
    expect(errorCode(response)).toBe("NOT_FOUND");
    expect(serverDataErrorSchema.parse(response.json()).error.message.length).toBeGreaterThan(0);
  });

  it("begrenzt Anfragen und nimmt /healthz aus", async () => {
    const limited = await createTestApp({ rateLimitMax: 10 });
    for (let index = 0; index < 10; index += 1) {
      const response = await limited.inject({ method: "GET", url: "/api/v1/status" });
      expect(response.statusCode).toBe(401);
    }
    const blocked = await limited.inject({ method: "GET", url: "/api/v1/status" });
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json()).toMatchObject({ statusCode: 429, error: "Too Many Requests" });

    for (let index = 0; index < 12; index += 1) {
      const health = await limited.inject({ method: "GET", url: "/healthz" });
      expect(health.statusCode).toBe(200);
    }
  });

  it("zählt früh abgewiesene 405-Requests zum Rate Limit", async () => {
    const limited = await createTestApp({ rateLimitMax: 10 });
    for (let index = 0; index < 10; index += 1) {
      const response = await limited.inject({ method: "POST", url: "/api/v1/status" });
      expect(response.statusCode).toBe(405);
    }
    const blocked = await limited.inject({ method: "POST", url: "/api/v1/status" });
    expect(blocked.statusCode).toBe(429);
  });

  it("zählt CORS-403 zum Rate Limit", async () => {
    const limited = await createTestApp({ rateLimitMax: 10 });
    for (let index = 0; index < 10; index += 1) {
      const response = await limited.inject({
        method: "GET",
        url: "/api/v1/status",
        headers: { origin: "https://not-allowed.example" },
      });
      expect(response.statusCode).toBe(403);
    }
    const blocked = await limited.inject({
      method: "GET",
      url: "/api/v1/status",
      headers: { origin: "https://not-allowed.example" },
    });
    expect(blocked.statusCode).toBe(429);
  });

  it("zählt OPTIONS zum Rate Limit und setzt CORS auf der 429-Antwort", async () => {
    const limited = await createTestApp({ rateLimitMax: 10 });
    for (let index = 0; index < 10; index += 1) {
      const response = await limited.inject({
        method: "OPTIONS",
        url: "/api/v1/status",
        headers: { origin: allowedOrigin },
      });
      expect(response.statusCode).toBe(204);
    }
    const blocked = await limited.inject({
      method: "OPTIONS",
      url: "/api/v1/status",
      headers: { origin: allowedOrigin },
    });
    expect(blocked.statusCode).toBe(429);
    expect(blocked.headers["access-control-allow-origin"]).toBe(allowedOrigin);
  });

  it("setzt CORS-Header auch auf einer 429-Antwort", async () => {
    const limited = await createTestApp({ rateLimitMax: 10 });
    for (let index = 0; index < 10; index += 1) {
      const response = await limited.inject({
        method: "GET",
        url: "/api/v1/status",
        headers: { origin: allowedOrigin },
      });
      expect(response.statusCode).toBe(401);
    }
    const blocked = await limited.inject({
      method: "GET",
      url: "/api/v1/status",
      headers: { origin: allowedOrigin },
    });
    expect(blocked.statusCode).toBe(429);
    expect(blocked.headers["access-control-allow-origin"]).toBe(allowedOrigin);
  });
});
