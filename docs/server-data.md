# Serverdaten-Dienst

Der Serverdaten-Dienst ist ein kleiner, ausschließlich lesender HTTP-Dienst im Wrapt-Repository.
Er liefert autorisierten Clients Hostidentität, CPU, Arbeitsspeicher, Speicherbelegung und den
Zustand ausgewählter Dienste als JSON. Er ist weder Teil des Wrapt-Frontends noch des
Wrapt-Hauptbackends: keine Datenbank, keine Schreibzugriffe, keine Fernsteuerung.

## T3 Code mit eigener Oberfläche

Du nutzt bereits T3 Code? Mit dem [T3 Custom Frontend](https://github.com/017pixel/t3-custom-frontend) siehst du CPU, RAM und Dienste direkt neben deinen Chats. T3 Code übernimmt das Backend. Die Oberfläche startest du einmal, die Wrapt-Daten-API auf jedem überwachten Server. Wrapt-Web und das Workbench-Backend kannst du weglassen.

Auf jedem Datenhost im Wrapt-Checkout unter Linux mit systemd, Node.js 22+, pnpm 10 und curl nach Freigabe ausführen.

```bash
./scripts/install-api-only.sh
```

Das Skript baut das Datenpaket und richtet die User-Unit wrapt-server-data.service ein. Es prüft die Bereitschaft und gibt keine Tokens aus. Bestehende Workbench-Dienste laufen weiter. Lokal ist der Status unter http://127.0.0.1:4010/api/v1/status erreichbar. Für entfernte Hosts den Dienst nur per privatem HTTPS erreichbar machen. Übertrage das Token aus config/server-data.env geschützt in die servers.env des Frontend-Hosts. Folge dort der verlinkten Frontend-Anleitung und prüfe jeden Host unter **Server**.

## Überblick

| Variante | Enthalten | Typischer Einsatz |
| --- | --- | --- |
| Vollständige Wrapt-Umgebung | Oberfläche, Hauptbackend und Serverdaten-Dienst auf einem Server | Der Server ist bereits als Wrapt-Arbeitsplatz eingerichtet; ein weiterer Client soll die Werte lesen |
| Nur Datenendpunkt | ausschließlich `wrapt-server-data.service` | Ein vorhandener Server soll Hostwerte liefern, ohne Wrapt-Oberfläche oder Hauptbackend zu starten |
| Parallelbetrieb | beide Dienste nebeneinander | Wrapt bleibt unverändert; der Datenendpunkt läuft mit eigener Config und eigenem Token daneben |

Die Varianten teilen sich nur das Repository und die Laufzeitumgebung. Der Dienst importiert
keinen Code aus `apps/server` oder `apps/web`, öffnet keine Wrapt-Datenbank und schreibt keine
Dateien. Im Datenendpunkt-Betrieb ist er die einzige laufende Wrapt-Komponente; jeder Client mit
gültigem Token liest dieselbe JSON-Antwort. Ein Neustart des einen Dienstes beendet den anderen
nicht.

Der Dienst bindet standardmäßig an `127.0.0.1:4010`. Für andere Geräte im Tailnet kommt
Tailscale Serve davor; der Bearer-Token bleibt erforderlich. Port `3010` des Hauptbackend bleibt
unberührt.

## Installation

Für den Dauerbetrieb werden Linux mit systemd, Node.js 22 oder neuer, pnpm 10, git und curl
benötigt. Für die Token-Erzeugung kommt `openssl` hinzu, für den Zugriff aus dem Tailnet optional
Tailscale.

### Manuell starten

```bash
git clone https://github.com/017pixel/Wrapt.git
cd Wrapt
pnpm install
pnpm --filter @wrapt/server-data build
cp config/server-data.example.json config/server-data.local.json
```

`serverId`, `displayName` und die gewünschten `services` eintragen. Für einen reinen
Datenendpunkt ohne Wrapt-Hauptbackend darf die Dienstliste leer bleiben.

Token direkt in die gitignorierte Env-Datei schreiben, ohne ihn auszugeben:

```bash
[ -f config/server-data.env ] || \
  (umask 077; printf 'WRAPT_SERVER_DATA_TOKEN=%s\n' "$(openssl rand -hex 32)" > config/server-data.env)
```

Die Vorlage `config/server-data.env.example` bleibt ohne Tokenwert; den Wert schreibt der Befehl
oben oder das Installationsskript. Die Beispiele verwenden den Standardnamen; bei eigenem
`auth.tokenEnv` den Namen in der Env-Datei und in den Befehlen ersetzen. Das Installationsskript
liest ihn aus der Config.

Im Vordergrund starten:

```bash
set -a; . config/server-data.env; set +a
pnpm start:server-data
```

`pnpm --filter @wrapt/server-data start` startet nur das Paket; der Start endet mit `Ctrl+C`.

```bash
curl -fsS http://127.0.0.1:4010/healthz
```

### Dauerbetrieb mit systemd

Nach dem Build die User-Unit mit dem Repository-Skript installieren. Es legt Config und Token bei
Bedarf an, rendert die Unit aus der Vorlage, prüft sie, sichert eine vorhandene Unit und wartet
auf den Health-Endpunkt:

```bash
bash scripts/install-server-data-unit.sh
```

Die Unit liegt unter `~/.config/systemd/user/wrapt-server-data.service`, liest die Config über
`WRAPT_SERVER_DATA_CONFIG` und den Token über `EnvironmentFile`. Sie läuft getrennt von
`wrapt.service`. Schlägt der Health-Check fehl, stoppt und deaktiviert das Skript die Unit und
stellt eine vorhandene Sicherung wieder her; nach der Korrektur erneut ausführen. Für
Dauerbetrieb ohne SSH-Sitzung kann `loginctl enable-linger "$(id -un)"` nötig sein; nur nach
Zustimmung.

Status und Logs:

```bash
systemctl --user status wrapt-server-data.service
journalctl --user -u wrapt-server-data.service -n 100 --no-pager
```

Liegt Node nicht im `PATH` des Installationsskripts, zuerst die Node-Umgebung der Benutzersitzung
prüfen. Das Skript schreibt keine Tokenwerte und überschreibt ein vorhandenes gültiges Token
nicht.

## Konfiguration

Der Dienst liest `config/server-data.local.json` (Vorlage `config/server-data.example.json`) und
`config/server-data.env` (Vorlage `config/server-data.env.example`). Beide sind gitignoriert. Die
JSON-Datei enthält nie den Token, nur den Namen der Variable. Ungültiges JSON oder ungültige
Werte brechen den Start mit klarer Meldung ab; es gibt keinen stillen Fallback.

```json
{
  "serverId": "demo-server-a",
  "displayName": "Demo-Server A",
  "bind": { "host": "127.0.0.1", "port": 4010 },
  "auth": { "tokenEnv": "WRAPT_SERVER_DATA_TOKEN" },
  "cors": { "allowedOrigins": [] },
  "refresh": { "metricsSeconds": 2, "servicesSeconds": 10, "staleAfterSeconds": 30 },
  "storage": { "mounts": ["/"] },
  "services": [
    { "id": "wrapt", "name": "Wrapt", "type": "systemd", "unit": "wrapt.service", "scope": "user" },
    { "id": "t3-code", "name": "T3 Code", "type": "http", "url": "http://127.0.0.1:3773/" }
  ],
  "rateLimit": { "max": 240, "windowSeconds": 60 }
}
```

`serverId` und `displayName` sind Pflicht. Alle anderen Objekte haben Defaults und dürfen fehlen.

| Feld | Standard | Bedeutung |
| --- | --- | --- |
| `serverId` | Pflicht | Stabile ID, `^[a-z0-9][a-z0-9-]{0,63}$` |
| `displayName` | Pflicht | Anzeigename, 1 bis 80 Zeichen |
| `bind.host` | `127.0.0.1` | Bind-Adresse; jeder gültige Hostname oder jede IP |
| `bind.port` | `4010` | Port, 1 bis 65535 |
| `auth.tokenEnv` | `WRAPT_SERVER_DATA_TOKEN` | Name der Token-Variable, `^[A-Z][A-Z0-9_]*$` |
| `cors.allowedOrigins` | `[]` | Erlaubte Browser-Origins (Schema, Host, Port; ohne Pfad), kein `*` |
| `refresh.metricsSeconds` | `2` | CPU/RAM, 1 bis 60 Sekunden |
| `refresh.servicesSeconds` | `10` | Dienste, 2 bis 300 Sekunden |
| `refresh.staleAfterSeconds` | `30` | Veraltet ab, 5 bis 3600 Sekunden |
| `storage.mounts` | `["/"]` | Absolute Mount-Punkte, maximal 20 |
| `services` | `[]` | Dienstprüfungen, maximal 20, eindeutige Kebab-Case-IDs |
| `rateLimit.max` | `240` | Anfragen pro Fenster und Quell-IP, 10 bis 10000 |
| `rateLimit.windowSeconds` | `60` | Fensterlänge, 10 bis 3600 Sekunden |

Hinter Tailscale Serve oder einem Reverse Proxy erreichen alle Clients den Dienst über Loopback.
Das Rate Limit zählt dann gemeinsam für alle; für viele Clients `rateLimit.max` erhöhen oder das
Limit am vorgeschalteten Proxy setzen.

`systemd` prüft `systemctl --user is-active` beziehungsweise `systemctl is-active`. `unit` endet
auf `.service`, erlaubt sind `[A-Za-z0-9@._:-]`; `scope` ist `user` oder `system`, Standard
`user`. `http` ruft eine feste `http:`- oder `https:`-URL per GET auf; 2xx/3xx ist aktiv, ein
anderer Status Fehler, ein Timeout unbekannt. `storage.mounts` enthält absolute, vorhandene
Mount-Punkte; ein fehlender Mount erzeugt eine Warnung, keinen Absturz.

## Sichere Authentisierung

Der Tokenwert kommt ausschließlich aus der Umgebungsvariable, deren Namen `auth.tokenEnv` nennt.
Er steht nie in der JSON-Config, in der URL, in einem Cookie oder in einer Antwort. Nach dem Trim
braucht er mindestens 24 Zeichen und darf keine Leerzeichen oder Steuerzeichen enthalten; sonst
bricht der Start ohne Wertausgabe ab. Der Vergleich läuft über SHA-256 und `timingSafeEqual`.

```http
Authorization: Bearer <token>
```

`Bearer` ist unabhängig von der Groß-/Kleinschreibung; zwischen Schema und Token steht genau ein
Leerzeichen. Ein fehlender, falscher oder falsch formatierter Header ergibt `401` mit
`WWW-Authenticate: Bearer realm="wrapt-server-data"`.

Den Token wie in der Installation beschrieben erzeugen; die Datei erhält Modus `600` und gehört
nicht ins Repository oder in eine Weltkopie. Token wechseln:

```bash
TOKEN_ENV="$(node -p 'require("./config/server-data.local.json").auth?.tokenEnv ?? "WRAPT_SERVER_DATA_TOKEN"')"
(umask 077; printf '%s=%s\n' "$TOKEN_ENV" "$(openssl rand -hex 32)" > config/server-data.env.new)
mv config/server-data.env.new config/server-data.env
systemctl --user restart wrapt-server-data.service
unset TOKEN_ENV
```

Danach alle Clients umstellen; der alte Token ist sofort ungültig. Token niemals in Chat, Logs,
Tickets oder `echo`-Befehle schreiben. Für Skripte den Wert aus der Umgebung lesen.

### Token für einen Client bereitstellen

Das Token steht in `config/server-data.env` mit Modus `600`. Für einen Client lokal auslesen und
direkt in dessen Secret-Speicher übernehmen; die Ausgabe nicht in Chat oder Logs kopieren:

```bash
TOKEN_ENV="$(node -p 'require("./config/server-data.local.json").auth?.tokenEnv ?? "WRAPT_SERVER_DATA_TOKEN"')"
grep "^${TOKEN_ENV}=" config/server-data.env
```

Bei Browser-Clients das Token nicht in `localStorage` oder URLs legen; besser ein serverseitiger
Proxy, der die Anfrage mit dem Token stellt.

## Netzwerkzugriff über Tailscale Serve

Der Dienst bleibt an `127.0.0.1`. Tailscale Serve übernimmt TLS und die Tailnet-Identität; der
Bearer-Token bleibt die Autorisierung des Dienstes.

```bash
tailscale serve --bg --https=8445 http://127.0.0.1:4010
tailscale serve status
curl -fsS https://demo-server-a.example.ts.net:8445/healthz
```

`8445` ist ein Beispiel; jeder freie HTTPS-Port ist möglich. Der Befehl kann `sudo` oder
Tailscale-Operator-Rechte verlangen; vorher fragen. Ein Tailnet-Gerät ohne Token erhält trotz
Identität `401`; die Identität ersetzt den Token nicht. Der Dienst prüft keine Tailscale-Header
und keine E-Mail-Adressen.

Eigene Regel entfernen: `tailscale serve --https=8445 off`. Kein Funnel, keine öffentliche
Portweiterleitung und kein Binden an `0.0.0.0` als Ersatz. Ein nicht-loopback Bind erzeugt beim
Start eine deutliche Warnung.

CORS ist getrennt: Für eine Web-App im Browser muss deren Origin exakt in
`cors.allowedOrigins` stehen, zum Beispiel `https://demo-client.example`. Origins werden beim
Start auf die kanonische Form gebracht (Kleinschreibung, ohne Default-Port, ohne abschließenden
Schrägstrich). Native Clients und `curl` senden keinen `Origin` und brauchen keine CORS-Freigabe.

## API und Client-Beispiele

Der vollständige API-Vertrag, CORS, Aktualisierungs- und Offlinezustände sowie das
Zwei-Server-Beispiel stehen in [server-data-api.md](server-data-api.md).

## Betrieb

```bash
systemctl --user status wrapt-server-data.service
journalctl --user -u wrapt-server-data.service -n 100 --no-pager
curl -fsS http://127.0.0.1:4010/healthz
```

Autorisierte Statusabfrage, ohne den Token auszugeben:

```bash
TOKEN_ENV="$(node -p 'require("./config/server-data.local.json").auth?.tokenEnv ?? "WRAPT_SERVER_DATA_TOKEN"')"
set -a; . config/server-data.env; set +a
curl -fsS -o /dev/null -w '%{http_code}\n' \
  -H "Authorization: Bearer $(printenv "$TOKEN_ENV")" \
  http://127.0.0.1:4010/api/v1/status
unset "$TOKEN_ENV" TOKEN_ENV
```

Die Ausgabe ist `200`; der Token erscheint nicht im Terminal, kann aber kurz in einer gemeinsam
genutzten Prozessliste sichtbar sein.

Nach Code-Änderungen:

```bash
git pull --ff-only
pnpm install
pnpm --filter @wrapt/server-data build
systemctl --user restart wrapt-server-data.service
```

Nach Änderungen an Config oder Token genügt ein Neustart der Unit; `wrapt.service` bleibt
unberührt. Bei geändertem Port auch die Tailscale-Serve-Regel anpassen. Sichere
`config/server-data.local.json` und `config/server-data.env`. Die Env-Datei
enthält den Token und gehört nicht in Git, öffentliche Buckets oder Tickets. Die Logs gehen an
das User-Journal und enthalten keine Tokens oder Authorization-Header.

## Fehlersuche

| Problem | Vorgehen |
| --- | --- |
| Unit startet nicht | Journal lesen; Config-JSON und Tokenformat (mindestens 24 Zeichen, keine Leerzeichen oder Steuerzeichen) prüfen, Token nie ausgeben |
| `401` trotz Token | `Authorization: Bearer <token>` mit genau einem Leerzeichen; gleiche Env-Datei und `auth.tokenEnv` prüfen |
| `403 CORS_ORIGIN_FORBIDDEN` | Origin exakt eintragen; Schema, Host und Port müssen passen, keine Wildcards |
| `405` | Nur `GET`, `HEAD`, `OPTIONS`; schreibende Clients sind nicht vorgesehen |
| `429` | `rateLimit` prüfen; `/healthz` ist ausgenommen, Status nicht in enger Schleife abfragen |
| `degraded` | `warnings` lesen; fehlende CPU-, RAM- oder Speicherquelle prüfen; fehlende Temperatur allein ist kein Ausfall |
| Leere `storage` | Absolute, vorhandene Mount-Punkte eintragen, maximal 20 |
| Dienst `inactive` oder `unknown` | Unit existiert nicht, ist gestoppt oder die Prüfung läuft in ein Timeout; `systemctl --user status <unit>`, Unitname, `scope` und Timeout prüfen |
| Port 4010 belegt | `ss -ltn` prüfen; fremde Prozesse nicht beenden, Port ändern oder fragen |
| Tailscale-URL stumm | `tailscale status` und `tailscale serve status`; nur eigene Regel ändern, kein Funnel, kein `reset` |

## Agent-Setup

Der Agent liest diese Seite und [SETUP.md](../SETUP.md), fragt vor Units, `sudo` und Neustarts,
gibt den Token nie aus und richtet keinen Funnel ein.

```text
Richte den Wrapt-Serverdaten-Dienst in ~/Wrapt ein. Lies SETUP.md und docs/server-data.md.
Frage vor systemd-Units, sudo und Neustarts. Erzeuge den Token direkt in
config/server-data.env und gib ihn niemals aus. Binde den Dienst nur an 127.0.0.1 und
richte keinen Tailscale Funnel ein.
```

Die Kurzfassung steht auch in [agent-setup.md](agent-setup.md); für die vollständige Installation
bleibt [SETUP.md](../SETUP.md) die Hauptanleitung.

## T3 Custom Frontend als Beispiel-Client

Ein T3-Custom-Frontend kann `/api/v1/status` mit Bearer-Token aufrufen und `server`, `cpu`,
`memory`, `storage`, `services` und `warnings` lesen. Die Implementierung ist nicht Teil dieses
Repositories; diese Seite beschreibt nur den Datenvertrag und den Betrieb. Wrapt selbst und seine
UI bleiben unverändert.

Ein Desktop-Custom-Frontend läuft unter einer eigenen, teils opaken Origin (`t3code://app`).
`cors.allowedOrigins` akzeptiert nur `http:`/`https:`-Origins; ein direkter Renderer-Aufruf aus
`t3code://app` ist damit nicht vorgesehen. Der sichere Weg ist ein serverseitiger Proxy im
T3-Fork: Der Token bleibt dort, der Renderer sieht ihn nie, und `cors.allowedOrigins` bleibt
leer. Für die Entwicklung kann stattdessen die Vite-Origin (zum Beispiel
`http://localhost:5173`) exakt eingetragen werden.
