import { describe, expect, it, vi } from "vitest";
import type { ServerDataHttpServiceConfig, ServerDataSystemdServiceConfig } from "./config.js";
import { checkHttpService, checkSystemdService, createServiceChecker } from "./services.js";

const systemdService: ServerDataSystemdServiceConfig = {
  id: "wrapt",
  name: "Wrapt",
  type: "systemd",
  unit: "wrapt.service",
  scope: "user",
};

const httpService: ServerDataHttpServiceConfig = {
  id: "t3-code",
  name: "T3 Code",
  type: "http",
  url: "http://127.0.0.1:3773/",
};

function stdoutFor(state: string): { stdout: string; failed: boolean } {
  return { stdout: state, failed: state !== "active" };
}

describe("systemd-Dienstprüfung", () => {
  it("bildet die systemd-Zustände korrekt ab", async () => {
    const cases = [
      { output: "active", state: "active", message: null },
      { output: "inactive", state: "inactive", message: "systemd: inactive" },
      { output: "deactivating", state: "inactive", message: "systemd: deactivating" },
      { output: "failed", state: "error", message: "systemd: failed" },
      { output: "activating", state: "unknown", message: "systemd: activating" },
      { output: "", state: "unknown", message: "systemd: Abfrage fehlgeschlagen." },
    ];

    for (const testCase of cases) {
      const result = await checkSystemdService(systemdService, {
        platform: "linux",
        runCommand: async () => stdoutFor(testCase.output),
      });
      expect(result).toEqual({ state: testCase.state, message: testCase.message });
    }
  });

  it("nutzt --user nur für User-Units", async () => {
    const runCommand = vi.fn(async () => stdoutFor("active"));
    await checkSystemdService(systemdService, { platform: "linux", runCommand });
    expect(runCommand).toHaveBeenCalledWith("systemctl", ["--user", "is-active", "wrapt.service"], 3_000);

    await checkSystemdService({ ...systemdService, scope: "system" }, { platform: "linux", runCommand });
    expect(runCommand).toHaveBeenLastCalledWith("systemctl", ["is-active", "wrapt.service"], 3_000);
  });

  it("meldet außerhalb von Linux unknown, ohne systemctl aufzurufen", async () => {
    const runCommand = vi.fn(async () => stdoutFor("active"));
    const result = await checkSystemdService(systemdService, { platform: "darwin", runCommand });
    expect(result.state).toBe("unknown");
    expect(runCommand).not.toHaveBeenCalled();
  });

  it("meldet bei einem Ausführungsfehler unknown", async () => {
    const result = await checkSystemdService(systemdService, {
      platform: "linux",
      runCommand: async () => {
        throw new Error("timeout");
      },
    });
    expect(result).toEqual({ state: "unknown", message: "systemd: Abfrage fehlgeschlagen." });
  });
});

describe("HTTP-Dienstprüfung", () => {
  it("wertet 2xx und 3xx als active", async () => {
    for (const status of [200, 204, 302]) {
      const result = await checkHttpService(httpService, { fetchImpl: async () => ({ status }) });
      expect(result).toEqual({ state: "active", message: null });
    }
  });

  it("wertet andere Statuscodes als error mit Statuscode", async () => {
    const result = await checkHttpService(httpService, { fetchImpl: async () => ({ status: 500 }) });
    expect(result).toEqual({ state: "error", message: "HTTP 500" });
  });

  it("gibt den Response-Body nach dem Statuscheck frei", async () => {
    const cancel = vi.fn(async () => {});
    const result = await checkHttpService(httpService, {
      fetchImpl: async () => ({ status: 200, body: { cancel } }),
    });
    expect(result.state).toBe("active");
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it("sendet GET mit manueller Weiterleitung", async () => {
    const fetchImpl = vi.fn(async (url: string, init: { method: "GET"; redirect: "manual"; signal: AbortSignal }) => {
      expect(url).toBe(httpService.url);
      expect(init.method).toBe("GET");
      expect(init.redirect).toBe("manual");
      expect(init.signal).toBeInstanceOf(AbortSignal);
      return { status: 200 };
    });

    await checkHttpService(httpService, { fetchImpl });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("meldet Zeitüberschreitungen als unknown", async () => {
    const result = await checkHttpService(httpService, {
      fetchImpl: async () => {
        const error = new Error("aborted");
        error.name = "TimeoutError";
        throw error;
      },
    });
    expect(result).toEqual({ state: "unknown", message: "Zeitüberschreitung nach 5 s." });
  });

  it("meldet Netzwerkfehler als error", async () => {
    const result = await checkHttpService(httpService, {
      fetchImpl: async () => {
        throw new Error("ECONNREFUSED");
      },
    });
    expect(result).toEqual({ state: "error", message: "Dienst nicht erreichbar." });
  });
});

describe("Service-Checker", () => {
  it("ergänzt Metadaten und Messzeit", async () => {
    const now = new Date("2026-12-09T12:00:00.000Z");
    const checker = createServiceChecker({
      platform: "linux",
      runCommand: async () => stdoutFor("active"),
      now: () => now,
    });

    const result = await checker(systemdService);
    expect(result).toEqual({
      id: "wrapt",
      name: "Wrapt",
      type: "systemd",
      state: "active",
      message: null,
      checkedAt: now.toISOString(),
    });
  });
});
