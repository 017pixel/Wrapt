// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router";
import { defaultContextMenuConfig } from "@wrapt/contracts";
import { registerHostContextMenus, hostContextMenuId } from "../../extensions/hostContextMenus";
import { wraptQueries } from "../../lib/queryOptions";
import { ContextMenuProvider } from "./ContextMenuProvider";
import { openGlobalContextMenu } from "./contextMenuEvents";

function renderProvider(child: React.ReactNode, enabled = true, globalEnabled = true) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(wraptQueries.contextMenu().queryKey, {
    contextMenu: {
      ...defaultContextMenuConfig,
      enabled: globalEnabled,
      surfaces: {
        "host.context-menu.file": { enabled },
      },
    },
  });
  return render(<QueryClientProvider client={client}><MemoryRouter><ContextMenuProvider>{child}</ContextMenuProvider></MemoryRouter></QueryClientProvider>);
}

describe("ContextMenuProvider", () => {
  beforeEach(() => registerHostContextMenus());
  afterEach(cleanup);

  it("rendert eine kontextgebundene Registry-Aktion und führt sie aus", () => {
    const run = vi.fn();
    renderProvider(<button type="button" onContextMenu={(event) => openGlobalContextMenu(event, {
      surface: "host.context-menu.file",
      title: "Datei.txt",
      actions: [{ id: hostContextMenuId("file.open"), onSelect: run }],
    })}>Datei</button>);

    fireEvent.contextMenu(screen.getByRole("button", { name: "Datei" }), { clientX: 20, clientY: 20 });
    fireEvent.click(screen.getByRole("menuitem", { name: "Öffnen" }));
    expect(run).toHaveBeenCalledOnce();
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("zeigt keine Schnellaktionen im Kontextmenü", () => {
    renderProvider(<button type="button" onContextMenu={(event) => openGlobalContextMenu(event, {
      surface: "host.context-menu.file",
      title: "Datei.txt",
      actions: [{ id: hostContextMenuId("file.open"), onSelect: vi.fn() }],
    })}>Datei</button>);

    fireEvent.contextMenu(screen.getByRole("button", { name: "Datei" }), { clientX: 20, clientY: 20 });
    expect(screen.getByRole("menu")).toBeTruthy();
    expect(screen.queryByText("Schnellaktionen")).toBeNull();
    expect(screen.queryByRole("menuitem", { name: "Letzte Schritte kopieren" })).toBeNull();
  });

  it("öffnet auf freien Host-Flächen kein eigenes Menü", () => {
    renderProvider(<div data-testid="freie-flaeche">Freier Bereich</div>);

    expect(fireEvent.contextMenu(screen.getByTestId("freie-flaeche"), { clientX: 40, clientY: 60 })).toBe(true);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("lässt das native Verhalten zu, wenn die Surface deaktiviert ist", () => {
    renderProvider(<button type="button" onContextMenu={(event) => openGlobalContextMenu(event, {
      surface: "host.context-menu.file",
      actions: [{ id: hostContextMenuId("file.open"), onSelect: vi.fn() }],
    })}>Datei</button>, false);

    expect(fireEvent.contextMenu(screen.getByRole("button", { name: "Datei" }))).toBe(true);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("öffnet ein ausdrückliches Aktionsmenü trotz deaktivierter Rechtsklick-Menüs", () => {
    const run = vi.fn();
    renderProvider(<button type="button" onClick={(event) => openGlobalContextMenu(event, {
      surface: "host.context-menu.file",
      title: "Aktionen",
      origin: "trigger",
      actions: [{ id: hostContextMenuId("file.open"), onSelect: run }],
    })}>Drei Punkte</button>, false, false);

    fireEvent.click(screen.getByRole("button", { name: "Drei Punkte" }));
    expect(screen.getByRole("menu")).toBeTruthy();
    fireEvent.click(screen.getByRole("menuitem", { name: "Öffnen" }));
    expect(run).toHaveBeenCalledOnce();
  });

  it("überlässt interaktiven Elementen das native Kontextmenü", () => {
    renderProvider(<button type="button">Aktion</button>);

    expect(fireEvent.contextMenu(screen.getByRole("button", { name: "Aktion" }))).toBe(true);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("verhindert das native Menü bei einer deaktivierten Feature-Surface", () => {
    renderProvider(<div data-testid="dateizeile" onContextMenu={(event) => openGlobalContextMenu(event, {
      surface: "host.context-menu.file",
      actions: [{ id: hostContextMenuId("file.open"), onSelect: vi.fn() }],
    })}>Dateizeile</div>, false);

    expect(fireEvent.contextMenu(screen.getByTestId("dateizeile"))).toBe(true);
    expect(screen.queryByRole("menu")).toBeNull();
  });
});
