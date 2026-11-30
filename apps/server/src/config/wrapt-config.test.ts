import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { userInfo } from "node:os";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { loadWraptConfig, persistCodexResetHistorySettings, persistUsageMonitoring, readCodexResetHistorySettings, readUsageMonitoring, wraptConfigSchema, type WraptConfig } from "./wrapt-config.js";
import { persistHermesEnabled, readHermesEnabled } from "./hermes-config.js";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");

function exampleConfig(): WraptConfig {
  return wraptConfigSchema.parse(JSON.parse(readFileSync(join(repositoryRoot, "config/wrapt.example.json"), "utf8")) as unknown);
}

describe("Workbench-Preview-Konfiguration", () => {
  it("verwendet plattformgerechte Instanznamen statt des Hostnamens und erlaubt eigene Beschriftungen", () => {
    const defaultName = process.platform === "darwin"
      ? "MacBook"
      : process.platform === "linux"
        ? "Linux Server"
        : process.platform === "win32"
          ? "Windows Server"
          : "Wrapt";
    const config = exampleConfig();
    expect(config.system.instanceName).toBe(defaultName);

    const legacy = config as unknown as Record<string, unknown>;
    const system = legacy.system as Record<string, unknown>;
    delete system.instanceName;
    expect(wraptConfigSchema.parse(legacy).system.instanceName).toBe(defaultName);
    expect(wraptConfigSchema.parse({ ...legacy, system: { ...system, instanceName: "  Server A  " } }).system.instanceName).toBe("Server A");
  });

  it("deaktiviert lokalen Loopback-Zugriff standardmäßig und bezieht den OS-Namen", () => {
    const config = exampleConfig();
    expect(config.security.localLoopbackTrust).toBe(false);
    expect(config.security.localUsername).toBe(userInfo().username.trim() || "local-user");

    const legacy = config as unknown as Record<string, unknown>;
    delete legacy.security;
    expect(wraptConfigSchema.parse(legacy).security).toMatchObject({
      localLoopbackTrust: false,
      localUsername: userInfo().username.trim() || "local-user",
    });
  });

  it("hält den Wrapt-Plugins-Pfad zentral und optional", () => {
    expect(exampleConfig().plugins.wraptPluginsSkillPath).toBeUndefined();
    expect(exampleConfig().plugins.creatorSkillPath).toBeUndefined();
    const config = exampleConfig() as unknown as Record<string, unknown>;
    delete config.plugins;
    expect(wraptConfigSchema.parse(config).plugins).toEqual({});
    expect(() => wraptConfigSchema.parse({ ...config, plugins: { creatorSkillPath: "relativ/SKILL.md" } })).toThrowError();
    expect(() => wraptConfigSchema.parse({ ...config, plugins: { wraptPluginsSkillPath: "relativ/SKILL.md" } })).toThrowError();
  });

  it("hält den Terminal-Socket optional und verlangt einen absoluten Pfad", () => {
    expect(exampleConfig().terminal.socketPath).toBeUndefined();
    const config = exampleConfig();
    config.terminal.socketPath = "/run/user/1000/wrapt/tmux.sock";
    expect(wraptConfigSchema.parse(config).terminal.socketPath).toBe("/run/user/1000/wrapt/tmux.sock");
    config.terminal.socketPath = "relativ/tmux.sock";
    expect(() => wraptConfigSchema.parse(config)).toThrowError();
  });

  it("lädt fehlende Hermes- und OpenCode-Web-Konfiguration mit sicheren Defaults", () => {
    expect(exampleConfig().opencodeWeb.enabled).toBe(false);

    const config = exampleConfig() as unknown as Record<string, unknown>;
    delete config.hermes;
    delete config.opencodeWeb;
    const parsed = wraptConfigSchema.parse(config);
    expect(parsed.hermes).toMatchObject({ enabled: false, host: "127.0.0.1", port: 9119, proxyPrefix: "/hermes" });
    expect(parsed.opencodeWeb).toMatchObject({ enabled: false, host: "127.0.0.1", port: 3774, serviceUnit: "opencode-web.service" });
  });

  it("erzwingt Loopback und einen freien Hermes-Port", () => {
    const nonLoopback = exampleConfig();
    nonLoopback.hermes.host = "0.0.0.0";
    expect(() => wraptConfigSchema.parse(nonLoopback)).toThrowError(/Loopback/);

    const collision = exampleConfig();
    collision.hermes.port = collision.t3.port;
    expect(() => wraptConfigSchema.parse(collision)).toThrowError(/Hermes-Port/);

    const openCodeNonLoopback = exampleConfig();
    openCodeNonLoopback.opencodeWeb.host = "0.0.0.0";
    expect(() => wraptConfigSchema.parse(openCodeNonLoopback)).toThrowError(/OpenCode Web/);

    const openCodeCollision = exampleConfig();
    openCodeCollision.opencodeWeb.port = openCodeCollision.t3.port;
    expect(() => wraptConfigSchema.parse(openCodeCollision)).toThrowError(/OpenCode-Web-Port/);

    const invalidPrefix = exampleConfig();
    invalidPrefix.hermes.proxyPrefix = "hermes";
    expect(() => wraptConfigSchema.parse(invalidPrefix)).toThrowError();
  });

  it("akzeptiert getrennte interne und öffentliche Slot-Ports", () => {
    expect(wraptConfigSchema.parse(exampleConfig()).previews).toMatchObject({
      allowedProjectPorts: [1234, 1223, 8000, 8080, 8888, 4444, 1233, 6000, 6060, 4040, ...Array.from({ length: 40 }, (_, i) => 16000 + i)],
      slotPorts: Array.from({ length: 60 }, (_, i) => 3901 + i),
      publicPorts: [...Array.from({ length: 12 }, (_, i) => 8451 + i), ...Array.from({ length: 48 }, (_, i) => 8511 + i)],
    });
  });

  it("erzwingt eindeutige Projektports ohne Kollision mit Workbench-Diensten", () => {
    const duplicate = exampleConfig();
    duplicate.previews.allowedProjectPorts[1] = duplicate.previews.allowedProjectPorts[0]!;
    expect(() => wraptConfigSchema.parse(duplicate)).toThrowError(/Projektports müssen eindeutig/);

    const collision = exampleConfig();
    collision.previews.allowedProjectPorts[0] = collision.t3.port;
    expect(() => wraptConfigSchema.parse(collision)).toThrowError(/kollidiert mit einem Workbench-Dienst/);
  });

  it("weist Kollisionen zwischen Preview, T3 und Workbench-HTTPS zurück", () => {
    const overlap = exampleConfig();
    overlap.previews.publicPorts[0] = overlap.previews.slotPorts[0]!;
    expect(() => wraptConfigSchema.parse(overlap)).toThrowError(/nicht überschneiden/);

    const t3Collision = exampleConfig();
    t3Collision.previews.slotPorts[0] = t3Collision.t3.port;
    expect(() => wraptConfigSchema.parse(t3Collision)).toThrowError(/T3 Code/);

    const workbenchCollision = exampleConfig();
    workbenchCollision.previews.publicPorts[0] = workbenchCollision.tailscale.httpsPort;
    expect(() => wraptConfigSchema.parse(workbenchCollision)).toThrowError(/Workbench-HTTPS-Port/);
  });
});

describe("Limitüberwachung in der Config", () => {
  const directories: string[] = [];
  const baseConfig = () => {
    const config = exampleConfig() as unknown as Record<string, unknown>;
    delete config.usage;
    return config;
  };

  function createConfigDirectory(config: unknown): string {
    const directory = mkdtempSync(join(tmpdir(), "workbench-usage-config-"));
    directories.push(directory);
    writeFileSync(join(directory, "wrapt.local.json"), JSON.stringify(config, null, 2), "utf8");
    return directory;
  }

  afterEach(() => {
    for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true });
  });

  it("überwacht alle Werkzeuge, wenn der Abschnitt fehlt", () => {
    expect(readUsageMonitoring(createConfigDirectory(baseConfig()))).toEqual({ codex: true, opencode: true, claude: true });
  });

  it("übernimmt gesetzte Werte aus der Config", () => {
    const config = { ...baseConfig(), usage: { monitoring: { codex: true, opencode: true, claude: false } } };
    expect(readUsageMonitoring(createConfigDirectory(config))).toEqual({ codex: true, opencode: true, claude: false });
  });

  it("schreibt die Limitüberwachung und lässt übrige Werte unverändert", () => {
    const directory = createConfigDirectory(baseConfig());
    persistUsageMonitoring(directory, { codex: false, opencode: true, claude: true });
    expect(readUsageMonitoring(directory)).toEqual({ codex: false, opencode: true, claude: true });
    expect(loadWraptConfig(directory).paths.projectsRoot).toBe(exampleConfig().paths.projectsRoot);
  });

  it("schreibt den optionalen Hermes-Schalter ohne übrige Config zu verlieren", () => {
    const directory = createConfigDirectory(baseConfig());
    persistHermesEnabled(directory, true);
    expect(readHermesEnabled(directory)).toBe(true);
    persistHermesEnabled(directory, false);
    expect(readHermesEnabled(directory)).toBe(false);
    expect(loadWraptConfig(directory).paths.projectsRoot).toBe(exampleConfig().paths.projectsRoot);
  });

  it("deaktiviert die optionale Tibo-Historie standardmäßig", () => {
    expect(readCodexResetHistorySettings(createConfigDirectory(baseConfig()))).toEqual({ enabled: false });
  });

  it("liest und schreibt die Tibo-Historie getrennt von der Limitüberwachung", () => {
    const directory = createConfigDirectory({ ...baseConfig(), usage: { monitoring: { codex: false, opencode: true, claude: true }, codexResetHistory: { enabled: true } } });
    expect(readCodexResetHistorySettings(directory)).toEqual({ enabled: true });
    persistCodexResetHistorySettings(directory, { enabled: false });
    expect(readCodexResetHistorySettings(directory)).toEqual({ enabled: false });
    expect(readUsageMonitoring(directory)).toEqual({ codex: false, opencode: true, claude: true });
  });
});
