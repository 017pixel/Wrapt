import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  SERVER_DATA_TOKEN_MIN_LENGTH,
  isLoopbackBindHost,
  loadServerDataConfig,
  resolveServerDataToken,
  serverDataConfigSchema,
} from "./config.js";

const minimalConfig = { serverId: "heimserver-3070", displayName: "Heimserver 3070" };
const temporaryDirectories: string[] = [];

function temporaryDirectory(): string {
  const directory = mkdtempSync(join(tmpdir(), "wrapt-server-data-config-"));
  temporaryDirectories.push(directory);
  return directory;
}

function writeConfig(directory: string, content: string): string {
  const file = join(directory, "server-data.json");
  writeFileSync(file, content);
  return file;
}

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("Serverdaten-Konfiguration", () => {
  it("füllt alle Defaults bei minimaler Konfiguration", () => {
    const config = serverDataConfigSchema.parse(minimalConfig);

    expect(config.bind).toEqual({ host: "127.0.0.1", port: 4010 });
    expect(config.auth.tokenEnv).toBe("WRAPT_SERVER_DATA_TOKEN");
    expect(config.cors.allowedOrigins).toEqual([]);
    expect(config.refresh).toEqual({ metricsSeconds: 2, servicesSeconds: 10, staleAfterSeconds: 30 });
    expect(config.storage.mounts).toEqual(["/"]);
    expect(config.services).toEqual([]);
    expect(config.rateLimit).toEqual({ max: 240, windowSeconds: 60 });
  });

  it("akzeptiert die vollständige Beispielkonfiguration", () => {
    const config = serverDataConfigSchema.parse({
      ...minimalConfig,
      bind: { host: "0.0.0.0", port: 4100 },
      cors: { allowedOrigins: ["https://wrapt.example.ts.net"] },
      services: [
        { id: "wrapt", name: "Wrapt", type: "systemd", unit: "wrapt.service" },
        { id: "t3-code", name: "T3 Code", type: "http", url: "http://127.0.0.1:3773/" },
      ],
    });

    expect(config.bind).toEqual({ host: "0.0.0.0", port: 4100 });
    expect(config.services).toHaveLength(2);
    expect(config.services[0]).toMatchObject({ type: "systemd", scope: "user" });
    expect(config.services[1]).toMatchObject({ type: "http", url: "http://127.0.0.1:3773/" });
  });

  it("lehnt ungültige Ports ab", () => {
    for (const port of [0, 65_536, 3.5, -1]) {
      expect(() => serverDataConfigSchema.parse({ ...minimalConfig, bind: { port } })).toThrow();
    }
  });

  it("lehnt ungültige serverIds und fehlende Pflichtfelder ab", () => {
    expect(() => serverDataConfigSchema.parse({ ...minimalConfig, serverId: "Heimserver" })).toThrow();
    expect(() => serverDataConfigSchema.parse({ ...minimalConfig, serverId: "-server" })).toThrow();
    expect(() => serverDataConfigSchema.parse({ displayName: "Ohne ID" })).toThrow();
    expect(() => serverDataConfigSchema.parse({ serverId: "server" })).toThrow();
    expect(() => serverDataConfigSchema.parse({ ...minimalConfig, displayName: "" })).toThrow();
  });

  it("lehnt doppelte Service-IDs ab", () => {
    expect(() =>
      serverDataConfigSchema.parse({
        ...minimalConfig,
        services: [
          { id: "wrapt", name: "Wrapt", type: "systemd", unit: "wrapt.service" },
          { id: "wrapt", name: "Wrapt HTTP", type: "http", url: "http://127.0.0.1:3010/" },
        ],
      }),
    ).toThrow(/Doppelte Service-ID/);
  });

  it("lehnt ungültige URLs und Units ab", () => {
    for (const url of ["ftp://127.0.0.1/", "127.0.0.1:3773", "*"]) {
      expect(() =>
        serverDataConfigSchema.parse({
          ...minimalConfig,
          services: [{ id: "dienst", name: "Dienst", type: "http", url }],
        }),
      ).toThrow();
    }

    for (const unit of ["wrapt", "wrapt?.service", "wrapt.timer"]) {
      expect(() =>
        serverDataConfigSchema.parse({
          ...minimalConfig,
          services: [{ id: "dienst", name: "Dienst", type: "systemd", unit }],
        }),
      ).toThrow();
    }
  });

  it("akzeptiert nur absolute Einhängepunkte", () => {
    expect(() => serverDataConfigSchema.parse({ ...minimalConfig, storage: { mounts: ["/", "/home"] } })).not.toThrow();
    expect(() => serverDataConfigSchema.parse({ ...minimalConfig, storage: { mounts: ["home"] } })).toThrow();
  });

  it("lehnt Wildcard-Origins und Origins mit Pfad ab", () => {
    for (const origin of ["*", "https://wrapt.example.ts.net/app", "https://wrapt.example.ts.net?x=1", "https://user:pass@wrapt.example.ts.net"]) {
      expect(() => serverDataConfigSchema.parse({ ...minimalConfig, cors: { allowedOrigins: [origin] } })).toThrow();
    }
    expect(() =>
      serverDataConfigSchema.parse({ ...minimalConfig, cors: { allowedOrigins: ["https://wrapt.example.ts.net"] } }),
    ).not.toThrow();
    expect(() =>
      serverDataConfigSchema.parse({ ...minimalConfig, cors: { allowedOrigins: ["https://wrapt.example.ts.net/"] } }),
    ).not.toThrow();
  });

  it("kanonisiert erlaubte Origins für den exakten Browser-Vergleich", () => {
    const config = serverDataConfigSchema.parse({
      ...minimalConfig,
      cors: { allowedOrigins: ["https://Example.COM:443/"] },
    });
    expect(config.cors.allowedOrigins).toEqual(["https://example.com"]);
  });

  it("lehnt unbekannte Konfigurationsschlüssel ab", () => {
    expect(() =>
      serverDataConfigSchema.parse({
        ...minimalConfig,
        cors: { allowedOrigin: ["https://wrapt.example.ts.net"] },
      }),
    ).toThrow();
    expect(() => serverDataConfigSchema.parse({ ...minimalConfig, unbekannt: true })).toThrow();
  });

  it("lädt eine gültige Datei und meldet fehlende oder defekte Dateien klar", () => {
    const directory = temporaryDirectory();
    const file = writeConfig(directory, JSON.stringify({ ...minimalConfig, bind: { port: 4100 } }));
    expect(loadServerDataConfig(file).bind.port).toBe(4100);

    expect(() => loadServerDataConfig(join(directory, "fehlt.json"))).toThrow(/nicht gefunden/);

    const invalidJson = writeConfig(directory, "{");
    expect(() => loadServerDataConfig(invalidJson)).toThrow(/kein gültiges JSON/);

    const invalidConfig = writeConfig(directory, JSON.stringify({ serverId: "Oben", displayName: "" }));
    expect(() => loadServerDataConfig(invalidConfig)).toThrow(/ungültig/);
  });

  it("liest den Token ausschließlich aus der konfigurierten Umgebungsvariable", () => {
    const config = serverDataConfigSchema.parse(minimalConfig);
    const token = "a".repeat(SERVER_DATA_TOKEN_MIN_LENGTH);

    expect(resolveServerDataToken(config, { WRAPT_SERVER_DATA_TOKEN: `  ${token}  ` })).toBe(token);
    expect(() => resolveServerDataToken(config, {})).toThrow(/WRAPT_SERVER_DATA_TOKEN/);

    const shortToken = "s".repeat(SERVER_DATA_TOKEN_MIN_LENGTH - 1);
    let message = "";
    try {
      resolveServerDataToken(config, { WRAPT_SERVER_DATA_TOKEN: shortToken });
    } catch (error) {
      message = error instanceof Error ? error.message : "";
    }
    expect(message).toContain("24");
    expect(message).not.toContain(shortToken);

    const customEnvConfig = serverDataConfigSchema.parse({ ...minimalConfig, auth: { tokenEnv: "CUSTOM_TOKEN" } });
    expect(resolveServerDataToken(customEnvConfig, { CUSTOM_TOKEN: "b".repeat(24) })).toBe("b".repeat(24));
    expect(() => resolveServerDataToken(customEnvConfig, { WRAPT_SERVER_DATA_TOKEN: "c".repeat(24) })).toThrow();

    expect(() => resolveServerDataToken(config, { WRAPT_SERVER_DATA_TOKEN: "aaaa bbbb cccc dddd eeee ffff" })).toThrow(
      /Leerzeichen/,
    );
  });

  it("erkennt Loopback-Adressen für die Startwarnung", () => {
    expect(isLoopbackBindHost("127.0.0.1")).toBe(true);
    expect(isLoopbackBindHost("127.0.0.42")).toBe(true);
    expect(isLoopbackBindHost("localhost")).toBe(true);
    expect(isLoopbackBindHost("::1")).toBe(true);
    expect(isLoopbackBindHost("0.0.0.0")).toBe(false);
    expect(isLoopbackBindHost("100.64.0.10")).toBe(false);
    expect(isLoopbackBindHost("server-a.tailnet.ts.net")).toBe(false);
  });

  it("validiert die ausgelieferte Beispielkonfiguration", () => {
    const example = resolve(import.meta.dirname, "../../../config/server-data.example.json");
    expect(() => loadServerDataConfig(example)).not.toThrow();
  });
});
