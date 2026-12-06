import { mkdtemp, mkdir, realpath, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { discoverClaudeProfilePaths } from "./profile-discovery.js";

async function setup() {
  const root = await mkdtemp(join(tmpdir(), "wrapt-claude-profiles-"));
  const home = join(root, "home");
  const profiles = join(root, "profiles");
  await mkdir(home, { recursive: true });
  await mkdir(join(profiles, "claude", "arbeitsprofil"), { recursive: true });
  await mkdir(join(home, ".claude"), { recursive: true });
  await mkdir(join(home, ".claude-work"), { recursive: true });
  await mkdir(join(home, ".claude-zwei"), { recursive: true });
  return { root, home, profiles };
}

describe("discoverClaudeProfilePaths", () => {
  it("findet Standardprofil, benannte Profile und frühere Wrapt-Speicher", async () => {
    const { home, profiles } = await setup();
    const paths = await discoverClaudeProfilePaths({ homeDirectory: home, profilesRoot: profiles });
    const expected = await Promise.all([
      realpath(join(home, ".claude")),
      realpath(join(home, ".claude-work")),
      realpath(join(home, ".claude-zwei")),
      realpath(join(profiles, "claude", "arbeitsprofil")),
    ]);
    expect(paths.sort()).toEqual(expected.sort());
  });

  it("liest zusätzliche Claude-Homes aus T3-Provider-Instanzen", async () => {
    const { root, home } = await setup();
    const t3Home = join(root, "t3-claude");
    await mkdir(t3Home, { recursive: true });
    const settingsPath = join(root, "settings.json");
    await writeFile(settingsPath, JSON.stringify({
      providerInstances: {
        claudeAgent: { driver: "claudeAgent", homePath: t3Home },
        codex: { driver: "codex", homePath: "/sollte/ignoriert/werden" },
      },
    }));

    const paths = await discoverClaudeProfilePaths({ homeDirectory: home, t3SettingsPath: settingsPath });
    expect(paths).toContain(await realpath(t3Home));
    expect(paths).not.toContain("/sollte/ignoriert/werden");
  });

  it("fasst Symlinks auf dasselbe Profil zusammen", async () => {
    const { home, profiles } = await setup();
    await symlink(join(home, ".claude-work"), join(profiles, "claude", "verknuepft"));
    const paths = await discoverClaudeProfilePaths({ homeDirectory: home, profilesRoot: profiles });
    const work = await realpath(join(home, ".claude-work"));
    expect(paths.filter((path) => path === work)).toHaveLength(1);
  });
});
