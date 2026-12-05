import type { CodexResetHistoryResponse, ResetCredit, UsageTimelineLane } from "@wrapt/contracts";
import { CoinsIcon, ExternalLinkIcon, WarningIcon } from "../icons";
import { formatCountdown } from "../../lib/usageView";

const dateTime = new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short" });

function formatDate(value: string | null): string {
  if (!value) return "nicht bekannt";
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? dateTime.format(date) : "nicht bekannt";
}

function isExpired(credit: ResetCredit, now: number): boolean {
  return credit.status.toLowerCase() === "available" && Boolean(credit.expiresAt) && Date.parse(credit.expiresAt!) <= now;
}

function creditExpiry(credit: ResetCredit, now: number): string {
  if (!credit.expiresAt) return "Kein Ablaufdatum bekannt";
  const expiresAt = Date.parse(credit.expiresAt);
  if (!Number.isFinite(expiresAt)) return "Ablaufdatum unbekannt";
  if (expiresAt <= now) return `Abgelaufen am ${formatDate(credit.expiresAt)}`;
  return `Gültig bis ${formatDate(credit.expiresAt)} · läuft in ${formatCountdown(expiresAt, now)}`;
}

function creditTitle(credit: ResetCredit): string {
  return credit.title === "Full reset" ? "Vollständiger Limit-Reset" : credit.title;
}

function creditDescription(credit: ResetCredit): string {
  return credit.description === "A free reset of your Codex limits" ? "Kostenloser Reset deiner Codex-Limits" : credit.description;
}

function accountCredits(lanes: UsageTimelineLane[]) {
  return lanes
    .filter((lane) => lane.providerId === "codex")
    .flatMap((lane) => lane.resetCredits.map((credit) => ({ account: lane.accountLabel, credit })))
    .sort((left, right) => (Date.parse(left.credit.expiresAt ?? "9999-12-31") - Date.parse(right.credit.expiresAt ?? "9999-12-31")));
}

export function CodexResetCreditsPanel({ lanes, visible, now: nowProp }: { lanes: UsageTimelineLane[]; visible: boolean; now?: number }) {
  const credits = accountCredits(lanes);
  const codexAccounts = lanes.filter((lane) => lane.providerId === "codex");
  if (!visible || codexAccounts.length === 0) return null;
  const now = nowProp ?? Date.now();

  return (
    <section className="usage-forecast usage-reset-panel" aria-labelledby="codex-reset-credits-title">
      <div className="usage-section-heading">
        <div><p className="usage-provider-kicker">Codex</p><h2 id="codex-reset-credits-title">Banked Resets</h2></div>
      </div>
      {credits.length === 0 ? <p className="usage-empty">Aktuell sind keine Banked Resets für die überwachten Codex-Accounts bekannt.</p> : (
        <ul className="usage-reset-list">
          {credits.map(({ account, credit }) => (
            <li key={`${account}-${credit.id}`} data-credit-status={isExpired(credit, now) ? "abgelaufen" : "verfügbar"}>
              <span className="usage-reset-icon" aria-hidden><CoinsIcon /></span>
              <div className="usage-reset-copy">
                <div className="usage-reset-title"><strong>{creditTitle(credit)}</strong></div>
                <p className="usage-reset-account">{account} · vergeben am {formatDate(credit.grantedAt)}</p>
                <small>{creditExpiry(credit, now)}{credit.description ? ` · ${creditDescription(credit)}` : ""}</small>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function CodexResetHistoryPanel({ data, isPending, isError }: { data: CodexResetHistoryResponse | undefined; isPending: boolean; isError: boolean }) {
  if (data?.status === "disabled") return null;

  return (
    <section className="usage-forecast usage-reset-panel" aria-labelledby="codex-reset-history-title">
      <div className="usage-section-heading">
        <div><p className="usage-provider-kicker">Optionale Quelle</p><h2 id="codex-reset-history-title">Tibo-Reset-Historie</h2></div>
      </div>
      {isPending ? <p className="usage-empty">Globale Reset-Ankündigungen werden geladen.</p> : data?.status === "unavailable" || !data || isError ? (
        <p className="usage-reset-warning"><WarningIcon />Die externe Reset-Historie ist momentan nicht erreichbar.</p>
      ) : (
        <>
          <dl className="usage-reset-stats">
            <div><dt>Letzter Reset</dt><dd>{formatDate(data.stats.lastResetAt)}</dd></div>
            <div><dt>Erfasst</dt><dd>{data.stats.total}</dd></div>
            <div><dt>Ø Abstand</dt><dd>{data.stats.averageIntervalDays === null ? "unbekannt" : `${data.stats.averageIntervalDays.toFixed(1)} Tage`}</dd></div>
          </dl>
          {data.error ? <p className="usage-reset-warning"><WarningIcon />{data.error}</p> : null}
          {data.resets.length > 0 ? <ul className="usage-reset-list usage-reset-history-list">
            {data.resets.slice(0, 8).map((reset) => (
              <li key={reset.id} data-reset-type={reset.resetType}>
                <div className="usage-reset-history-date"><strong>{formatDate(reset.announcedAt)}</strong></div>
                <div className="usage-reset-copy"><p>{reset.text}</p><a href={reset.sourceUrl} target="_blank" rel="noreferrer">Quelle auf X <ExternalLinkIcon /></a></div>
              </li>
            ))}
          </ul> : <p className="usage-empty">Noch keine Reset-Ankündigungen verfügbar.</p>}
          <small className="usage-reset-footnote">Globale Community-Historie, keine Bestätigung für deinen persönlichen Account.</small>
        </>
      )}
    </section>
  );
}
