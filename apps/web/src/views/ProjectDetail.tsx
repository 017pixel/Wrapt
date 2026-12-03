import { useNavigate, useParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeftIcon, FolderTreeIcon } from "../components/icons";
import { CodeServerIcon, T3CodeIcon, TerminalIcon } from "../components/icons";
import { wraptQueries } from "../lib/queryOptions";
import { QueryBoundary } from "../components/QueryBoundary";
import { Card } from "../components/Card";
import { StateDot } from "../components/primitives";
import { EmptyState } from "../components/EmptyState";
import { openProjectStandaloneDefault, openToolForProject } from "../lib/wraptActions";
import { useRouteActivity } from "../lib/routeActivity";
import { codeServerState, codeServerUnavailableReason } from "../lib/codeServerAvailability";
import heroFehlerdiagnoseBackground from "../assets/dashboard-artwork/hero-fehlerdiagnose-surface.webp";

export function ProjectDetail() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const routeActive = useRouteActivity();
  const projects = useQuery({ ...wraptQueries.projects(), enabled: routeActive });
  const services = useQuery({ ...wraptQueries.services(), enabled: routeActive });

  return (
    <div className="page-scroll">
      <div className="page-frame max-w-4xl">
        <button
          type="button"
          onClick={() => navigate("/projects")}
          className="mb-8 flex items-center gap-1.5 text-[13px] text-muted transition-colors hover:text-text max-md:-mx-2 max-md:min-h-[44px] max-md:rounded-md max-md:px-2 max-md:py-2 max-md:hover:bg-ink-800"
        >
          <ArrowLeftIcon className="h-4 w-4" /> Projekte
        </button>
        <QueryBoundary {...projects} loadingLabel="Projekt lädt…">
          {(data) => {
            const project = data.projects.find((p) => p.id === projectId);
            if (!project) {
              return (
                <EmptyState
                  artwork={heroFehlerdiagnoseBackground}
                  title="Projekt nicht gefunden"
                  description="Dieses lokale Projekt ist nicht verfügbar."
                  action={(
                    <button type="button" className="quiet-button-primary" onClick={() => navigate("/projects")}>
                      Zu den Projekten
                    </button>
                  )}
                />
              );
            }
            const editorReason = codeServerUnavailableReason(project.links.codeServer !== null, codeServerState(services.data?.services));
            return (
              <>
                <div className="page-heading">
                  <h1>{project.name}</h1>
                  <p>{project.description}</p>
                </div>
                <Card title="Projektinformationen">
                  <dl className="text-[13px]">
                    <div className="data-row">
                      <dt className="w-32 text-faint">Verfügbarkeit</dt>
                      <dd className="flex items-center gap-1.5 text-text">
                        <StateDot state={project.availability === "available" ? "active" : project.availability === "symlink" ? "unknown" : "error"} />
                        {project.availability}
                      </dd>
                    </div>
                    <div className="data-row">
                      <dt className="flex w-32 items-center gap-1.5 text-faint">
                        <FolderTreeIcon className="h-3.5 w-3.5" /> Pfad
                      </dt>
                      <dd className="min-w-0 break-all font-mono text-[12px] text-text">{project.path}</dd>
                    </div>
                  </dl>
                  <div className="mt-5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (project.links.t3Code) {
                          openToolForProject(project, "t3-code");
                          navigate("/t3-code");
                        } else {
                          navigate(openProjectStandaloneDefault(project, editorReason === null));
                        }
                      }}
                      className="quiet-button-primary"
                    >
                      {project.links.t3Code ? <T3CodeIcon className="h-3.5 w-3.5" /> : editorReason === null ? <CodeServerIcon className="h-3.5 w-3.5" /> : <TerminalIcon className="h-3.5 w-3.5" />}
                      {project.links.t3Code ? "T3 öffnen" : editorReason === null ? "Editor öffnen" : "Terminal öffnen"}
                    </button>
                    <button
                      type="button"
                      disabled={editorReason !== null}
                      onClick={() => {
                        openToolForProject(project, "code-server");
                        navigate("/code-editor");
                      }}
                      className="quiet-button"
                    >
                      <CodeServerIcon className="h-3.5 w-3.5" /> Editor
                    </button>
                  </div>
                  {editorReason ? <p className="mt-3 text-[12px] text-faint">{editorReason}</p> : null}
                </Card>

              </>
            );
          }}
        </QueryBoundary>
      </div>
    </div>
  );
}
