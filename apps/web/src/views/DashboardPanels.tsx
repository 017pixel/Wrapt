import type { UseQueryResult } from "@tanstack/react-query";
import type { CSSProperties, ReactNode } from "react";
import { RefreshIcon, WarningIcon } from "../components/icons";
import { formatRequestId, queryErrorGuide } from "../lib/queryErrorGuide";

export function Panel({
  name,
  title,
  subtitle,
  icon,
  meta,
  children,
  className = "",
}: {
  /** Eindeutiger Name für die Übergangsanimation im Bento-Raster. */
  name: string;
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  meta?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`dash-panel ${className}`}
      style={{ viewTransitionName: `dash-panel-${name}` } as CSSProperties}
    >
      <header className="dash-panel-head">
        <div className="dash-panel-title">
          {icon ? <span className="dash-panel-icon">{icon}</span> : null}
          <div>
            <h2>{title}</h2>
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
        </div>
        {meta ? <div className="dash-panel-meta">{meta}</div> : null}
      </header>
      {children}
    </section>
  );
}

export function PanelError({ message, error, onRetry }: { message: string; error?: unknown; onRetry?: () => void }) {
  const guide = error === undefined ? null : queryErrorGuide(error, message);
  const requestZeile = guide ? formatRequestId(guide.requestId) : null;
  const friendlyCause = guide?.kind === "netzwerk"
    ? "Die Verbindung wurde unterbrochen."
    : guide?.kind === "timeout"
      ? "Die Anfrage hat zu lange gedauert."
      : guide?.kind === "validierung"
        ? "Die Serverantwort konnte nicht gelesen werden."
        : guide?.ursache ?? message;
  return (
    <div className="dash-notice is-bad" role="alert">
      <WarningIcon className="h-4 w-4 shrink-0" aria-hidden />
      <div className="dash-notice-copy">
        <strong>{guide?.titel ?? "Aktualisierung nicht möglich"}</strong>
        <p>{friendlyCause}</p>
        {guide ? <small>{[guide.aktion, guide.docsHinweis, requestZeile].filter(Boolean).join(" ")}</small> : null}
      </div>
      {onRetry ? <button type="button" className="quiet-button min-h-11 shrink-0 px-4" onClick={onRetry}><RefreshIcon className="h-4 w-4" /> Erneut versuchen</button> : null}
    </div>
  );
}

export function PanelSkeleton({ label, rows = 3 }: { label: string; rows?: number }) {
  return (
    <div className="dash-skeleton" role="status">
      {Array.from({ length: rows }, (_, index) => (
        <span key={index} className="dash-skeleton-line" />
      ))}
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function queryMessage(error: unknown, fallback: string): string {
  return queryErrorGuide(error, fallback).ursache;
}

export function statusTone(state: string): "default" | "ok" | "warn" | "bad" {
  if (state === "active" || state === "running" || state === "ready") return "ok";
  if (state === "checking" || state === "starting" || state === "degraded" || state === "interrupted") return "warn";
  if (state === "error" || state === "exited" || state === "closed" || state === "failed") return "bad";
  return "default";
}

export function formatDashboardPath(path: string): string {
  const parts = path.split("/").filter(Boolean);
  return parts.length > 3 ? `…/${parts.slice(-2).join("/")}` : path;
}

export type DashboardQuery<T> = UseQueryResult<T, Error>;

export function Facts({ items, min = "132px" }: { items: { label: string; value: string; title?: string; mono?: boolean }[]; min?: string }) {
  return (
    <dl className="dash-facts" style={{ "--dash-fact-min": min } as CSSProperties}>
      {items.map((item) => (
        <div key={item.label}>
          <dt>{item.label}</dt>
          <dd className={item.mono === false ? "" : "font-mono"} title={item.title}>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
