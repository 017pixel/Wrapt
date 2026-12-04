import { CodePluginSurface } from "../extensions/code-surface";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { MenuIcon } from "./icons";
import { ErrorBoundary } from "./ErrorBoundary";
import { Sidebar } from "./Sidebar";
import { MobileNav } from "./MobileNav";
import { StatusBar, CompactSystemStatus } from "./StatusBar";
import { useSidebarLayout } from "../lib/useSidebarLayout";
import { SIDEBAR_WIDTH_MAX, SIDEBAR_WIDTH_MIN } from "../lib/sidebarSizing";
import { PersistentOutlet } from "./PersistentOutlet";
import { useLayoutStore } from "../stores/layout";
import { TerminalWorkspaceSync } from "./terminal/TerminalWorkspaceSync";
import { TerminalSessionsSync } from "./terminal/TerminalSessionsSync";
import { apiClient } from "../lib/apiClient";
import { useResponsiveShell, useVisualViewportVariables, usesTabletSidebar } from "../lib/useResponsiveShell";
import { useNavigationRegistry } from "../extensions/useNavigationRegistry";
import { addBreadcrumb } from "../lib/crashReport";
import type { ProjectsResponse } from "@wrapt/contracts";
import { NotificationCenter } from "./NotificationCenter";
import { useViewPresence } from "../lib/useViewPresence";
import { recordToolUsage } from "../stores/toolUsage";
import { WorkspaceRegistrySync } from "./workspaces/WorkspaceRegistrySync";
import { WorkspaceRegistryServerSync } from "./workspaces/WorkspaceRegistryServerSync";
import { WorkspaceSwitchTransition } from "./workspaces/WorkspaceSwitchTransition";
import { PwaInstallHint } from "./mobile/PwaInstallHint";
import { IntroHost } from "./intro/IntroHost";

/** Meldet die sichtbare Chat-Ansicht an den Server (siehe useViewPresence). */
function ViewPresenceReporter() {
  useViewPresence();
  return null;
}

export function AppShell() {
  const location = useLocation();
  const navigation = useNavigationRegistry();
  const routeTitles = useMemo(
    () => Object.fromEntries(navigation.items.map((item) => [item.value.route.path, item.value.contribution.label])),
    [navigation],
  );
  const title = routeTitles[location.pathname] ?? "Wrapt";
  const isTerminalRoute = ["/terminal", "/codex", "/claude"].includes(location.pathname);
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);
  const [online, setOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine);
  const closeMobileNavigation = useCallback(() => setMobileNavigationOpen(false), []);
  const navigationTriggerRef = useRef<HTMLButtonElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const previousPathRef = useRef(location.pathname);
  const lastUsagePathRef = useRef<string | null>(null);
  const navigationSwipeStart = useRef<{ x: number; y: number } | null>(null);
  const sidebar = useSidebarLayout();
  const responsive = useResponsiveShell();
  const hasTabletSidebar = usesTabletSidebar(responsive.mode, responsive.orientation);
  const showsNavigationSidebar = responsive.mode === "desktop" || hasTabletSidebar;
  const showNavigationTrigger = responsive.isTouchShell && !hasTabletSidebar && !mobileNavigationOpen;
  useVisualViewportVariables();
  const selectedProjectId = useLayoutStore((state) => state.selectedProjectId);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!selectedProjectId) return;
    void apiClient.touchProject(selectedProjectId).then((result) => {
      if (!result) return;
      queryClient.setQueryData<ProjectsResponse>(["projects"], (current) => current ? {
        ...current,
        projects: current.projects.map((project) => project.id === result.projectId ? {
          ...project,
          activity: {
            ...project.activity,
            lastWorkbenchUseAt: result.lastUsedAt,
            effectiveAt: result.lastUsedAt,
          },
        } : project),
      } : current);
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
    }).catch(() => { /* Activity is supplemental and retries on the next selection. */ });
  }, [queryClient, selectedProjectId]);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);

  useEffect(() => {
    if (previousPathRef.current === location.pathname) return;
    addBreadcrumb(`Seitenwechsel: ${previousPathRef.current} → ${location.pathname}`);
    previousPathRef.current = location.pathname;
    const timer = window.setTimeout(() => mainRef.current?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, [location.pathname]);

  useEffect(() => {
    const item = navigation.items.find((candidate) => candidate.value.route.path === location.pathname);
    if (!item) return;
    const usageKey = `${item.contributionId}:${location.pathname}`;
    if (lastUsagePathRef.current === usageKey) return;
    lastUsagePathRef.current = usageKey;
    recordToolUsage(item.contributionId);
  }, [location.pathname, navigation]);

  useEffect(() => {
    if (hasTabletSidebar) setMobileNavigationOpen(false);
  }, [hasTabletSidebar]);

  return (
    <div
      className="app-shell"
      data-shell-mode={responsive.mode}
      data-input-mode={responsive.inputMode}
      data-orientation={responsive.orientation}
      data-short-height={responsive.shortHeight ? "true" : "false"}
      data-terminal-shell={isTerminalRoute ? "true" : undefined}
      data-navigation-open={mobileNavigationOpen ? "true" : "false"}
      onPointerDown={(event) => {
        if (responsive.isTouchShell && !hasTabletSidebar && event.clientX <= 24 && event.isPrimary) navigationSwipeStart.current = { x: event.clientX, y: event.clientY };
      }}
      onPointerUp={(event) => {
        const start = navigationSwipeStart.current;
        navigationSwipeStart.current = null;
        if (start && event.clientX - start.x >= 72 && Math.abs(event.clientY - start.y) <= 48) setMobileNavigationOpen(true);
      }}
      onPointerCancel={() => { navigationSwipeStart.current = null; }}
    >
      <a className="skip-link" href="#main-content">Zum Hauptinhalt springen</a>
      <span className="sr-only" aria-live="polite" aria-atomic="true">{title} geöffnet</span>
      <WorkspaceRegistrySync />
      <WorkspaceRegistryServerSync />
      <WorkspaceSwitchTransition />
      <TerminalWorkspaceSync />
      <TerminalSessionsSync />
      <NotificationCenter />
      <ViewPresenceReporter />
      <IntroHost />
      {showsNavigationSidebar ? <ErrorBoundary label="Navigation"><Sidebar
        collapsed={sidebar.collapsed}
        width={hasTabletSidebar ? Math.max(SIDEBAR_WIDTH_MIN, Math.min(sidebar.width, Math.round(responsive.width * 0.22))) : sidebar.width}
        maxWidth={hasTabletSidebar ? Math.round(responsive.width * 0.22) : SIDEBAR_WIDTH_MAX}
        onLayoutChange={sidebar.applyLayout}
      /></ErrorBoundary> : null}
      <div
        className="content-column"
        inert={mobileNavigationOpen && !hasTabletSidebar ? true : undefined}
      >
        {showNavigationTrigger ? <button
          ref={navigationTriggerRef}
          type="button"
          className="mobile-nav-trigger is-floating"
          onClick={() => setMobileNavigationOpen(true)}
          aria-label="Navigation öffnen"
        >
          <MenuIcon className="h-[18px] w-[18px]" />
        </button> : null}
        {!online ? <div className="connection-banner" role="status"><span>Offline</span><strong>Live-Daten und Remote-Werkzeuge sind vorübergehend nicht verfügbar.</strong></div> : null}
        <main ref={mainRef} id="main-content" tabIndex={-1} className="relative min-h-0 flex-1 overflow-hidden">
          <PersistentOutlet />
        </main>
        <PwaInstallHint />
        <CodePluginSurface surface="statusbar" builtins={[{ id: "wrapt.shell.statusbar", surface: "statusbar", title: "Statusleiste", children: showsNavigationSidebar ? <StatusBar /> : <CompactSystemStatus /> }]} />
      </div>
      <MobileNav open={mobileNavigationOpen && !hasTabletSidebar} onClose={closeMobileNavigation} triggerRef={navigationTriggerRef} />
    </div>
  );
}
