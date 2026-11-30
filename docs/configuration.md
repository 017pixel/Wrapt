# Konfiguration

## Zentrale Personalisierung: `config/wrapt.local.json`

Alle **persönlichen** Werte leben gebündelt in einer einzigen, gitignorierten Datei:
`config/wrapt.local.json` (Vorlage: `config/wrapt.example.json`). Sie ist die primäre
Konfigurationsquelle für alles Umgebungsspezifische:

- `branding` — Anzeigename der App (`appName`, `shortName`); fließt in Titel, Web-Manifest und Footer.
- `system` — Instanzname (`instanceName`, standardmäßig der Hostname), Dienstbenutzer und Home-Verzeichnis. Der Name erscheint öffentlich in Health und sollte keine persönlichen Angaben enthalten.
- `tailscale` — Hostname, IP, erlaubte Login-E-Mails (`allowedUsers`) und optionale Administratoren (`adminUsers`). Fehlt `adminUsers`, wird aus Kompatibilitätsgründen der erste Eintrag aus `allowedUsers` als Administrator verwendet.
- `security` — optionaler lokaler Zugriff über Loopback und dessen Benutzername.
- `paths` — Projekt-Root, Terminal-Roots, Datenverzeichnis, Datenbank,
  Backups, Assets und Profile.
- `cli` — Pfade zu `codexbar`, `codex`, `opencode`, `claude`, `tmux`.
- `codexbar` — Pfad zur CodexBar-`config.json` und optionale OAuth-Profil-Homes.
- `dashboard` — serverseitige Sichtbarkeitsdefaults für Dashboard-Bereiche und Polling-Intervalle. Die lokale Oberfläche kann diese Bereiche zusätzlich pro Browser ausblenden.
- `appearance` — projektweite Akzent-, Hintergrund-, Sidebar-, Topbar- und Bottom-Bar-Farben. Lokale Plugins lesen dieselben semantischen Theme-Tokens.
- `contextMenu` — globale Rechtsklick-Menüs, Schnellaktionen, Surface-Schalter und Statusleisten-Darstellung.
- `plugins` — optionale lokale Dateiquellen für Plugin-Werkzeuge, insbesondere `wraptPluginsSkillPath` für die in der Oberfläche lesbare und herunterladbare `$wrapt-plugins`-Anleitung.
- `notifications` — Aufbewahrung, Erkennungsschwellen sowie Push-Regeln pro Quelle.
- `previews` — interne Loopback-Listener, zugehörige öffentliche Tailscale-HTTPS-Ports und die Feature-Flags der Preview-Laufzeit (siehe unten).
- `hermes` — Loopback-Dashboard, ACP-Chat, User-Units, Updatezeit und serverseitige Betriebsgrenzen.
- `opencodeWeb` — optionale offizielle OpenCode-Web-UI als Loopback-Dienst hinter `/opencode`; standardmäßig aus.

Der Server (`apps/server/src/config/settings.ts`) und der Vite-Build (`apps/web/vite.config.ts`)
lesen diese Datei beim Start; fehlt sie, wird auf `config/wrapt.example.json` zurückgegriffen.
Die Werte aus dieser Config bilden die **Defaults**; eine gesetzte Umgebungsvariable in `.env`
überschreibt den jeweiligen Einzelwert.

`plugins.wraptPluginsSkillPath` ist ein optionaler absoluter Pfad auf eine UTF-8-Textdatei.
Ohne Angabe verwendet Wrapt den mitgelieferten Skill unter `.agents/plugins/plugins/wrapt-extension-creator/skills/wrapt-plugins/SKILL.md`.
Eine absolute lokale Überschreibung bleibt möglich; `plugins.creatorSkillPath` wird als
Kompatibilitätsname gelesen, wenn der neue Schlüssel fehlt. Die API liefert ausschließlich
die aufgelöste Skill-Datei und erlaubt kein freies Lesen anderer lokaler Pfade.

## Lokaler Zugriff ohne Tailscale

`security.localLoopbackTrust` ist standardmäßig `false`. Bei `true` akzeptiert Wrapt direkte
Verbindungen von `127.0.0.1` oder `::1` nur ohne `tailscale-user-login`- oder `x-forwarded-*`-
Header. Der Browser muss auf demselben Rechner laufen; entfernte Geräte erhalten dadurch keinen
Zugriff. Tailnet-Anfragen bleiben an Tailscale-Identität und Same-Origin-/WebSocket-Origin-
Prüfungen gebunden. Tailscale Serve muss die Identität weitergeben.

`security.localUsername` benennt den lokalen Benutzer und fällt auf `os.userInfo().username`
zurück. Loopback lässt diesen Benutzer ohne Eintrag in `tailscale.allowedUsers` zu. Adminrechte
regelt `tailscale.adminUsers`; ist die Liste leer, gilt der erste Eintrag aus `allowedUsers`.
Sind beide Listen leer, hat der lokale Benutzer keine Adminrechte. Trage ihn dafür in
`tailscale.adminUsers` ein.

Lokales Vertrauen unterscheidet Prozesse nicht nach Betriebssystemkonto; aktiviere es nur, wenn sie vertrauenswürdig sind.

```json
{"security":{"localLoopbackTrust":true,"localUsername":"dein-benutzername"}}
```

Alternativ setze `WRAPT_LOCAL_LOOPBACK_TRUST=true` und `WRAPT_LOCAL_USERNAME=dein-benutzername`
in der Serverumgebung. Das gilt nur für direkte Loopback-Verbindungen ohne Tailscale- oder
Forwarded-Header.

## Hermes Agent

Hermes ist optional und standardmäßig aus. Einstellungen → System schaltet es jederzeit aktiv oder aus.
Beim Deaktivieren stoppen Dienste und Timer; Proxy, Chat, Navigation und V2-Routen sind gesperrt. Sessions bleiben erhalten.

Hermes bleibt im eigenen Checkout; `hermes update` aktualisiert ihn. `homeDirectory` enthält Sessions, Telegram,
Cron, Memory, Skills und Provider-Konfiguration. Der Wrapt-Adapter speichert keine Hermes-Credentials.

```json
{
  "hermes": {
    "enabled": false,
    "host": "127.0.0.1",
    "port": 9119,
    "proxyPrefix": "/hermes",
    "updateTime": "04:15",
    "updateTimezone": "Europe/Berlin",
    "acpMaxSessions": 8,
    "acpIdleTimeoutSeconds": 3600
  }
}
```

Standardmäßig öffnet Wrapt die offizielle Hermes-SPA für Chat und Verwaltung.
Optional aktiviert Einstellungen → Easter Eggs den [nativen Hermes-V2-Chat](hermes-v2.md).
Die klassische Verwaltung mit Settings, Skills, Webhooks und Profilen bleibt erreichbar.

`approvals.mode` in `~/.hermes/config.yaml` gilt global. Die Installation setzt `"off"`
(Bypass); das Freigabemenü im V2-Composer schaltet auf „Nachfragen“ (`manual`) oder „Bypass“.
Hermes unterstützt auch `smart`. `config.set` mit Key `approvals.mode` wirkt ohne Neustart;
die Antwort enthält den beobachteten Zustand und separat den effektiven Session-/CLI-Yolo-Bypass.
`approvals.cron_mode: deny` und erzwungene Schreibfreigaben bleiben erhalten.
Ein erneuter Installationslauf setzt den Modus wieder auf Bypass.

Die Installationsroutine erkennt CLI, Checkout, virtuelle Python-Umgebung und `HERMES_HOME` und
schreibt die erkannten Pfade atomar in die lokale Config. `host` muss Loopback sein, `port` darf
nicht mit Wrapt, T3 oder Preview-Ports kollidieren. Die Verwaltung läuft über den geschützten
Pfad `/hermes`; deren sichtbarer Chat verwendet die offiziellen Hermes-WebSockets unter
`/hermes/api/pty`, `/hermes/api/ws` und `/hermes/api/events`. Die ACP-Bridge unter
`/api/v1/hermes/chat` bleibt für interne Hintergrundaufgaben verfügbar und ist kein
zusätzlicher Runtimeprozess. V2 verwendet den vorhandenen `/api/ws`-Gateway.

Folgende Env-Variablen können die nicht-sensiblen Defaults überschreiben:

```dotenv
HERMES_ENABLED=false
HERMES_HOST=127.0.0.1
HERMES_PORT=9119
HERMES_PROXY_PREFIX=/hermes
HERMES_DASHBOARD_UNIT=hermes-dashboard.service
HERMES_GATEWAY_UNIT=hermes-gateway.service
HERMES_UPDATE_UNIT=hermes-update.service
```

Die Pfade `HERMES_CLI_PATH`, `HERMES_HOME`, `HERMES_CHECKOUT_DIRECTORY` und
`HERMES_PYTHON_PATH` sind optionale Overrides. Sie gehören regulär in
`config/wrapt.local.json` unter `hermes.*`; eine aktive Env-Variable würde die Config
still überschreiben. `HERMES_HOME` enthält die sensible Hermes-Konfiguration und bleibt
außerhalb des Repositories. Die Dienste werden immer als User-Units mit
`systemctl --user` gesteuert. `sudo`, Root-Helper und eine systemweite Unit gehören nicht
zum Hermes-Integrationspfad.

## OpenCode Web

Die offizielle OpenCode-Web-UI ist optional und standardmäßig **aus**. Erst
`opencodeWeb.enabled: true` registriert den `/opencode`-Proxy und die zugehörige
Navigation; ohne Freigabe existiert die Route nicht und die Oberfläche zeigt keinen
Eintrag. Die CLI und die Web-UI verwenden dasselbe OpenCode-Home; Sessions, Verlauf und
der aktive Account bleiben dadurch kompatibel.

```json
{
  "opencodeWeb": {
    "enabled": false,
    "host": "127.0.0.1",
    "port": 3774,
    "cliPath": "/home/your-user/.npm-global/bin/opencode",
    "serviceUnit": "opencode-web.service",
    "stopTimeoutSeconds": 20,
    "portTimeoutSeconds": 30,
    "healthTimeoutSeconds": 60
  }
}
```

`host` muss Loopback sein. Der Dienst hat bewusst kein eigenes Passwort, weil er nicht direkt
veröffentlicht wird; der Wrapt-Proxy prüft die erlaubte Tailscale-Identität. Bei einem Backend-
Neustart stellt `scripts/sync-opencode-web.sh` die Unit nur bei aktivierter Funktion sicher,
beendet veraltete Prozesse und wartet auf den HTTP-Healthcheck. Bei deaktivierter Funktion
startet das Skript nichts und stoppt eine vorhandene Unit. Die Unit wird mit
`scripts/install-opencode-web-unit.sh` installiert; auch dieses Skript bricht bei deaktivierter
Funktion ab. Nach Änderungen an `enabled`, Port oder Binary ist ein Backend-Neustart erforderlich.
`OPENCODE_WEB_ENABLED=true` überschreibt den Config-Wert ohne Änderung der lokalen Datei.

## Benachrichtigungen

Die Server-Synchronisierer lesen T3 Code defensiv aus dessen SQLite-Projektion und ergänzen Hermes-,
Agenten- und Terminal-/CLI-Ereignisse. `notifications.pollSeconds` steuert das Intervall;
Mindestlaufzeiten stehen in `terminalMinimumSeconds`, `agentMinimumSeconds`,
`t3CompletionMinimumSeconds`, `t3MiniTaskSeconds`, `agentRunIdleSeconds`, `finalSettleSeconds`
und `hermesCompletionMinimumSeconds`. Aktive ungelesene bleiben erhalten; gelesene, erledigte
und verworfene Einträge entfernt die Datenbank nach `pruneAfterHours`.

Neue Einträge werden serverseitig gespeichert und können per Web-Push zugestellt werden. Eine
Inbox-Seite gibt es nicht; `/inbox` leitet zum Startbereich weiter.

Unter `notifications.preferences` lässt sich Web-Push global sowie pro Quelle schalten.
`pushEnabled` ist ausschließlich der globale Server-Master-Schalter. Ob das gerade
verwendete Gerät abonniert ist, entscheidet dessen lokale Push-Subscription und nicht dieser
Konfigurationswert. Geräte werden in den Einstellungen unabhängig aktiviert, getestet und
deaktiviert; das Entfernen eines Endpoints verändert keine anderen Geräte. Ältere
Präferenzdateien bleiben lesbar; nicht mehr unterstützte Felder werden beim Einlesen verworfen.

Hermes meldet neben dem Ergebnis (`hermes.result`) auch den kompletten Task-Lebenszyklus:
`hermes.started` beim Start einer geplanten Cron-Aufgabe, `hermes.approval`, sobald eine
Freigabe benötigt wird (bei hohem Risiko als Fehlerstufe), sowie `hermes.update` für
Update-Läufe. Freigaben landen zusätzlich als Push mit langer Laufzeit (24 Stunden), Start- und
Ergebnis-Meldungen mit einer Stunde.

## Hermes-Modell

Das Standardmodell liegt unter `model.default` und `model.provider` in
`~/.hermes/config.yaml`. Wrapt speichert keine Hermes-Credentials und schreibt sie
weder in Logs noch in Browserzustand. Der OpenCode-Go-Key bleibt als `OPENCODE_GO_API_KEY`
in `~/.hermes/.env`; eigene Provider verweisen mit `key_env` darauf.

`scripts/install-hermes.sh` hinterlegt 37 OpenCode-Go-Modelle in `custom_providers`
(Name `opencode-go`, URL `https://opencode.ai/zen/go/v1`) und `providers.opencode-go.models`.
Die zweite Liste ergänzt den eingebauten Provider, weil aktuelle Hermes-Versionen eigene
Provider mit derselben URL ausblenden. Die deklarierte Liste funktioniert auch ohne warmen Cache.
Bestehende Modelle und der aktive Provider bleiben beim Installationslauf erhalten.

Web-Push benötigt den privaten HTTPS-Origin und einen aktiven Service Worker unter
`/wrapt/`. Die Berechtigung wird ausschließlich nach einem Klick auf „Auf diesem Gerät
aktivieren“ angefragt. Android unterstützt denselben Standard sowohl im geeigneten Browser als
auch in der installierten PWA. Auf iPadOS funktioniert Web-Push nur, wenn die PWA vorher über
„Teilen → Zum Home-Bildschirm“ installiert und anschließend vom Home-Bildschirm gestartet wurde.

Das VAPID-Schlüsselpaar wird beim ersten Start mit Dateirechten `0600` unter
`<paths.dataDir>/notifications/vapid.json` erzeugt und bei jedem weiteren Start wiederverwendet.
Diese Datei gehört zusammen mit der externen Wrapt-SQLite-Datenbank in die Datensicherung.
Wird sie ersetzt, erkennt der Browser den Schlüsselwechsel und erneuert ein bereits erlaubtes
Abo. Der private Schlüssel bleibt ausschließlich im Fastify-Server; das Frontend erhält nur den
öffentlichen VAPID-Schlüssel.

Push-Abos liegen selbst gehostet in der externen Wrapt-SQLite-Datenbank. Es gibt keinen
externen Backend- oder Push-Datenbankdienst. Die standardisierte Push API nutzt dennoch den vom
Browser vorgegebenen Zustelldienst. Deshalb muss der Server ausgehende HTTPS-Verbindungen zu den
Subscription-Endpoints erlauben. Für Apple-Geräte darf insbesondere `*.push.apple.com` nicht
durch DNS-, Proxy- oder Firewallregeln blockiert sein.

## Umgebungsvariablen (`.env`)

Die `.env` (Vorlage `.env.example`) enthält nur **Secrets und neutrale Runtime-Knöpfe**: Host, Port,
Config-Verzeichnis, Web-Build-Verzeichnis, Log-Level sowie Cache-/Timeout-Werte. Persönliche Pfade und Identität gehören **nicht** in die `.env`, sondern nach `config/wrapt.local.json`.

Der Request-Limiter schützt ausschließlich `/api/**`. Editor, Vite-Module und deren WebSockets laufen unter `/editor/**` und sind bewusst ausgenommen, weil schon ein normaler Modulgraph mehr als 180 Requests erzeugen kann. code-server darf WebSocket-Frames bis 16 MiB übertragen; das Terminal validiert seine Eingaben unabhängig davon weiterhin auf höchstens 64 KiB.

Der Produktionsserver überträgt geeignete Antworten ab 1 KiB per Brotli oder Gzip und cached Vite-Dateien unter `/assets/` ein Jahr lang als `immutable`, weil ihre Dateinamen einen Inhalts-Hash tragen. `index.html` und `sw.js` werden dagegen bei jeder Nutzung revalidiert. Diese Optimierungen greifen nach dem Produktionsbuild und einem Neustart des Wrapt-Dienstes.

```dotenv
COMPRESSION_THRESHOLD_BYTES=1024
BROTLI_QUALITY=4
```

Qualitätsstufe 4 hält Buildzeit und Dateigröße in einem guten Verhältnis. Der Produktionsbuild erzeugt `.br`- und `.gz`-Varianten vorab; dynamische API-Antworten verwenden dieselben Werte, falls sie groß genug sind.

## Dashboard

Der Abschnitt `dashboard` in `config/wrapt.local.json` steuert, welche Bereiche der Server an die Oberfläche freigibt und wie oft die Live-Daten abgefragt werden. Die Schlüssel unter `sections` sind `quickActions`, `server`, `metrics`, `services`, `runtime`, `diagnostics`, `usage` und `commands`. Die Intervalle unter `refresh` werden in Millisekunden angegeben und serverseitig begrenzt.

Die Schalter unter Einstellungen → Navigation → Dashboard gelten nur für den aktuellen Browser und werden in `localStorage` gespeichert. Ein Bereich, der in `dashboard.sections` auf `false` steht, bleibt auch dort gesperrt. Nach Änderungen an der zentralen Config ist ein Backend-Neustart erforderlich.

## Nutzungsübersicht und Codex-Reset-Historie

Unter `usage.monitoring` werden die serverseitigen Limitabfragen pro Werkzeug aktiviert oder
deaktiviert. Die persönliche Reset-Guthabenliste der Codex-Accounts kommt aus dem lokalen
CodexBar-Abruf und enthält, sofern vorhanden, Vergabe- und Ablaufdaten.

Die optionale Einstellung `usage.codexResetHistory.enabled` ist standardmäßig `false`. Wird sie
aktiviert, lädt Wrapt ausschließlich die öffentliche, schreibgeschützte API von
`codex-resets.com` und zeigt deren globale Tibo-Reset-Ankündigungen in der Nutzungsübersicht.
Codex-Zugangsdaten werden dabei nicht übertragen. Die Antwort wird serverseitig kurzzeitig
gecached; bei einem temporären Fehler bleibt der letzte erfolgreiche Stand als „Letzter Stand“
sichtbar. Die Community-Historie ist keine Bestätigung für den persönlichen Codex-Account.

## Rechtsklick-Menüs

`contextMenu.enabled` schaltet die Host-Menüs global. Unter `surfaces` kann jede Host-Surface
separat deaktiviert werden; fehlende Einträge sind aktiviert. `quickActions.mode` wählt zwischen
der ausschließlich im Browser gezählten automatischen Top 3 und bis zu drei manuellen
Navigation-IDs. Die Surface `host.context-menu.empty` steht für freie Host-Flächen ohne eigene Rechtsklick-Funktion, zum Beispiel in Sidebar, Topbar, Statusleiste oder Seiteninhalt.
`statusBar.fontSizePx` erlaubt 10 bis 20 Pixel. Das frühere Feld `alwaysShowLimits` bleibt für vorhandene Konfigurationen lesbar, beeinflusst die kompakte Anzeige aber nicht mehr. Änderungen über Einstellungen → Rechtsklick werden atomar in
`config/wrapt.local.json` gespeichert und wirken ohne Neustart.

Eingebettete Anwendungen wie T3 Code, Hermes, Code-Server, Preview-Runtime und Plugin-Frames
bleiben ausgenommen und verwenden ihr eigenes Kontextmenü.

## Appearance und lokale Plugins

Der Abschnitt `appearance` kann als eines von zehn dunklen Presets oder mit eigenen Farbrollen gesetzt werden. Die ersten sechs Presets folgen den dunklen T3-Code-Paletten: `t3-code`, `t3-chat`, `grove`, `ocean`, `ember` und `iris`. Danach folgen `dark-modern` und `monokai` als VS-Code-inspirierte Dark-Themes sowie die eigenen Wrapt-Themes `carbon` und `signal`. Light-Mode ist nicht Teil des Vertrags.

```json
{
  "preset": "t3-code",
  "colors": {
    "accent": "#346bf1",
    "background": "#0a0a0a",
    "surface": "#111111",
    "hover": "#131313"
  }
}
```

Die Oberfläche unter Einstellungen → Design schreibt diese Werte in `wrapt.local.json`. Die Farbrollen decken Flächen, Text, Interaktion, Hover, Auswahl, Fokus, Rahmen und Statuswerte ab. Alte `wrapt-standard`-, `graphit`- und `sage`-Konfigurationen bleiben lesbar. Plugins verwenden für eigene Flächen die semantischen Rollen `--surface-base`, `--surface-raised`, `--surface-overlay`, `--surface-hover`, `--color-accent`, `--color-text` und `--color-muted`, damit sie bei einem Presetwechsel nicht wie Fremdkörper wirken.

```dotenv
API_RATE_LIMIT_MAX=180
WEBSOCKET_MAX_PAYLOAD_BYTES=16777216
```

## Projekte

Alle direkten Unterordner aus `paths.projectsRoot` in `config/wrapt.local.json` werden automatisch als Projekte erkannt. Die Projekte-Seite fragt diese Liste live über die API ab und benötigt keine hardcodierten Projektnamen. `config/projects.local.json` wird von Git ignoriert und kann für ausgewählte Projekte ergänzend feste IDs, Anzeigenamen, Beschreibungen, Reihenfolge und Previews liefern. Jede explizite Projekt-ID muss lowercase kebab-case und eindeutig sein; Pfade müssen absolut sein. Mit `PROJECT_DISCOVERY_ENABLED=false` kann die automatische Erkennung abgeschaltet werden.

```dotenv
PROJECT_DISCOVERY_ENABLED=true
```

Der Projektpfad wird zentral konfiguriert:

```json
{
  "paths": {
    "projectsRoot": "/home/your-user/projects"
  }
}
```

Auch T3 Code legt neue Projekte und Klone unter diesem Root ab. Wrapt setzt dafür beim T3-Start
`addProjectBaseDirectory` in `~/.t3/userdata/settings.json` auf denselben Wert
(`scripts/sync-t3-project-settings.mjs`). T3 beobachtet die Datei und übernimmt den Wert ohne
Neustart. Wer `paths.projectsRoot` ändert, löst danach einen Backend-Neustart aus, damit der
Abgleich erneut läuft. Bestehende T3-Projekte behalten ihren bisherigen Pfad und müssen bewusst
umgezogen werden.

Manuell ausgewählte Ordner werden in der lokalen `DATABASE_PATH`-SQLite-Datei gespeichert. Ihre stabilen Projekt-IDs bleiben über Browser- und Serverneustarts erhalten. Die erlaubte Browser-Root muss absolut sein; die Seitengröße liegt zwischen 1 und 500.

Projekt-Previews können entweder eine öffentliche `url` oder einen lokalen `targetPort` plus optionalen Root-Pfad enthalten. Lokale Ziele laufen immer direkt im iframe über einen freien Preview-Slot am Root. Das ältere Feld `runtime` wird aus Kompatibilitätsgründen weiterhin akzeptiert, beeinflusst die Preview-Laufzeit aber nicht mehr. Vite benötigt weder `base` noch einen gepflegten `allowedHosts`-Eintrag, weil der Proxy den Host-Header auf `127.0.0.1:PORT` umschreibt.

Der Preview Hub erkennt die Projektlaufzeit aus Paketmanager, Workspaces, `package.json`-Scripts
und bekannten Framework-Abhängigkeiten. Frontend, Backend, API, WebSocket, lokale Datenbank und
Worker können als getrennte Prozesse gemeinsam in einer benutzer- und projektgebundenen
tmux-Sitzung laufen. Diese Sitzung bleibt bei einem Backend-Neustart aktiv; alle Dienstfenster
werden einzeln überwacht. Reicht die Erkennung nicht aus, beschreibt `preview.config.json` im
Projektroot die Dienste explizit; das Format steht im Agenten-Skill `preview-config-json`.

Der Hub hält mehrere Projekt-Tabs gleichzeitig offen. Automatisch erkannte Browserdienste erhalten
beim Start freie Ports aus `previews.allowedProjectPorts`; die tatsächliche Zuordnung liegt an der
tmux-Sitzung und bleibt bei einem Backend-Neustart erhalten. Explizite Konfigurationen der Version 1
behalten feste Zahlenports. Version 2 erlaubt `"port": "auto"`, wenn auch ein manuell beschriebener
Dienst konfliktfrei neben anderen Projekten laufen soll. Das Schließen eines Tabs gibt seine Preview-Veröffentlichung frei und beendet deren Erneuerung; die Projektlaufzeit bleibt aktiv. Gemeinsam genutzte Slots bleiben bis zur letzten zugehörigen Session belegt.

Das Hauptziel wird pro Benutzer gespeichert und beim Öffnen zusammen mit seinen HTTP- und
WebSocket-Abhängigkeiten über Preview-Slots veröffentlicht. „Im neuen Tab öffnen“ verwendet die
direkte Tailscale-/Slot-URL. Die Wrapt-Hülle mit Gerätewerkzeugen bleibt eine erweiterte
Option. Als Dienstport ist nur ein Wert aus `previews.allowedProjectPorts` oder die Auto-Zuweisung
einer Version-2-Konfiguration zulässig.

Die Arrays `previews.slotPorts` und `previews.publicPorts` müssen gleich lang und jeweils eindeutig sein. Nach einer Änderung muss `deploy/proxy/configure-tailscale-serve.sh` einmal mit sudo ausgeführt werden. Der Projektportpool enthält die zehn bisherigen Ports plus `16000–16039`. Die voreingestellten 60 Paare sind `3901–3960` intern und `8451–8462` sowie `8511–8558` öffentlich; die ersten zwölf Zuordnungen bleiben erhalten. Bestätigte Begleitdienste eines Projekts erhalten eigene HTTPS-Slots; die Haupt-Preview schreibt lokale HTTP-, Fetch-, XHR-, EventSource- und WebSocket-Ziele auf diese Tailscale-Adressen um. Web Storage ist portgetrennt; Cookies kennen keine Ports und bleiben auf demselben Host geteilt.

Bei Multi-Page-Apps kann `path` direkt auf den gewünschten Einstieg zeigen, zum Beispiel
`/anmeldung/`. Der Devserver bleibt trotzdem am Root des jeweiligen Slot-Origins erreichbar.

## Dienste

`config/services.local.json` enthält Name, Modus, optionale öffentliche Browser-URL und einen festen Check:

- `systemd`: führt ausschließlich `systemctl is-active <validierte-unit.service>` aus.
- `http`: fester serverseitiger GET-Healthcheck.
- `tailscale`: führt ausschließlich `tailscale status --json` aus.
- `self`: Backendprozess gilt nach erfolgreichem Request als aktiv.
- `none`: klarer inaktiver Zustand mit Begründung.

Interne Healthcheck-URLs werden nie an den Browser gesendet. Öffentliche URLs dürfen nicht localhost sein. Beim Dienst `t3-code` folgt die offizielle Hosted-App automatisch dem Kanal: `https://app.t3.codes` für Stable und `https://nightly.app.t3.codes` für Nightly. Eigene T3-URLs bleiben unverändert. Manuell gekoppelte Hosted-App-Umgebungen sind browserlokal; für geräteübergreifende Einträge muss der Server über T3 Connect verknüpft und der Browser dort angemeldet sein. Der eingebettete `/t3`-Proxy puffert den WebSocket getrennt von den übrigen Brücken: `t3.websocketPendingBytes` (Standard 4 MB) und `t3.websocketBufferedBytes` (Standard 16 MB) begrenzen den Rückstau, damit der Orchestrierungs-Sync nach einem Reconnect die Verbindung nicht kappt.

## Commands

`config/commands.example.json` ist eine reine Kopierreferenz. Das Backend liefert Text aus, führt ihn aber niemals aus. Es existiert absichtlich kein POST-Endpunkt und kein allgemeiner Command-Runner.

## Priorität

Für jeden Bereich wird zuerst `*.local.json` gelesen. Fehlt die lokale Datei, dient `*.example.json` als struktureller Fallback. Ungültige JSON- oder Zod-Daten verhindern den Serverstart, statt mit unsicheren Annahmen fortzufahren.

## CodexBar

Die Limitanzeige verwendet ausschließlich den lokalen CodexBar-Dienst. Die folgenden optionalen Backend-Variablen bleiben auf Loopback beschränkt:

```dotenv
CODEXBAR_BASE_URL=http://127.0.0.1:18181
CODEXBAR_CACHE_MS=60000
CODEXBAR_TIMEOUT_MS=35000
```

Wenn CodexBar das 5-Stunden-Fenster trotz vorhandener OAuth-Antwort nicht liefert, kann der explizite Fallback aktiviert werden. Er liest ausschließlich die in `CODEX_OAUTH_PROFILE_HOMES` genannten lokalen Codex-Profile im Speicher und fragt nur die Nutzungsgrenzen ab. Ein Fenster wird nur ergänzt, wenn OpenAI tatsächlich ein 300-Minuten-Limit liefert; Wochenlimits werden nie dupliziert. Der Fallback schreibt, protokolliert oder übermittelt keine Zugangstoken an den Browser.

```dotenv
CODEX_OAUTH_PRIMARY_FALLBACK=true
CODEX_OAUTH_PROFILE_HOMES=/absoluter/pfad/zum/.codex,/absoluter/pfad/zum/zweiten-codex-profil
CODEX_OAUTH_TIMEOUT_MS=5000
```

Der Dienst wird über `deploy/systemd/install-codexbar.sh` als `codexbar.service` eingerichtet. Er läuft als Dienstbenutzer, bindet ausschließlich an `127.0.0.1` und ist nicht öffentlich weitergeleitet.

Die Statistikseite verwendet zusätzlich die lokale CLI für die nach Projekten gruppierte Kostenhistorie. Historie, Abfrageintervall und isolierte Accountprofile werden zentral konfiguriert:

```dotenv
CODEXBAR_CLI_PATH=/home/your-user/.local/bin/codexbar
DATABASE_PATH=/home/your-user/.local/share/wrapt/wrapt.sqlite
USAGE_SNAPSHOT_INTERVAL_MS=300000
WRAPT_PROFILES_ROOT=/home/your-user/.wrapt-profiles
CODEXBAR_CONFIG_PATH=/home/your-user/.config/codexbar/config.json
CODEX_SHARED_HOME=/home/your-user/.codex
CLAUDE_SHARED_HOME=/home/your-user/.claude
OPENCODE_SHARED_HOME=/home/your-user/.local/share/opencode
```

Die SQLite-Datei und angelegte Profile enthalten lokale, nicht zu veröffentlichende Laufzeitdaten. Ein Account-Entfernen verändert nur die Registry und die CodexBar-Profilzuordnung; vorhandene CLI-Credentials werden nie gelöscht.

## Lokale Ports

Die lokale Portübersicht ist zentral konfiguriert:

```dotenv
LOCAL_PORT_CACHE_MS=5000
LOCAL_PORT_PROBE_TIMEOUT_MS=450
```

Der Port-Scanner liest ausschließlich lokale TCP-Listener und prüft sie gegen Loopback. Er öffnet keine externen Netzwerkziele. Die Terminal-WebSockets benötigen eine erlaubte Tailscale-Identität und einen identischen Wrapt-Origin.

## Preview-Slots, Gateway und Diagnose

Lokale Previews laufen als direkte iframes über dedizierte Slot-Origins. Alle Teilfunktionen
lassen sich einzeln aktivieren und wieder zurückrollen, ohne Daten zu verlieren:

```json
{
  "previews": {
    "allowedProjectPorts": [1234, 1223, 8000, 8080, 8888, 4444, 1233, 6000, 6060, 4040, 16000, 16001, 16002, 16003, 16004, 16005, 16006, 16007, 16008, 16009, 16010, 16011, 16012, 16013, 16014, 16015, 16016, 16017, 16018, 16019, 16020, 16021, 16022, 16023, 16024, 16025, 16026, 16027, 16028, 16029, 16030, 16031, 16032, 16033, 16034, 16035, 16036, 16037, 16038, 16039],
    "npmExecutable": "npm",
    "devServerLogBytes": 131072,
    "devServerStartTimeoutMs": 15000,
    "slotPorts": [3901, 3902, 3903, 3904, 3905, 3906, 3907, 3908, 3909, 3910, 3911, 3912, 3913, 3914, 3915, 3916, 3917, 3918, 3919, 3920, 3921, 3922, 3923, 3924, 3925, 3926, 3927, 3928, 3929, 3930, 3931, 3932, 3933, 3934, 3935, 3936, 3937, 3938, 3939, 3940, 3941, 3942, 3943, 3944, 3945, 3946, 3947, 3948, 3949, 3950, 3951, 3952, 3953, 3954, 3955, 3956, 3957, 3958, 3959, 3960],
    "publicPorts": [8451, 8452, 8453, 8454, 8455, 8456, 8457, 8458, 8459, 8460, 8461, 8462, 8511, 8512, 8513, 8514, 8515, 8516, 8517, 8518, 8519, 8520, 8521, 8522, 8523, 8524, 8525, 8526, 8527, 8528, 8529, 8530, 8531, 8532, 8533, 8534, 8535, 8536, 8537, 8538, 8539, 8540, 8541, 8542, 8543, 8544, 8545, 8546, 8547, 8548, 8549, 8550, 8551, 8552, 8553, 8554, 8555, 8556, 8557, 8558],
    "gatewayV2Enabled": false,
    "bridgeEnabled": false,
    "diagnosticsEnabled": false,
    "storageSyncMode": "off",
    "slotResetEnabled": false,
    "maxInjectableHtmlBytes": 2097152,
    "diagnosticRetentionDays": 7,
    "diagnosticMaxEventBytes": 65536,
    "diagnosticMaxBatchBytes": 262144,
    "localStorageMaxBytes": 262144,
    "localStorageMaxKeys": 1000
  }
}
```

- `gatewayV2Enabled` — atomarer Routing-Snapshot, gezielte Embedding-Anpassung statt pauschalem
  Entfernen von CSP und `X-Frame-Options`, Header- und Redirect-Regeln. `false` verwendet den
  bisherigen Gateway.
- `bridgeEnabled` — injiziert das externe Bridge-Script `/__wrapt/preview-bridge.v1.js`
  in HTML-Antworten (nur zusammen mit `gatewayV2Enabled`).
- `diagnosticsEnabled` — Client- und Gatewaydiagnose samt redigierten JSONL-Logs unter
  `<paths.dataDir>/preview-logs/` (Verzeichnis `0700`, Dateien `0600`).
- `storageSyncMode` — `off` oder `opt-in`. Nur `opt-in` erlaubt localStorage-Snapshots, und
  auch dann bleiben sie pro Preview standardmäßig aus.
- `slotResetEnabled` — erlaubt den verifizierten Storage-Reset einer Slot-Origin. Ohne
  bestandene Verifikation bleibt der Slot in Quarantäne.
- `allowedProjectPorts` — einzige Ports, die beaufsichtigte HTTP- und WebSocket-Dienste verwenden
  dürfen; die Reihenfolge bestimmt zugleich die automatische Vergabe.
- `npmExecutable` — bleibt als kompatibles Altfeld akzeptiert. Die neue Erkennung wählt npm,
  pnpm, Yarn oder Bun aus `packageManager` und Lockdatei des Projekts.
- `devServerLogBytes` — maximale Größe des pro Dienst aus dem tmux-Pane gelesenen Log-Ausschnitts.
- `devServerStartTimeoutMs` — Zeitfenster für Supervisor- und optionale Setup-Schritte.

Jeder Wert lässt sich per Umgebungsvariable überschreiben (`PREVIEW_GATEWAY_V2`,
`PREVIEW_BRIDGE`, `PREVIEW_DIAGNOSTICS`, `PREVIEW_STORAGE_SYNC_MODE`, `PREVIEW_SLOT_RESET`,
`PREVIEW_MAX_INJECTABLE_HTML_BYTES`, `PREVIEW_DIAGNOSTIC_RETENTION_DAYS`,
`PREVIEW_DIAGNOSTIC_MAX_EVENT_BYTES`, `PREVIEW_DIAGNOSTIC_MAX_BATCH_BYTES`,
`PREVIEW_LOCAL_STORAGE_MAX_BYTES`, `PREVIEW_LOCAL_STORAGE_MAX_KEYS`,
`PREVIEW_DEV_SERVER_LOG_BYTES`,
`PREVIEW_DEV_SERVER_START_TIMEOUT_MS`).

Zwei Werte sind ausschließlich für Entwicklung und Tests gedacht und gehören in die
aufrufende Shell, nicht in die `.env`:

```bash
# Slot-Origins als http://127.0.0.1:<internalPort> ausgeben statt HTTPS über Tailscale
PREVIEW_PUBLIC_ORIGIN_MODE=loopback-http
# Identität ohne vorgeschalteten Tailscale-Proxy
WRAPT_DEV_TAILSCALE_USER=user@example.com
```

Preview-Endpunkte verlangen immer eine erlaubte Tailscale-Identität aus
`tailscale.allowedUsers`; mutierende Aufrufe zusätzlich eine gültige Same-Origin-Anfrage.
Der lokale Doctor benutzt stattdessen ein Capability-Token
(`<paths.dataDir>/preview-agent-capability`, Modus `0600`) und wird nur über Loopback
akzeptiert. Snapshots werden mit AES-256-GCM verschlüsselt; der Schlüssel liegt in
`<paths.dataDir>/preview-storage.key`, das Log-Pseudonym nutzt
`<paths.dataDir>/preview-log-hmac.key`. Beide Dateien werden nie über eine API ausgegeben.

## Accounts

Für mehrere Codex-Accounts wird pro Account ein separates Codex-Home mit eigener Anmeldung verwendet. Die absoluten Pfade liegen ausschließlich in der privaten CodexBar-Konfiguration (`~/.config/codexbar/config.json`) im Feld `codexProfileHomePaths`; Authentifizierungsdateien und diese Konfiguration gehören nicht ins Repository.

### Aktiver Account je Werkzeug

Serverweit ist je Werkzeug genau ein Account aktiv — für Codex, Claude Code und OpenCode. Umgeschaltet wird ausschließlich die Anmeldung: Die Anmeldedatei im gemeinsamen Home ist ein Symlink in den Anmeldespeicher des aktiven Accounts und wird beim Wechsel atomar umgehängt. Konfiguration, Sessions und Verlauf bleiben gemeinsam — es gibt weiterhin nur einen Projekt- und Sessionbestand. Jeder danach gestartete Prozess des Werkzeugs verwendet den neuen Account, auch außerhalb der Wrapt (SSH, tmux, Skripte). Bereits laufende Prozesse behalten ihren Account, bis sie neu gestartet werden.

| Werkzeug | Gemeinsames Home (Standard) | Anmeldedatei | Config-Feld / Env |
|---|---|---|---|
| Codex | `<homeDirectory>/.codex` | `auth.json` | `paths.codexSharedHome` / `CODEX_SHARED_HOME` |
| Claude Code | `<homeDirectory>/.claude` | `.credentials.json` | `paths.claudeSharedHome` / `CLAUDE_SHARED_HOME` |
| OpenCode | `<homeDirectory>/.local/share/opencode` | `auth.json` | `paths.opencodeSharedHome` / `OPENCODE_SHARED_HOME` |

Codex und OpenCode lesen und schreiben ihre Anmeldedatei durch den Symlink hindurch, ohne ihn zu ersetzen; aufgefrischte Token landen damit im Anmeldespeicher des Accounts, dem sie gehören. Claude Code entfernt den Symlink beim Abmelden. Damit in keinem Fall Zugangsdaten verloren gehen, verlässt sich die Wrapt nicht auf dieses Verhalten: Findet sie an der Stelle des Symlinks wieder eine reguläre Datei, übernimmt sie deren — neuere — Inhalte in den Anmeldespeicher des zuletzt aktivierten Accounts und hängt den Symlink neu ein. Die vorherige Fassung bleibt als `*.ersetzt-<Zeitstempel>` daneben liegen.

Ein gemeinsames Home ist selbst kein Account. Solange dort noch eine eigenständige Anmeldung liegt, wird sie zum Registrieren angeboten; beim ersten Aktivieren bekommt sie automatisch einen eigenen Anmeldespeicher unter `paths.workbenchProfilesRoot`. Danach taucht das gemeinsame Home nicht mehr in der Accountliste auf.

Umschalten geht über **Nutzung → Accounts → Aktivieren** oder über die Kommandozeile:

```bash
scripts/ki-account.sh                    # alle Accounts, der aktive ist je Werkzeug mit * markiert
scripts/ki-account.sh list claude        # nur ein Werkzeug anzeigen
scripts/ki-account.sh use arbeit         # per Name, E-Mail oder Profilpfad aktivieren
scripts/ki-account.sh use claude privat  # bei mehrdeutigen Namen das Werkzeug voranstellen
```

Lokale automatisierte Browsertests können den ansonsten von Tailscale Serve gesetzten Identitätsheader über den Vite-Proxy ergänzen. `WRAPT_DEV_TAILSCALE_USER` ist ausschließlich zusammen mit einem isolierten Test-Backend und einer separaten Datenbank zu verwenden und gehört in die aufrufende Shell. Läuft der Server mit `NODE_ENV=production` (so wie der systemd-Dienst), bricht er beim Start ab, sobald die Variable gesetzt ist; in `.env` darf sie deshalb nie stehen. In Produktion akzeptiert der Server weiterhin nur den tatsächlich am Request vorhandenen Tailscale-Header.

## Codex- und OpenCode-Terminals

Die Agent-Terminals verwenden feste serverseitige CLI-Pfade und getrennte Prozesslimits. Diese Werte gehören in `.env`; der Browser kann sie weder lesen noch überschreiben.

```dotenv
CODEX_CLI_PATH=/home/your-user/.local/bin/codex
OPENCODE_CLI_PATH=/home/your-user/.npm-global/bin/opencode
CLAUDE_CLI_PATH=/home/your-user/.local/bin/claude
CODEX_MAX_SESSIONS=12
OPENCODE_MAX_SESSIONS=12
CLAUDE_MAX_SESSIONS=4
TERMINAL_SUPERVISOR=tmux
TMUX_PATH=/usr/bin/tmux
```

Der dedizierte tmux-Socket liegt standardmäßig unter `$XDG_RUNTIME_DIR/wrapt/tmux.sock`, auf Linux ohne gesetzte Variable unter `/run/user/<UID>/wrapt/tmux.sock`. Ein eigener absoluter Pfad lässt sich zentral über `terminal.socketPath` setzen, zum Beispiel `/run/user/1000/wrapt/tmux.sock`.

`TMUX_SOCKET_PATH` bleibt als kompatible Env-Überschreibung aktiv und hat Vorrang vor `terminal.socketPath`. Für dauerhafte Änderungen ist `terminal.socketPath` der richtige Ort: Der Unit-Renderer liest die Config, aber keine `.env`. Wer die Env-Variable nutzt, muss sie beim Installer-Lauf in der Shell exportiert haben. Backend und gerenderte Supervisor-Unit verwenden denselben Pfad; ein eigener Pfad muss absolut sein, sonst brechen Installer und Unit-Renderer ab. Die Unit legt `$XDG_RUNTIME_DIR/wrapt` über `RuntimeDirectory` mit Modus `0700` an. Nach einer Pfadänderung muss die Unit neu installiert und der Backend neu gestartet werden; bestehende tmux-Sitzungen auf dem alten Socket werden nicht automatisch umgezogen. Der Backend-Start prüft den Supervisor und bricht ab, wenn er sich nicht starten oder verifizieren lässt; so entsteht kein Backend ohne erreichbaren tmux-Server, bei dem jedes Terminal erst später scheitert.

Alle drei Programme starten ohne automatische Bypass- oder Auto-Approve-Optionen. Projektpfade werden wie beim normalen Terminal ausschließlich aus einer validierten Projekt-ID ermittelt. Claude Code nutzt für das Standardkonto die vorhandene Anmeldung unter `~/.claude`; isolierte Zusatzprofile werden über `CLAUDE_CONFIG_DIR` getrennt.
