import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import portrait from "../../assets/intro/benjamin.png";
import { useModalFocus } from "../../lib/useModalFocus";
import {
  CloseIcon,
  DashboardIcon,
  EinstellungenIcon,
  T3CodeIcon,
  WraptIcon,
} from "../icons";

interface WelcomeDialogProps {
  open: boolean;
  onClose: () => void;
  onComplete: () => void;
  onOpenSettings: () => void;
}

const STEP_COUNT = 3;

function DashboardPreview() {
  return (
    <div className="intro-dashboard-preview" aria-hidden="true">
      <div className="intro-preview-window">
        <span />
        <span />
        <span />
      </div>
      <div className="intro-preview-metrics">
        <div><small>Status</small><strong><span /></strong></div>
        <div><small>Arbeit</small><strong><span /></strong></div>
        <div><small>Dienste</small><strong><span /></strong></div>
      </div>
      <div className="intro-preview-list">
        <span /><span /><span />
      </div>
    </div>
  );
}

function SidebarPreview() {
  const groups = [
    { label: "Allgemein", icon: DashboardIcon, rows: ["Dashboard", "Projekte"] },
    { label: "Werkzeuge", icon: T3CodeIcon, rows: ["T3 Code", "Terminal"] },
    { label: "Account und System", icon: EinstellungenIcon, rows: ["Plugins", "Einstellungen"] },
  ];
  return (
    <div className="intro-sidebar-preview" aria-hidden="true">
      <div className="intro-preview-brand"><WraptIcon className="h-4 w-4" /><span>Wrapt</span></div>
      {groups.map(({ label, icon: Icon, rows }) => (
        <div className="intro-preview-group" key={label}>
          <div className="intro-preview-group-label"><Icon className="h-3.5 w-3.5" /><span>{label}</span></div>
          {rows.map((row) => <div className="intro-preview-row" key={row}><span className="intro-preview-dot" />{row}</div>)}
        </div>
      ))}
    </div>
  );
}

function StepHeading({ id, children }: { id: string; children: ReactNode }) {
  return <h2 id={id} className="intro-title" data-intro-title tabIndex={-1}>{children}</h2>;
}

export function WelcomeDialog({ open, onClose, onComplete, onOpenSettings }: WelcomeDialogProps) {
  const [step, setStep] = useState(0);
  const frameRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const historyId = useRef(`wrapt-intro-${Math.random().toString(36).slice(2)}`);
  const closingRef = useRef(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  const requestClose = () => {
    if (closingRef.current) return;
    const state = window.history.state as Record<string, unknown> | null;
    if (state?.wraptIntro === historyId.current) {
      // Ein zweiter Klick oder Escape darf keinen weiteren History-Schritt
      // zurückgehen, bevor `popstate` den Dialog tatsächlich schließt.
      closingRef.current = true;
      window.history.back();
      return;
    }
    closeRef.current();
  };

  useModalFocus(frameRef, open, requestClose);

  useEffect(() => {
    if (!open) return;
    setStep(0);
    closingRef.current = false;
    const introHistoryId = historyId.current;
    const previousOverflow = document.body.style.overflow;
    window.history.pushState(
      { ...(window.history.state ?? {}), wraptIntro: introHistoryId },
      "",
      window.location.href,
    );
    document.body.style.overflow = "hidden";
    const handlePopState = () => closeRef.current();
    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
      document.body.style.overflow = previousOverflow;
      // Wird der Dialog von außen geschlossen, bleibt der gepushte Marker
      // sonst als toter Zurück-Schritt stehen. Nur den eigenen Marker
      // entfernen, niemals fremde History-Zustände anfassen.
      const state = window.history.state as Record<string, unknown> | null;
      if (state?.wraptIntro === introHistoryId) {
        const rest = { ...state };
        delete rest.wraptIntro;
        window.history.replaceState(rest, "", window.location.href);
      }
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      // Beim Schrittwechsel bekommt die neue Überschrift den Fokus. So wird
      // der neue Abschnitt vorgelesen und der Blick bleibt oben, statt zum
      // Aktionsfooter zu springen.
      const selector = step === 0 ? "[data-intro-primary]" : "[data-intro-title]";
      frameRef.current?.querySelector<HTMLElement>(selector)?.focus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [open, step]);

  if (!open) return null;

  const finish = (action: () => void) => {
    action();
    requestClose();
  };

  const finishWithSettings = () => {
    onOpenSettings();
    // BrowserRouter hat den Verlauf bereits ersetzt. Bei einer MemoryRouter-
    // Navigation bleibt der Marker stehen; dann ohne Zurück-Sprung aufräumen.
    const state = window.history.state as Record<string, unknown> | null;
    if (state?.wraptIntro === historyId.current) {
      const rest = { ...state };
      delete rest.wraptIntro;
      window.history.replaceState(rest, "", window.location.href);
    }
    closeRef.current();
  };

  return createPortal(
    <div className="modal-backdrop" role="presentation" onPointerDown={requestClose}>
      <div
        ref={frameRef}
        className="modal-sheet intro-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <div className="intro-topbar">
          <div className="intro-progress" aria-hidden="true">
            {Array.from({ length: STEP_COUNT }, (_, index) => (
              <span key={index} className={index <= step ? "is-done" : ""} />
            ))}
          </div>
          <span className="intro-step-count" aria-hidden="true">{step + 1}/{STEP_COUNT}</span>
          <span className="sr-only" aria-live="polite">Schritt {step + 1} von {STEP_COUNT}</span>
          <button type="button" className="icon-button intro-close" onClick={requestClose} aria-label="Einführung schließen">
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="intro-body" key={step}>
          {step === 0 ? (
            <div className="intro-welcome">
              <div className="intro-welcome-head">
                <img className="intro-portrait" src={portrait} alt="Benjamin" width={112} height={161} />
                <div className="intro-welcome-copy">
                  <p className="intro-kicker">Von Benjamin · 017pixel</p>
                  <StepHeading id={titleId}>Willkommen bei Wrapt.</StepHeading>
                  <p className="intro-lead">Wrapt ist mein privater Arbeitsplatz im Browser: Projekte, Terminals und Coding-Agenten auf deinem eigenen Server.</p>
                </div>
              </div>
              <blockquote className="intro-quote">
                <p>Ich hoffe, dir gefällt dieses Projekt. Es ist Open Source, und ich habe viel Zeit und Mühe hineingesteckt. Wenn du Verbesserungen hast, öffne gern eine Pull Request oder schreib mir auf GitHub. Feedback, Fehlermeldungen und neue Ideen sind immer willkommen. Jetzt wünsche ich dir viel Spaß bei der Nutzung.</p>
                <footer>— Benjamin</footer>
              </blockquote>
              <p className="intro-credit">Wrapt ist eine Companion-App zu <a href="https://github.com/pingdotgg/t3code" target="_blank" rel="noreferrer">T3 Code</a> und von T3 Code inspiriert. Danke an Theo und das T3-Team.</p>
            </div>
          ) : null}

          {step === 1 ? (
            <div className="intro-step">
              <p className="intro-kicker">Das Dashboard</p>
              <StepHeading id={titleId}>Dein Server. Deine Arbeit. Auf einen Blick.</StepHeading>
              <p className="intro-lead">Das Dashboard ist dein Startpunkt: Es zeigt, was läuft und wo du eingreifen musst.</p>
              <DashboardPreview />
              <ul className="intro-bullets">
                <li>Status und Messwerte zeigen, ob Server und Dienste gesund sind.</li>
                <li>Laufende Arbeit aus Projekten und Agenten erscheint direkt auf dem Dashboard.</li>
                <li>Dienste und Nutzung erreichst du mit einem Klick.</li>
              </ul>
              <p className="intro-hint">Kacheln und Bereiche stellst du unter Einstellungen → Navigation zusammen.</p>
            </div>
          ) : null}

          {step === 2 ? (
            <div className="intro-step">
              <p className="intro-kicker">Die Navigation</p>
              <StepHeading id={titleId}>Alle Werkzeuge. Deine Reihenfolge.</StepHeading>
              <p className="intro-lead">Die Navigation sortiert deinen Arbeitsplatz in drei Bereiche.</p>
              <SidebarPreview />
              <p className="intro-hint">Unter Einstellungen → Navigation blendest du Seiten aus. Die Reihenfolge änderst du direkt in der Navigation.</p>
              <p className="intro-hint">Fehlt dir ein Feature? Baue es als Plugin – am schnellsten mit einem KI-Agenten auf der Plugin-Seite.</p>
            </div>
          ) : null}
        </div>

        <div className="intro-actions">
          {step === 0 ? (
            <>
              <button type="button" className="quiet-button" onClick={() => finish(onComplete)}>Direkt loslegen</button>
              <button type="button" className="quiet-button-primary" data-intro-primary data-modal-autofocus onClick={() => setStep(1)}>Einführung starten</button>
            </>
          ) : null}
          {step === 1 ? (
            <>
              <button type="button" className="quiet-button" onClick={() => setStep(0)}>Zurück</button>
              <button type="button" className="quiet-button-primary" data-intro-primary onClick={() => setStep(2)}>Weiter</button>
            </>
          ) : null}
          {step === 2 ? (
            <>
              <button type="button" className="quiet-button" onClick={() => setStep(1)}>Zurück</button>
              <button type="button" className="quiet-button" onClick={finishWithSettings}>Navigation einstellen</button>
              <button type="button" className="quiet-button-primary" data-intro-primary onClick={() => finish(onComplete)}>Fertig</button>
            </>
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}
