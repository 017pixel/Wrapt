import { useState } from "react";
import type { TimelineLane } from "../../lib/quotaTimeline";
import type { UsageWindow } from "@wrapt/contracts";
import { formatUsageReset } from "../../lib/usage";
import { formatRelativeTime } from "../../lib/format";
import { formatCountdown, limitLevel, shortWindowLabel, type AccountLimitView } from "../../lib/usageView";
import { CoinsIcon, WarningIcon } from "../icons";
import { ModalFrame } from "../ModalDialog";

const providerName: Record<TimelineLane["providerId"], string> = {
  codex: "Codex",
  claude: "Claude Code",
  opencode: "OpenCode Go",
};

const resetDateTime = new Intl.DateTimeFormat("de-DE", { dateStyle: "short", timeStyle: "short" });

function nextReset(view: AccountLimitView): { at: number; relative: string; exact: string } | null {
  const resets = view.apiLane.windows
    .map((window) => window.resetsAt ? Date.parse(window.resetsAt) : Number.NaN)
    .filter((value) => Number.isFinite(value) && value > Date.now())
    .sort((a, b) => a - b);
  const at = resets[0];
  if (at === undefined) return null;
  return {
    at,
    relative: `Reset in ${formatCountdown(at, Date.now())}`,
    exact: formatUsageReset(new Date(at).toISOString()),
  };
}

function LimitCell({ label, remaining }: { label: string; remaining: number | null }) {
  return (
    <span className={`uat-limit ${remaining === null ? "is-empty" : ""}`}>
      <span className="uat-limit-label">{shortWindowLabel(label)}</span>
      <strong className="uat-limit-value">{remaining === null ? "—" : `${Math.round(remaining)} %`}</strong>
    </span>
  );
}

function windowDuration(minutes: number | null): string {
  if (minutes === null) return "unbekannt";
  if (minutes >= 1_440) return `${Math.round(minutes / 1_440)} Tage`;
  if (minutes >= 60) return `${Math.round(minutes / 60)} Std.`;
  return `${minutes} Min.`;
}

function LimitWindow({ window, warningThreshold }: { window: UsageWindow; warningThreshold: number }) {
  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  const remaining = Math.max(0, Math.min(100, window.remainingPercent));
  const used = Math.max(0, Math.min(100, window.usedPercent));
  const level = limitLevel(remaining, warningThreshold);
  const resetAt = window.resetsAt ? Date.parse(window.resetsAt) : Number.NaN;
  const validReset = Number.isFinite(resetAt);
  const resetIn = validReset && resetAt > Date.now() ? formatCountdown(resetAt, Date.now()) : null;
  const resetExact = validReset ? resetDateTime.format(new Date(resetAt)) : "unbekannt";
  return (
    <article className="uat-limit-window" data-level={level}>
      <div className="uat-gauge">
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle className="uat-gauge-track" cx="50" cy="50" r={radius} />
          <circle
            className="uat-gauge-value"
            cx="50"
            cy="50"
            r={radius}
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - remaining / 100)}
            transform="rotate(-90 50 50)"
          />
        </svg>
        <div className="uat-gauge-label"><strong>{Math.round(remaining)} %</strong><span>frei</span></div>
      </div>
      <div className="uat-limit-window-body">
        <header className="uat-limit-window-head">
          <div>
            <h4>{shortWindowLabel(window.label)}</h4>
          </div>
          {resetIn ? <span className="uat-limit-window-countdown">noch {resetIn}</span> : null}
        </header>
        <div className="uat-limit-meter" role="meter" aria-label={`${shortWindowLabel(window.label)}: frei`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(remaining)}>
          <div className="uat-limit-meter-head">
            <span>Frei <strong>{Math.round(remaining)} %</strong></span>
            <span>Verbraucht <strong>{Math.round(used)} %</strong></span>
          </div>
          <div className="uat-limit-meter-track"><span style={{ width: `${remaining}%` }} /></div>
        </div>
        <div className="uat-limit-window-facts">
          <span>Reset <strong>{resetExact}</strong></span>
          <span>Zeitfenster <strong>{windowDuration(window.windowMinutes)}</strong></span>
        </div>
      </div>
    </article>
  );
}

function statusLabel(status: AccountLimitView["lane"]["status"]): string {
  return status === "available" ? "Aktuell" : status === "partial" ? "Teilweise" : status === "stale" ? "Veraltet" : status === "disabled" ? "Deaktiviert" : "Nicht verfügbar";
}

function DetailRows({ view, showEmail, showPlan, showDataStatus, warningThreshold }: {
  view: AccountLimitView;
  showEmail: boolean;
  showPlan: boolean;
  showDataStatus: boolean;
  warningThreshold: number;
}) {
  const { apiLane, lane } = view;
  return (
    <div className="uat-details">
      <p className="uat-detail-meta">
        <span>{providerName[lane.providerId]}</span>
        <span>{statusLabel(lane.status)}</span>
        <span>Letzter Abruf {lane.updatedAt ? formatRelativeTime(lane.updatedAt) : "unbekannt"}</span>
      </p>

      <section className="uat-detail-section">
        <h3>Limitfenster</h3>
        {apiLane.windows.length > 0 ? (
          <div className="uat-limit-windows">
            {apiLane.windows.map((window) => <LimitWindow key={window.id} window={window} warningThreshold={warningThreshold} />)}
          </div>
        ) : <p className="uat-detail-empty">Für diesen Account liegen keine Limitfenster vor.</p>}
      </section>

      <section className="uat-detail-section">
        <h3>Accountdaten</h3>
        <dl className="uat-account-facts">
          <div><dt>Provider</dt><dd>{providerName[lane.providerId]}</dd></div>
          <div><dt>Account</dt><dd>{apiLane.accountLabel}</dd></div>
          {showEmail && apiLane.email ? <div><dt>E-Mail</dt><dd title={apiLane.email}>{apiLane.email}</dd></div> : null}
          {showPlan && apiLane.plan ? <div><dt>Plan</dt><dd>{apiLane.plan}</dd></div> : null}
          {showDataStatus ? <div><dt>Datenstatus</dt><dd>{lane.status}</dd></div> : null}
        </dl>
      </section>

      {lane.status !== "available" && lane.error ? (
        <p className="uat-detail-error"><WarningIcon className="h-3 w-3" />{lane.error.message}</p>
      ) : null}
      {apiLane.resetCredits.length > 0 ? (
        <p className="uat-detail-credits"><CoinsIcon className="h-3 w-3" />{apiLane.resetCredits.length} Reset-Guthaben</p>
      ) : null}
    </div>
  );
}

export interface UsageAccountTableProps {
  views: AccountLimitView[];
  showProvider: boolean;
  showDataStatus: boolean;
  showEmail: boolean;
  showPlan: boolean;
  warningThreshold: number;
}

export function UsageAccountTable({ views, showProvider, showDataStatus, showEmail, showPlan, warningThreshold }: UsageAccountTableProps) {
  const [openAccountId, setOpenAccountId] = useState<string | null>(null);
  const openView = openAccountId === null ? null : views.find((view) => view.lane.accountId === openAccountId) ?? null;

  if (views.length === 0) {
    return <p className="uat-empty" role="status">Für die gewählten Filter sind keine Accounts sichtbar.</p>;
  }

  return (
    <>
      <div className="uat" role="table" aria-label="Aktuelle Limits je Account">
        <div className="uat-head" role="row">
          <span>Account</span>
          <span>Limits</span>
          <span>Reset</span>
          <span aria-hidden="true" />
        </div>
        {views.map((view) => {
          const { lane, limits } = view;
          const reset = nextReset(view);
          const open = openAccountId === lane.accountId;
          return (
            <div className={`uat-row ${lane.active ? "is-active" : ""}`} role="row" key={lane.accountId}>
              <button
                type="button"
                className="uat-row-main"
                onClick={() => setOpenAccountId((current) => current === lane.accountId ? null : lane.accountId)}
                aria-expanded={open}
                aria-label={`${lane.accountLabel} Details`}
              >
                <span className="uat-account-cell">
                  <span className="uat-account-copy">
                    <strong title={lane.accountLabel}>{lane.accountLabel}</strong>
                    <small>{[showProvider ? providerName[lane.providerId] : null, lane.email && lane.email !== lane.accountLabel ? lane.email : null, lane.plan].filter(Boolean).join(" · ") || providerName[lane.providerId]}</small>
                  </span>
                </span>
                <span className="uat-cell-limits">
                  {limits.length > 0 ? limits.map((limit) => <LimitCell key={limit.label} label={limit.label} remaining={limit.remaining} />) : <span className="uat-no-limits">Keine Limitdaten</span>}
                </span>
                <span className="uat-cell-reset">
                  <strong>{reset?.relative ?? "Reset unbekannt"}</strong>
                  {reset ? <small>{reset.exact}</small> : null}
                </span>
                <span className="uat-cell-expand" aria-hidden="true">{open ? "−" : "+"}</span>
              </button>
            </div>
          );
        })}
      </div>

      <ModalFrame
        open={openView !== null}
        title={openView ? `${openView.lane.accountLabel} · Limits` : "Limitdetails"}
        description={openView ? `${providerName[openView.lane.providerId]}${openView.apiLane.plan ? ` · ${openView.apiLane.plan}` : ""}` : undefined}
        className="uat-dialog"
        onClose={() => setOpenAccountId(null)}
      >
        {() => openView ? (
          <DetailRows
            view={openView}
            showEmail={showEmail}
            showPlan={showPlan}
            showDataStatus={showDataStatus}
            warningThreshold={warningThreshold}
          />
        ) : null}
      </ModalFrame>
    </>
  );
}
