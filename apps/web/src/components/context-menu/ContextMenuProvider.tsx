import { codePluginUi } from "../../extensions/code-ui";
import { useCodeUiRevision } from "../../extensions/code-surface";
import { useCallback, useEffect, useLayoutEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { hostContextMenuSurfaceSchema } from "@wrapt/extension-contracts";
import { contextMenuConfigSchema, defaultContextMenuConfig } from "@wrapt/contracts";
import { contextMenuRegistry } from "../../extensions/contextMenuRegistry";
import { commandRegistry } from "../../extensions/commandRegistry";
import { wraptQueries } from "../../lib/queryOptions";
import { GlobalContextMenu, type RenderedContextMenuItem } from "./GlobalContextMenu";
import { GLOBAL_CONTEXT_MENU_EVENT, type GlobalContextMenuAction, type GlobalContextMenuRequest } from "./contextMenuEvents";
import { addBreadcrumb, describeClickTarget } from "../../lib/crashReport";
import "./context-menu.css";

function surfaceEnabled(request: GlobalContextMenuRequest, config: typeof defaultContextMenuConfig): boolean {
  // Sichtbare Aktionsknöpfe dürfen nicht von den Rechtsklick-Schaltern
  // abhängen. Sonst wären etwa die drei Punkte an Terminals oder Dateien
  // unbedienbar, sobald globale Rechtsklick-Menüs aus sind.
  if (request.origin === "trigger") return true;
  if (!config.enabled) return false;
  const hostSurface = hostContextMenuSurfaceSchema.safeParse(request.surface);
  if (!hostSurface.success) return true;
  return config.surfaces[hostSurface.data]?.enabled ?? true;
}

export function ContextMenuProvider({ children }: { children: ReactNode }) {
  useCodeUiRevision();
  const registry = useSyncExternalStore(contextMenuRegistry.subscribe, contextMenuRegistry.getSnapshot);
  const configQuery = useQuery(wraptQueries.contextMenu());
  const [request, setRequest] = useState<GlobalContextMenuRequest | null>(null);
  const config = contextMenuConfigSchema.parse(configQuery.data?.contextMenu ?? defaultContextMenuConfig);

  useLayoutEffect(() => {
    const receive = (event: Event) => {
      const customEvent = event as CustomEvent<GlobalContextMenuRequest>;
      if (!customEvent.detail || !surfaceEnabled(customEvent.detail, config)) return;
      customEvent.preventDefault();
      addBreadcrumb(`Kontextmenü geöffnet: ${customEvent.detail.surface}${customEvent.detail.title ? ` (${customEvent.detail.title})` : ""}`);
      setRequest(customEvent.detail);
    };
    window.addEventListener(GLOBAL_CONTEXT_MENU_EVENT, receive);
    return () => window.removeEventListener(GLOBAL_CONTEXT_MENU_EVENT, receive);
  }, [config]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest(".global-context-menu")) return;
      const description = describeClickTarget(event.target instanceof Element ? event.target : null);
      if (description) addBreadcrumb(description);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  const builtinItems = useMemo(() => {
    if (!request) return [];
    const overrides = new Map((request.actions ?? []).map((action) => [action.id, action]));
    return (registry.bySurface.get(request.surface) ?? []).flatMap((item): RenderedContextMenuItem[] => {
      if (!contextMenuRegistry.visibleIn(item, request.contextValues ?? new Map())) return [];
      const override: GlobalContextMenuAction | undefined = overrides.get(item.contributionId);
      if (item.value.runtime.requiresHostAction && !override) return [];
      const command = commandRegistry.get(item.value.contribution.commandId);
      if (!command) return [];
      const Icon = item.value.runtime.icon;
      const label = override?.label ?? command.value.contribution.title;
      const baseRun = override?.onSelect ?? (() => { void commandRegistry.execute(item.value.contribution.commandId); });
      return [{
        id: item.contributionId,
        label,
        ...(override?.icon !== undefined ? { icon: override.icon } : Icon ? { icon: <Icon className="h-4 w-4" /> } : {}),
        disabled: override?.disabled ?? false,
        danger: override?.danger ?? item.value.contribution.group === "danger",
        ...(override?.checked === undefined ? {} : { checked: override.checked }),
        group: item.value.contribution.group,
        run: () => {
          addBreadcrumb(`Menüaktion gewählt: ${label} [${request.surface}]`);
          void baseRun();
        },
      }];
    });
  }, [registry, request]);

  const renderedItems = codePluginUi.resolve("context-menu", builtinItems.map((item) => ({ id: item.id, surface: "context-menu", title: item.label, action: item.run })))
    .filter((item) => !item.target || item.target === request?.surface)
    .map((item): RenderedContextMenuItem => ({ group: "plugin", disabled: false, danger: false, ...builtinItems.find((value) => value.id === item.id), id: item.id, label: item.title, run: () => { void item.action?.(); } }));

  const close = useCallback(() => setRequest(null), []);
  return <>
    {children}
    {request && renderedItems.length > 0 ? <GlobalContextMenu request={request} items={renderedItems} onClose={close} /> : null}
  </>;
}
