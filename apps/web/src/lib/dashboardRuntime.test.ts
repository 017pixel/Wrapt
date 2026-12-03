import { describe, expect, it } from "vitest";
import type { Project, TerminalSession } from "@wrapt/contracts";
import { groupDashboardRuntime } from "./dashboardRuntime";

const session = (value: Partial<TerminalSession> = {}): TerminalSession => ({
  id: "00000000-0000-4000-8000-000000000001",
  runtimeId: "00000000-0000-4000-8000-000000000002",
  kind: "shell",
  mode: "agent",
  projectId: "alpha",
  cwd: "/home/tester/projects/alpha",
  pid: 456,
  cols: 120,
  rows: 32,
  status: "running",
  createdAt: "2026-07-31T10:00:00.000Z",
  updatedAt: "2026-07-31T10:01:00.000Z",
  exitCode: null,
  exitSignal: null,
  supervisor: "tmux",
  managed: true,
  connectedClients: 1,
  ...value,
});

describe("groupDashboardRuntime", () => {
  it("gruppiert Sessions nach Projekt und behält nicht zugeordnete Arbeit sichtbar", () => {
    const groups = groupDashboardRuntime(
      [session(), session({ id: "00000000-0000-4000-8000-000000000003", projectId: null, status: "starting" })],
      [{ id: "alpha", name: "Alpha" } as Project],
    );

    expect(groups).toHaveLength(2);
    expect(groups[0]).toMatchObject({ key: "alpha", projectName: "Alpha", sessions: [{ status: "running" }] });
    expect(groups[1]).toMatchObject({ key: "__unassigned__", projectName: "Ohne Projekt", sessions: [{ status: "starting" }] });
  });

  it("sortiert Terminal-Sessions nach aktivem Status und dann nach Aktualisierungszeit", () => {
    const groups = groupDashboardRuntime([
      session({ id: "00000000-0000-4000-8000-000000000003", status: "exited", updatedAt: "2026-07-31T10:03:00.000Z" }),
      session({ id: "00000000-0000-4000-8000-000000000004", status: "running", updatedAt: "2026-07-31T10:00:00.000Z" }),
    ], []);

    expect(groups[0]?.sessions.map((item) => item.status)).toEqual(["running", "exited"]);
  });
});
