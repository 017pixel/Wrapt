# [5.0.0] - 2026-12-06

T3 Code in der Stable-Version bringt inzwischen viele Funktionen mit, die Wrapt zusätzlich nachgebaut hatte. Doppelte Oberflächen für Nutzung, Limits, Projekte und Coding-Agenten sind deshalb entfernt: Eine Quelle pro Aufgabe reicht, und zwei Darstellungen derselben Daten laufen nur auseinander. Wrapt konzentriert sich auf das, was T3 Code nicht abdeckt: Terminal, Editor, Dateien, Betrieb und Diagnose.

### Verändert
- Die Statusleiste zeigt mehrere Konten pro Anbieter, auch ohne eigene Account-Verwaltung.
- Limits bleiben in der Statusleiste und als Karte auf dem Dashboard sichtbar; Limitüberwachung und Schriftgröße liegen unter Einstellungen → Werkzeuge.
- Dashboard und Einstellungen wurden übersichtlicher gestaltet; Dienste zeigen zusätzliche Informationen.
- Die Terminal-Suche öffnet sich in der Aktionszeile der Seitenleiste; Ordner zeigen ihre Anzahl nur noch eingeklappt.
- Einstellungen werden zuverlässig zwischen Geräten abgeglichen. Veraltete lokale Offline-Änderungen überschreiben keine neueren Serverwerte mehr.
- Bei der Skill-Installation werden Namenskollisionen mit vorhandenen Hermes-Skills berücksichtigt.

### Behoben
- Änderungen an der Limitüberwachung erscheinen sofort in der Statusleiste, ohne die Seite neu zu laden.
- Sichtbare Aktionsmenüs wie die drei Punkte an Terminals und Dateien bleiben bei deaktivierten Rechtsklick-Menüs nutzbar.
- Kontextmenü-Einträge zoomen beim Drücken nicht mehr.
- Eine Sicherheitslücke in der Verarbeitung von HTML wurde geschlossen.

### Entfernt
- Die eigenständige Seite „Nutzung und Limits“ ist samt Timeline, Prognosen, Projekt-/Modellauswertung, Euro-Umrechnung und Codex-Reset-Historie entfernt. Diese Auswertung gehört zu T3 Code; Wrapt zeigt nur noch die Limits, die T3 nicht liefert.
- Die KI-Account-Verwaltung, ihre API, die Account-Tabellen, der Umschalter und `scripts/ki-account.sh` sind entfernt. Konten werden in T3, CodexBar oder der jeweiligen CLI verwaltet.
- Die eigenständigen Seiten für Codex, Claude Code und OpenCode sind entfernt; T3 Code startet die Agenten als Provider.
- Die Projektseite und die Projekt-Detailseite sind entfernt. Die Projektregistry bleibt für Dashboard, Dateien, Notizen, Terminals und Panels erhalten.
- Das globale Rechtsklick-Menü auf freien Flächen und die Schnellaktionen sind samt Einstellungen entfernt. Kontextmenüs erscheinen nur noch direkt an Dateien, Ordnern, Terminals, Projekten und Plugins.
- Das Dashboard-Feld „Wrapt im Überblick“ sowie die Bedienelemente für Einführung und Seitentipps wurden entfernt.
- Die allgemeinen Einstellungen bieten keine App-Installation und keinen separaten Knopf für verfügbare App-Updates mehr.
