const RECONNECT_MAX_MS = 30_000;

export interface SettingsSocketHandlers {
  /** Rohdaten einer Socket-Nachricht. */
  onMessage(raw: string): void;
  /** Jede erfolgreich aufgebaute Verbindung, auch nach einem Reconnect. */
  onOpen?(): void;
}

/**
 * WebSocket für Einstellungsänderungen mit eigenem Reconnect-Backoff.
 * Trennt den Transport vom Abgleich der Werte im Engine-Modul.
 */
export function createSettingsSocket(handlers: SettingsSocketHandlers) {
  let socket: WebSocket | null = null;
  let reconnectTimer: number | null = null;
  let reconnectDelay = 1_000;
  let stopped = false;

  const scheduleReconnect = (delay: number): void => {
    if (stopped || reconnectTimer !== null) return;
    reconnectTimer = window.setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, delay);
  };

  function connect(): void {
    if (stopped) return;
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const nextSocket = new WebSocket(`${protocol}//${window.location.host}/api/v1/settings/ws`);
    socket = nextSocket;
    nextSocket.addEventListener("open", () => {
      reconnectDelay = 1_000;
      handlers.onOpen?.();
    });
    nextSocket.addEventListener("message", (event) => {
      if (typeof event.data === "string") handlers.onMessage(event.data);
    });
    nextSocket.addEventListener("close", () => {
      if (socket === nextSocket) socket = null;
      if (stopped) return;
      scheduleReconnect(reconnectDelay);
      reconnectDelay = Math.min(RECONNECT_MAX_MS, reconnectDelay * 2);
    });
    nextSocket.addEventListener("error", () => nextSocket.close());
  }

  return {
    connect,
    /** Wahr, solange der Server Push-Nachrichten liefert. */
    isOpen(): boolean {
      return socket?.readyState === 1;
    },
    close(): void {
      stopped = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
      socket?.close();
      socket = null;
    },
  };
}
