import { useId, useMemo, useState } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import type {
  ProjectsResponse,
  TerminalSession,
  TerminalSessionsResponse,
} from "@wrapt/contracts";
import { Link } from "react-router";
import { ChevronRightIcon, TerminalIcon } from "../components/icons";
import { groupDashboardRuntime, type DashboardRuntimeGroup } from "../lib/dashboardRuntime";
import { runWithViewTransition } from "../lib/viewTransition";
import { Panel, PanelError, PanelSkeleton, formatDashboardPath, queryMessage } from "./DashboardPanels";
import "./dashboard-overview-panels.css";

type Query<T> = UseQueryResult<T, Error>;

const terminalKindLabels: Record<TerminalSession["kind"], string> = {
  shell: "Shell",
  codex: "Codex",
  opencode: "OpenCode",
  claude: "Claude Code",
};

const terminalStatusLabels: Record<TerminalSession["status"], string> = {
  starting: "Startet",
  running: "Läuft",
  exited: "Beendet",
  interrupted: "Unterbrochen",
  closed: "Geschlossen",
};

/** Ein Bereich zeigt höchstens so viele Sessions, bevor er kürzt. */
const RUNTIME_ROW_LIMIT = 4;
const RUNTIME_GROUP_LIMIT = 4;

function countLabel(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

function RuntimeGroup({
  group,
  sessionsKnown,
}: {
  group: DashboardRuntimeGroup;
  sessionsKnown: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  const sessions = expanded ? group.sessions : group.sessions.slice(0, RUNTIME_ROW_LIMIT);
  const hidden = group.sessions.length - sessions.length;
  const counts = [
    sessionsKnown ? countLabel(group.sessions.length, "Session", "Sessions") : null,
  ].filter((entry): entry is string => entry !== null);

  return (
    <li className="dash-runtime-group">
      <header>
        <strong>{group.projectName}</strong>
        {counts.length ? <span className="font-mono">{counts.join(" · ")}</span> : null}
      </header>
      <ul id={listId}>
        {sessions.map((session) => (
          <li key={`session-${session.id}`}>
            <Link
              to={`/terminal?session=${encodeURIComponent(session.id)}`}
              className="dash-runtime-row-link"
              aria-label={`${terminalKindLabels[session.kind]} im Terminal öffnen, Status ${terminalStatusLabels[session.status]}, ${formatDashboardPath(session.cwd)}${session.pid ? `, PID ${session.pid}` : ""}, ${session.connectedClients} verbunden`}
            >
              <span className="dash-runtime-main">
                <strong>{terminalKindLabels[session.kind]}</strong>
                <small className="font-mono">{[formatDashboardPath(session.cwd), session.pid ? `PID ${session.pid}` : null, `${session.connectedClients} verbunden`].filter(Boolean).join(" · ")}</small>
              </span>
              <span className="dash-runtime-row-state">{terminalStatusLabels[session.status]}</span>
              <ChevronRightIcon className="h-3.5 w-3.5" />
            </Link>
          </li>
        ))}
        {hidden > 0 || expanded ? (
          <li className="is-static dash-runtime-toggle">
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls={listId}
              onClick={() => runWithViewTransition(() => setExpanded((value) => !value))}
            >
              {expanded ? "Weniger anzeigen" : hidden === 1 ? "1 weiterer Eintrag" : `${hidden} weitere Einträge`}
            </button>
          </li>
        ) : null}
      </ul>
    </li>
  );
}

export function RuntimePanel({
  sessions,
  projects,
}: {
  sessions: Query<TerminalSessionsResponse>;
  projects: Query<ProjectsResponse>;
}) {
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  const sources = [
    { label: "Terminal-Sessions", query: sessions },
    { label: "Projekte", query: projects },
  ];
  const failedSources = sources.filter(({ query }) => query.isError);
  const pendingRuntime = sessions.isPending && !sessions.data;
  const hasRuntimeData = Boolean(sessions.data);
  const groups = useMemo(
    () => groupDashboardRuntime(
      sessions.data?.sessions ?? [],
      projects.data?.projects ?? [],
    ),
    [sessions.data, projects.data],
  );
  const visibleGroups = expanded ? groups : groups.slice(0, RUNTIME_GROUP_LIMIT);
  const sessionCount = groups.reduce((total, group) => total + group.sessions.length, 0);
  const loadedCounts = [
    sessions.data ? countLabel(sessionCount, "Terminal-Session", "Terminal-Sessions") : null,
  ].filter((entry): entry is string => entry !== null);
  const subtitle = loadedCounts.length
    ? loadedCounts.join(" · ")
    : failedSources.length
      ? `${failedSources.map(({ label }) => label).join(", ")} nicht verfügbar`
      : "Laufzeitdaten werden gelesen";
  const emptyLabel = sessions.data ? "Keine Terminal-Sessions." : null;
  const hiddenGroups = Math.max(0, groups.length - RUNTIME_GROUP_LIMIT);

  return (
    <Panel
      title="Laufende Arbeit"
      subtitle={subtitle}
      icon={<TerminalIcon className="h-4 w-4" />}
      name="runtime"
      className="dash-runtime-panel"
      meta={
        <div className="dash-runtime-meta">
          <Link className="dash-link" to="/terminal">Terminals</Link>
        </div>
      }
    >
      <div className="dash-runtime-content">
        {failedSources.length ? (
          <div className="dash-server-notices">
            {failedSources.map(({ label, query }) => (
              <PanelError
                key={label}
                message={`${label}: ${queryMessage(query.error, "Daten konnten nicht geladen werden.")}${query.data ? " Angezeigt werden die zuletzt geladenen Werte." : ""}`}
                onRetry={() => void query.refetch()}
              />
            ))}
          </div>
        ) : null}
        {!hasRuntimeData && pendingRuntime ? <PanelSkeleton label="Laufzeitdaten laden" rows={3} /> : null}
        {hasRuntimeData ? (
          groups.length ? (
            <>
              <ul id={listId} className="dash-runtime-list">
                {visibleGroups.map((group) => (
                  <RuntimeGroup
                    key={group.key}
                    group={group}
                    sessionsKnown={Boolean(sessions.data)}
                  />
                ))}
              </ul>
              {hiddenGroups > 0 ? (
                <button
                  type="button"
                  className="dash-more"
                  aria-expanded={expanded}
                  aria-controls={listId}
                  onClick={() => runWithViewTransition(() => setExpanded((value) => !value))}
                >
                  {expanded
                    ? "Weniger anzeigen"
                    : hiddenGroups === 1
                      ? "1 weiterer Bereich anzeigen"
                      : `${hiddenGroups} weitere Bereiche anzeigen`}
                </button>
              ) : null}
            </>
          ) : emptyLabel ? (
            <p className="dash-muted">{emptyLabel}</p>
          ) : null
        ) : null}
      </div>
    </Panel>
  );
}
