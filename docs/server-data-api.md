# Serverdaten-API

Dieser Teil beschreibt den HTTP-Vertrag des Serverdaten-Dienstes, CORS, Aktualisierungs- und
Offlinezustände sowie ein Beispiel mit zwei Servern. Einrichtung, Konfiguration und Betrieb
stehen in [server-data.md](server-data.md).

## API-Vertrag

Basis: `http://127.0.0.1:4010`. Erlaubt sind `GET`, `HEAD` und `OPTIONS`; jede andere Methode
ergibt `405` mit `Allow: GET, HEAD, OPTIONS`, auch wenn der Pfad unbekannt ist. Die
Methodenprüfung greift vor der Pfadauflösung. Antworten sind JSON mit
`Content-Type: application/json; charset=utf-8` und tragen `Cache-Control: no-store`,
`X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer` und
`Content-Security-Policy: default-src 'none'`. Unbekannte Pfade ergeben `404`.

### `GET /healthz`

Ohne Authentisierung, ohne Hostdaten, ausgenommen vom Rate Limit:

```json
{"status":"ok","version":"5.2.0","uptimeSeconds":123.4,"timestamp":"2026-12-09T12:00:00.000Z"}
```

`Cache-Control: no-store`.

### `GET /api/v1/status`

Bearer-Pflicht. Ohne gültigen Token `401`, mit gültigem Token `200`:

```json
{
  "schemaVersion": 1,
  "status": "online",
  "server": { "id": "demo-server-a", "name": "Demo-Server A", "hostname": "server-a", "platform": "linux",
    "distro": "Debian GNU/Linux", "release": "12", "kernel": "6.1.0", "architecture": "x64", "uptimeSeconds": 86400 },
  "cpu": { "brand": "AMD Ryzen 7", "physicalCores": 8, "logicalCores": 16, "usagePercent": 12.5,
    "loadAverage": [0.4, 0.5, 0.6], "temperatureCelsius": 48, "sampledAt": "2026-12-09T12:00:00.000Z" },
  "memory": { "totalBytes": 34359738368, "usedBytes": 12884901888, "availableBytes": 21474836480,
    "swapTotalBytes": 8589934592, "swapUsedBytes": 0, "sampledAt": "2026-12-09T12:00:00.000Z" },
  "storage": [{ "mount": "/", "filesystem": "/dev/sda2", "type": "ext4", "totalBytes": 1000000000000,
    "usedBytes": 400000000000, "availableBytes": 600000000000, "usedPercent": 40 }],
  "services": [{ "id": "wrapt", "name": "Wrapt", "type": "systemd", "state": "active", "message": null,
    "checkedAt": "2026-12-09T12:00:00.000Z" }],
  "generatedAt": "2026-12-09T12:00:00.000Z", "refreshSeconds": 2, "staleAfterSeconds": 30, "warnings": []
}
```

| Feld | Bedeutung |
| --- | --- |
| `status` | `online` oder `degraded`; `degraded` nur bei unvollständigen CPU-, RAM- oder Speicherwerten |
| `server` | Identität und Betriebssystemdaten |
| `cpu` | Marke, Kerne, Auslastung, Lastavg, optionale Temperatur |
| `memory` | RAM und Swap in Bytes |
| `storage` | Ein Eintrag pro gefundenem konfigurierten Mount; fehlende Mounts fehlen und erzeugen eine Warnung mit `degraded` |
| `services` | Zustand der Dienste |
| `generatedAt` | Antwortzeit, nicht Messzeit |
| `warnings` | Kurze deutsche Hinweise, maximal 20 |

CPU- und RAM-Werte dürfen `null` sein; dann folgt eine Warnung und `status: "degraded"`.
`storage` darf leer sein, ebenfalls mit Warnung. `usedBytes` und `availableBytes` folgen `df`;
reservierte Dateisystemblöcke zählen nicht als verfügbar. `usedBytes + availableBytes` kann
deshalb kleiner als `totalBytes` sein. `usedPercent` ist `used/(used+available)`, nicht
`used/total`. `loadAverage` hat immer drei Zahlen, notfalls `[0, 0, 0]`. `services[].state` ist
`active`, `inactive`, `error` oder `unknown`; `message` ist
`null` oder ein kurzer deutscher Text ohne Secrets. Dienstzustände ändern den Hoststatus nicht.

### CORS und Fehler

- Kein `Origin`: normale Antwort ohne CORS-Header.
- Origin exakt erlaubt: `Access-Control-Allow-Origin: <origin>` und `Vary: Origin`.
- Origin nicht erlaubt: `403` mit `CORS_ORIGIN_FORBIDDEN`.
- `OPTIONS` mit erlaubtem Origin: `204`, `Access-Control-Allow-Methods: GET, HEAD, OPTIONS`,
  `Access-Control-Allow-Headers: Authorization, Content-Type`, `Access-Control-Max-Age: 600`.

```json
{"error":{"code":"UNAUTHORIZED","message":"Für diesen Endpunkt ist ein gültiges Bearer-Token erforderlich.","requestId":"req-1"}}
```

| HTTP | Code | Bedeutung |
| --- | --- | --- |
| `401` | `UNAUTHORIZED` | Token fehlt, falsch oder falsch formatiert; `WWW-Authenticate` wird gesetzt |
| `403` | `CORS_ORIGIN_FORBIDDEN` | Origin nicht in `cors.allowedOrigins` |
| `404` | `NOT_FOUND` | Pfad unbekannt |
| `405` | `METHOD_NOT_ALLOWED` | Methode nicht erlaubt; `Allow` wird gesetzt |
| `429` | `429` | Zu viele Anfragen im Fenster; die Antwort enthält keine Secrets |
| `500` | `INTERNAL` | Unerwarteter Fehler ohne Secrets |

Das Rate Limit nutzt `rateLimit.max` und `windowSeconds`; `/healthz` ist ausgenommen. Bei
Überschreitung antwortet der Dienst mit `429` und dieser kurzen Meldung ohne Secrets:

```json
{"statusCode":429,"error":"Too Many Requests","message":"Zu viele Anfragen. Bitte später erneut versuchen."}
```

## Aktualisierungs- und Offlinezustände

CPU und RAM folgen `refresh.metricsSeconds`, Dienste `refresh.servicesSeconds`. Das CPU-Modell
wird fünf Minuten, Temperatur und Speicher 30 Sekunden zwischengespeichert. Ein fehlgeschlagener
oder in die Deadline gelaufener Lauf vergiftet den Cache nicht dauerhaft.

`generatedAt` ist die Antwortzeit; `sampledAt` und `checkedAt` sind die Messzeiten. Liegt eine
Messung älter als `staleAfterSeconds`, zeigt der Client sie als veraltet. `200` mit `degraded`
ist kein Ausfall: fehlende Werte als unbekannt darstellen. `401`/`403` bedeuten Token- oder
CORS-Fehler, `429` Rate Limit, Timeout oder `5xx` offline. Nach Fehlern mit Backoff erneut
versuchen und nicht schneller als `refreshSeconds` pollen. `Cache-Control: no-store` verbietet
Zwischenspeichern.

## Beispiel: zwei Server und ein Client

| Server | `serverId` | `displayName` | Tailscale-Beispiel | Token |
| --- | --- | --- | --- | --- |
| A | `demo-server-a` | Demo-Server A | `https://demo-server-a.example.ts.net:8445` | eigene Env-Datei auf A |
| B | `demo-server-b` | Demo-Server B | `https://demo-server-b.example.ts.net:8445` | eigene Env-Datei auf B |

Beide laufen lokal auf `127.0.0.1:4010`; Tailscale Serve veröffentlicht jeden unter seinem
eigenen HTTPS-Port. Der Client hält die Tokens in getrennten Umgebungsvariablen.

```js
const sources = [
  { id: "demo-server-a", url: "https://demo-server-a.example.ts.net:8445/api/v1/status", token: process.env.DEMO_TOKEN_A },
  { id: "demo-server-b", url: "https://demo-server-b.example.ts.net:8445/api/v1/status", token: process.env.DEMO_TOKEN_B },
];

const results = await Promise.allSettled(sources.map(async (source) => {
  const response = await fetch(source.url, {
    headers: { Authorization: `Bearer ${source.token}` },
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return { id: source.id, snapshot: await response.json() };
}));

for (const result of results) {
  if (result.status === "fulfilled") {
    const { id, snapshot } = result.value;
    console.log(id, snapshot.status, snapshot.cpu.usagePercent);
  } else {
    console.error("Quelle nicht erreichbar:", result.reason.message);
  }
}
```

Die Skizze protokolliert keine Tokens; für einen Browser-Client kommt die passende Origin in
`cors.allowedOrigins`.

Zurück zu [Einrichtung und Betrieb](server-data.md).
