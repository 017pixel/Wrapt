// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SaveUiSettingsRequest, UiSettingsDocument } from "@wrapt/contracts";
import { settingsSocketEventSchema } from "@wrapt/contracts";
import { useAppPreferences } from "../../stores/appPreferences";
import { useSidebarPreferences } from "../../stores/sidebarPreferences";
import { createSettingsSync } from "./engine";
import { META_STORAGE_KEY } from "./meta";

type FetchCall = { url: string; method: string; body: SaveUiSettingsRequest | null };

class FakeSocket {
  static instances: FakeSocket[] = [];
  readonly sent: string[] = [];
  private readonly listeners = new Map<string, Array<(event: Event) => void>>();

  constructor(readonly url: string) {
    FakeSocket.instances.push(this);
  }

  addEventListener(type: string, listener: EventListenerOrEventListenerObject) {
    const callback = typeof listener === "function" ? listener : (event: Event) => listener.handleEvent(event);
    const list = this.listeners.get(type) ?? [];
    list.push(callback);
    this.listeners.set(type, list);
  }

  send(data: string) {
    this.sent.push(data);
  }

  listenerCount(type: string): number {
    return this.listeners.get(type)?.length ?? 0;
  }

  close() {
    this.emit("close", new Event("close"));
  }

  emit(type: string, event: Event) {
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }

  emitMessage(data: unknown) {
    this.emit("message", new MessageEvent("message", { data: JSON.stringify(data) }));
  }
}

const servers: UiSettingsDocument[] = [];
const syncs: Array<ReturnType<typeof createSettingsSync>> = [];
let fetchCalls: FetchCall[] = [];

function documentFor(changes?: SaveUiSettingsRequest): UiSettingsDocument {
  const current = servers.at(-1) ?? { version: 1 as const, revision: 0, updatedAt: new Date(0).toISOString(), entries: {} };
  if (!changes) return current;
  const revision = current.revision + 1;
  const now = new Date().toISOString();
  const entries = { ...current.entries };
  for (const change of changes.changes) entries[change.key] = { value: change.value, revision, updatedAt: now };
  return { version: 1, revision, updatedAt: now, entries };
}

function installFetch() {
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    const changes = typeof init?.body === "string" ? JSON.parse(init.body) as SaveUiSettingsRequest : null;
    fetchCalls.push({ url, method, body: changes });
    const document = documentFor(changes ?? undefined);
    if (changes) servers.push(document);
    return new Response(JSON.stringify(document), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }));
}

async function flush(times = 20) {
  await vi.advanceTimersByTimeAsync(0);
  for (let index = 0; index < times; index += 1) await Promise.resolve();
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("WebSocket", FakeSocket);
  FakeSocket.instances = [];
  servers.length = 0;
  fetchCalls = [];
  useAppPreferences.setState({ defaultPage: "dashboard", hermesV2Enabled: false });
  useSidebarPreferences.setState({
    collapsedSections: { workspace: false, tools: false, footer: false },
    hiddenPages: new Set(),
    explicitlyVisibleDefaultPages: new Set(),
    navigationOrder: [],
    navigationReorderEnabled: true,
  });
  window.localStorage.clear();
  installFetch();
});

afterEach(() => {
  for (const sync of syncs.splice(0)) sync.stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Einstellungs-Sync", () => {
  it("übernimmt den Serverstand beim Start", async () => {
    servers.push({
      version: 1,
      revision: 3,
      updatedAt: new Date().toISOString(),
      entries: {
        appPreferences: { value: { state: { defaultPage: "settings", hermesV2Enabled: true }, version: 2 }, revision: 3, updatedAt: new Date().toISOString() },
      },
    });
    const sync = createSettingsSync({ onSharedConfigChanged: () => {} });
    syncs.push(sync);
    sync.start();
    await flush();
    expect(useAppPreferences.getState().defaultPage).toBe("settings");
    expect(useAppPreferences.getState().hermesV2Enabled).toBe(true);
  });

  it("verwirft eine ältere lokale Änderung, wenn der Server inzwischen neuer ist", async () => {
    const serverAt = new Date().toISOString();
    const serverValue = {
      state: {
        collapsedSections: { workspace: false, tools: false, footer: false },
        hiddenPages: ["files"],
        explicitlyVisibleDefaultPages: [],
        navigationOrder: [],
        navigationReorderEnabled: true,
      },
      version: 7,
    };
    servers.push({
      version: 1,
      revision: 5,
      updatedAt: serverAt,
      entries: {
        sidebarPreferences: { value: serverValue, revision: 5, updatedAt: serverAt },
      },
    });
    useSidebarPreferences.setState({
      hiddenPages: new Set(["terminal"]),
      explicitlyVisibleDefaultPages: new Set(),
    });
    window.localStorage.setItem("wrapt.sidebar-preferences.v1", JSON.stringify(serverValue));
    window.localStorage.setItem(META_STORAGE_KEY, JSON.stringify({
      revisions: { sidebarPreferences: 4 },
      pending: { sidebarPreferences: Date.now() - 120_000 },
    }));

    const sync = createSettingsSync({ onSharedConfigChanged: () => {} });
    syncs.push(sync);
    sync.start();
    await flush();

    expect([...useSidebarPreferences.getState().hiddenPages]).toEqual(["files"]);
    await vi.advanceTimersByTimeAsync(1_000);
    await flush();
    expect(fetchCalls.filter((call) => call.method === "PUT")).toHaveLength(0);
  });

  it("schickt lokale Änderungen gesammelt an den Server", async () => {
    const sync = createSettingsSync({ onSharedConfigChanged: () => {} });
    syncs.push(sync);
    sync.start();
    await flush();
    useAppPreferences.getState().setHermesV2Enabled(true);
    useAppPreferences.getState().setDefaultPage("settings");
    await vi.advanceTimersByTimeAsync(500);
    await flush();
    const put = fetchCalls.find((call) => call.method === "PUT");
    expect(put?.body?.changes).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: "appPreferences" }),
    ]));
    expect(put?.body?.changes).toHaveLength(1);
  });

  it("sendet die zuletzt bekannte Revision als Basis mit", async () => {
    const serverAt = new Date().toISOString();
    servers.push({
      version: 1,
      revision: 5,
      updatedAt: serverAt,
      entries: {
        appPreferences: {
          value: { state: { defaultPage: "dashboard", hermesV2Enabled: false }, version: 7 },
          revision: 5,
          updatedAt: serverAt,
        },
      },
    });
    const sync = createSettingsSync({ onSharedConfigChanged: () => {} });
    syncs.push(sync);
    sync.start();
    await flush();

    useAppPreferences.setState({ defaultPage: "settings" });
    await vi.advanceTimersByTimeAsync(500);
    await flush();

    const put = fetchCalls.find((call) => call.method === "PUT");
    expect(put?.body?.changes).toEqual([
      expect.objectContaining({ key: "appPreferences", baseRevision: 5 }),
    ]);
  });

  it("wendet Änderungen anderer Clients ohne eigenen Push an", async () => {
    const sync = createSettingsSync({ onSharedConfigChanged: () => {} });
    syncs.push(sync);
    sync.start();
    await flush();
    const socket = FakeSocket.instances[0];
    expect(socket).toBeDefined();
    socket?.emitMessage({
      type: "ui-settings.updated",
      revision: 9,
      updatedAt: new Date().toISOString(),
      clientId: "remote-client",
      entries: {
        appPreferences: {
          value: { state: { defaultPage: "files", hermesV2Enabled: false }, version: 2 },
          revision: 9,
          updatedAt: new Date().toISOString(),
        },
      },
    });
    await flush();
    expect(socket?.listenerCount("message")).toBe(1);
    expect(settingsSocketEventSchema.safeParse({
      type: "ui-settings.updated",
      revision: 9,
      updatedAt: new Date().toISOString(),
      clientId: "remote-client",
      entries: {
        appPreferences: { value: { state: { defaultPage: "files" } }, revision: 9, updatedAt: new Date().toISOString() },
      },
    }).success).toBe(true);
    expect(useAppPreferences.getState().defaultPage).toBe("files");
    await vi.advanceTimersByTimeAsync(500);
    await flush();
    expect(fetchCalls.filter((call) => call.method === "PUT")).toHaveLength(0);
  });

  it("isoliert eine per 413 abgelehnte Einstellung und synchronisiert die übrigen weiter", async () => {
    const errors: Array<string | null> = [];
    const sync = createSettingsSync({ onSharedConfigChanged: () => {}, onSyncError: (message) => errors.push(message) });
    syncs.push(sync);
    sync.start();
    await flush();
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      const changes = typeof init?.body === "string" ? JSON.parse(init.body) as SaveUiSettingsRequest : null;
      fetchCalls.push({ url: String(input), method, body: changes });
      if (method === "PUT" && changes && (changes.changes.length > 1 || changes.changes[0]?.key === "sidebarPreferences")) {
        return new Response(JSON.stringify({ error: { code: "PAYLOAD_TOO_LARGE", message: "zu groß" } }), { status: 413, headers: { "Content-Type": "application/json" } });
      }
      const document = documentFor(changes ?? undefined);
      if (changes) servers.push(document);
      return new Response(JSON.stringify(document), { status: 200, headers: { "Content-Type": "application/json" } });
    }));
    useAppPreferences.setState({ defaultPage: "files" });
    useSidebarPreferences.setState((state) => ({ collapsedSections: { ...state.collapsedSections, tools: true } }));
    await vi.advanceTimersByTimeAsync(1_000);
    await flush();
    const puts = fetchCalls.filter((call) => call.method === "PUT");
    expect(puts.some((call) => call.body?.changes.length === 1 && call.body.changes[0]?.key === "appPreferences")).toBe(true);
    expect(errors.at(-1)).toContain("sidebarPreferences");
    const pendingMeta = JSON.parse(window.localStorage.getItem(META_STORAGE_KEY) ?? "{}") as { pending?: Record<string, number> };
    expect(pendingMeta.pending?.appPreferences).toBeUndefined();
  });

  it("behält den Zeitpunkt offener Änderungen bei späteren Speichervorgängen", async () => {
    vi.stubGlobal("fetch", vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if ((init?.method ?? "GET") === "PUT") {
        return new Response(JSON.stringify({ error: { code: "TEMP", message: "offline" } }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify(documentFor()), { status: 200, headers: { "Content-Type": "application/json" } });
    }));
    const sync = createSettingsSync({ onSharedConfigChanged: () => {} });
    syncs.push(sync);
    sync.start();
    await flush();

    const firstAt = Date.now();
    useAppPreferences.getState().setDefaultPage("settings");
    await flush();
    await vi.advanceTimersByTimeAsync(1_000);
    useSidebarPreferences.setState({ hiddenPages: new Set(["files"]) });
    await flush();

    const meta = JSON.parse(window.localStorage.getItem(META_STORAGE_KEY) ?? "{}") as {
      pending?: Record<string, number>;
    };
    expect(meta.pending?.appPreferences).toBe(firstAt);
    expect(meta.pending?.sidebarPreferences).toBeGreaterThan(firstAt);
  });

  it("lädt bei einem Sync-Ereignis nach einem Verbindungsaufbau neu", async () => {
    const sync = createSettingsSync({ onSharedConfigChanged: () => {} });
    syncs.push(sync);
    sync.start();
    await flush();
    servers.push({
      version: 1,
      revision: 4,
      updatedAt: new Date().toISOString(),
      entries: {
        appPreferences: { value: { state: { defaultPage: "files", hermesV2Enabled: false }, version: 2 }, revision: 4, updatedAt: new Date().toISOString() },
      },
    });
    FakeSocket.instances[0]?.emit("open", new Event("open"));
    FakeSocket.instances[0]?.emitMessage({ type: "settings.sync" });
    await flush();
    expect(useAppPreferences.getState().defaultPage).toBe("files");
  });
});
