// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render as renderWithTestingLibrary, screen, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { MemoryRouter } from "react-router";
import type { Panel, Project } from "@wrapt/contracts";
import { projectBoundCodeServerProxyUrl, projectBoundCodeServerUrl } from "./ToolPanel";
import { ToolPanel } from "./ToolPanel";
import { RouteActivityProvider } from "../lib/routeActivity";
import { useLayoutStore } from "../stores/layout";

// Diese Suite prüft Werkzeug-Routing; xterms Canvas wird separat verifiziert.
vi.mock("./terminal/TerminalArea", () => ({ TerminalArea: () => null }));

const queryClients = new Set<QueryClient>();

function render(ui: Parameters<typeof renderWithTestingLibrary>[0]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(["projects"], { projects: [] });
  queryClients.add(client);
  return renderWithTestingLibrary(ui, {
    wrapper: ({ children }) => createElement(MemoryRouter, null, createElement(QueryClientProvider, { client, children })),
  });
}

afterEach(() => {
  cleanup();
  queryClients.forEach((client) => client.clear());
  queryClients.clear();
});

describe("project-bound code-server URLs", () => {
  it("always includes the validated project folder", () => {
    const path = "/home/user/projects/Wrapt";
    expect(projectBoundCodeServerProxyUrl(path)).toBe("/editor/?folder=%2Fhome%2Fuser%2Fprojects%2FWrapt");
    expect(projectBoundCodeServerUrl("https://server.example/editor/", path)).toBe("https://server.example/editor/?folder=%2Fhome%2Fuser%2Fprojects%2FWrapt");
  });
});

describe("eigenständige Werkzeugansichten", () => {
  it("lädt die serverweite T3-Instanz auch ohne Projektzuordnung über den gemeinsamen Proxy", () => {
    const panel = { id: "panel-t3-code", type: "t3-code", projectId: null, previewId: null, reloadKey: 0 } satisfies Panel;

    render(createElement(ToolPanel, { panel, project: undefined, isFocused: true }));

    expect(screen.getByTitle("T3 Code").getAttribute("src")).toBe("/t3");
    expect(screen.queryByText("Projektdaten werden geladen…")).toBeNull();
  });

  it("behält das T3-iframe auch in einer geparkten Route", () => {
    const project = {
      id: "wrapt", name: "Wrapt", description: "Workbench", path: "/tmp/wrapt", enabled: true, sortOrder: 1,
      availability: "available", activity: { lastWorkbenchUseAt: null, lastFilesystemChangeAt: null, lastGitCommitAt: null, effectiveAt: null },
      previews: [], links: { t3Code: "https://t3.example.test", codeServer: null },
    } satisfies Project;
    const panel = { id: "standalone-t3-code", type: "t3-code", projectId: project.id, previewId: null, reloadKey: 0 } satisfies Panel;
    const renderTool = (active: boolean) => createElement(RouteActivityProvider, {
      active,
      children: createElement(ToolPanel, { panel, project, isFocused: active, standalone: true }),
    });

    const { rerender } = render(renderTool(false));
    const firstFrame = screen.getByTitle("T3 Code");
    expect(firstFrame).toBeInstanceOf(HTMLIFrameElement);

    rerender(renderTool(true));

    expect(screen.getByTitle("T3 Code")).toBe(firstFrame);
  });

  it("zeigt auf der eigenständigen T3-Seite keinen schwebenden Aktionsknopf", () => {
    const project = {
      id: "wrapt", name: "Wrapt", description: "Workbench", path: "/tmp/wrapt", enabled: true, sortOrder: 1,
      availability: "available", activity: { lastWorkbenchUseAt: null, lastFilesystemChangeAt: null, lastGitCommitAt: null, effectiveAt: null },
      previews: [], links: { t3Code: "https://t3.example.test", codeServer: null },
    } satisfies Project;
    const panel = { id: "standalone-t3-code", type: "t3-code", projectId: project.id, previewId: null, reloadKey: 0 } satisfies Panel;

    render(createElement(ToolPanel, { panel, project, isFocused: true, standalone: true }));

    expect(screen.getByTitle("T3 Code").getAttribute("src")).toBe("/t3");
    expect(screen.queryByRole("button", { name: "Werkzeugaktionen" })).toBeNull();
    expect(document.querySelector(".panel-standalone-actions")).toBeNull();
  });

  it("zeigt im eingebetteten Standalone-Editor keinen schwebenden Aktionsknopf", () => {
    const project = {
      id: "wrapt", name: "Wrapt", description: "Workbench", path: "/tmp/wrapt", enabled: true, sortOrder: 1,
      availability: "available", activity: { lastWorkbenchUseAt: null, lastFilesystemChangeAt: null, lastGitCommitAt: null, effectiveAt: null },
      previews: [], links: { t3Code: null, codeServer: "https://editor.example.test" },
    } satisfies Project;
    const panel = { id: "standalone-code-server", type: "code-server", projectId: project.id, previewId: null, reloadKey: 0 } satisfies Panel;

    render(createElement(ToolPanel, { panel, project, isFocused: true, standalone: true, codeServerMode: "embedded", codeServerState: "active" }));

    expect(screen.getByTitle("Editor").getAttribute("src")).toBe("/editor/?folder=%2Ftmp%2Fwrapt");
    expect(screen.getByTitle("Editor").getAttribute("allow")).toBe("clipboard-read 'self'; clipboard-write 'self'");
    expect(screen.queryByRole("button", { name: "Editor-Aktionen" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Werkzeugaktionen" })).toBeNull();
    expect(document.querySelector(".panel-standalone-actions")).toBeNull();
  });

});

describe("Code-Server-Verfügbarkeit", () => {
  const project = {
    id: "wrapt", name: "Wrapt", description: "Workbench", path: "/tmp/wrapt", enabled: true, sortOrder: 1,
    availability: "available", activity: { lastWorkbenchUseAt: null, lastFilesystemChangeAt: null, lastGitCommitAt: null, effectiveAt: null },
    previews: [], links: { t3Code: null, codeServer: "https://editor.example.test" },
  } satisfies Project;

  it.each(["standalone", "panel"])("zeigt bei ausgefallenem Dienst in %s keinen iframe", (surface) => {
    const panel = { id: `${surface}-code-server`, type: "code-server", projectId: project.id, previewId: null, reloadKey: 0 } satisfies Panel;
    render(createElement(ToolPanel, {
      panel, project, isFocused: true, codeServerMode: "embedded", codeServerState: "error",
      standalone: surface === "standalone", minimal: surface === "panel",
    }));

    expect(screen.getByText(/Code-Server läuft auf diesem Gerät nicht/)).not.toBeNull();
    expect(screen.queryByTitle("Editor")).toBeNull();
  });
});

describe("fehlende Projektzuordnung", () => {
  it("öffnet bei fehlender Code-Server-Zuordnung die Projektauswahl", () => {
    const panel = { id: "panel-code-server", type: "code-server", projectId: null, previewId: null, reloadKey: 0 } satisfies Panel;
    render(createElement(ToolPanel, { panel, project: undefined, isFocused: true }));
    expect(screen.getByText("Projektzuordnung fehlt")).not.toBeNull();
    expect(screen.getByRole("link", { name: "Projekt auswählen" }).getAttribute("href")).toBe("/projects");
  });
});

describe("T3-Einbettung über den Proxy", () => {
  function t3Project(): Project {
    return {
      id: "wrapt", name: "Wrapt", description: "Workbench", path: "/tmp/wrapt", enabled: true, sortOrder: 1,
      availability: "available", activity: { lastWorkbenchUseAt: null, lastFilesystemChangeAt: null, lastGitCommitAt: null, effectiveAt: null },
      previews: [], links: { t3Code: "https://t3.example.test", codeServer: null },
    };
  }

  it("bettet T3 same-origin über /t3 ein, damit Zurück im iframe bleibt", () => {
    const project = t3Project();
    const panel = { id: "standalone-t3-code", type: "t3-code", projectId: project.id, previewId: null, reloadKey: 0 } satisfies Panel;

    render(createElement(ToolPanel, { panel, project, isFocused: true, standalone: true }));

    expect(screen.getByTitle("T3 Code").getAttribute("src")).toBe("/t3");
  });

  it("hängt den T3-Threadpfad an den Proxy an", () => {
    const project = t3Project();
    const panel = { id: "standalone-t3-code", type: "t3-code", projectId: project.id, previewId: null, reloadKey: 0, t3Path: "/env-1/thread-1" } satisfies Panel;

    render(createElement(ToolPanel, { panel, project, isFocused: true, standalone: true }));

    expect(screen.getByTitle("T3 Code").getAttribute("src")).toBe("/t3/env-1/thread-1");
  });

});

describe("eingebettete Werkzeug-Eingaben", () => {
  it("fokussiert das Werkzeug bei Pointer-Eingabe", () => {
    const project = {
      id: "wrapt", name: "Wrapt", description: "Workbench", path: "/tmp/wrapt", enabled: true, sortOrder: 1,
      availability: "available", activity: { lastWorkbenchUseAt: null, lastFilesystemChangeAt: null, lastGitCommitAt: null, effectiveAt: null },
      previews: [], links: { t3Code: "https://t3.example.test", codeServer: null },
    } satisfies Project;
    const panel = { id: "panel-t3-code", type: "t3-code", projectId: project.id, previewId: null, reloadKey: 0 } satisfies Panel;
    const onFocus = vi.fn();
    const { container } = render(createElement(ToolPanel, { panel, project, isFocused: false, onFocus }));

    fireEvent.pointerDown(container.querySelector(".tool-surface")!);

    expect(onFocus).toHaveBeenCalledOnce();
  });
});

describe("T3 Open-in-Brücke", () => {
  const navigation = vi.fn();
  const receive = (event: Event) => navigation((event as CustomEvent).detail.folder);
  const originalLocation = window.location;

  beforeEach(() => {
    // Der Layout-Store wird pro Test ersetzt, damit der persistierte Store
    // keinen Storage braucht (im Test-Setup ist window.localStorage nicht
    // zuverlässig vorhanden).
    vi.spyOn(useLayoutStore.getState(), "selectProject").mockImplementation(() => undefined);
    navigation.mockClear();
    window.addEventListener("wrapt:editor-navigate", receive);
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { origin: "http://localhost:3000", href: "http://localhost:3000/t3-code" },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.removeEventListener("wrapt:editor-navigate", receive);
    Object.defineProperty(window, "location", { configurable: true, value: originalLocation });
  });

  function sendEditorMessage(folder: string | null) {
    // jsdom setzt bei window.postMessage kein event.origin; der Handler
    // prüft es aber wie im Browser gegen window.location.origin.
    window.dispatchEvent(new MessageEvent("message", {
      data: { type: "wrapt:open-editor", ...(folder ? { folder } : {}) },
      origin: window.location.origin,
      source: (screen.getByTitle("T3 Code") as HTMLIFrameElement).contentWindow,
    }));
  }

  function t3Project(): Project {
    return {
      id: "wrapt", name: "Wrapt", description: "Workbench", path: "/tmp/wrapt", enabled: true, sortOrder: 1,
      availability: "available", activity: { lastWorkbenchUseAt: null, lastFilesystemChangeAt: null, lastGitCommitAt: null, effectiveAt: null },
      previews: [], links: { t3Code: "https://t3.example.test", codeServer: "https://editor.example.test" },
    };
  }

  it("springt eingebettet auf die Code-Editor-Seite mit dem Zielordner des T3-Buttons", async () => {
    const project = t3Project();
    const panel = { id: "panel-t3", type: "t3-code", projectId: project.id, previewId: null, reloadKey: 0 } satisfies Panel;

    render(createElement(ToolPanel, { panel, project, isFocused: false, codeServerMode: "embedded" }));

    sendEditorMessage("/home/user/projects/foo");

    await waitFor(() => expect(navigation).toHaveBeenCalledWith("/home/user/projects/foo"));
    expect(useLayoutStore.getState().selectProject).toHaveBeenCalledWith(project.id);
  });

  it("springt auf der eigenständigen Werkzeugseite zur Code-Editor-Seite", async () => {
    const project = t3Project();
    const panel = { id: "standalone-t3", type: "t3-code", projectId: project.id, previewId: null, reloadKey: 0 } satisfies Panel;

    render(createElement(ToolPanel, { panel, project, isFocused: true, standalone: true, actionPlacement: "overlay" }));

    sendEditorMessage("/home/user/projects/foo");

    await waitFor(() => expect(navigation).toHaveBeenCalledWith("/home/user/projects/foo"));
  });

  it("öffnet ohne Ordner die Code-Editor-Seite mit dem Panel-Projekt", async () => {
    const project = t3Project();
    const panel = { id: "panel-t3", type: "t3-code", projectId: project.id, previewId: null, reloadKey: 0 } satisfies Panel;

    render(createElement(ToolPanel, { panel, project, isFocused: false, codeServerMode: "embedded" }));

    sendEditorMessage(null);

    await waitFor(() => expect(navigation).toHaveBeenCalledWith(null));
    expect(useLayoutStore.getState().selectProject).toHaveBeenCalledWith(project.id);
  });

  it("navigiert ohne Panel-Projekt ohne Projektauswahl zur Code-Editor-Seite", async () => {
    const panel = { id: "panel-t3", type: "t3-code", projectId: null, previewId: null, reloadKey: 0 } satisfies Panel;

    render(createElement(ToolPanel, { panel, project: undefined, isFocused: false, codeServerMode: "embedded" }));

    sendEditorMessage("/home/user/projects/foo");

    await waitFor(() => expect(navigation).toHaveBeenCalledWith("/home/user/projects/foo"));
    expect(useLayoutStore.getState().selectProject).not.toHaveBeenCalled();
  });

  it("ignoriert fremde Nachrichten ohne den Open-Editor-Typ", async () => {
    const project = t3Project();
    const panel = { id: "panel-t3", type: "t3-code", projectId: project.id, previewId: null, reloadKey: 0 } satisfies Panel;

    render(createElement(ToolPanel, { panel, project, isFocused: false, codeServerMode: "embedded" }));

    window.dispatchEvent(new MessageEvent("message", { data: { type: "unrelated" }, origin: window.location.origin }));

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(navigation).not.toHaveBeenCalled();
    expect(useLayoutStore.getState().selectProject).not.toHaveBeenCalled();
  });
});
