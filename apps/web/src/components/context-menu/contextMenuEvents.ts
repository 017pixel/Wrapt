import type { ReactNode } from "react";
import type { ContextMenuSurface } from "@wrapt/extension-contracts";
import type { ShortcutContextValues } from "../../extensions/contextExpression";

export const GLOBAL_CONTEXT_MENU_EVENT = "wrapt:context-menu";

export interface GlobalContextMenuAction {
  id: string;
  label?: string;
  icon?: ReactNode;
  disabled?: boolean;
  danger?: boolean;
  checked?: boolean;
  onSelect: () => void | Promise<void>;
}

export interface GlobalContextMenuRequest {
  surface: ContextMenuSurface;
  x: number;
  y: number;
  title?: string;
  actions?: readonly GlobalContextMenuAction[];
  contextValues?: ShortcutContextValues;
  /**
   * `contextmenu` ist das Menü per Rechtsklick und folgt den Einstellungen für
   * Rechtsklick-Menüs. `trigger` ist ein ausdrücklich sichtbarer Aktionsknopf
   * (etwa drei Punkte) und bleibt auch bei deaktivierten Rechtsklick-Menüs nutzbar.
   */
  origin?: "contextmenu" | "trigger";
}

export function showGlobalContextMenu(request: GlobalContextMenuRequest): boolean {
  if (typeof window === "undefined") return false;
  const event = new CustomEvent<GlobalContextMenuRequest>(GLOBAL_CONTEXT_MENU_EVENT, {
    detail: request,
    cancelable: true,
  });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

export function openGlobalContextMenu(
  event: {
    clientX: number;
    clientY: number;
    preventDefault?: () => void;
    stopPropagation?: () => void;
  },
  request: Omit<GlobalContextMenuRequest, "x" | "y">,
): boolean {
  const accepted = showGlobalContextMenu({ ...request, x: event.clientX, y: event.clientY });
  if (accepted) {
    event.preventDefault?.();
    event.stopPropagation?.();
  }
  return accepted;
}
