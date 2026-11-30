import { beforeEach, describe, expect, it } from "vitest";
import { applyHostCapabilities } from "../lib/hostCapabilities";
import { PageRouteRegistry } from "./pageRouteRegistry";
import {
  legacyHostRoutes,
  legacyPageAliases,
  legacyPageRouteOwners,
  registerLegacyPageRoutes,
} from "./legacyPageRoutes";

const expectedPublicPatterns = [
  "/",
  "/claude",
  "/code-editor",
  "/codex",
  "/files",
  "/gallery",
  "/hermes-agent",
  "/ki-skills",
  "/opencode",
  "/plugins",
  "/plugins/maker",
  "/plugins/tool/:pluginSlug",
  "/plugins/view/:pluginSlug",
  "/previews",
  "/previews/live",
  "/projects",
  "/projects/:projectId",
  "/settings",
  "/t3-code",
  "/terminal",
  "/terminal/fenster/:runtimeId",
  "/usage",
];

function createRegistry(): PageRouteRegistry {
  const registry = new PageRouteRegistry();
  registerLegacyPageRoutes(registry);
  return registry;
}

describe("Legacy Page-/Route-Built-ins", () => {
  beforeEach(() => applyHostCapabilities({ opencodeWeb: true, hermes: true }));

  it("registriert 15 Owner, 20 Pages und 20 Routes", () => {
    const registry = createRegistry();
    const snapshot = registry.getSnapshot();

    expect(legacyPageRouteOwners).toHaveLength(15);
    expect(snapshot.pages).toHaveLength(20);
    expect(snapshot.routes).toHaveLength(20);
    expect(new Set(snapshot.pages.map((page) => page.ownerId)).size).toBe(15);
  });

  it("lässt OpenCode Web ohne Serverfreigabe aus den Routen", () => {
    applyHostCapabilities({ opencodeWeb: false, hermes: true });
    const registry = createRegistry();

    expect(registry.matchRoute("/opencode")).toBeUndefined();
    expect(registry.getSnapshot().routes).toHaveLength(19);
  });

  it("lässt Hermes ohne Serverfreigabe aus Routen und Pages", () => {
    applyHostCapabilities({ opencodeWeb: true, hermes: false });
    const registry = createRegistry();

    expect(registry.matchRoute("/hermes-agent")).toBeUndefined();
    expect(registry.getSnapshot().routes).toHaveLength(19);
    expect(registry.getSnapshot().pages).toHaveLength(19);
  });

  it("bildet alle öffentlichen URL-Muster ohne Host-Wildcard ab", () => {
    const registry = createRegistry();
    const patterns = registry
      .getSnapshot()
      .routes.flatMap((route) => [
        route.value.contribution.path,
        ...(route.value.contribution.aliases ?? []),
      ])
      .sort();

    expect(patterns).toEqual(expectedPublicPatterns);
    expect(patterns).not.toContain("*");
    for (const removed of ["/orbit", "/workbench", "/orbit/notizen", "/orbit/previews", "/previews/gruppe/team", "/previews/fenster/team"]) {
      expect(registry.matchRoute(removed)).toBeUndefined();
    }

    expect(registry.matchRoute("/gallery")?.route.contributionId).toBe(
      "wrapt.files.route.main",
    );
    expect(
      registry.matchRoute("/gallery")?.route.value.runtime.aliasBehavior,
    ).toBe("redirect-to-canonical");
    expect(registry.matchRoute("/plugins/tool/mein-plugin")).toMatchObject({
      alias: true,
      route: { contributionId: "wrapt.plugins.route.runtime" },
    });
  });

  it("hält App Shell und 404 als zwei explizite Host-Routen", () => {
    expect(legacyHostRoutes).toEqual([
      {
        id: "app-shell",
        kind: "layout",
        path: null,
        boundary: "app-shell",
      },
      {
        id: "not-found",
        kind: "fallback",
        path: "*",
        boundary: "deferred-route",
      },
    ]);
    expect(20 + legacyHostRoutes.length).toBe(22);
  });

  it("bewahrt Eager-Dashboard, Lazy-Chunks und Stale-Chunk-Recovery", () => {
    const pages = createRegistry().getSnapshot().pages;
    const eager = pages.filter((page) => page.value.runtime.loading === "eager");
    const lazy = pages.filter((page) => page.value.runtime.loading === "lazy");
    const lazyChunks = new Set(lazy.map((page) => page.value.runtime.chunkId));

    expect(eager.map((page) => page.contributionId)).toEqual([
      "wrapt.dashboard.page.main",
    ]);
    expect(lazy).toHaveLength(19);
    expect(lazyChunks).toEqual(
      new Set([
        "cli-terminal",
        "file-manager",
        "hermes",
        "preview-live",
        "project-detail",
        "projects",
        "plugins",
        "settings",
        "skill-editor",
        "terminal",
        "tool-route",
        "usage",
      ]),
    );
    expect(lazy.every((page) => page.value.runtime.recovery === "stale-chunk"))
      .toBe(true);
  });

  it("bindet exakt die bestehenden Prefetch-Präfixe", () => {
    const prefixes = createRegistry()
      .getSnapshot()
      .routes.flatMap((route) =>
        route.value.runtime.prefetchPathPrefix === undefined
          ? []
          : [route.value.runtime.prefetchPathPrefix],
      );

    expect(new Set(prefixes).size).toBe(18);
    expect(prefixes).toHaveLength(19);
    expect(prefixes.filter((prefix) => prefix === "/terminal")).toHaveLength(2);
  });

  it("bewahrt Shell, Persistenz, Boundaries und mobile Route-Metadaten", () => {
    const routes = createRegistry().getSnapshot().routes;
    const standalone = routes.filter(
      (route) => route.value.contribution.shell === "standalone",
    );
    const fullBleed = routes.filter(
      (route) => route.value.contribution.shell === "full-bleed",
    );

    expect(standalone).toHaveLength(2);
    expect(standalone.every((route) => !route.value.contribution.persistent))
      .toBe(true);
    expect(
      routes
        .filter((route) => route.value.contribution.shell !== "standalone")
        .every((route) => route.value.contribution.persistent),
    ).toBe(true);
    expect(fullBleed.map((route) => route.value.contribution.path).sort()).toEqual([
    ]);
    expect(
      routes.every((route) => route.value.runtime.boundary === "deferred-route"),
    ).toBe(true);
    expect(
      routes.filter((route) => route.value.contribution.mobileNavigation),
    ).toHaveLength(15);
  });

  it("hält alle 15 Preference-IDs als stabile Aliase", () => {
    const registry = createRegistry();

    expect(Object.keys(legacyPageAliases)).toHaveLength(15);
    for (const pageId of Object.values(legacyPageAliases)) {
      expect(registry.getPage(pageId)).toBeDefined();
    }
  });

  it("löst Eager- und Lazy-Export-Bindungen auf", async () => {
    const registry = createRegistry();
    const dashboard = registry.getPage("wrapt.dashboard.page.main")!;

    await expect(dashboard.value.runtime.load()).resolves.toHaveProperty(
      dashboard.value.runtime.exportName,
    );
  });
});
