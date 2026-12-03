# Agent-Setup — Wrapt einrichten

Diese Datei ist die Schritt-für-Schritt-Anleitung **für einen Coding-Agenten**
(z. B. Claude Code, Codex, OpenCode), der Wrapt auf einem Linux-Server einrichtet.
Der Agent führt die Schritte aus, fragt den Benutzer nach den benötigten Werten und
verifiziert am Ende, dass alles läuft. Der kopierbare Einstiegsprompt steht in der
[README unter „Mit einem Coding-Agenten“](../README.md#mit-einem-coding-agenten-empfohlen).

> Menschliche Nutzer können denselben Ablauf manuell durchführen — siehe die
> [Installationsanleitung](installation.md).

---

## 0. Voraussetzungen (prüfen, nicht raten)

- **Betriebssystem:** Linux mit systemd für den dauerhaften Dienstbetrieb. Lokaler Vordergrundbetrieb auf macOS ist in der [Installationsanleitung](installation.md#lokaler-betrieb-auf-macos) beschrieben.
- **Node.js ≥ 22** und **pnpm 10** (`scripts/install-deps.sh` prüft Node und richtet pnpm bei
  Bedarf über Corepack ein).
- **git**, **curl** und **tmux** — für Repository und Verifikation; tmux wird für persistente
  Terminal-Sitzungen benötigt.
- **jq** — nur für das Tailscale-Serve-Skript (Rollback des Proxy-Zustands).
- **Tailscale** — für den privaten Remote-Zugriff (optional; lokal läuft es auch ohne).
- **code-server** — optional, nur für den eingebetteten Editor.
- **CodexBar-CLI** — optional, nur für die Nutzungs-/Limit-Historie.
- **Hermes Agent** — optional, und nur anbindbar, wenn er bereits installiert ist.

Prüfe zuerst, was vorhanden ist:
```bash
node -v; pnpm -v; git --version; tmux -V; command -v curl; command -v jq; command -v tailscale
```

---

## 1. Werte vom Benutzer erfragen

Stelle dem Benutzer diese Fragen und sammle die Antworten (Pflicht = *):

1. **Systembenutzer & Home-Verzeichnis*** — z. B. `alice` / `/home/alice`
   (Standard: aktueller Benutzer, `id -un` / `$HOME`).
2. **Projekt-Wurzelverzeichnis*** — wo liegen die Projekte? z. B. `/home/alice/projects`.
3. **Zugriffsweg*** — privater Remote-Zugriff über Tailscale oder Browserzugriff nur
   direkt auf diesem Server. Für Remote-Zugriff ohne Tailscale nicht öffentlich freigeben.
4. **Tailscale-Werte** — Hostname, IP, HTTPS-Port (Standard `8443`) und erlaubte
   Login-E-Mails, nur wenn Tailscale-Remotezugriff gewählt wurde.
5. **Lokaler Benutzername** — bei rein lokalem Zugriff der Benutzer, unter dem Wrapt
   läuft. Dafür wird `security.localLoopbackTrust` aktiviert; es erlaubt keinen Zugriff
   von anderen Geräten. Bei Bedarf den Namen auch in `tailscale.adminUsers` eintragen.
6. **Optionale CLI-Pfade** — `codex`, `opencode`, `claude`, `codexbar`, `tmux`
   (Standard: automatische Erkennung im PATH).
7. **CodexBar** — soll die Nutzungshistorie aktiviert werden? Falls ja: Pfad zur
   `codexbar`-Binary und zur `config.json`.
8. **Hermes** — ist Hermes Agent bereits installiert und soll es angebunden werden?

---

## 2. Konfigurationsdateien erzeugen

Die zwei zentralen lokalen, gitignorierten Dateien mit persönlichen Werten sind
`config/wrapt.local.json` und `.env`. Wenn code-server beim systemd-Installationslauf
gefunden wird, legt der Installer zusätzlich `config/code-server.yaml` aus seiner Vorlage an.

### a) `config/wrapt.local.json`
Kopiere `config/wrapt.example.json` nach `config/wrapt.local.json` und trage die
Antworten aus Schritt 1 ein. Bedeutung der Felder:

| Feld | Bedeutung |
|------|-----------|
| `branding.appName` / `shortName` | Anzeigename der App (Titel, Manifest, Footer). |
| `system.user` / `homeDirectory` | Dienstbenutzer und dessen Home. |
| `tailscale.hostname` / `ip` / `httpsPort` | Für Dev-Server-Hosts und den Reverse-Proxy. |
| `tailscale.allowedUsers` | Erlaubte Login-E-Mails für Zugriffe mit Tailscale-Identität. Bei rein lokalem Zugriff kann die Liste leer bleiben. |
| `tailscale.adminUsers` | Administratoren. Ohne Eintrag gilt der erste erlaubte Tailscale-Benutzer als Administrator; lokaler Zugriff erhält dadurch nicht automatisch Adminrechte. |
| `security.localLoopbackTrust` / `localUsername` | Vertrauenswürdiger Zugriff über direkte Loopback-Verbindungen und dessen lokale Identität. Standardmäßig deaktiviert. |
| `paths.*` | Projekt-Roots, Datenverzeichnis, Datenbank, Backups, Assets, Profile. |
| `paths.codexSharedHome` / `claudeSharedHome` / `opencodeSharedHome` | Optional. Gemeinsame Homes der KI-Werkzeuge für den Accountwechsel (Standard: `<home>/.codex`, `<home>/.claude`, `<home>/.local/share/opencode`). |
| `cli.*` | Pfade zu `codexbar`, `codex`, `opencode`, `claude`, `tmux`. |
| `codexbar.configPath` / `oauthProfileHomes` | CodexBar-Konfiguration und optionale OAuth-Profile. |
| `plugins.wraptPluginsSkillPath` | Optionaler absoluter Ersatzpfad für die `$wrapt-plugins`-Anleitung. Ohne Wert nutzt Wrapt den mitgelieferten Skill; `creatorSkillPath` bleibt als alter Schlüssel kompatibel. |
| `hermes.*` | Nur bei Hermes-Anbindung. `cliPath`, `homeDirectory`, `checkoutDirectory` und `pythonPath` trägt `scripts/install-hermes.sh` automatisch ein. |
| `opencodeWeb.*` | Optionale OpenCode-Web-UI hinter `/opencode`. Standardmäßig aus; erst `enabled: true` registriert Proxy, Navigation und systemd-Unit. |

### b) `.env`
Kopiere `.env.example` nach `.env`. Hier gehören **nur Secrets und neutrale Runtime-Knöpfe**
hinein. Persönliche Pfade/Identität gehören **nicht** in die `.env`, sondern in
`config/wrapt.local.json`.

> Env-Variablen in `.env` überschreiben still einzelne Werte aus der zentralen Config.
> Setze persönliche Pfade wie `T3_CLI_PATH`, `HERMES_CLI_PATH` oder `HERMES_HOME` deshalb
> nicht dort. `APP_VERSION` gibt es nicht mehr: Die Produktversion kommt aus `package.json`.
>
> `WRAPT_DEV_TAILSCALE_USER` niemals in die `.env` schreiben — der systemd-Dienst läuft mit
> `NODE_ENV=production` und bricht sonst beim Start ab. Für lokale Entwicklung gehört die
> Variable in die Shell (siehe Schritt 4).

---

## 3. Abhängigkeiten installieren & bauen

```bash
bash scripts/install-deps.sh
```
Das Skript prüft Node/pnpm, legt fehlende `config`/`.env` aus den Vorlagen an, installiert
die Abhängigkeiten und baut alle Pakete. Idempotent — mehrfach ausführbar.

---

## 4. Starten

**Entwicklung** (Server + Vite mit Hot-Reload, Oberfläche auf Port 5173):
```bash
WRAPT_DEV_TAILSCALE_USER=user@example.com pnpm dev
```
Den Wert aus `tailscale.allowedUsers` nehmen. Ohne ihn beantwortet das Backend alle
geschützten API-Aufrufe mit HTTP 401.

**Produktion** (Build + Server auf Port 3010):
```bash
pnpm build && pnpm start
```
Für Zugriff ohne Tailscale muss `security.localLoopbackTrust` aktiviert sein; der Browser muss
direkt auf demselben Rechner zugreifen. Für Remote-Zugriff den privaten Tailscale-Proxy
verwenden. Details stehen unter [Lokaler Zugriff ohne Tailscale](configuration.md#lokaler-zugriff-ohne-tailscale).

**Als systemd-Dienst** (Linux, empfohlener dauerhafter Betrieb):
```bash
bash deploy/systemd/install.sh                    # rendert User-Units aus der Config und installiert sie (kein sudo)
```
Nur wenn Tailscale-Remotezugriff gewählt wurde, den privaten Proxy zusätzlich einrichten:
```bash
bash deploy/proxy/configure-tailscale-serve.sh    # veröffentlicht privat im Tailnet (nutzt intern sudo)
```
CodexBar ist optional und benötigt für seine systemweite Unit `sudo`:
```bash
sudo bash deploy/systemd/install-codexbar.sh
```
Die systemd-Units werden aus den Templates in `deploy/systemd/units/` gerendert und mit den
Werten aus `config/wrapt.local.json` gefüllt (siehe `deploy/systemd/render-units.mjs`).
Der Installationslauf baut, installiert und startet `wrapt.service` (und `code-server.service`,
falls vorhanden) und aktiviert die Units für den tmux-Terminal-Supervisor und T3 Code.
OpenCode Web ist optional und standardmäßig aus; seine Unit wird nur bei
`opencodeWeb.enabled: true` installiert oder aktiviert. Den Supervisor startet das Backend
selbst; ohne OpenCode-Binary wird dessen Unit bewusst übersprungen. Ein Coding-Agent führt
den Lauf nur aus, nachdem der Benutzer den Dienstwechsel ausdrücklich bestätigt hat.

T3 Code und OpenCode Web sind danach noch nicht gestartet. Sie richten sich beim ersten
Backend-Neustart selbst ein (Unit-Sicherung, Prozessstart, Healthcheck; T3 Code installiert
bei Bedarf das npm-Paket) — auslösen über Einstellungen → „Dienst neu starten“ oder
`bash scripts/restart-backend.sh`. OpenCode Web bleibt dabei aus, solange
`opencodeWeb.enabled` nicht `true` ist. Sofort nur für T3 Code:
`bash scripts/sync-t3-channel.sh`, für OpenCode Web: `bash scripts/sync-opencode-web.sh`.
Vor einem Backend-Neustart muss der
Agent die Neustartregel aus `AGENTS.md` beachten und den Benutzer fragen. Ohne bestätigten
Neustart bleiben diese optionalen Dienste zunächst nur eingerichtet beziehungsweise aktiviert.

**Optional: Hermes anbinden** (nur wenn bereits installiert):
```bash
bash scripts/install-hermes.sh
```
Das Skript installiert Hermes nicht neu. Es erkennt CLI, Checkout und virtuelle
Python-Umgebung, erstellt ein Backup, baut die offizielle SPA, trägt die Pfade in
`config/wrapt.local.json` ein und installiert die User-Units.

---

## 4b. KI-Accounts registrieren (optional)

Je Werkzeug — Codex, Claude Code, OpenCode — ist serverweit **genau ein Account aktiv**.
Umgeschaltet wird nur die Anmeldung: Die Anmeldedatei im gemeinsamen Home (`auth.json`, bei
Claude Code `.credentials.json`) ist ein Symlink in den Anmeldespeicher des aktiven Accounts.
Konfiguration, Sessions und Verlauf bleiben geteilt, es gibt also weiterhin nur einen
Projekt- und Sessionbestand.

1. Bestehende Anmeldungen erkennt die Wrapt unter **Nutzung → Accounts** automatisch;
   mit „Registrieren“ werden sie aufgenommen.
2. Weitere Accounts über „Neu anmelden“ hinzufügen — die Anmeldung läuft in einem
   eingebetteten Terminal, bei Codex per Gerätecode ohne localhost-Rückruf.
3. Umschalten per „Aktivieren“ oder auf der Kommandozeile:

```bash
scripts/ki-account.sh                  # alle Accounts, der aktive ist mit * markiert
scripts/ki-account.sh use arbeit       # per Name, E-Mail oder Profilpfad aktivieren
scripts/ki-account.sh use claude privat  # bei mehrdeutigen Namen das Werkzeug voranstellen
```

Ein Account, der noch direkt auf das gemeinsame Home zeigt, bekommt beim ersten Aktivieren
automatisch einen eigenen Anmeldespeicher unter `paths.wraptProfilesRoot`. Zugangsdaten
werden dabei nie gelöscht, sondern verschoben und gesichert.

---

## 4c. Projekt-Skills global verlinken (optional)

Wrapt bringt eigene Skills unter `.agents/skills` mit. Im Projekt funktionieren
sie direkt. Für andere Projekte lassen sie sich in die globalen Skill-Ordner
der Harnesses verlinken.

Frage den Benutzer vorher, ob er das möchte. Zeige die erkannten Ziele:

```bash
bash scripts/install-skills.sh --check
```

Bei Zustimmung:

```bash
bash scripts/install-skills.sh
```

Das Skript erkennt OpenCode, Claude Code, Codex und Hermes an ihren Ordnern
oder CLIs. Es verlinkt nur, überschreibt keine echten Ordner und lässt fremde
Links unangetastet. Entfernen mit `bash scripts/install-skills.sh --uninstall`.
Es gibt keine Annahme über einen bestimmten persönlichen Skill-Ordner.

## 5. Verifikation (führt der Agent selbst durch)

1. **Health-Check:**
   ```bash
   curl -s http://127.0.0.1:3010/api/v1/health
   ```
   Antwort enthält `"status":"ok"`, `"appName"` mit dem konfigurierten Namen und `"version"`
   aus `package.json`.
2. **UI erreichbar:** lokal unter `http://127.0.0.1:3010/wrapt/`, wenn Loopback-Vertrauen
   aktiviert ist; sonst über den konfigurierten Tailscale-Host und HTTPS-Port.
   Bei laufender Entwicklung (`pnpm dev`) ist die Oberfläche unter
   `http://127.0.0.1:5173/wrapt/` erreichbar.
3. **Projekte sichtbar:** Die Projektübersicht zeigt die Projekte aus `paths.projectsRoot`.
4. **Terminal/Previews/Usage** laden ohne Fehler; ein Terminal lässt sich unter einer
   erlaubten Root öffnen.
5. **Optionale Dienste:** `systemctl --user is-active wrapt-terminal-supervisor.service`
   und bei Bedarf `code-server.service` und `hermes-dashboard.service`. T3 Code erst nach
   dem bestätigten ersten Backend-Neustart als aktiv erwarten. OpenCode Web ist
   standardmäßig aus und wird nur bei `opencodeWeb.enabled: true` eingerichtet.

Melde dem Benutzer am Ende kurz: Was läuft, welche optionalen Dienste aktiv sind und
welche Werte in `config/wrapt.local.json` gesetzt wurden (ohne Secrets auszugeben).
