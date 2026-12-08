import { describe, expect, it } from "vitest";
import {
  apiErrorSchema,
  createProjectFileRequestSchema,
  hermesClientMessageSchema,
  notificationPreferencesSchema,
  operationalMetricsSchema,
  panelTypeSchema,
  serverMetricsSchema,
  serverMetricHistorySampleSchema,
  skillEditorCreateRequestSchema,
  skillEditorGitCommitRequestSchema,
  skillEditorGitPreviewResponseSchema,
  skillEditorGitResponseSchema,
  skillEditorRenameRequestSchema,
  skillEditorTreeResponseSchema,
  skillEditorWriteRequestSchema,
  terminalWorkspaceSchema,
} from "./index.js";

describe("öffentliche API-Verträge", () => {
  it("ignoriert veraltete Benachrichtigungsfelder und erhält Push-Präferenzen", () => {
    const preferences = notificationPreferencesSchema.parse({
      legacyEnabled: false,
      legacyDurationSeconds: 9,
      pushEnabled: true,
      sources: { t3: { legacyChannel: false, push: true } },
    });
    expect(preferences).toEqual({
      pushEnabled: true,
      sources: {
        hermes: { push: false }, t3: { push: true }, opencode: { push: false },
        codex: { push: false }, claude: { push: false }, terminal: { push: false },
        wrapt: { push: true }, workbench: { push: true }, update: { push: false },
      },
    });
  });

  it("requires a correlatable error envelope", () => {
    expect(apiErrorSchema.safeParse({
      error: {
        code: "CONFLICT",
        message: "Konflikt",
        details: null,
        requestId: "request-1",
        retryable: false,
      },
    }).success).toBe(true);
    expect(apiErrorSchema.safeParse({ error: { code: "CONFLICT", message: "Konflikt" } }).success).toBe(false);
  });

  it("validates optimistic project-file versions", () => {
    expect(createProjectFileRequestSchema.parse({
      path: "src/app.ts",
      content: "export {};",
      overwrite: true,
      expectedVersion: "a".repeat(64),
    }).expectedVersion).toHaveLength(64);
    expect(createProjectFileRequestSchema.safeParse({
      path: "../secret",
      content: "x",
      overwrite: false,
    }).success).toBe(true);
    // Pfad-Containment bleibt eine serverseitige Dateisystemregel.
  });

  it("keeps legacy Notion and Browser nodes readable during migrations", () => {
    expect(panelTypeSchema.parse("notion")).toBe("notion");
    expect(panelTypeSchema.parse("browser")).toBe("browser");
  });

  it("validiert Hermes-Chat-Nachrichten", () => {
    expect(hermesClientMessageSchema.parse({ v: 1, type: "ping" })).toMatchObject({ type: "ping" });
  });


  it("akzeptiert alte Servermetriken und die neuen Engpassfelder", () => {
    const base = {
      cpuPercent: 5,
      memory: { usedBytes: 1, totalBytes: 4, availableBytes: 3 },
      disks: [],
      loadAverage: [1, 1, 1] as [number, number, number],
      temperatureCelsius: null,
      lastUpdated: new Date().toISOString(),
    };
    expect(serverMetricsSchema.parse(base).blocked).toBeUndefined();

    const current = serverMetricsSchema.parse({
      ...base,
      cpuBreakdown: { userPercent: 3, systemPercent: 2, iowaitPercent: 40, stealPercent: 0, idlePercent: 55 },
      pressure: {
        cpu: { some: { avg10: 1, avg60: 1, avg300: 1 }, full: null },
        io: { some: { avg10: 80, avg60: 40, avg300: 20 }, full: { avg10: 30, avg60: 20, avg300: 10 } },
        memory: { some: { avg10: 10, avg60: 5, avg300: 2 }, full: { avg10: 5, avg60: 2, avg300: 1 } },
      },
      swap: { usedBytes: 2, totalBytes: 8 },
      tmpfs: { usedBytes: 1, totalBytes: 7 },
      blocked: { count: 3, running: 2, threads: 100, top: [{ name: "Chromium", group: "Chromium", count: 2 }] },
      topProcesses: [{ pid: 1, name: "node", cpuPercent: 1, memoryBytes: 2, state: "D", group: "Node" }],
    });
    expect(current.cpuBreakdown?.iowaitPercent).toBe(40);
    expect(current.blocked?.count).toBe(3);
    expect(current.topProcesses[0]?.state).toBe("D");

    expect(serverMetricHistorySampleSchema.parse({
      timestamp: new Date().toISOString(),
      cpuPercent: 5,
      memoryPercent: 40,
      iowaitPercent: 30,
      loadPerCore: 2,
      blockedCount: 4,
      pressureIoSomeAvg10: 60,
      pressureMemoryFullAvg10: 10,
    }).blockedCount).toBe(4);
  });

  it("verwirft entfernte Preview-Paneltypen und unvollständige Metriken", () => {
    expect(panelTypeSchema.safeParse("preview").success).toBe(false);
    expect(operationalMetricsSchema.safeParse({ capturedAt: new Date().toISOString() }).success).toBe(false);
  });

  it("erzwingt Skill-Namen und Pflichtbeschreibung im Skill-Editor", () => {
    expect(skillEditorCreateRequestSchema.parse({ name: "mein-skill", description: "Beschreibung" }).name).toBe("mein-skill");
    expect(skillEditorCreateRequestSchema.safeParse({ name: "Mein Skill", description: "x" }).success).toBe(false);
    expect(skillEditorCreateRequestSchema.safeParse({ name: "skill", description: "" }).success).toBe(false);
    expect(skillEditorRenameRequestSchema.safeParse({ name: "alt", newName: "neu-2" }).success).toBe(true);
    expect(skillEditorRenameRequestSchema.safeParse({ name: "alt", newName: "../flucht" }).success).toBe(false);
  });

  it("verlangt den Erwartungswert beim Speichern und beschreibt Git-Ergebnisse vollständig", () => {
    expect(skillEditorWriteRequestSchema.safeParse({ path: "/root/AGENTS.md", content: "x" }).success).toBe(false);
    expect(skillEditorWriteRequestSchema.parse({ path: "/root/AGENTS.md", content: "x", expectedModifiedAt: null }).expectedModifiedAt).toBeNull();
    expect(skillEditorGitResponseSchema.safeParse({ committed: true, pushed: true, message: "feat: skill a hinzugefuegt", changedSkills: [{ name: "a", action: "hinzugefuegt" }], paths: ["skills/a"], errorTail: null, notice: null }).success).toBe(true);
    expect(skillEditorGitResponseSchema.safeParse({ committed: true, pushed: true, message: null, changedSkills: [{ name: "a", action: "added" }], paths: [], errorTail: null, notice: null }).success).toBe(false);
    expect(skillEditorGitPreviewResponseSchema.parse({
      branch: "main",
      changes: [{ name: "a", action: "geaendert" }],
      paths: ["skills/a"],
      newFiles: [],
      excludedPaths: [".env"],
      globalRulesChanged: false,
      diff: "--- a/skills/a/SKILL.md",
      diffTruncated: false,
      intent: "0123456789abcdef",
      errorTail: null,
      notice: null,
    }).paths).toEqual(["skills/a"]);
    expect(skillEditorGitCommitRequestSchema.safeParse({ intent: "kurz" }).success).toBe(false);
  });

  it("nimmt kaputte Verweise im Skill-Baum entgegen", () => {
    const tree = skillEditorTreeResponseSchema.parse({
      rootDirectory: "/root",
      agentsFile: null,
      skills: [{ name: "tot", path: "/root/skills/tot", description: null, modifiedAt: null, symlink: true, broken: true, files: [] }],
    });
    expect(tree.skills[0]?.broken).toBe(true);
  });

  it("migriert alte Terminal-Splits auf feste Pane-Plätze", () => {
    const first = "00000000-0000-4000-8000-000000000001";
    const second = "00000000-0000-4000-8000-000000000002";
    const parsed = terminalWorkspaceSchema.parse({
      version: 1,
      areas: {
        standalone: {
          id: "standalone",
          tabs: [
            { id: first, projectId: null, kind: "shell" },
            { id: second, projectId: null, kind: "shell" },
          ],
          activeTabId: first,
          splitTabId: second,
          splitSizes: [45, 55],
        },
      },
    });
    expect(parsed.areas.standalone).toMatchObject({ splitTabIds: [first, second] });
    expect(parsed.areas.standalone?.tabs.every((tab) => tab.initialCwd === null)).toBe(true);
  });
});
