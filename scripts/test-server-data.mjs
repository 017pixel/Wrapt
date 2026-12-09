#!/usr/bin/env node
// Echter Netzwerktest für den Serverdaten-Dienst.
// Startet zwei Instanzen von apps/server-data/dist/index.js auf freien Ports,
// jeweils mit eigener temporärer Config und eigenem Token. Baut selbst nichts;
// Voraussetzung ist ein vorheriger `pnpm --filter @wrapt/server-data build`.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";

const REPO_ROOT = resolve(import.meta.dirname, "..");
const ENTRYPOINT = join(REPO_ROOT, "apps/server-data/dist/index.js");
const WRAPT_HEALTH_URL = "http://127.0.0.1:3010/api/v1/health";
const ALLOWED_ORIGIN = "http://allowed.wrapt.test";
const BLOCKED_ORIGIN = "http://blocked.wrapt.test";
const TOKEN_REALM = 'Bearer realm="wrapt-server-data"';

const delay = (milliseconds) => new Promise((resolveDelay) => setTimeout(resolveDelay, milliseconds));

/** Wartet höchstens `milliseconds`; der Timer wird danach immer freigegeben. */
async function withTimeout(promise, milliseconds) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((resolveTimeout) => {
        timer = setTimeout(() => resolveTimeout({ timeout: true }), milliseconds);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

function freePort() {
  return new Promise((resolvePort, reject) => {
    const server = createServer();
    server.unref();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close((error) => (error ? reject(error) : resolvePort(port)));
    });
  });
}

/** Zwei garantiert verschiedene freie Ports. */
async function freePorts(count) {
  const ports = new Set();
  while (ports.size < count) ports.add(await freePort());
  return [...ports];
}

async function request(url, options = {}) {
  const response = await fetch(url, {
    redirect: "manual",
    signal: AbortSignal.timeout(5_000),
    ...options,
  });
  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // Kein JSON — der Aufrufer prüft den Status separat.
  }
  return { status: response.status, headers: response.headers, json, text };
}

function bearer(token) {
  return { authorization: `Bearer ${token}` };
}

function buildConfig(spec) {
  return {
    serverId: `test-${spec.name}`,
    displayName: `Testserver ${spec.name.toUpperCase()}`,
    bind: { host: "127.0.0.1", port: spec.port },
    auth: { tokenEnv: spec.tokenEnv },
    cors: { allowedOrigins: [ALLOWED_ORIGIN] },
    refresh: { metricsSeconds: 1, servicesSeconds: 2, staleAfterSeconds: 30 },
    storage: { mounts: ["/"] },
    services: [],
    rateLimit: { max: 240, windowSeconds: 60 },
  };
}

async function startInstance(spec, directory) {
  spec.configPath = join(directory, `${spec.name}.json`);
  spec.baseUrl = `http://127.0.0.1:${spec.port}`;
  spec.url = (path) => `${spec.baseUrl}${path}`;
  spec.stdout = "";
  spec.stderr = "";
  await writeFile(spec.configPath, `${JSON.stringify(buildConfig(spec), null, 2)}\n`);

  spec.child = spawn(process.execPath, [ENTRYPOINT], {
    cwd: REPO_ROOT,
    env: {
      ...process.env,
      NODE_ENV: "test",
      WRAPT_SERVER_DATA_CONFIG: spec.configPath,
      [spec.tokenEnv]: spec.token,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  spec.child.stdout.on("data", (chunk) => { spec.stdout += chunk; });
  spec.child.stderr.on("data", (chunk) => { spec.stderr += chunk; });
  spec.spawnError = null;
  spec.child.once("error", (error) => { spec.spawnError = error; });
  spec.exit = new Promise((resolveExit) => {
    // "close" statt "exit": Erst danach sind stdout/stderr vollständig gelesen,
    // was für die Token-Prüfung am Ende nötig ist.
    spec.child.once("close", (code, signal) => resolveExit({ code, signal }));
  });

  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    if (spec.spawnError) throw spec.spawnError;
    if (spec.child.exitCode !== null) {
      throw new Error(`${spec.name} wurde vorzeitig beendet (Code ${spec.child.exitCode}).\n${spec.stderr}${spec.stdout}`);
    }
    try {
      if ((await request(spec.url("/healthz"))).status === 200) return;
    } catch {
      // Server noch nicht bereit.
    }
    await delay(150);
  }
  throw new Error(`${spec.name} ist nicht rechtzeitig gestartet.\n${spec.stderr}${spec.stdout}`);
}

async function stopInstance(spec, signal) {
  if (spec.child.exitCode !== null) return spec.exit;
  spec.child.kill(signal);
  const result = await withTimeout(spec.exit, 10_000);
  if (result.timeout) {
    spec.child.kill("SIGKILL");
    throw new Error(`${spec.name} hat auf ${signal} nicht reagiert.`);
  }
  return result;
}

function assertIsoTimestamp(value, label) {
  assert.equal(typeof value, "string", `${label} ist kein String.`);
  assert.ok(!Number.isNaN(Date.parse(value)), `${label} ist kein ISO-Zeitstempel: ${value}`);
}

function assertNullableNumber(value, label) {
  assert.ok(value === null || typeof value === "number", `${label} ist weder Zahl noch null: ${value}`);
}

/** Prüft die Pflichtfelder des Snapshots aus der Spezifikation. */
function assertSnapshot(snapshot, spec) {
  assert.equal(snapshot.schemaVersion, 1, "schemaVersion muss 1 sein.");
  assert.ok(["online", "degraded"].includes(snapshot.status), `Unerwarteter Status: ${snapshot.status}`);

  assert.equal(snapshot.server.id, `test-${spec.name}`, "server.id folgt nicht der Config.");
  assert.equal(snapshot.server.name, `Testserver ${spec.name.toUpperCase()}`);
  assert.ok(snapshot.server.hostname.length > 0, "server.hostname fehlt.");
  assert.ok(snapshot.server.platform.length > 0, "server.platform fehlt.");
  assert.equal(typeof snapshot.server.uptimeSeconds, "number");
  assert.ok(snapshot.server.uptimeSeconds >= 0);

  assert.equal(typeof snapshot.cpu, "object");
  assert.ok(snapshot.cpu !== null, "cpu fehlt.");
  assertNullableNumber(snapshot.cpu.usagePercent, "cpu.usagePercent");
  assertNullableNumber(snapshot.cpu.physicalCores, "cpu.physicalCores");
  assertNullableNumber(snapshot.cpu.logicalCores, "cpu.logicalCores");
  assertNullableNumber(snapshot.cpu.temperatureCelsius, "cpu.temperatureCelsius");
  assert.ok(Array.isArray(snapshot.cpu.loadAverage), "cpu.loadAverage fehlt.");
  assert.equal(snapshot.cpu.loadAverage.length, 3, "cpu.loadAverage braucht drei Werte.");
  for (const value of snapshot.cpu.loadAverage) assert.equal(typeof value, "number");
  assertIsoTimestamp(snapshot.cpu.sampledAt, "cpu.sampledAt");

  assert.equal(typeof snapshot.memory, "object");
  assert.ok(snapshot.memory !== null, "memory fehlt.");
  for (const key of ["totalBytes", "usedBytes", "availableBytes", "swapTotalBytes", "swapUsedBytes"]) {
    assertNullableNumber(snapshot.memory[key], `memory.${key}`);
  }
  assertIsoTimestamp(snapshot.memory.sampledAt, "memory.sampledAt");

  assert.ok(Array.isArray(snapshot.storage), "storage ist kein Array.");
  for (const entry of snapshot.storage) {
    assert.equal(typeof entry.mount, "string");
    assert.equal(typeof entry.totalBytes, "number");
    assert.equal(typeof entry.usedBytes, "number");
    assert.equal(typeof entry.availableBytes, "number");
    assert.equal(typeof entry.usedPercent, "number");
  }
  if (snapshot.storage.length === 0) {
    assert.equal(snapshot.status, "degraded", "Leerer Speicher muss degraded liefern.");
    assert.ok(snapshot.warnings.length > 0, "Leerer Speicher braucht eine Warnung.");
  }

  assert.ok(Array.isArray(snapshot.services), "services ist kein Array.");
  assert.equal(snapshot.services.length, 0, "Ohne konfigurierte Dienste muss services leer sein.");

  assertIsoTimestamp(snapshot.generatedAt, "generatedAt");
  assert.equal(snapshot.refreshSeconds, 1);
  assert.equal(snapshot.staleAfterSeconds, 30);
  assert.ok(Array.isArray(snapshot.warnings), "warnings ist kein Array.");
  assert.ok(snapshot.warnings.length <= 20, "warnings darf maximal 20 Einträge haben.");
  for (const warning of snapshot.warnings) assert.equal(typeof warning, "string");
}

function assertSecurityHeaders(headers, label) {
  assert.equal(headers.get("cache-control"), "no-store", `${label}: Cache-Control fehlt.`);
  assert.equal(headers.get("x-content-type-options"), "nosniff", `${label}: nosniff fehlt.`);
  assert.equal(headers.get("referrer-policy"), "no-referrer", `${label}: Referrer-Policy fehlt.`);
  assert.equal(headers.get("content-security-policy"), "default-src 'none'", `${label}: CSP fehlt.`);
}

test("Serverdaten-Dienst: echter Netzwerktest mit zwei Instanzen", async (t) => {
  assert.ok(
    existsSync(ENTRYPOINT),
    `Gebaute App fehlt: ${ENTRYPOINT}\nZuerst bauen: pnpm --filter @wrapt/server-data build`,
  );

  const wraptWasRunning = await request(WRAPT_HEALTH_URL)
    .then((response) => response.status === 200)
    .catch(() => false);
  if (!wraptWasRunning) {
    t.diagnostic("Wrapt läuft nicht auf 127.0.0.1:3010 — Parallelbetrieb wird übersprungen.");
  }

  const directory = await mkdtemp(join(tmpdir(), "wrapt-server-data-test-"));
  const ports = await freePorts(2);
  const specs = [
    { name: "a", port: ports[0], tokenEnv: "WRAPT_SERVER_DATA_TEST_TOKEN_A", token: randomBytes(32).toString("base64url") },
    { name: "b", port: ports[1], tokenEnv: "WRAPT_SERVER_DATA_TEST_TOKEN_B", token: randomBytes(32).toString("base64url") },
  ];

  try {
    for (const spec of specs) {
      await startInstance(spec, directory);
    }
    t.diagnostic(`Beide Instanzen gestartet: ${ports.join(", ")}.`);

    for (const spec of specs) {
      const health = await request(spec.url("/healthz"));
      assert.equal(health.status, 200, `${spec.name}: /healthz ist nicht erreichbar.`);
      assert.equal(health.json.status, "ok");
      assert.equal(typeof health.json.version, "string");
      assert.ok(health.json.version.length > 0);
      assert.equal(typeof health.json.uptimeSeconds, "number");
      assertIsoTimestamp(health.json.timestamp, "healthz.timestamp");
      assertSecurityHeaders(health.headers, `/healthz ${spec.name}`);
    }
    t.diagnostic("/healthz antwortet bei beiden Instanzen ohne Auth.");

    const [a, b] = specs;
    const unauth = await request(a.url("/api/v1/status"));
    assert.equal(unauth.status, 401, "Ohne Token muss 401 kommen.");
    assert.equal(unauth.json.error.code, "UNAUTHORIZED");
    assert.ok(unauth.json.error.requestId.length > 0, "requestId fehlt.");
    assert.equal(unauth.headers.get("www-authenticate"), TOKEN_REALM);
    assertSecurityHeaders(unauth.headers, "401");

    const wrong = await request(a.url("/api/v1/status"), { headers: bearer(randomBytes(32).toString("base64url")) });
    assert.equal(wrong.status, 401, "Falsches Token muss 401 liefern.");

    const foreign = await request(a.url("/api/v1/status"), { headers: bearer(b.token) });
    assert.equal(foreign.status, 401, "Das Token der anderen Instanz darf nicht gelten.");

    const basic = await request(a.url("/api/v1/status"), { headers: { authorization: `Basic ${a.token}` } });
    assert.equal(basic.status, 401, "Nur das Bearer-Schema ist erlaubt.");

    const queryToken = await request(a.url(`/api/v1/status?token=${encodeURIComponent(a.token)}`));
    assert.equal(queryToken.status, 401, "Ein Token in der Query darf nicht akzeptiert werden.");

    const corsUnauthorized = await request(a.url("/api/v1/status"), { headers: { origin: ALLOWED_ORIGIN } });
    assert.equal(corsUnauthorized.status, 401);
    assert.equal(corsUnauthorized.headers.get("access-control-allow-origin"), ALLOWED_ORIGIN);
    t.diagnostic("Auth: 401 ohne, mit falschem, fremdem, Basic- und Query-Token; CORS auch auf 401.");

    const authorized = await request(a.url("/api/v1/status"), { headers: bearer(a.token) });
    assert.equal(authorized.status, 200, "Gültiges Token muss 200 liefern.");
    assert.match(authorized.headers.get("content-type") ?? "", /^application\/json; charset=utf-8$/);
    assertSecurityHeaders(authorized.headers, "/api/v1/status");
    assert.ok(!authorized.text.includes(a.token), "Das Token darf nicht in der Antwort stehen.");
    assertSnapshot(authorized.json, a);
    t.diagnostic("Snapshot entspricht den Pflichtfeldern.");

    const bStatus = await request(b.url("/api/v1/status"), { headers: bearer(b.token) });
    assert.equal(bStatus.status, 200, "Die zweite Instanz muss mit ihrem Token antworten.");
    assertSnapshot(bStatus.json, b);
    t.diagnostic("Beide Instanzen liefern unabhängig gültige Snapshots.");

    const head = await request(a.url("/api/v1/status"), { method: "HEAD", headers: bearer(a.token) });
    assert.equal(head.status, 200, "HEAD muss wie GET antworten, ohne Body.");
    assert.equal(head.text, "", "HEAD darf keinen Body liefern.");

    const missing = await request(a.url("/gibt-es-nicht"));
    assert.equal(missing.status, 404);
    assert.equal(missing.json.error.code, "NOT_FOUND");
    t.diagnostic("HEAD und 404 im echten Netzwerk geprüft.");

    const corsAllowed = await request(a.url("/api/v1/status"), {
      headers: { ...bearer(a.token), origin: ALLOWED_ORIGIN },
    });
    assert.equal(corsAllowed.status, 200);
    assert.equal(corsAllowed.headers.get("access-control-allow-origin"), ALLOWED_ORIGIN);
    assert.match(corsAllowed.headers.get("vary") ?? "", /origin/i);

    const corsBlocked = await request(a.url("/api/v1/status"), {
      headers: { ...bearer(a.token), origin: BLOCKED_ORIGIN },
    });
    assert.equal(corsBlocked.status, 403, "Nicht erlaubter Origin muss 403 liefern.");
    assert.equal(corsBlocked.json.error.code, "CORS_ORIGIN_FORBIDDEN");

    const preflight = await request(a.url("/api/v1/status"), {
      method: "OPTIONS",
      headers: {
        origin: ALLOWED_ORIGIN,
        "access-control-request-method": "GET",
        "access-control-request-headers": "Authorization",
      },
    });
    assert.equal(preflight.status, 204, "Preflight muss 204 liefern.");
    assert.equal(preflight.headers.get("access-control-allow-origin"), ALLOWED_ORIGIN);
    assert.match(preflight.headers.get("access-control-allow-methods") ?? "", /GET/);
    assert.match(preflight.headers.get("access-control-allow-methods") ?? "", /HEAD/);
    assert.match(preflight.headers.get("access-control-allow-methods") ?? "", /OPTIONS/);
    assert.match(preflight.headers.get("access-control-allow-headers") ?? "", /Authorization/i);
    assert.equal(preflight.headers.get("access-control-max-age"), "600");
    assert.equal(preflight.headers.get("access-control-allow-credentials"), null);
    t.diagnostic("CORS erlaubt, verboten und Preflight korrekt.");

    const post = await request(a.url("/api/v1/status"), { method: "POST", headers: bearer(a.token) });
    assert.equal(post.status, 405, "POST muss 405 liefern.");
    assert.equal(post.json.error.code, "METHOD_NOT_ALLOWED");
    assert.match(post.headers.get("allow") ?? "", /GET/);
    assert.match(post.headers.get("allow") ?? "", /HEAD/);
    assert.match(post.headers.get("allow") ?? "", /OPTIONS/);
    t.diagnostic("POST ist mit 405 und Allow-Header gesperrt.");

    if (wraptWasRunning) {
      const wraptHealth = await request(WRAPT_HEALTH_URL);
      assert.equal(wraptHealth.status, 200, "Wrapt muss während des Parallelbetriebs erreichbar bleiben.");
      for (const spec of specs) {
        const health = await request(spec.url("/healthz"));
        assert.equal(health.status, 200, `${spec.name} läuft nicht parallel zu Wrapt.`);
      }
      t.diagnostic("Parallelbetrieb mit Wrapt auf 127.0.0.1:3010 geprüft.");
    }

    const shutdownA = await stopInstance(a, "SIGTERM");
    const shutdownB = await stopInstance(b, "SIGINT");
    assert.equal(shutdownA.code, 0, `Instanz a wurde nicht sauber beendet (Signal ${shutdownA.signal}).`);
    assert.equal(shutdownB.code, 0, `Instanz b wurde nicht sauber beendet (Signal ${shutdownB.signal}).`);
    t.diagnostic("Beide Instanzen beenden sich auf SIGTERM/SIGINT sauber.");

    for (const spec of specs) {
      const logs = `${spec.stdout}\n${spec.stderr}`;
      for (const secret of specs.map((entry) => entry.token)) {
        assert.ok(!logs.includes(secret), `${spec.name}: Ein Token ist in stdout/stderr gelandet.`);
      }
    }
    t.diagnostic("Kein Token in stdout/stderr.");
  } finally {
    for (const spec of specs) {
      if (spec.child && spec.child.exitCode === null) {
        spec.child.kill("SIGKILL");
        await withTimeout(spec.exit, 2_000);
      }
    }
    await rm(directory, { recursive: true, force: true });
  }
});
