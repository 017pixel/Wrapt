import { test, expect } from "@playwright/test";

const origin = (process.env.WRAPT_E2E_URL ?? `http://127.0.0.1:${process.env.WRAPT_E2E_PORT ?? "3010"}`).replace(/\/$/, "");
const identity = process.env.WRAPT_E2E_USER ?? "user@example.com";

test.describe("E2E-Isolation", () => {
  test("liefert Registry-Backup-Metriken", async ({ request }) => {
    test.skip(Boolean(process.env.WRAPT_E2E_URL), "Der Isolationstest gilt für den vom Launcher gestarteten Server.");
    const headers = { "tailscale-user-login": identity };

    const metricsResponse = await request.get(`${origin}/api/v1/system/operational-metrics`, { headers });
    expect(metricsResponse.ok()).toBe(true);
    const metrics = await metricsResponse.json() as {
      websocket: { bridges: Array<{ label: string }> };
      extensions: { backup: { available: boolean; lastError: string | null } };
    };
    expect(metrics.websocket.bridges.map((bridge) => bridge.label)).toEqual(expect.any(Array));
    expect(metrics.extensions.backup.lastError).toBeNull();
  });
});
