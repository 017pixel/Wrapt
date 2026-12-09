# Troubleshooting

## Web-Push kommt nicht an

- Die Wrapt muss über ihren privaten HTTPS-Origin geöffnet sein. `http://` auf einer
  Tailscale-IP ist kein sicherer Kontext und unterstützt Push sowie Service Worker nicht zuverlässig.
- Auf iPadOS die Seite in Safari über „Teilen → Zum Home-Bildschirm“ installieren und danach nur
  über das neue Home-Screen-Symbol öffnen. In einem normalen Safari-Tab fordert die Wrapt
  absichtlich keine Berechtigung an.
- Der Status „Nicht aktiviert“ bedeutet, dass dieses Gerät noch keine lokale Subscription besitzt.
  In den Einstellungen „Auf diesem Gerät aktivieren“ wählen. Die Permission wird nie beim Laden
  der App angefragt.
- Bei „Blockiert“ die Benachrichtigungsberechtigung in den Browser- oder Systemeinstellungen
  freigeben. JavaScript darf eine verweigerte Permission nicht selbst zurücksetzen.
- „Lokal aktiv, Server-Synchronisierung fehlgeschlagen“ bedeutet, dass das Browser-Abo besteht,
  sein idempotenter Server-Upsert aber fehlgeschlagen ist. Netzwerk und Wrapt-Identität prüfen
  und die Benachrichtigungseinstellungen erneut öffnen oder „Erneut aktivieren“ wählen.
- Der Knopf „Testbenachrichtigung an dieses Gerät senden“ prüft die vollständige Serverkette,
  verschmutzt die Inbox aber nicht. Er ist nur bei einem lokal und serverseitig synchronisierten
  Endpoint aktiv und auf fünf Versuche pro Minute begrenzt.
- HTTP 404 und 410 des Browser-Push-Dienstes entfernen einen abgelaufenen Endpoint automatisch.
  Das betreffende Gerät muss danach erneut aktiviert werden. HTTP 401 oder 403 weist auf VAPID-
  oder Provider-Konfiguration hin; HTTP 429 und 5xx bleiben als temporäre Zustellfehler erhalten.
- Nach Verlust oder bewusstem Wechsel von `<paths.dataDir>/notifications/vapid.json` erneuert die
  PWA bestehende Subscriptions mit dem neuen öffentlichen Schlüssel. Die Datei möglichst aus der
  Sicherung wiederherstellen, wenn laufende Geräte-Abos unverändert bleiben sollen.
- Nach einem PWA-Update die App vollständig schließen und erneut öffnen. `sw.js` bleibt
  revalidierbar, übernimmt Clients nach der Aktivierung und entfernt alte Shell-Caches.
- Für Apple Push müssen DNS und ausgehendes HTTPS zu `*.push.apple.com` erlaubt sein. Ein schneller
  Servercheck ist `curl -I --max-time 10 https://web.push.apple.com`; eine HTTP-Fehlermeldung ist
  dabei in Ordnung, ein DNS- oder Verbindungsfehler nicht.

Die aktuelle Gerätezahl in den Einstellungen gilt für die aktive Wrapt-Identität. Die Inbox
selbst ist global, deshalb wird ein wichtiges neues Ereignis an jedes registrierte Gerät aller
erlaubten Identitäten geschickt. Das Deaktivieren eines Geräts löscht nur dessen Endpoint.

## Extension-Registry und Release-Slots

Die Registry liegt unter `<paths.dataDir>/extensions.sqlite`. Verifizierte Registry-Snapshots
liegen unter `<paths.dataDir>/extension-backups/`; die unveränderlichen Catalog-Slots liegen
unter `<paths.dataDir>/extension-releases/`. Ein Snapshot enthält Revision, Bytezahl und
SHA-256-Prüfsumme. Fehlt die Registry-Datei beim Start, stellt Wrapt den letzten geprüften
Snapshot wieder her. Eine beschädigte oder unvollständige Sicherung führt absichtlich zu einem
Startfehler statt zu einer leeren Registry.

Release-Slots sind geprüfte, unveränderliche Artefakte. Bei Updates speichert die Registry die
exakte vorherige Asset-Revision; Update und Rollback prüfen Manifest, Grants und Paketinventar
aus dem vollständigen Release-Slot. Deklarative UI-Pakete werden erst nach Entrypoint-Health,
Capability-Broker und aktivem Runtime-Pointer als aktiv markiert. Serverseitige Fremd-Entrypoints
bleiben fail-closed. Vor einer manuellen Reparatur den Dienst anhalten und Registry, Backup-,
Release- sowie Runtime-Pointer-Verzeichnis gemeinsam kopieren. Die Betriebsdiagnose
`/api/v1/system/operational-metrics` zeigt den geprüften Registry-Backupstatus. Der isolierte
Nachweis läuft mit `pnpm test:extension-deployment` und verändert keine aktive Workbench.

## Terminal verbindet nicht

- `XDG_RUNTIME_DIR=/run/user/$(id -u) systemctl --user status wrapt-terminal-supervisor.service` und `journalctl --user -u wrapt-terminal-supervisor.service -n 100 --no-pager` prüfen.
- `active(exited)` allein bedeutet nicht, dass der Supervisor gesund ist. `tmux -S /run/user/$(id -u)/wrapt/tmux.sock has-session -t wrapt-supervisor` muss erfolgreich sein; bei einem eigenen Socket den konfigurierten Pfad verwenden.
- Fehlt der tmux-Server, stellt `bash scripts/install-terminal-supervisor-unit.sh` die Unit wieder her. Das Skript erkennt `active(exited)` und startet in diesem Fall neu. Der Installer führt es vor dem Wrapt-Start aus.
- Kann der Supervisor nicht verifiziert werden, bricht der nächste Backend-Start mit „Der Terminal-Supervisor konnte nicht gestartet werden.“ ab. Dann zuerst die Unit reparieren, statt nur das Backend neu zu starten.
- Ein eigener `terminal.socketPath` beziehungsweise `TMUX_SOCKET_PATH` muss absolut sein und in Backend, Unit und Installer übereinstimmen.
- `journalctl --user -u wrapt.service -n 100 --no-pager` auf WebSocket- oder PTY-Fehler prüfen.
- Sicherstellen, dass `TERMINAL_ALLOWED_USERS` den Tailscale-Login in Kleinschreibung enthält.
- Der Server muss mit `@fastify/websocket` v11 den Socket direkt verwenden; `connection.socket` ist die alte API und führt zu Code 1006.
- Nach einem Produktionsbuild den Wrapt-Dienst neu starten, damit `dist/` nicht hinter dem Source-Code zurückbleibt.
- Für schreibende Befehle darf die Wrapt-Unit nicht `ProtectHome=read-only` verwenden.

## Codex oder OpenCode startet nicht

- `CODEX_CLI_PATH` beziehungsweise `OPENCODE_CLI_PATH` mit `test -x <pfad>` prüfen.
- Die CLI unter demselben Benutzer wie den Wrapt-Dienst einmal direkt im Terminal starten und Anmeldung sowie Konfiguration prüfen.
- Bei `TOO_MANY_SESSIONS` nicht mehr benötigte Instanzen schließen; standardmäßig sind jeweils vier Codex- und OpenCode-Prozesse erlaubt.
- Die Wrapt setzt keine Auto-Approve- oder Sandbox-Bypass-Flags. Rückfragen der CLI sind daher erwartetes Verhalten.

### OpenCode Web

OpenCode Web ist optional und standardmäßig aus. Zuerst prüfen, ob
`config/wrapt.local.json` unter `opencodeWeb` den Wert `"enabled": true` hat; ohne ihn
existiert weder der `/opencode`-Proxy noch der Navigationseintrag, und es muss nichts
repariert werden.

- `XDG_RUNTIME_DIR=/run/user/$(id -u) systemctl --user status opencode-web.service` und
  `journalctl --user -u opencode-web.service -n 100 --no-pager` prüfen.
- `curl -f http://127.0.0.1:3774/` muss die OpenCode-Web-Seite liefern; Port und Binary stehen in
  `config/wrapt.local.json` unter `opencodeWeb`.
- Wenn die Oberfläche lädt, aber keine Sessions oder Events zeigt, muss der Zugriff über
  `/opencode` erfolgen. Die Wrapt-Bridge scoped absolute OpenCode-API-, Asset- und
  WebSocket-URLs; ein direktes Einbetten des Loopback-Ports umgeht diese Route.
- Nach einem Binary-, Port- oder Unit-Änderung `bash scripts/install-opencode-web-unit.sh` und
  anschließend `bash scripts/restart-backend.sh` ausführen. Bei deaktivierter Funktion
  stoppen `install-opencode-web-unit.sh` und `sync-opencode-web.sh` eine vorhandene Unit,
  statt sie neu zu starten.

## Projekt fehlt

- `PROJECT_DISCOVERY_ENABLED=true` und `PROJECTS_ROOT=/home/your-user/projects` prüfen.
- Es werden alle direkten, nicht versteckten Verzeichnisse angezeigt; Dateien und versteckte Ordner werden ausgelassen.
- Explizite Metadaten gehören in `config/projects.local.json`; Pfade müssen absolut sein.
- `missing`, `inaccessible` und `symlink` beschreiben die serverseitig geprüfte Verfügbarkeit.

## Editor lädt nicht

- `systemctl --user status code-server.service` und `curl -f http://127.0.0.1:8080/healthz` prüfen.
- Die öffentliche URL muss `https://HOST:8443/editor/` sein, nicht eine HTTP-IP und nicht ein separater, unkonfigurierter Port.
- `/editor/` braucht HTTP- und WebSocket-Weiterleitung; die Wrapt übernimmt beides.
- `WS_ERR_UNSUPPORTED_MESSAGE_LENGTH` oder `Max payload size exceeded` bedeutet, dass eine alte Wrapt noch das frühere 64-KiB-Transportlimit nutzt. Neu bauen und den Dienst neu starten; `WEBSOCKET_MAX_PAYLOAD_BYTES` steht standardmäßig auf 16 MiB.
- Ein Dialog `Unable to read file ... (Canceled)` ist meist die Folge dieses abgerissenen code-server-WebSockets, kein Dateirechtefehler. Nach stabiler Socket-Verbindung lässt sich dieselbe Datei ohne Reload wieder öffnen.
- Auf Mobilgeräten den Editor maximieren oder extern öffnen. Der Container entfernt Abstände und hält die Aktionsleiste unten; die interne VS-Code-Oberfläche selbst bleibt code-server-eigen.

## GitHub, Copilot und Settings Sync im Editor

Die Repository-Anmeldung funktioniert per Gerätecode. Copilot Chat und natives
Settings Sync benötigen Unterstützung im Editor selbst; die geprüfte code-server-
Installation bietet diese nicht. Diagnose und der vorbereitete alternative Anschluss
stehen in [GitHub im Editor](editor-authentication.md).

## Editor-Proxy meldet `PROXY_ERROR`

- Den code-server-Dienst lokal mit `curl -f http://127.0.0.1:<port>/` prüfen.
- Die Editor-URL muss mit Slash enden: `https://HOST:8443/editor/absproxy/<port>/`.
- Meldet Firefox für `.ts`, `.tsx` oder Vite-Abhängigkeiten den MIME-Typ `application/json`, den Response-Status und Body prüfen. Eine JSON-Antwort mit `RATE_LIMITED` stammt von einer alten globalen Limitierung; `/editor/**` darf keine `x-ratelimit-*`-Header mehr tragen.

## Lokale Previews

Previews laufen über den Skill `wrapt-previews`. Die Workbench startet keine Devserver mehr.

- Port belegt: nächsten freien Port wählen, nicht den fremden Prozess beenden.
- Tailscale-Zertifikat: kurz warten und erneut prüfen.
- Devserver ignoriert `PORT`: den tatsächlichen Port aus dem Log nehmen.
- Leere Seite: Browser-Konsole und Devserver-Log prüfen; kein Pfad-Prefix erzwingen.
- Details: [previews.md](previews.md).

## User-Dienste starten zu früh

- `systemctl --user restart code-server.service` ausführen.
- Logs mit `journalctl --user -u code-server.service -n 100 --no-pager` prüfen.
- `deploy/systemd/install.sh` wartet nach dem Start auf den Health-Endpunkt; ein einmaliger unmittelbarer Curl direkt nach `systemctl start` kann zu früh sein.

## Serverdaten-Dienst

- `XDG_RUNTIME_DIR=/run/user/$(id -u) systemctl --user status wrapt-server-data.service` und
  `journalctl --user -u wrapt-server-data.service -n 100 --no-pager` prüfen.
- HTTP 401: `Authorization: Bearer <token>` mit genau einem Leerzeichen, Token aus
  `config/server-data.env` und `auth.tokenEnv` prüfen. Den Token nie in Logs oder Chat ausgeben.
- HTTP 403 mit `CORS_ORIGIN_FORBIDDEN`: Die Origin der aufrufenden Web-App muss exakt in
  `cors.allowedOrigins` stehen; Wildcards gibt es nicht.
- HTTP 429: `rateLimit.max` und `windowSeconds` prüfen; `/healthz` ist ausgenommen.
- `degraded` oder leere Werte: `warnings` lesen und die konfigurierten `storage.mounts` sowie die
  Diensteinträge prüfen. Eine fehlende Temperatur allein ist kein Ausfall.
- Port 4010 belegt: `ss -ltn` prüfen, fremde Prozesse nicht beenden; Port in der lokalen
  Serverdaten-Config ändern.
- Tailscale: `tailscale serve status` prüfen und nur die eigene Regel ändern. Kein Funnel, kein
  `tailscale serve reset`.
- Details: [server-data.md](server-data.md).

## Hermes Agent

### Dashboard nicht erreichbar

- `XDG_RUNTIME_DIR=/run/user/$(id -u) systemctl --user status hermes-dashboard.service` prüfen.
- Der direkte Healthcheck braucht den DNS-Rebinding-Schutz: `curl -H 'Host: 127.0.0.1:9119' http://127.0.0.1:9119/api/status`.
- Der Proxy setzt bewusst `Host: 127.0.0.1:9119`. Ein durchgereichter Tailscale-Host führt bei Hermes zu HTTP 400.
- `bash scripts/install-hermes.sh` baut fehlende `hermes_cli/web_dist/index.html` neu und installiert die User-Unit erneut.

### Offizieller Hermes-Chat getrennt oder Events Feed nicht verbunden

Die klassische Hermes-Oberfläche verwendet die offiziellen PTY- und Events-WebSockets über den
Wrapt-Pfad `/hermes`. Der direkte Hermes-Port bleibt absichtlich nur auf Loopback erreichbar.
Der Proxy setzt für den Upstream `Host: 127.0.0.1:9119` und übersetzt beim WebSocket-Handshake den
äußeren Browser-Origin auf den Loopback-Origin. Die Wrapt prüft den ursprünglichen Origin vor
der Weiterleitung.

Wenn Hermes trotzdem `Chat disconnected` oder `events feed disconnected` anzeigt, zuerst
`/api/v1/hermes/diagnostics` und die User-Unit `hermes-dashboard.service` prüfen. Danach die
Wrapt-Seite neu laden. Ein Reload löscht keine Session, die offizielle Hermes-Chatroute kann
eine bestehende Session über `?resume=<id>` wieder aufnehmen.

Die ACP-Bridge und die Fehlercodes `ACP_CRASHED`, `ACP_UNAVAILABLE` und `SESSION_NOT_FOUND`
betreffen nur interne Wrapt-Hintergrundfunktionen, nicht die sichtbare Hermes-Weboberfläche.

### Hermes V2: Chat oder Cron-Lauf fortsetzen

Die native V2-Oberfläche verwendet einen eigenen Gateway. Nach einer unterbrochenen
Verbindung werden ausgewählte Sitzungen erneut angemeldet. Bleibt eine Sitzung nach
einem fehlgeschlagenen Abgleich gesperrt, „Erneut abgleichen“ verwenden. Ein erfolgreicher
Abgleich entfernt die zugehörigen Fehlermeldungen. Tatsächlich inkompatible Protokolle
bleiben gesperrt.

Cronjobs und gespeicherte Sitzungen dürfen ohne eigenen Projektordner bestehen.
Beim Fortsetzen eines Chats prüft Wrapt das von Hermes bestätigte Arbeitsverzeichnis.
Unter Cron → Job → Cron-Läufe öffnet „Im Chat fortsetzen“ die Sitzung des gewählten
Laufs. Der Job wird dabei nicht erneut ausgeführt. Reine Skriptausgaben besitzen
keine Chatsitzung und bieten diese Aktion deshalb nicht an.

HTTP 410 mit „Model … has been deprecated“ bedeutet, dass das im Job gebundene
Modell abgeschaltet wurde. Das globale Hermes-Modell zu ändern aktualisiert solche
Jobs nicht. Die Modellbindung muss in der Hermes-Verwaltung oder CLI angepasst werden.
Zeigt eine Cron-Aktion einen unbekannten Ausgang, zuerst neu lesen und erst danach
bewusst erneut versuchen, damit kein doppelter Job oder Lauf entsteht.

### Update fehlgeschlagen

Update-Zustand und redigierte letzte Schritte stehen in der Hermes-Diagnose und bleiben als Fehler-
Benachrichtigung sichtbar. Vor dem Update wird ein Hermes-Backup erzwungen; zusätzlich entsteht
höchstens einmal pro Woche ein vollständiges Backup. Rollback:

```bash
git -C <hermes-checkout> reset --hard <vorheriger-commit>
<hermes-checkout>/venv/bin/pip install -e <hermes-checkout>
cd <hermes-checkout>/web && npm ci && npm run build
XDG_RUNTIME_DIR=/run/user/$(id -u) systemctl --user restart hermes-dashboard.service hermes-gateway.service
```

Hat der Hermes-Checkout kein `package-lock.json`, verwendet der Wrapt-Updatepfad bewusst
`npm install --no-audit --no-fund` statt `npm ci`.

Alternativ das offizielle Backup mit `hermes import <backup>.zip` zurückspielen. Der Checkout,
`HERMES_HOME`, Gateway und Telegram werden von der Wrapt nicht verschoben oder gelöscht.
