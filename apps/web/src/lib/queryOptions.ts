import { queryPollingInterval } from "./queryPolicy";
import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { usageRefreshIntervalMs } from "./usage";
import type { NoteSearchQuery } from "@wrapt/contracts";
import { apiClient } from "./apiClient";

export const wraptQueries = {
  dashboardConfig: () =>
    queryOptions({ queryKey: ["system", "dashboard-config"], queryFn: ({ signal }) => apiClient.dashboardConfig(signal), staleTime: Infinity }),
  appearance: () =>
    queryOptions({ queryKey: ["system", "appearance"], queryFn: ({ signal }) => apiClient.appearance(signal), staleTime: Infinity }),
  contextMenu: () =>
    queryOptions({ queryKey: ["system", "context-menu"], queryFn: ({ signal }) => apiClient.getContextMenu(signal), staleTime: Infinity }),
  mascot: () =>
    queryOptions({ queryKey: ["system", "mascot"], queryFn: ({ signal }) => apiClient.getMascot(signal), staleTime: Infinity }),
  restartStatus: () =>
    queryOptions({ queryKey: ["system", "restart-status"], queryFn: ({ signal }) => apiClient.restartStatus(signal), refetchInterval: queryPollingInterval(25_000), staleTime: 5_000 }),
  codexResetHistory: () =>
    queryOptions({ queryKey: ["system", "codex-reset-history"], queryFn: ({ signal }) => apiClient.codexResetHistory(signal), staleTime: 60_000 }),
  codexResetHistorySettings: () =>
    queryOptions({ queryKey: ["system", "codex-reset-history", "settings"], queryFn: ({ signal }) => apiClient.codexResetHistorySettings(signal), staleTime: 15_000 }),
  health: (refetchInterval = 5_000) =>
    queryOptions({ queryKey: ["health"], queryFn: ({ signal }) => apiClient.health(signal), refetchInterval: queryPollingInterval(refetchInterval) }),
  hermesSettings: () =>
    queryOptions({ queryKey: ["system", "hermes"], queryFn: ({ signal }) => apiClient.hermesSettings(signal), staleTime: 15_000 }),
  readiness: (refetchInterval = 30_000) =>
    queryOptions({ queryKey: ["health", "readiness"], queryFn: ({ signal }) => apiClient.readiness(signal), refetchInterval: queryPollingInterval(refetchInterval) }),
  operationalMetrics: (refetchInterval = 5_000) =>
    queryOptions({ queryKey: ["system", "operational-metrics"], queryFn: ({ signal }) => apiClient.operationalMetrics(signal), refetchInterval: queryPollingInterval(refetchInterval), staleTime: Math.min(refetchInterval, 5_000) }),
  t3Channel: () =>
    queryOptions({ queryKey: ["system", "t3-channel"], queryFn: ({ signal }) => apiClient.t3Channel(signal), staleTime: 5_000 }),
  updateStatus: () =>
    queryOptions({ queryKey: ["system", "update-status"], queryFn: ({ signal }) => apiClient.updateStatus(signal), staleTime: 30_000 }),
  usageMonitoring: () =>
    queryOptions({ queryKey: ["system", "usage-monitoring"], queryFn: ({ signal }) => apiClient.usageMonitoring(signal), staleTime: 15_000 }),
  extensionCatalog: () =>
    queryOptions({ queryKey: ["extensions", "catalog"], queryFn: ({ signal }) => apiClient.extensionCatalog(signal), staleTime: 30_000 }),
  extensionRegistry: () =>
    queryOptions({ queryKey: ["extensions", "registry"], queryFn: ({ signal }) => apiClient.extensionRegistry(signal), staleTime: 10_000 }),
  extensionRuntimes: () =>
    queryOptions({ queryKey: ["extensions", "runtime"], queryFn: ({ signal }) => apiClient.extensionRuntimes(signal), staleTime: 5_000 }),
  extensionDetail: (id: string) =>
    queryOptions({ queryKey: ["extensions", "detail", id], queryFn: ({ signal }) => apiClient.extensionDetail(id, signal), staleTime: 5_000 }),
  pluginExamples: () =>
    queryOptions({ queryKey: ["plugins", "examples"], queryFn: ({ signal }) => apiClient.pluginExamples(signal), staleTime: 30_000 }),
  pluginDrafts: () =>
    queryOptions({ queryKey: ["plugins", "drafts"], queryFn: ({ signal }) => apiClient.pluginDrafts(signal), staleTime: 5_000 }),
  pluginDraft: (id: string) =>
    queryOptions({ queryKey: ["plugins", "draft", id], queryFn: ({ signal }) => apiClient.pluginDraft(id, signal), staleTime: 1_000 }),
  hermesStatus: () => queryOptions({ queryKey: ["hermes", "status"], queryFn: ({ signal }) => apiClient.hermesStatus(signal), refetchInterval: queryPollingInterval(30_000), staleTime: 10_000 }),
  hermesTasks: () => queryOptions({ queryKey: ["hermes", "tasks"], queryFn: ({ signal }) => apiClient.hermesTasks(signal), refetchInterval: queryPollingInterval(6_000), staleTime: 2_000, refetchIntervalInBackground: false }),
  hermesCron: () => queryOptions({ queryKey: ["hermes", "cron"], queryFn: ({ signal }) => apiClient.hermesCron(signal), refetchInterval: queryPollingInterval(60_000), staleTime: 15_000, refetchIntervalInBackground: false }),
  hermesResults: (source?: string, status?: string) => queryOptions({ queryKey: ["hermes", "results", source ?? "all", status ?? "all"], queryFn: ({ signal }) => apiClient.hermesResults({ ...(source ? { source } : {}), ...(status ? { status } : {}) }, signal), refetchInterval: queryPollingInterval(20_000), staleTime: 5_000, refetchIntervalInBackground: false }),
  notifications: (unreadOnly = false) => queryOptions({ queryKey: ["notifications", unreadOnly], queryFn: ({ signal }) => apiClient.notifications({ unreadOnly }, signal), refetchInterval: queryPollingInterval(15_000), staleTime: 2_000 }),
  notificationSettings: () => queryOptions({ queryKey: ["notifications", "settings"], queryFn: ({ signal }) => apiClient.notificationSettings(signal), staleTime: 30_000 }),
  serverSummary: (refetchInterval = 30_000) =>
    queryOptions({
      queryKey: ["server", "summary"],
      queryFn: ({ signal }) => apiClient.serverSummary(signal),
      refetchInterval: queryPollingInterval(refetchInterval),
    }),
  serverMetrics: (refetchInterval = 5_000) =>
    queryOptions({
      queryKey: ["server", "metrics"],
      queryFn: ({ signal }) => apiClient.serverMetrics(signal),
      refetchInterval: queryPollingInterval(refetchInterval),
      staleTime: 5_000,
    }),
  services: (refetchInterval = 5_000) =>
    queryOptions({
      queryKey: ["services"],
      queryFn: ({ signal }) => apiClient.services(signal),
      refetchInterval: queryPollingInterval(refetchInterval),
    }),
  localPorts: (refetchInterval = 5_000) =>
    queryOptions({
      queryKey: ["local-ports"],
      queryFn: ({ signal }) => apiClient.localPorts(signal),
      refetchInterval: queryPollingInterval(refetchInterval),
      staleTime: 5_000,
    }),
  previewSlots: () =>
    queryOptions({
      queryKey: ["preview-slots"],
      queryFn: ({ signal }) => apiClient.previewSlots(signal),
      staleTime: 2_000,
    }),
  previewDevicePreference: () =>
    queryOptions({
      queryKey: ["preview-device-preference"],
      queryFn: ({ signal }) => apiClient.previewDevicePreference(signal),
      staleTime: 60_000,
    }),
  previewHubPreference: () =>
    queryOptions({
      queryKey: ["preview-hub-preference"],
      queryFn: ({ signal }) => apiClient.previewHubPreference(signal),
      staleTime: 60_000,
    }),
  previewDevServer: (projectId: string | null, refetchInterval = 2_000) =>
    queryOptions({
      queryKey: ["preview-dev-server", projectId],
      queryFn: ({ signal }) => apiClient.previewDevServer(projectId!, signal),
      enabled: projectId !== null,
      refetchInterval: queryPollingInterval(refetchInterval),
      staleTime: 1_000,
    }),
  previewDevServers: (refetchInterval = 5_000) =>
    queryOptions({
      queryKey: ["preview-dev-servers"],
      queryFn: ({ signal }) => apiClient.previewDevServers(signal),
      refetchInterval: queryPollingInterval(refetchInterval),
      staleTime: 2_000,
    }),
  previewRuntimeProfile: (projectId: string | null) =>
    queryOptions({
      queryKey: ["preview-dev-server", projectId, "profile"],
      queryFn: ({ signal }) => apiClient.previewRuntimeProfile(projectId!, signal),
      enabled: projectId !== null,
      staleTime: 10_000,
    }),
  previewDevServerLogs: (projectId: string | null, refetchInterval = 1_500) =>
    queryOptions({
      queryKey: ["preview-dev-server", projectId, "logs"],
      queryFn: ({ signal }) => apiClient.previewDevServerLogs(projectId!, signal),
      enabled: projectId !== null,
      refetchInterval: queryPollingInterval(refetchInterval),
      staleTime: 500,
    }),
  previewServiceCandidates: (projectId: string | null) =>
    queryOptions({
      queryKey: ["preview-service-candidates", projectId],
      queryFn: ({ signal }) => apiClient.previewServiceCandidates(projectId, signal),
      staleTime: 15_000,
    }),
  previewServiceGraph: (projectId: string, primaryServiceId: string) =>
    queryOptions({
      queryKey: ["preview-service-graph", projectId, primaryServiceId],
      queryFn: ({ signal }) => apiClient.previewServiceGraph(projectId, primaryServiceId, signal),
      staleTime: 15_000,
    }),
  projects: () =>
    queryOptions({ queryKey: ["projects"], queryFn: ({ signal }) => apiClient.projects(signal), staleTime: 30_000 }),
  project: (projectId: string) =>
    queryOptions({
      queryKey: ["projects", projectId],
      queryFn: ({ signal }) => apiClient.project(projectId, signal),
      staleTime: 30_000,
    }),
  commands: () =>
    queryOptions({ queryKey: ["commands"], queryFn: ({ signal }) => apiClient.commands(signal), staleTime: Infinity }),
  usage: () =>
    queryOptions({
      queryKey: ["usage"],
      queryFn: ({ signal }) => apiClient.usage(signal),
      // Der Server hält den Live-Cache selbst warm; ein 30-Sekunden-Takt hält
      // die Statusleiste nah am aktuellen Stand, ohne CodexBar zu belasten.
      refetchInterval: queryPollingInterval(usageRefreshIntervalMs),
      // Der Takt soll auch laufen, wenn der Tab nicht im Fokus ist, und beim
      // Zurückkehren sofort aktualisieren.
      refetchIntervalInBackground: true,
      refetchOnWindowFocus: true,
      staleTime: 15_000,
    }),
  // Zeitraumgebundene Zahlen zeigen beim Wechsel keinen alten Cachewert unter
  // dem neuen Filter. Die QueryBoundary zeigt stattdessen den Ladezustand.
  usageDashboard: (range: string, refetchInterval = 60_000) => queryOptions({ queryKey: ["usage", "dashboard", range], queryFn: ({signal}) => apiClient.usageDashboard(range, signal), refetchInterval: queryPollingInterval(refetchInterval), staleTime: 30_000 }),
  usageTimeline: (refetchInterval = 30_000) => queryOptions({ queryKey: ["usage", "timeline"], queryFn: ({signal}) => apiClient.usageTimeline(signal), refetchInterval: queryPollingInterval(refetchInterval), staleTime: 15_000, placeholderData: keepPreviousData }),
  accounts: () => queryOptions({ queryKey: ["accounts"], queryFn: ({signal}) => apiClient.accounts(signal), staleTime: 15_000 }),
  discoveredAccounts: () => queryOptions({ queryKey: ["accounts", "discovered"], queryFn: ({signal}) => apiClient.discoverAccounts(signal), staleTime: 15_000 }),
  notesList: () => queryOptions({ queryKey: ["notes", "list"], queryFn: ({ signal }) => apiClient.notes(signal), staleTime: 2_000 }),
  note: (noteId: string) => queryOptions({
    queryKey: ["notes", "detail", noteId],
    queryFn: ({ signal }) => apiClient.note(noteId, signal),
    refetchInterval: queryPollingInterval(3_000),
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: "always",
    staleTime: 1_000,
  }),
  notesSearch: (input: NoteSearchQuery) =>
    queryOptions({
      queryKey: ["notes", "search", input.q, input.titleOnly, input.scopeId ?? "", input.createdWithin, input.updatedWithin],
      queryFn: ({ signal }) => apiClient.searchNotes(input, signal),
      staleTime: 5_000,
    }),
  terminalSessions: (refetchInterval = 3_000) => queryOptions({ queryKey: ["terminal", "sessions"], queryFn: ({ signal }) => apiClient.terminalSessions(signal), refetchInterval: queryPollingInterval(refetchInterval), staleTime: 1_000 }),
  terminalWorkspace: () => queryOptions({ queryKey: ["terminal", "workspace"], queryFn: ({ signal }) => apiClient.terminalWorkspace(signal), staleTime: 1_000 }),
};
