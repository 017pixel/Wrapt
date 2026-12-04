import type { ComponentType } from "react";
import {
  ClaudeCodeIcon,
  CodeServerIcon,
  CodexIcon,
  EinstellungenIcon,
  ExtensionsIcon,
  FinderIcon,
  HermesIcon,
  NutzungIcon,
  OpenCodeIcon,
  ProjekteIcon,
  SkillsIcon,
  T3CodeIcon,
  TerminalIcon,
  TodoIcon,
} from "../icons";

/**
 * Ein kurzer, persönlicher Tipp pro Hauptseite. Die Texte erklären nur, was
 * auf der Seite passiert und was den Einstieg leichter macht. Bewusst kein
 * Tipp für das Dashboard: Das erklärt der Willkommensdialog.
 */

export interface PageTipLink {
  label: string;
  href: string;
}

export interface PageTip {
  /** Stabiler Schlüssel; zugleich der Pfad. */
  path: string;
  title: string;
  lead: string;
  bullets: string[];
  icon: ComponentType<{ className?: string }>;
  docsLink?: PageTipLink;
}

export const pageTips: Record<string, PageTip> = {
  "/projects": {
    path: "/projects",
    title: "Deine Projekte an einem Ort.",
    lead: "Jedes Projekt bündelt Ordner, Werkzeuge und Agenten an einer Stelle.",
    bullets: [
      "Wähle ein Projekt und öffne danach direkt den passenden Agenten.",
      "Neue Ordner unter deinem Projektstamm erscheinen automatisch.",
      "Werkzeuge startest du direkt aus der Projektkarte.",
    ],
    icon: ProjekteIcon,
  },
  "/t3-code": {
    path: "/t3-code",
    title: "T3 Code für den großen Zusammenhang.",
    lead: "Hier planst du mit dem Agenten und arbeitest mehrere Threads nebeneinander ab.",
    bullets: [
      "Starte einen Thread und beschreibe deine Aufgabe in normaler Sprache.",
      "Mehrere Threads laufen parallel, ohne dass du den Kontext verlierst.",
      "Änderungen landen direkt im Projektordner auf deinem Server.",
    ],
    icon: T3CodeIcon,
    docsLink: { label: "T3 Code auf GitHub", href: "https://github.com/pingdotgg/t3code" },
  },
  "/hermes-agent": {
    path: "/hermes-agent",
    title: "Hermes behält den Überblick.",
    lead: "Hermes ist dein Agent für Recherche, Erinnerungen und wiederkehrende Aufgaben.",
    bullets: [
      "Chatte mit Hermes oder gib ihm Aufgaben für später.",
      "Skills, Memory und Zeitpläne liegen an einem Ort.",
      "Die native V2-Fläche schaltest du unter Einstellungen → Experimente frei.",
    ],
    icon: HermesIcon,
    docsLink: { label: "Hermes Agent auf GitHub", href: "https://github.com/NousResearch/hermes-agent" },
  },
  "/code-editor": {
    path: "/code-editor",
    title: "Code-Server für den letzten Schliff.",
    lead: "Öffne Dateien direkt im Browser und arbeite ohne lokalen Checkout.",
    bullets: [
      "Der Editor kennt deine Projektordner.",
      "Terminal und Agenten bleiben daneben erreichbar.",
    ],
    icon: CodeServerIcon,
  },
  "/terminal": {
    path: "/terminal",
    title: "Deine Shell, immer dabei.",
    lead: "Das Terminal läuft auf dem Server und überlebt einen Neustart der Oberfläche.",
    bullets: [
      "Sitzungen bleiben erhalten, auch wenn du den Browser schließt.",
      "Auf dem Handy helfen dir die Tasten über der Tastatur.",
      "Mehrere Tabs laufen parallel in eigenen Sitzungen.",
    ],
    icon: TerminalIcon,
  },
  "/opencode": {
    path: "/opencode",
    title: "OpenCode im Browser.",
    lead: "Die offizielle OpenCode-Weboberfläche läuft direkt in Wrapt.",
    bullets: [
      "Wähle das Projekt, in dem OpenCode arbeiten soll.",
      "Chat, Sitzungen und Aufgaben liegen in der offiziellen Oberfläche.",
    ],
    icon: OpenCodeIcon,
  },
  "/codex": {
    path: "/codex",
    title: "Codex für klare Aufgaben.",
    lead: "Beschreibe die Änderung, und Codex arbeitet sie im Projektordner ab.",
    bullets: [
      "Starte mit einer kleinen, klar umrissenen Aufgabe.",
      "Prüfe den Diff, bevor du ihn übernimmst.",
      "Jede Sitzung gehört zu genau einem Projekt.",
    ],
    icon: CodexIcon,
  },
  "/claude": {
    path: "/claude",
    title: "Claude Code für längere Strecken.",
    lead: "Claude Code eignet sich für Umbauten, bei denen viele Dateien zusammenspielen.",
    bullets: [
      "Beschreibe das Ziel und die Grenzen der Aufgabe.",
      "Lass dir den Plan zeigen, bevor der Agent Dateien ändert.",
      "Am Ende zählt der geprüfte Diff, nicht die Zusammenfassung.",
    ],
    icon: ClaudeCodeIcon,
  },
  "/files": {
    path: "/files",
    title: "Dateien ohne Umweg.",
    lead: "Durchsuche und öffne deine Projektdateien direkt im Browser.",
    bullets: [
      "Der Dateibaum folgt dem ausgewählten Projekt.",
      "Vorschauen zeigen Text und Bilder, ohne Download.",
    ],
    icon: FinderIcon,
  },
  "/ki-skills": {
    path: "/ki-skills",
    title: "Skills sind deine Abkürzungen.",
    lead: "Wiederkehrende Anweisungen liegen als Skill bereit und werden vom Agenten geladen.",
    bullets: [
      "Ein Skill beschreibt, wie eine Aufgabe in deinem Projekt erledigt wird.",
      "Änderungen wirken sofort für neue Agenten-Sitzungen.",
      "Halte Skills kurz und konkret.",
    ],
    icon: SkillsIcon,
  },
  "/notizen": {
    path: "/notizen",
    title: "Ideen bleiben griffbereit.",
    lead: "Halte Ideen, Entscheidungen und offene Punkte direkt neben der Arbeit fest.",
    bullets: [
      "Notizen unterstützen Markdown, Tabellen und Verweise.",
      "Verlinke Seiten untereinander mit stabilen Verweisen.",
      "Alles liegt lokal in deiner Wrapt-Instanz.",
    ],
    icon: TodoIcon,
  },
  "/plugins": {
    path: "/plugins",
    title: "Plugins erweitern deinen Arbeitsplatz.",
    lead: "Baue dir Wrapt so, wie du es brauchst, ohne den Kern zu verbiegen.",
    bullets: [
      "Starte unter „Neues Plugin erstellen“ den Weg „Mit KI erstellen“.",
      "Beschreibe dein Feature, prüfe das Ergebnis und aktiviere es.",
      "Neue Seiten, Panels und Werkzeuge erscheinen automatisch in der Oberfläche.",
    ],
    icon: ExtensionsIcon,
  },
  "/usage": {
    path: "/usage",
    title: "Nutzung im Blick.",
    lead: "Sieh nach, wie viel Spielraum deine Konten und Dienste noch haben.",
    bullets: [
      "Limits und Reset-Zeiten werden je Konto zusammengefasst.",
      "Die Ansicht merkt sich deine Darstellung.",
    ],
    icon: NutzungIcon,
  },
  "/settings": {
    path: "/settings",
    title: "Einstellungen machen Wrapt zu deinem.",
    lead: "Passe Navigation, Seiten und Seitentipps an deinen Alltag an.",
    bullets: [
      "Blende Seiten aus. Die Reihenfolge änderst du direkt in der Navigation.",
      "Mit „Einführung erneut anzeigen“ unter Allgemein → Über Wrapt holst du die Einführung jederzeit zurück.",
      "Seitentipps lassen sich auf derselben Karte abschalten.",
    ],
    icon: EinstellungenIcon,
  },
};

/** Tipp zur aktuellen Route; unbekannte Pfade und das Dashboard bleiben leer. */
export function pageTipForPath(pathname: string): PageTip | null {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  const exact = pageTips[normalized];
  if (exact) return exact;
  // Unterseiten erben den Tipp der längsten passenden Elternebene,
  // etwa /projects/team oder /notizen/fenster/notiz.
  let best: PageTip | null = null;
  for (const [path, tip] of Object.entries(pageTips)) {
    if (!normalized.startsWith(`${path}/`)) continue;
    if (!best || path.length > best.path.length) best = tip;
  }
  return best;
}
