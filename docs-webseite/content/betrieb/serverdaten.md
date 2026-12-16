# Serverdaten

Wrapt lässt sich auf zwei Arten betreiben: als vollständige Workbench und als unabhängiger Serverdaten-Dienst. Die Workbench bündelt Oberfläche und Backend für Projekte, Terminals, Agenten und Einstellungen. Der Serverdaten-Dienst liest daneben ausschließlich Hostwerte und stellt sie autorisierten Clients als JSON bereit. Beide laufen parallel auf demselben Server und brauchen einander nicht.

## T3 Code mit eigener Oberfläche

Du nutzt bereits T3 Code? Mit dem [T3 Custom Frontend](https://github.com/017pixel/t3-custom-frontend) siehst du CPU, RAM und Dienste direkt neben deinen Chats. T3 Code übernimmt das Backend. Die Oberfläche startest du einmal, die Wrapt-Daten-API auf jedem überwachten Server. Wrapt-Web und das Workbench-Backend kannst du weglassen.

Auf jedem Datenhost im Wrapt-Checkout unter Linux mit systemd, Node.js 22+, pnpm 10 und curl nach Freigabe ausführen.

```bash
./scripts/install-api-only.sh
```

Das Skript baut das Datenpaket und richtet die User-Unit wrapt-server-data.service ein. Es prüft die Bereitschaft und gibt keine Tokens aus. Bestehende Workbench-Dienste laufen weiter. Lokal ist der Status unter http://127.0.0.1:4010/api/v1/status erreichbar. Für entfernte Hosts den Dienst nur per privatem HTTPS erreichbar machen. Übertrage das Token aus config/server-data.env geschützt in die servers.env des Frontend-Hosts. Folge dort der verlinkten Frontend-Anleitung und prüfe jeden Host unter **Server**.

## Überblick

Der Serverdaten-Dienst ist ein kleiner HTTP-Dienst im Wrapt-Monorepo. Er liefert Hostidentität, Prozessorlast, Arbeitsspeicher, Speicherbelegung und den Zustand ausgewählter Dienste. Er kennt keine Schreibendpunkte und keine Fernsteuerung; jede Anfrage liest nur.

| Eigenschaft | Wert |
| --- | --- |
| Paket | **@wrapt/server-data** |
| Befehl | **wrapt-server-data** |
| Standardport | **4010** |
| Bind-Adresse | **127.0.0.1** |
| Schnittstelle | **GET**, **HEAD** und **OPTIONS**; Status unter **/api/v1** |
| Antwortformat | JSON mit **schemaVersion: 1** |

Der Dienst hängt weder vom Wrapt-Frontend noch vom Wrapt-Hauptbackend ab. Er bleibt erreichbar, wenn die Workbench beendet ist, und die Workbench läuft weiter, wenn der Serverdaten-Dienst aus ist.

## Zwei Betriebsarten

| Workbench | Serverdaten-Dienst |
| --- | --- |
| Oberfläche und Backend für die tägliche Arbeit | schmale HTTP-Schnittstelle für beliebige Clients |
| Projekte, Terminals, Editoren, Agenten, Notizen | Hostwerte und Dienststatus, ausschließlich lesend |
| Zugriff über Browser und Tailscale | Zugriff über Bearer-Token, optional mit CORS |
| Port **3010** | Port **4010** |

Die Workbench ist die vollständige Umgebung. Der Serverdaten-Dienst ist bewusst klein: Er sammelt Messwerte, hält sie kurz im Speicher und beantwortet Anfragen. Ein Monitoring, ein Statusbildschirm oder ein eigenes Werkzeug kann ihn unabhängig von der Workbench abfragen.

## Installation

Voraussetzungen sind ein vorhandenes Repository, Git, Node.js 22 oder neuer, pnpm 10 und curl. Für den Dauerbetrieb kommt Linux mit systemd-User-Diensten dazu.

~~~bash
git clone https://github.com/017pixel/Wrapt.git
cd Wrapt
pnpm install
pnpm --filter @wrapt/server-data build
bash scripts/install-server-data-unit.sh
~~~

Das Skript legt **config/server-data.local.json** aus der Vorlage an, erzeugt bei Bedarf ein Token in **config/server-data.env**, richtet die User-Unit **wrapt-server-data.service** ein und wartet, bis **/healthz** antwortet. Vorhandene Konfiguration und ein bereits gesetztes Token bleiben erhalten; das Skript gibt den Tokenwert nie aus.

Ein eigenes Token setzt du vor dem Lauf in **config/server-data.env**. Sein Variablenname muss zu **auth.tokenEnv** passen, der Wert braucht mindestens 24 Zeichen und darf keine Leerzeichen oder Steuerzeichen enthalten; ohne gültiges Token verweigert der Dienst den Start. Der Wert wird ausschließlich aus der Umgebung gelesen. Die lokale Konfiguration und die Secret-Datei sind von Git ausgeschlossen.

Health-Check ohne Token:

~~~bash
curl -fsS http://127.0.0.1:4010/healthz
~~~

Die Antwort enthält **status: "ok"**, die Version, die Laufzeit und einen Zeitstempel, aber keine Hostdaten.

Im Dauerbetrieb steuerst du den Dienst über die User-Unit **wrapt-server-data.service**:

~~~bash
systemctl --user status wrapt-server-data.service
systemctl --user restart wrapt-server-data.service
journalctl --user -u wrapt-server-data.service -n 100 --no-pager
~~~

Für Dauerbetrieb ohne offene SSH-Sitzung kann Linger nötig sein. Prüfe zuerst
`loginctl show-user "$(id -un)" -p Linger` und aktiviere es nur nach Zustimmung mit
`loginctl enable-linger "$(id -un)"`.

## Konfiguration

Nur **serverId** und **displayName** sind Pflicht. Alle übrigen Felder haben Standardwerte, sodass auch eine kurze Konfiguration gültig ist. **serverId** muss mit einem Kleinbuchstaben oder einer Ziffer beginnen und darf danach Kleinbuchstaben, Ziffern und Bindestriche enthalten.

| Feld | Bedeutung | Standard |
| --- | --- | --- |
| **serverId** | stabile Kennung des Servers, Muster `^[a-z0-9][a-z0-9-]{0,63}$` | Pflicht |
| **displayName** | sichtbarer Name, 1 bis 80 Zeichen | Pflicht |
| **bind.host** | Adresse, an die der Dienst bindet | **127.0.0.1** |
| **bind.port** | Port zwischen 1 und 65535 | **4010** |
| **auth.tokenEnv** | Name der Umgebungsvariable mit dem Token | **WRAPT_SERVER_DATA_TOKEN** |
| **cors.allowedOrigins** | exakt erlaubte Web-Origins, keine Wildcards | leer |
| **refresh.metricsSeconds** | Messintervall für CPU und RAM; Speicher wird fest alle 30 Sekunden gelesen | **2** |
| **refresh.servicesSeconds** | Prüfintervall für Dienste | **10** |
| **refresh.staleAfterSeconds** | ab wann Werte als veraltet gelten | **30** |
| **storage.mounts** | auszulesende Einhängepunkte, höchstens 20 | **["/"]** |
| **services** | höchstens 20 Dienste mit eindeutiger ID | leer |
| **rateLimit.max** | erlaubte Anfragen pro Fenster und Quell-IP | **240** |
| **rateLimit.windowSeconds** | Länge des Fensters zwischen 10 und 3600 Sekunden | **60** |

Beispiel mit neutralen Werten:

~~~json
{
  "serverId": "demo-server-a",
  "displayName": "Demo-Server A",
  "bind": { "host": "127.0.0.1", "port": 4010 },
  "auth": { "tokenEnv": "WRAPT_SERVER_DATA_TOKEN" },
  "cors": { "allowedOrigins": [] },
  "refresh": {
    "metricsSeconds": 2,
    "servicesSeconds": 10,
    "staleAfterSeconds": 30
  },
  "storage": { "mounts": ["/"] },
  "services": [
    { "id": "wrapt", "name": "Wrapt", "type": "systemd", "unit": "wrapt.service", "scope": "user" },
    { "id": "t3-code", "name": "T3 Code", "type": "http", "url": "http://127.0.0.1:3773/" }
  ],
  "rateLimit": { "max": 240, "windowSeconds": 60 }
}
~~~

Dienste werden über **type** unterschieden:

| Typ | Felder | Prüfung |
| --- | --- | --- |
| **systemd** | **unit**, optional **scope** mit **user** oder **system** | **systemctl is-active** mit 3 Sekunden Zeitlimit |
| **http** | **url** mit **http:** oder **https:** | **GET** ohne Weiterleitungsfolge, 2xx und 3xx gelten als aktiv, Timeout 5 Sekunden |

Dienst-IDs sind eindeutig und folgen dem Muster `^[a-z0-9]+(?:-[a-z0-9]+)*$`. Eine systemd-Unit endet auf **.service** und verwendet nur die Zeichen `A-Z a-z 0-9 @ . _ : -`.

## Sicherheit

- Der Dienst bindet standardmäßig an Loopback. Bindet er an eine andere Adresse, warnt der Start deutlich.
- **/api/v1/status** verlangt ein Bearer-Token. Das Schema wird unabhängig von der Großschreibung geprüft, das Token darf nicht in der URL oder in einem Cookie stehen.
- Der Vergleich läuft über einen SHA-256-Hash mit **timingSafeEqual**. Fehlermeldungen und Logs enthalten weder Token noch Authorization-Header.
- CORS erlaubt nur exakt eingetragene Origins. Es gibt keine Wildcards und keine Credentials. Ein unbekannter Origin erhält **403**.
- Ein Rate Limit begrenzt Anfragen pro Quell-IP; **/healthz** ist ausgenommen. Hinter Tailscale Serve oder einem Reverse Proxy sehen alle Clients wie Loopback aus und teilen deshalb einen Zähler. Bei vielen Clients **rateLimit.max** erhöhen oder das Limit am vorgeschalteten Proxy setzen.
- Ein Bearer-Token im Browser ist für jeden lesbar, der die Seite oder ihren Speicher inspizieren kann. Für Web-Clients einen serverseitigen Proxy oder eine vertrauenswürdige, zugriffsgeschützte Oberfläche verwenden; das Token nicht in `localStorage`, URLs oder Build-Artefakte schreiben.
- Alle Antworten tragen **Cache-Control: no-store**, **X-Content-Type-Options: nosniff**, **Referrer-Policy: no-referrer** und **Content-Security-Policy: default-src 'none'**.
- Für Zugriff von anderen Geräten nutze einen privaten, verschlüsselten Weg wie Tailscale oder einen Reverse Proxy mit TLS. Veröffentliche den Port nicht ungeschützt im Internet.

Für andere Geräte im Tailnet:

~~~bash
tailscale serve --bg --https=8445 http://127.0.0.1:4010
tailscale serve status
~~~

`8445` ist ein Beispiel; jeder freie HTTPS-Port ist möglich. Der Befehl kann `sudo` verlangen. Kein Funnel, keine öffentliche Portweiterleitung und kein Binden an `0.0.0.0` als Ersatz. Ein Tailnet-Gerät ohne Token erhält trotz Tailscale-Identität **401**.

Das Token gehört in **config/server-data.env** und nicht in die öffentliche Konfiguration, in Screenshots oder in Fehlerberichte. Alle Clients nutzen dasselbe Token; unterschiedliche Rechte lassen sich nur über einen vorgeschalteten Zugang trennen.

## API-Vertrag

Basisadresse ist **http://127.0.0.1:4010**. Erlaubt sind nur **GET**, **HEAD** und **OPTIONS**; alle anderen Methoden enden mit **405** und dem Header **Allow: GET, HEAD, OPTIONS**.

| Endpunkt | Authentifizierung | Inhalt |
| --- | --- | --- |
| **/healthz** | keine | Status, Version, Laufzeit und Zeitstempel |
| **/api/v1/status** | Bearer-Token | vollständiger Host- und Dienststatus |

### Status abrufen

~~~bash
TOKEN_ENV="$(node -p 'require("./config/server-data.local.json").auth?.tokenEnv ?? "WRAPT_SERVER_DATA_TOKEN"')"
set -a; . config/server-data.env; set +a
curl -fsS http://127.0.0.1:4010/api/v1/status \
  -H "Authorization: Bearer $(printenv "$TOKEN_ENV")"
unset "$TOKEN_ENV" TOKEN_ENV
~~~

Das Token steht in **config/server-data.env** mit Modus **600**. Für einen Client lokal auslesen
und direkt in dessen Secret-Speicher übernehmen; die Ausgabe nicht in Chat oder Logs kopieren:

~~~bash
TOKEN_ENV="$(node -p 'require("./config/server-data.local.json").auth?.tokenEnv ?? "WRAPT_SERVER_DATA_TOKEN"')"
grep "^${TOKEN_ENV}=" config/server-data.env
~~~

Beispielantwort mit neutralen Werten:

~~~json
{
  "schemaVersion": 1,
  "status": "online",
  "server": {
    "id": "demo-server-a",
    "name": "Demo-Server A",
    "hostname": "server-a",
    "platform": "linux",
    "distro": "Debian GNU/Linux",
    "release": "12",
    "kernel": "6.1.0",
    "architecture": "x64",
    "uptimeSeconds": 86400
  },
  "cpu": {
    "brand": "AMD Ryzen 7",
    "physicalCores": 8,
    "logicalCores": 16,
    "usagePercent": 12.5,
    "loadAverage": [0.4, 0.5, 0.6],
    "temperatureCelsius": 48,
    "sampledAt": "2026-12-09T12:00:00.000Z"
  },
  "memory": {
    "totalBytes": 34359738368,
    "usedBytes": 12884901888,
    "availableBytes": 21474836480,
    "swapTotalBytes": 8589934592,
    "swapUsedBytes": 0,
    "sampledAt": "2026-12-09T12:00:00.000Z"
  },
  "storage": [
    {
      "mount": "/",
      "filesystem": "/dev/sda2",
      "type": "ext4",
      "totalBytes": 1000000000000,
      "usedBytes": 400000000000,
      "availableBytes": 600000000000,
      "usedPercent": 40
    }
  ],
  "services": [
    {
      "id": "wrapt",
      "name": "Wrapt",
      "type": "systemd",
      "state": "active",
      "message": null,
      "checkedAt": "2026-12-09T12:00:00.000Z"
    }
  ],
  "generatedAt": "2026-12-09T12:00:00.000Z",
  "refreshSeconds": 2,
  "staleAfterSeconds": 30,
  "warnings": []
}
~~~

**status** ist **online** oder **degraded**. Kann der Dienst CPU, Arbeitsspeicher oder Speicher nicht vollständig lesen, steht dort **degraded** und **warnings** nennt den Grund. Einzelne Zahlen dürfen dann **null** sein. Dienstzustände ändern den Hoststatus nicht. Für Speicher folgen **usedBytes** und **availableBytes** dem `df`-Wert; reservierte Blöcke zählen nicht als verfügbar, daher kann `used + available` kleiner als `total` sein. **usedPercent** bezieht sich auf `used + available`.

Jeder Dienst hat einen Zustand:

| Zustand | Bedeutung |
| --- | --- |
| **active** | läuft |
| **inactive** | ist beendet |
| **error** | ist fehlgeschlagen oder antwortet mit einem Fehlerstatus |
| **unknown** | Zustand ließ sich nicht ermitteln, etwa wegen Zeitüberschreitung |

**generatedAt** ist der Zeitpunkt der Antwort. **sampledAt** und **checkedAt** nennen die Messzeit der jeweiligen Quelle. **loadAverage** enthält immer drei Zahlen. **warnings** ist eine kurze Liste deutscher Hinweise, höchstens 20 Einträge.

### Health-Check

~~~json
{
  "status": "ok",
  "version": "5.2.0",
  "uptimeSeconds": 123.4,
  "timestamp": "2026-12-09T12:00:00.000Z"
}
~~~

Der Health-Check verrät keine Hostdaten und braucht kein Token.

### Fehlerformat

~~~json
{
  "error": {
    "code": "UNAUTHORIZED",
    "message": "Für diesen Endpunkt ist ein gültiges Bearer-Token erforderlich.",
    "requestId": "req-1"
  }
}
~~~

| Code | Status | Bedeutung |
| --- | --- | --- |
| **UNAUTHORIZED** | 401 | Token fehlt oder ist ungültig; **WWW-Authenticate: Bearer realm="wrapt-server-data"** |
| **CORS_ORIGIN_FORBIDDEN** | 403 | Origin steht nicht in **cors.allowedOrigins** |
| **NOT_FOUND** | 404 | Pfad existiert nicht |
| **METHOD_NOT_ALLOWED** | 405 | andere Methode als GET, HEAD oder OPTIONS |
| **INTERNAL** | 500 | unerwarteter Fehler, ohne interne Details |

**429** ist eine Ausnahme vom Fehlerobjekt: `{"statusCode":429,"error":"Too Many Requests","message":"Zu viele Anfragen. Bitte später erneut versuchen."}`.

### CORS

Ohne Origin-Header antwortet der Dienst normal und ohne CORS-Header. Steht der Origin exakt in **cors.allowedOrigins**, kommt **Access-Control-Allow-Origin** mit genau diesem Wert und **Vary: Origin** zurück. Ein Preflight mit erlaubtem Origin erhält **204** sowie die erlaubten Methoden **GET, HEAD, OPTIONS**, die erlaubten Header **Authorization, Content-Type** und eine Cache-Dauer von 600 Sekunden.

## Mehrere Server

Jede Instanz bekommt eine eigene **serverId** und einen eigenen **displayName**. Clients speichern Basisadresse und Token je Server getrennt. Der Dienst fasst mehrere Server nicht zusammen und kennt keine zentrale Instanz; eine Übersicht entsteht im jeweiligen Client. Verwende dieselbe **serverId** nicht auf zwei Hosts, sonst lassen sich Messwerte nicht eindeutig zuordnen. Ein vollständiges Client-Beispiel mit zwei Quellen steht in der [Repository-Doku](https://github.com/017pixel/Wrapt/blob/master/docs/server-data-api.md).

## Aktualisierung und Offline

CPU und Arbeitsspeicher folgen **refresh.metricsSeconds**, Dienste **refresh.servicesSeconds**. Die Speicherbelegung wird fest alle 30 Sekunden gelesen. Antworten kommen aus einem kurzen Speicher-Cache und werden bei Bedarf neu berechnet. Der Dienst schreibt nichts auf die Festplatte; nach einem Neustart entstehen die Werte neu.

Clients vergleichen **generatedAt** und **sampledAt** mit der aktuellen Zeit. Sind Werte älter als **staleAfterSeconds**, gelten sie als veraltet. Ist der Dienst nicht erreichbar, gibt es keine Antwort; **/healthz** prüft nur, ob der Prozess läuft, und liefert keine Messwerte. Ein fehlgeschlagener oder in die Deadline gelaufener Messlauf bleibt nicht dauerhaft im Cache, der nächste Versuch startet normal.

Ein Software-Update folgt dem üblichen Ablauf: Quellcode aktualisieren, **pnpm --filter @wrapt/server-data build** ausführen und den Dienst neu starten. Die Konfiguration bleibt dabei erhalten.

## Betrieb

- Prüfe den Dienst mit **/healthz** und lies bei Bedarf die User-Unit-Logs.
- Frage nicht häufiger ab als **refresh.metricsSeconds**; schnellere Abfragen liefern keine neueren Werte und belasten nur den Rate-Limit-Zähler.
- Halte **bind.host** auf Loopback, solange kein vorgeschalteter Zugang den Dienst schützt.
- Überwache **status** und **warnings**; **degraded** bedeutet, dass eine Quelle fehlt, nicht dass der Prozess ausgefallen ist.
- Logs enthalten keine Secrets, können aber Betriebsdetails wie Hostnamen oder Dienstnamen zeigen. Teile sie nur bereinigt.

## Fehlersuche

| Beobachtung | Ursache | Vorgehen |
| --- | --- | --- |
| **401 UNAUTHORIZED** | Token fehlt oder ist falsch | Wert in **config/server-data.env** und **auth.tokenEnv** prüfen, Dienst neu starten |
| **Dienst startet nicht** | Token fehlt, ist kürzer als 24 Zeichen oder enthält Leerzeichen oder Steuerzeichen | Token in **config/server-data.env** prüfen; der Dienst bricht ohne gültiges Token ab |
| **403 CORS_ORIGIN_FORBIDDEN** | Origin nicht exakt eingetragen | Origin ohne Pfad und ohne abschließenden Schrägstrich in **cors.allowedOrigins** aufnehmen |
| **405 METHOD_NOT_ALLOWED** | Methode ist nicht lesend | **GET** oder **HEAD** verwenden |
| **429** | Rate Limit erreicht | Abfrageintervall erhöhen oder **rateLimit** anpassen |
| **500 INTERNAL** | unerwarteter Fehler | Log der User-Unit ansehen, keine Secrets weitergeben |
| **status: degraded** | CPU, RAM oder Speicher nicht vollständig lesbar | **warnings** lesen, Rechte und Messquellen prüfen |
| **Dienst ist inactive oder unknown** | Unit existiert nicht, ist gestoppt oder die Prüfung läuft in ein Timeout | `systemctl --user status <unit>` sowie Unit-Name, Scope und URL prüfen |
| **Verbindung abgelehnt** | falscher Port oder Dienst aus | **/healthz**, Unit-Status und **bind.port** prüfen |

## Für Agenten

Diese Seite ist auch maschinenlesbar: Sie liegt unter **https://017pixel.github.io/Wrapt/doku/markdown/betrieb/serverdaten.md**, der kompakte Index unter **https://017pixel.github.io/Wrapt/doku/llms.txt**. Der Vertrag ist auf **schemaVersion: 1** festgelegt. Agenten lesen die Werte aus der Antwort und erfinden keine Felder; Beispielwerte in dieser Seite sind neutral und keine Messdaten eines echten Servers. Ein Token gehört nie in Prompts, Protokolle oder öffentliche Ausgaben.

## Mehr erfahren

- [Konfiguration](../betrieb/konfigurieren.md)
- [Zugriff und Sicherheit](../betrieb/zugriff-sicherheit.md)
- [Installation und erster Start](../betrieb/installation-erster-start.md)
- [Fehlerdiagnose](../betrieb/fehlerdiagnose.md)
