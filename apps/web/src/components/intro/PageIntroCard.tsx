import { useEffect, useId } from "react";
import { CloseIcon, ExternalLinkIcon } from "../icons";
import type { PageTip } from "./introContent";

interface PageIntroCardProps {
  tip: PageTip;
  onDismiss: () => void;
}

/**
 * Nicht blockierender Seitentipp. Bewusst ohne Fokusfalle und ohne Autofokus,
 * damit das Terminal beim Erscheinen weiter Tastatureingaben bekommt. Escape
 * schließt die Karte, außer der Fokus liegt gerade in einem Eingabefeld.
 */
export function PageIntroCard({ tip, onDismiss }: PageIntroCardProps) {
  const titleId = useId();
  const Icon = tip.icon;

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || target.closest("input, textarea, select, [contenteditable='true']"))) return;
      event.preventDefault();
      onDismiss();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onDismiss]);

  return (
    <aside
      className="page-intro-card"
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
    >
      <div className="page-intro-head">
        <span className="page-intro-icon"><Icon className="h-5 w-5" /></span>
        <div className="page-intro-heading">
          <p className="page-intro-kicker">Kurzer Tipp</p>
          <h2 id={titleId}>{tip.title}</h2>
        </div>
        <button type="button" className="icon-button page-intro-close" onClick={onDismiss} aria-label="Seitentipp schließen">
          <CloseIcon className="h-4 w-4" />
        </button>
      </div>
      <p className="page-intro-lead">{tip.lead}</p>
      <ul className="page-intro-bullets">
        {tip.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}
      </ul>
      {tip.docsLink ? (
        <a className="page-intro-docs" href={tip.docsLink.href} target="_blank" rel="noreferrer">
          Mehr erfahren: {tip.docsLink.label}
          <ExternalLinkIcon className="h-3.5 w-3.5" />
        </a>
      ) : null}
      <div className="page-intro-mobile-dismiss">
        <button type="button" className="quiet-button" onClick={onDismiss}>Alles klar</button>
      </div>
    </aside>
  );
}
