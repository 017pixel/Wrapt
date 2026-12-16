# Wrapt

<img align="right" width="128" src="docs-webseite/assets/benjamin.png" alt="Benjamin Becker">

**Companion-App zu T3 Code.**

Version 5.2.0 · MIT · Node.js 22+ · pnpm 10 · [Changelog](CHANGELOG.md)

Hi, ich bin Benjamin. Wrapt ist mein privater Arbeitsplatz im Browser. Ich habe ihn gebaut,
weil ich Projekte, Terminals und Coding-Agenten an einem Ort haben wollte, ohne meinen Rechner
laufen zu lassen. Heute läuft Wrapt auf meinem eigenen Server; was du hier siehst, ist der
Stand, der bei mir täglich im Einsatz ist.

> Ich hoffe, dir gefällt dieses Projekt. Es ist Open Source, und ich habe viel Zeit und Mühe
> hineingesteckt. Wenn du Verbesserungen hast, öffne gern eine Pull Request oder schreib mir
> auf GitHub. Feedback, Fehlermeldungen und neue Ideen sind immer willkommen. Jetzt wünsche
> ich dir viel Spaß bei der Nutzung.
>
> — Benjamin

## T3 Code mit eigener Oberfläche

Du nutzt bereits T3 Code? Mit dem [T3 Custom Frontend](https://github.com/017pixel/t3-custom-frontend) siehst du CPU, RAM und Dienste direkt neben deinen Chats. T3 Code übernimmt das Backend. Die Oberfläche startest du einmal, die Wrapt-Daten-API auf jedem überwachten Server. Wrapt-Web und das Workbench-Backend kannst du weglassen.

Auf jedem Datenhost im Wrapt-Checkout unter Linux mit systemd, Node.js 22+, pnpm 10 und curl nach Freigabe ausführen.

```bash
./scripts/install-api-only.sh
```

Das Skript baut das Datenpaket und richtet die User-Unit wrapt-server-data.service ein. Es prüft die Bereitschaft und gibt keine Tokens aus. Bestehende Workbench-Dienste laufen weiter. Lokal ist der Status unter http://127.0.0.1:4010/api/v1/status erreichbar. Für entfernte Hosts den Dienst nur per privatem HTTPS erreichbar machen. Übertrage das Token aus config/server-data.env geschützt in die servers.env des Frontend-Hosts. Folge dort der verlinkten Frontend-Anleitung und prüfe jeden Host unter **Server**.

## Mit KI-Agent einrichten

Wrapt ist für den Dauerbetrieb auf einem eigenen Linux-Server gedacht. Du brauchst Node.js 22
oder neuer, pnpm 10, tmux, git und curl. Alles Weitere prüft der Agent und fragt nach, bevor er
etwas ändert.

Öffne auf dem Zielserver Codex, Claude Code oder OpenCode und füge diesen Text ein:

```text
Richte Wrapt auf diesem Server ein: https://github.com/017pixel/Wrapt
Frage zuerst nach Workbench oder nur Daten-API mit T3 Custom Frontend.
Klon es nach ~/Wrapt, lies SETUP.md vollständig und arbeite die Einrichtung mit mir durch.
Frage nach allem, was du wissen musst, bevor du Dienste, sudo oder Neustarts auslöst.
```

Der Agent klont das Repository, liest [SETUP.md](SETUP.md) vollständig und arbeitet die
Einrichtung mit dir durch. Vor `sudo`, Paketinstallationen und Dienst-Neustarts fragt er
ausdrücklich. Bei der Workbench prüft `scripts/verify-install.sh` die Installation und zeigt offene
Punkte als WARN oder FAIL. Die manuelle Einrichtung steht in [docs/installation.md](docs/installation.md).

Im Dauerbetrieb läuft Wrapt als User-Dienst. Updates holst du mit `git pull --ff-only`, baust mit
`bash scripts/install-deps.sh` und startest nach einer Sicherung des `dataDir` neu. Den Status
zeigt `systemctl --user status wrapt.service`.

## Was Wrapt ist

Wrapt bündelt die Werkzeuge, die ich täglich brauche, in einer browserbasierten Oberfläche.
Der Server läuft zu Hause; zugreifen kann ich vom Laptop, Tablet oder unterwegs über Tailscale.
Wrapt ist kein Cloud-Dienst und braucht kein Abo. Es ist Software für den eigenen Server, die
ich offen teile.

- **Ein Arbeitsplatz:** Terminals, Editor, Dateien und Notizen in einer Oberfläche.
  Ich muss nicht mehr zwischen Fenstern und SSH-Sitzungen wechseln.
- **Coding-Agenten:** T3 Code startet Codex, Claude Code und OpenCode als Provider.
  Laufende Arbeit bleibt erhalten, auch wenn der Browser geschlossen wird.
- **Dauerbetrieb:** Persistente tmux-Terminals, Hintergrunddienste, Limitüberwachung und
  Systemdiagnose laufen auf dem Server, nicht auf meinem Rechner.
- **Privat und erweiterbar:** Zugriff über Tailscale, lokale Plugins und versionierte
  Extensions. Öffentliche Freigaben gehören bewusst nicht dazu.

Lokale Dev-Previews startet der Agent über den Skill
[`wrapt-previews`](.agents/skills/wrapt-previews/SKILL.md); eine eigene Preview-Seite gibt es nicht mehr.

![Wrapt-Dashboard mit anonymisiertem Beispielserver](docs-webseite/assets/readme-dashboard.png)

## T3 Code

Wrapt ist eine Companion-App zu [T3 Code](https://github.com/pingdotgg/t3code) und von T3 Code
inspiriert. T3 Code übernimmt Chat, Projekte und Agentenarbeit; Wrapt legt Terminal, Editor und
Betrieb drumherum. T3 Code bleibt dabei die Quelle für Chat und Sitzungen.

Den Kanal wechselst du in den Einstellungen zwischen Stable und Nightly. Der Wechsel wird beim
nächsten Neustart wirksam. T3 Codes Daten liegen in `~/.t3/userdata/state.sqlite`; vor einem
Wechsel von Nightly zurück auf Stable sicherst du die Datei.

Danke an Theo und das [T3-Team](https://github.com/pingdotgg/t3code) für dieses großartige Stück Software.

## Serverdaten für andere Clients

Wrapt kann zusätzlich einen kleinen, ausschließlich lesenden HTTP-Dienst starten. Er liefert
Hostdaten, CPU, RAM, Speicher und den Zustand ausgewählter Dienste als JSON. Der Dienst hängt
nicht vom Wrapt-Frontend oder Hauptbackend ab und läuft wahlweise daneben oder allein.

- **Vollständige Umgebung:** Wrapt mit Oberfläche, Backend und Serverdaten-Dienst auf einem Server.
- **Nur Datenendpunkt:** ausschließlich der Serverdaten-Dienst, etwa für ein eigenes Dashboard,
  ein Statusdisplay oder einen zweiten Server, der beide Instanzen einsammelt.

Der Zugriff ist per Bearer-Token geschützt und bleibt standardmäßig auf Loopback beschränkt.
Für andere Geräte im Tailnet kommt Tailscale Serve ohne Funnel dazu. Einrichtung, API und Betrieb
stehen in [docs/server-data.md](docs/server-data.md). Ein T3-Custom-Frontend ist nur ein möglicher
Client; seine Implementierung gehört nicht zu diesem Repository.

## Ein Blick hinein

![Persistente Terminals mit neutralen Beispieldaten](docs-webseite/assets/07-terminal.png)

Alle Aufnahmen stammen aus einer isolierten Dokumentationsinstanz mit neutralen Beispieldaten.

## Entwicklung

```bash
pnpm install
pnpm dev    # Server und Vite mit Hot Reload: http://127.0.0.1:5173/wrapt/
pnpm build
pnpm start  # Produktionsbuild im Vordergrund: http://127.0.0.1:3010/wrapt/
```

Vor dem Abschluss laufen `pnpm typecheck`, `pnpm lint` und `pnpm test`. Die Architektur steht in
[docs/architecture.md](docs/architecture.md), die Projektregeln in [AGENTS.md](AGENTS.md). Der
vollständige Dokumentationsindex liegt in [docs/README.md](docs/README.md).

Für eigene Plugins und Extensions gibt es den
[Plugin-Marktplatz](docs/extensions/plugin-marketplace.md) und die Anleitung
[Extensions erstellen](docs/extensions/authoring.md). Sicherheitsgrenzen und Betrieb stehen in
[docs/hardening.md](docs/hardening.md), Diagnose in [docs/troubleshooting.md](docs/troubleshooting.md).
Lokale Previews erklärt [docs/previews.md](docs/previews.md).

<details>
<summary>Manuell installieren</summary>

Voraussetzungen: Linux mit systemd, Node.js 22 oder neuer, pnpm 10, tmux, git und curl.
Für Tailscale Serve ist zusätzlich `jq` nützlich.

```bash
git clone https://github.com/017pixel/Wrapt.git
cd Wrapt
cp config/wrapt.example.json config/wrapt.local.json
cp .env.example .env
# config/wrapt.local.json jetzt anpassen
bash scripts/install-deps.sh
```

Passe `config/wrapt.local.json` an die Zielumgebung an: `system` und `paths` müssen stimmen,
für Tailnet-Zugriff trägst du `tailscale.allowedUsers` ein, für rein lokalen Zugriff setzt du
`security.localLoopbackTrust` auf `true`. Die `.env` enthält nur Secrets und neutrale
Runtime-Werte. Der Build übernimmt Branding und Pfade aus der Config; nach späteren Änderungen
baust du mit `pnpm build` erneut.

Für dauerhaften Betrieb folgt `bash deploy/systemd/install.sh`; Tailscale richtest du danach
mit `bash deploy/proxy/configure-tailscale-serve.sh` ein. Beide Wege und alle Prüfungen stehen
in [docs/installation.md](docs/installation.md).

Die Oberfläche erreichst du danach unter `http://127.0.0.1:3010/wrapt/`. Ein Health-Check:

```bash
curl -f http://127.0.0.1:3010/api/v1/health
```

</details>

## Lizenz

[MIT](LICENSE) © 2026 017pixel
