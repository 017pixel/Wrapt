import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { useIntroPreferences } from "../../stores/introPreferences";
import { PageIntroCard } from "./PageIntroCard";
import { WelcomeDialog } from "./WelcomeDialog";
import { pageTipForPath, type PageTip } from "./introContent";
import "./intro.css";

const WELCOME_DELAY_MS = 400;

/**
 * Einhängepunkt für die persönliche Einführung: Willkommensdialog nach dem
 * ersten Start und danach höchstens ein kurzer Tipp pro Seite und Browser.
 */
export function IntroHost() {
  const location = useLocation();
  const navigate = useNavigate();
  const welcomeSeen = useIntroPreferences((state) => state.welcomeSeen);
  const welcomeOpen = useIntroPreferences((state) => state.welcomeOpen);
  const pageTipsEnabled = useIntroPreferences((state) => state.pageTipsEnabled);
  const completeWelcome = useIntroPreferences((state) => state.completeWelcome);
  const [bootReady, setBootReady] = useState(() => useIntroPreferences.getState().welcomeSeen);
  const [activeTip, setActiveTip] = useState<PageTip | null>(null);
  // Schützt den bereits entschiedenen Tipp vor dem doppelten Effektlauf im
  // StrictMode. Beim Schließen wird der Wert geleert, damit nichts zurückkehrt.
  const shownTipRef = useRef<string | null>(null);

  // Kurz warten, damit die Oberfläche steht, bevor der Dialog erscheint.
  useEffect(() => {
    if (bootReady) return;
    if (welcomeSeen) {
      setBootReady(true);
      return;
    }
    const timer = window.setTimeout(() => {
      setBootReady(true);
      if (!useIntroPreferences.getState().welcomeSeen) {
        useIntroPreferences.getState().openWelcome();
      }
    }, WELCOME_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [bootReady, welcomeSeen]);

  // Pro Seitenwechsel genau einmal prüfen. Gesehene Seiten werden beim
  // Anzeigen markiert, damit der Tipp nicht erneut auftaucht.
  useEffect(() => {
    if (!bootReady || welcomeOpen || !pageTipsEnabled) {
      shownTipRef.current = null;
      setActiveTip(null);
      return;
    }
    const tip = pageTipForPath(location.pathname);
    if (!tip) {
      shownTipRef.current = null;
      setActiveTip(null);
      return;
    }
    if (shownTipRef.current === tip.path) {
      setActiveTip(tip);
      return;
    }
    const state = useIntroPreferences.getState();
    if (state.seenPages.includes(tip.path)) {
      shownTipRef.current = null;
      setActiveTip(null);
      return;
    }
    state.markPageSeen(tip.path);
    shownTipRef.current = tip.path;
    setActiveTip(tip);
  }, [bootReady, location.pathname, pageTipsEnabled, welcomeOpen]);

  const openSettings = () => {
    completeWelcome();
    // Nicht direkt nach dem Rundgang noch einen zweiten Onboarding-Hinweis
    // auf der Einstellungsseite hinterherschieben.
    useIntroPreferences.getState().markPageSeen("/settings");
    // Der Dialog liegt auf einem eigenen History-Eintrag. `replace` verhindert,
    // dass nach dem Wechsel ein toter Intro-Schritt im Zurück-Verlauf bleibt.
    // Der Anker öffnet direkt den Bereich, den der letzte Schritt erklärt.
    navigate("/settings#einstellungen:navigation", { replace: true });
  };

  const dismissTip = () => {
    shownTipRef.current = null;
    setActiveTip(null);
  };

  return (
    <>
      <WelcomeDialog
        open={welcomeOpen}
        onClose={completeWelcome}
        onComplete={completeWelcome}
        onOpenSettings={openSettings}
      />
      {/* Dauerhaft gerenderte Live-Region: Screenreader sagen den Inhalt einer
          neu eingefügten Region oft nicht an. Der Text wechselt erst, wenn der
          Tipp wirklich erscheint. */}
      <p className="sr-only" aria-live="polite">
        {activeTip && !welcomeOpen ? `Tipp: ${activeTip.title}. ${activeTip.lead}` : ""}
      </p>
      {activeTip && pageTipForPath(location.pathname)?.path === activeTip.path && !welcomeOpen ? (
        <PageIntroCard tip={activeTip} onDismiss={dismissTip} />
      ) : null}
    </>
  );
}
