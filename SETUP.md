# Wrapt mit einem KI-Agenten einrichten

Diese Datei ist die Arbeitsanleitung für den Agenten. Lies sie vollständig, bevor du den ersten
Befehl ausführst. Ziel ist eine laufende Wrapt-Installation auf einem Linux-Server mit
systemd-User-Units, erreichbar lokal oder über Tailscale.

Der Mensch kann den kopierbaren Einstieg aus der [README](README.md#mit-ki-agent-einrichten)
verwenden. Für die manuelle Installation ohne Agenten gilt [docs/installation.md](docs/installation.md).

## T3 Code mit eigener Oberfläche

Du nutzt bereits T3 Code? Mit dem [T3 Custom Frontend](https://github.com/017pixel/t3-custom-frontend) siehst du CPU, RAM und Dienste direkt neben deinen Chats. T3 Code übernimmt das Backend. Die Oberfläche startest du einmal, die Wrapt-Daten-API auf jedem überwachten Server. Wrapt-Web und das Workbench-Backend kannst du weglassen.

Auf jedem Datenhost im Wrapt-Checkout unter Linux mit systemd, Node.js 22+, pnpm 10 und curl nach Freigabe ausführen.

```bash
./scripts/install-api-only.sh
```

Das Skript baut das Datenpaket und richtet die User-Unit wrapt-server-data.service ein. Es prüft die Bereitschaft und gibt keine Tokens aus. Bestehende Workbench-Dienste laufen weiter. Lokal ist der Status unter http://127.0.0.1:4010/api/v1/status erreichbar. Für entfernte Hosts den Dienst nur per privatem HTTPS erreichbar machen. Übertrage das Token aus config/server-data.env geschützt in die servers.env des Frontend-Hosts. Folge dort der verlinkten Frontend-Anleitung und prüfe jeden Host unter **Server**.

**Hier endet der API-Auftrag.** Beachte die Sicherheits- und Zustimmungsregeln unten. Alle weiteren Installationsschritte gelten für die vollständige Workbench.

## Auftrag und Grenzen

- Klone Wrapt nach `~/Wrapt`, richte die Konfiguration ein, installiere die Dienste und prüfe
  das Ergebnis. Arbeite dabei mit dem Menschen, nicht gegen ihn.
- Fasse vor jedem größeren Schritt kurz zusammen, was du vorhast und was sich ändert.
- Frage nur nach Dingen, die du nicht sicher aus dem System ableiten kannst. Werte aus `id`,
  `$HOME`, vorhandenen Pfaden oder der Tailscale-Ausgabe fragst du nicht erneut ab.
- Frage ausdrücklich vor `sudo`, Systempaketen, Dienst-Neustarts, dem Installieren oder
  Aktivieren von Units, `loginctl enable-linger` und dem Tailscale-Proxy.
- Ändere keine bestehenden Konfigurationen, Units oder Daten ohne Zustimmung. Sichere vor einer
  Änderung die betroffene Datei mit Zeitstempel und zeige den geplanten Diff.
- Beende keine fremden Prozesse, auch nicht auf Port 3010. Prüfe zuerst, ob dort bereits eine
  Wrapt-Instanz läuft.
- Committe oder pushe nichts, außer der Mensch verlangt es ausdrücklich.
- Wenn du in einem Wrapt-Terminal arbeitest, kann ein Backend-Neustart deine eigene Sitzung
  beenden. Weise darauf hin und frage, bevor du neu startest.

## Sicherheit

- Gib niemals Secrets, Tokens, Passwörter, private Schlüssel oder den Inhalt der `.env` aus.
  Berichte nur, welche Schlüssel gesetzt sind, nie ihre Werte.
- Richte keinen öffentlichen Zugang ein: kein Tailscale Funnel, keine Portweiterleitung, kein
  Binden an `0.0.0.0`. Wrapt bleibt auf Loopback, der Remote-Zugang läuft über Tailscale Serve.
- Trage persönliche Pfade nicht in die `.env` ein. Sie gehören in `config/wrapt.local.json`.
- Schreibe keine Zugangsdaten in Chatprotokolle, Logs, Befehle mit `echo` oder Dateien im Repo.
- Installiere keine Software per `curl | bash` und keine systemweiten Pakete ohne Zustimmung.
- Überschreibe keine vorhandene `config/wrapt.local.json`, `.env` oder Unit. Prüfe zuerst, ob
  die Datei schon existiert, und frage, bevor du einzelne Werte änderst.

## Bestand aufnehmen

Prüfe zuerst den Ist-Zustand, ohne etwas zu installieren oder zu verändern:

```bash
id -un
printf '%s\n' "$HOME"
uname -srm
cat /etc/os-release 2>/dev/null | head -n 4
node -v 2>/dev/null || true
pnpm -v 2>/dev/null || true
git --version 2>/dev/null || true
tmux -V 2>/dev/null || true
curl --version 2>/dev/null | head -n 1
command -v systemctl || true
command -v tailscale || true
command -v code-server || true
command -v opencode || true
command -v codex || true
command -v claude || true
command -v codexbar || true
command -v hermes || true
systemctl --user is-active wrapt.service 2>/dev/null || true
systemctl --user is-active wrapt-terminal-supervisor.service 2>/dev/null || true
systemctl --user is-active wrapt-server-data.service 2>/dev/null || true
curl -fsS --max-time 3 http://127.0.0.1:3010/api/v1/health 2>/dev/null || true
curl -fsS --max-time 3 http://127.0.0.1:4010/healthz 2>/dev/null || true
ss -ltn 2>/dev/null | grep -E ':(3010|4010|8080|3773|9119)[[:space:]]' || true
```

Prüfe außerdem, ob das Repository und lokale Dateien bereits existieren. Gib deren Inhalt nicht
aus:

```bash
test -d ~/Wrapt && echo "~/Wrapt vorhanden"
test -f ~/Wrapt/config/wrapt.local.json && echo "config vorhanden"
test -f ~/Wrapt/.env && echo ".env vorhanden"
test -f ~/Wrapt/config/workbench.local.json && echo "alte Config vorhanden"
test -f ~/Wrapt/config/server-data.local.json && echo "Serverdaten-Config vorhanden"
test -f ~/Wrapt/config/server-data.env && echo "Serverdaten-Token vorhanden"
```

Wenn `config/wrapt.local.json` existiert, prüfe nur die Gültigkeit:

```bash
node -e 'JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8"))' \
  ~/Wrapt/config/wrapt.local.json
```

Fasse das Ergebnis in einer kurzen Tabelle zusammen: vorhanden, fehlt, unklar. Frage nur die
unklaren Punkte ab.

## Fragen

| Frage | Wann fragen | Sichere Ableitung |
| --- | --- | --- |
| Lokal oder über Tailscale erreichbar? | immer, wenn nicht klar | keine; ohne Antwort nur lokal, niemals öffentlich |
| Systembenutzer und Home | nur wenn der Dienst unter einem anderen Benutzer laufen soll | `id -un`, `$HOME` |
| Projektwurzel | wenn `paths.projectsRoot` fehlt oder nicht passt | vorhandenes `~/projects`; sonst fragen |
| Tailscale-Hostname, IP, HTTPS-Port | nur bei Tailscale | vorhandene Tailscale-Ausgabe; Port standardmäßig `8443` |
| Erlaubte Tailscale-E-Mails und Admins | nur bei Tailscale | keine; ohne `adminUsers` gilt der erste erlaubte Benutzer |
| Lokaler Benutzername | bei rein lokalem Zugriff | `id -un` |
| Linger für Dauerbetrieb | wenn der Dienst ohne offene SSH-Sitzung laufen soll | `loginctl show-user "$(id -un)" -p Linger`; Aktivierung trotzdem fragen |
| Optionale Dienste | nach der Basisinstallation | vorhandene Binaries und Units prüfen, nicht raten |
| Globale Skills verlinken? | nach der Basisinstallation | `bash scripts/install-skills.sh --check` zeigt die Ziele |
| Bestehende Config ändern? | wenn eine Datei schon existiert | Diff vorschlagen und fragen |
| Neustart jetzt? | vor jedem Dienstneustart | keine |
| CodexBar einrichten? | nur wenn gewünscht und Binary vorhanden | keine; benötigt `sudo` |
| Hermes anbinden? | nur wenn Hermes bereits installiert ist | `command -v hermes`, Checkout prüfen |
| Serverdaten-Dienst einrichten? | nach der Basisinstallation, wenn ein anderer Client die Daten braucht | keine; ohne Bedarf überspringen |
| Serverdaten über Tailnet erreichbar? | nur bei eingerichtetem Dienst und Remote-Bedarf | Tailscale-Status; sonst Loopback |

Frage nicht nach Secrets. Wenn der Mensch sie dir nennt, trage sie nur an der vorgesehenen Stelle
ein und gib sie nie zurück.

## Konfiguration

Wrapt selbst hat zwei lokale, gitignorierte Dateien:

- `config/wrapt.local.json` enthält alle persönlichen Werte: Branding, Systembenutzer, Pfade,
  Tailscale, Sicherheit und optionale Integrationen. Die vollständige Feldreferenz steht in
  [docs/configuration.md](docs/configuration.md).
- `.env` enthält nur Secrets und neutrale Runtime-Werte. `HOST=127.0.0.1` bleibt in Produktion
  unverändert. Persönliche Pfade und Identitäten gehören nicht hierher.

Der optionale Serverdaten-Dienst hat eigene Dateien: `config/server-data.local.json` und
`config/server-data.env`. Sie bleiben getrennt von der Wrapt-Config und der `.env`; Details in
[docs/server-data.md](docs/server-data.md).

Lege fehlende Dateien aus den Vorlagen an. Überschreibe vorhandene Dateien nicht:

```bash
[ -f config/wrapt.local.json ] || [ -f config/workbench.local.json ] || \
  cp config/wrapt.example.json config/wrapt.local.json
[ -f .env ] || cp .env.example .env
```

Liegt nur die alte `config/workbench.local.json` vor, wird sie beim nächsten Start
migriert. Lege in diesem Fall keine neue `wrapt.local.json` aus der Vorlage an, sonst
gewinnt die leere Datei und die persönlichen Werte bleiben ungenutzt.

Prüfe danach mindestens diese Werte:

- `branding.appName` und `branding.shortName`,
- `system.user` und `system.homeDirectory`,
- `paths.projectsRoot`, `paths.dataDir`, `paths.databasePath` und alle Terminal-Roots,
- `tailscale.allowedUsers` und `tailscale.adminUsers` bei Remote-Zugriff,
- `security.localLoopbackTrust` und `security.localUsername` bei rein lokalem Zugriff.

Alle Pfade müssen existieren und für den Dienstbenutzer lesbar beziehungsweise beschreibbar
sein. Prüfe das mit `test -d` und `test -w`; lege Verzeichnisse nur nach Zustimmung an.

Für rein lokalen Zugriff muss die Config ausdrücklich Loopback-Vertrauen aktivieren:

```json
{"security":{"localLoopbackTrust":true,"localUsername":"dein-benutzername"}}
```

Das erlaubt keinen Zugriff von anderen Geräten. Für Tailscale trägst du die erlaubten
Login-E-Mails in `tailscale.allowedUsers` ein. Ohne Eintrag und ohne lokales Vertrauen kann sich
niemand anmelden. Eine alte `config/workbench.local.json` nicht löschen; Wrapt migriert sie beim
Start.

Env-Variablen überschreiben einzelne Config-Werte still. Setze `T3_CLI_PATH`, `HERMES_CLI_PATH`
oder `HERMES_HOME` deshalb nicht in der `.env`. `WRAPT_DEV_TAILSCALE_USER` gehört nur in die
Shell eines Entwicklungsstarts, nie in die `.env`.

Prüfe die Config nach jeder Änderung:

```bash
node -e 'JSON.parse(require("node:fs").readFileSync("config/wrapt.local.json", "utf8"))'
```

## Installation

Klone das Repository, falls es noch nicht existiert. Existiert `~/Wrapt` bereits, prüfe zuerst
`git status` und frage, bevor du pullst oder Dateien änderst:

```bash
git clone https://github.com/017pixel/Wrapt.git ~/Wrapt
cd ~/Wrapt
```

Installiere anschließend Abhängigkeiten und baue das Projekt. Das Skript ist idempotent, legt
fehlende Vorlagen an und überschreibt keine vorhandenen Dateien:

```bash
bash scripts/install-deps.sh
```

Der Build übernimmt Branding und Pfade aus `config/wrapt.local.json`. Wenn du die Config danach
änderst, baue erneut mit `pnpm build`.

Optional kannst du die Projekt-Skills in die globalen Ordner der vorhandenen Harnesses
verlinken. Zeige zuerst die Ziele und frage vor der Installation:

```bash
bash scripts/install-skills.sh --check
bash scripts/install-skills.sh
```

Das Skript überschreibt keine echten Ordner und lässt fremde Links unangetastet. Entfernen ist
mit `bash scripts/install-skills.sh --uninstall` möglich.

Für Dauerbetrieb ohne offene SSH-Sitzung kann Linger nötig sein. Prüfe den Zustand, frage und
aktiviere ihn nur mit Zustimmung:

```bash
loginctl show-user "$(id -un)" -p Linger
loginctl enable-linger "$(id -un)"
```

Richte danach den systemd-User-Dienst ein. Der Lauf rendert die Units aus der Config, baut,
installiert und startet `wrapt.service` und den Terminal-Supervisor. Er kann laufende Dienste
neu starten und deine Sitzung beenden. Frage vorher ausdrücklich:

```bash
bash deploy/systemd/install.sh
```

Der Installer braucht kein `sudo`. Liegt `code-server` im `PATH`, richtet er zusätzlich
`code-server.service` ein. T3 Code wird als Unit vorbereitet, aber erst beim nächsten
bestätigten Backend-Neustart gestartet.

Nur bei gewähltem Tailscale-Zugang folgt der private Proxy. Das Skript nutzt intern `sudo` für
`tailscale serve`; frage vorher:

```bash
bash deploy/proxy/configure-tailscale-serve.sh
```

Kein Funnel, keine öffentliche Freigabe und keine Portweiterleitung als Ersatz.

## Optionale Dienste

Richte optionale Dienste nur ein, wenn der Mensch sie möchte und die Voraussetzungen vorhanden
sind. Jeder Dienst kann Units anlegen oder Dienste neu starten; frage jeweils vorher.

### T3 Code

T3 Code gehört zur Basis. Die Unit wird vom systemd-Installer vorbereitet, der Prozess startet
aber erst beim nächsten Backend-Neustart oder über `bash scripts/sync-t3-channel.sh`. Frage vor
jedem Neustart. Den Kanal `stable` oder `nightly` stellst du in `t3.channel` ein; ein Wechsel wird
beim nächsten Neustart wirksam. Vor einem Wechsel von Nightly zurück auf Stable sicherst du
`~/.t3/userdata/state.sqlite`.

### Serverdaten-Dienst

Der Dienst ist unabhängig von `wrapt.service` und liefert ausschließlich lesend Host-, CPU-,
RAM-, Speicher- und Dienstwerte über Port 4010. Richte ihn nur ein, wenn ein anderer Client die
Daten braucht. Vollständige Referenz: [docs/server-data.md](docs/server-data.md).

Lege Konfiguration und Token an (Standardname; das Installationsskript liest `auth.tokenEnv`), ohne den Token auszugeben:

```bash
[ -f config/server-data.local.json ] || \
  cp config/server-data.example.json config/server-data.local.json
[ -f config/server-data.env ] || \
  (umask 077; printf 'WRAPT_SERVER_DATA_TOKEN=%s\n' "$(openssl rand -hex 32)" > config/server-data.env)
```

Passe `serverId`, `displayName` und `services` an. Für Dauerbetrieb die User-Unit mit dem Skript
installieren; frage vorher. Es legt Config und Token bei Bedarf selbst an und gibt keine
Tokenwerte aus:

```bash
bash scripts/install-server-data-unit.sh
curl -fsS http://127.0.0.1:4010/healthz
```

### code-server

Wenn `code-server` im `PATH` liegt, installiert der systemd-Lauf `code-server.service` und legt
bei Bedarf `config/code-server.yaml` aus der Vorlage an. Der Dienst bindet an
`127.0.0.1:8080` und ist nur über `/editor/` erreichbar. Existiert bereits eine eigene
code-server-Konfiguration oder Unit, frage, bevor du sie ersetzt.

### OpenCode Web

OpenCode Web ist standardmäßig aus. Aktiviere es nur auf Wunsch und nur mit vorhandener
`opencode`-Binary. Setze `opencodeWeb.enabled` auf `true`; die Unit und der Proxy werden beim
nächsten bestätigten Backend-Neustart eingerichtet. Ohne Aktivierung bleibt der Dienst aus.

### Hermes

Binde Hermes nur an, wenn es bereits installiert ist. `bash scripts/install-hermes.sh`
installiert Hermes nicht neu, erstellt ein Backup, baut die offizielle SPA, trägt die Pfade in
die Config ein und installiert die User-Units. Hermes bleibt danach deaktiviert, bis
`hermes.enabled` auf `true` steht. Frage vor dem Lauf. Secrets und Sitzungen bleiben in Hermes
und werden nicht ausgegeben.

### CodexBar

CodexBar ist optional und benötigt eine `codexbar`-Binary im `PATH`. Die Einrichtung nutzt eine
systemweite Unit und verlangt `sudo`:

```bash
sudo bash deploy/systemd/install-codexbar.sh
```

Frage ausdrücklich vor diesem Befehl. Ohne Binary oder ohne Zustimmung überspringst du CodexBar
und meldest das als offenen Punkt.

### Tailscale

Tailscale ist der einzige vorgesehene Remote-Zugang. Es muss installiert und angemeldet sein.
Trage Hostname, IP, HTTPS-Port und erlaubte Login-E-Mails in die Config ein. Der Proxy wird mit
`bash deploy/proxy/configure-tailscale-serve.sh` eingerichtet und nutzt intern `sudo`; frage
vorher. Prüfe anschließend, dass nur die konfigurierten Identitäten Zugriff haben. Ohne
Tailscale bleibt Wrapt lokal; richte keinen öffentlichen Ersatz ein.

### Konten und Limits

Codex, Claude Code und OpenCode werden in T3, in CodexBar oder über die jeweilige CLI
angemeldet. Wrapt legt keine Logins an, führt keine interaktiven Anmeldungen im Hintergrund
aus und gibt keine Tokens aus. Die Statusleiste zeigt die von CodexBar gelieferten Limits pro
Konto. Weise den Menschen am Ende kurz auf diesen Schritt hin.

## Verifikation

Führe zum Abschluss die Installationsprüfung aus. Sie ist read-only, braucht kein `sudo` und
gibt keine Secrets aus:

```bash
bash scripts/verify-install.sh
```

Das Skript prüft Config und `.env`, Node, pnpm, tmux, git und curl, die Build-Artefakte, den
Health-Endpunkt, die User-Dienste, Port 3010, die Oberfläche unter `/wrapt/` und optional
eingerichtete Dienste. `FAIL` führt zu Exit-Code 1. `WARN` ist ein Hinweis, den du erklären
musst.

Prüfe danach zusätzlich von Hand:

```bash
curl -f http://127.0.0.1:3010/api/v1/health
curl -f http://127.0.0.1:3010/wrapt/
systemctl --user status wrapt.service wrapt-terminal-supervisor.service
```

Ist der Serverdaten-Dienst eingerichtet, prüfe Health und autorisierten Status ohne Tokenausgabe:

```bash
curl -fsS http://127.0.0.1:4010/healthz
systemctl --user is-active wrapt-server-data.service
TOKEN_ENV="$(node -p 'require("./config/server-data.local.json").auth?.tokenEnv ?? "WRAPT_SERVER_DATA_TOKEN"')"
set -a; . config/server-data.env; set +a
curl -fsS -o /dev/null -w '%{http_code}\n' -H "Authorization: Bearer $(printenv "$TOKEN_ENV")" http://127.0.0.1:4010/api/v1/status
unset "$TOKEN_ENV" TOKEN_ENV
```

Öffne die Oberfläche, prüfe, dass das Dashboard Daten zeigt und die Statusleiste Limits
einblendet, und öffne ein Terminal unter einer erlaubten Root. Bei Tailscale bittest du den Menschen, die konfigurierte
URL von einem anderen Gerät zu öffnen; von außen kannst du das nicht selbst verifizieren.

Melde keinen Erfolg, solange ein `FAIL` offen ist oder ein Pflichtdienst nicht läuft. Behebe
Fehler oder beschreibe klar, was blockiert. Starte keine Schleife aus immer neuen
Neustartversuchen.

## Übergabe

Melde am Ende kurz und ohne Secrets:

- Repository-Pfad und installierte Version,
- lokale URL beziehungsweise Tailscale-URL,
- Status von `wrapt.service` und `wrapt-terminal-supervisor.service`,
- welche optionalen Dienste aktiv, aus oder nicht eingerichtet sind,
- Serverdaten-Dienst: aktiv, aus oder nicht eingerichtet; Port 4010, ohne Token,
- welche Config-Schlüssel du geändert hast, ohne Werte auszugeben,
- offene Punkte und notwendige nächste Schritte.

Weise darauf hin, wenn ein Neustart noch aussteht oder der Mensch den Tailscale-Zugang von einem
anderen Gerät bestätigen muss. Beim ersten Öffnen begrüßt Wrapt den Menschen mit einer kurzen
Einführung; sie lässt sich später in den Einstellungen unter **Über Wrapt** erneut öffnen. Für
spätere Änderungen verweisen [docs/configuration.md](docs/configuration.md),
[docs/troubleshooting.md](docs/troubleshooting.md) und der Skill
[`wrapt-previews`](.agents/skills/wrapt-previews/SKILL.md) auf die passenden Wege.

## Fehlerfälle

| Problem | Vorgehen |
| --- | --- |
| Node fehlt oder ist älter als 22 | Node 22+ installieren; Systempakete nur nach Zustimmung |
| pnpm fehlt | Corepack aktivieren oder pnpm 10 nach Zustimmung installieren; `install-deps.sh` erneut ausführen |
| Config ist kein valides JSON | Fehlerstelle mit `node` finden, Datei sichern, Wert korrigieren, erneut prüfen |
| Pfad fehlt oder ist nicht beschreibbar | Config korrigieren oder Verzeichnis nach Zustimmung anlegen; kein `chmod -R 777` |
| Port 3010 ist belegt | Mit `ss -ltn` prüfen, ob bereits Wrapt läuft; fremde Prozesse nicht beenden, Menschen fragen |
| Health-Endpunkt antwortet nicht | `systemctl --user status wrapt.service`, Journal und Build-Artefakte prüfen |
| HTTP 401 oder 403 | Identität prüfen: lokales Loopback-Vertrauen oder erlaubte Tailscale-E-Mail; Authentifizierung nicht abschalten |
| Dienst startet nicht | Letzte Logzeilen lesen, Ursache beheben, vor einem Neustart fragen |
| Terminal-Supervisor fehlt | `bash scripts/install-terminal-supervisor-unit.sh` nach Zustimmung ausführen, tmux-Pfad und Socket prüfen |
| T3 Code läuft nicht | Erst nach bestätigtem Backend-Neustart erwarten; sonst `bash scripts/sync-t3-channel.sh` und Port 3773 prüfen |
| code-server fehlt | Ist optional; ohne Binary überspringen und als offenen Punkt melden |
| Serverdaten-Dienst startet nicht oder meldet 401 | Journal und Config-JSON prüfen, Tokenformat und `auth.tokenEnv` prüfen; Token nie ausgeben, Port 4010 auf Fremdbelegung prüfen |
| Serverdaten `degraded` oder Tailscale-URL stumm | `warnings` und `storage.mounts` prüfen; `tailscale serve status` prüfen, keinen Funnel einrichten |
| Tailscale Serve schlägt fehl | `tailscale status` prüfen, `sudo` nur nach Zustimmung; keinen Funnel als Ersatz einrichten |
| Hermes-Skript schlägt fehl | Hermes nicht selbst installieren; Fehler und letzte Logzeilen melden |
| `WARN` in der Verifikation | Ursache erklären und entscheiden, ob sie für den Betrieb relevant ist |

Wenn du nicht weiterkommst, stoppe statt zu raten. Sammle die letzten Logzeilen ohne Secrets,
beschreibe den letzten funktionierenden Schritt und frage den Menschen.
