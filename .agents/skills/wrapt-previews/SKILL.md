---
name: wrapt-previews
description: Startet lokale Devserver als kurze Tailscale-Previews im Browser — auch aus Git-Worktrees und GitHub-PRs. Verwende den Skill, wenn eine App, ein Branch, ein Worktree oder ein Pull Request im Browser geprüft werden soll, ein Devserver gestartet oder eine Preview-URL gebraucht wird. Deckt Portwahl, Tailscale Serve, Browser-Prüfung, Logs und Aufräumen ab.
---

# Wrapt Previews

Dieser Skill ersetzt die frühere Preview-Oberfläche. Es gibt keinen Slot-Dienst,
keine Preview-Datenbank und keine eingebetteten Frames mehr. Der Agent startet
den Devserver selbst, veröffentlicht ihn über Tailscale und prüft ihn im
Browser.

## Ergebnis

Am Ende gibt es genau eine kurze URL:

```text
https://<tailscale-host>:<public-port>/
```

Kein Pfad, kein Token, keine Query. Der Host bleibt gleich, nur der Port ist
pro Preview anders.

## Grenzen

- Nur Tailnet. Niemals `tailscale funnel` verwenden.
- Keine fremden Prozesse beenden. Nur die eigene tmux-Sitzung aus dem Register.
- Kein `tailscale serve reset`. Nur die eigene Portzuordnung mit `off` entfernen.
- Worktrees sind Ansichtskopien. Keine Feature-Arbeit darin, keine Commits.
- Keine Secrets ausgeben. `.env` wird kopiert, nie angezeigt oder committet.
- Kein `sudo`, solange der Befehl ohne root funktioniert. Fragt Tailscale nach
  root, den Nutzer vorher fragen.

## Voraussetzungen prüfen

```bash
command -v git node tmux curl tailscale
tailscale status --json >/dev/null
```

Optional für PRs: `command -v gh`.

Tailscale Serve muss im Tailnet HTTPS liefern können. Das erste `tailscale serve`
holt das Zertifikat automatisch. Der Hostname kommt aus:

```bash
tailscale status --json | node -e '
let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{
  const j=JSON.parse(d);
  process.stdout.write(String(j.Self.DNSName||"").replace(/\.$/,""));
})'
```

Das ist `TS_HOST`. Alle URLs nutzen diesen Host.

## 1. Ziel bestimmen

Es gibt drei Wege. Immer zuerst klären, welcher gemeint ist.

| Ziel | Arbeitskopie | Branch |
| --- | --- | --- |
| Main | bestehendes Projektverzeichnis | aktueller Stand |
| Worktree | neue Worktree-Kopie | vorhandener Branch |
| PR | neue Worktree-Kopie | `refs/pull/<n>/head` |

Frage nur nach, wenn das Ziel nicht aus dem Auftrag hervorgeht. „Preview vom
Projekt" heißt Main. „PR 42" heißt PR. „Branch foo" heißt Worktree.

## 2. Arbeitskopie vorbereiten

```bash
REPO="$(git rev-parse --show-toplevel)"
NAME="$(basename "$REPO")"
ROOT="${WRAPT_PREVIEWS_DIR:-$HOME/.wrapt/previews}/$NAME"
mkdir -p "$ROOT"
```

### Main

Keine neue Kopie. `WORKDIR="$REPO"`, `SLUG="main"`.

### Worktree für einen Branch

Worktrees immer außerhalb des Repos und immer detached, damit kein Branch
doppelt ausgecheckt wird:

```bash
git -C "$REPO" fetch --prune origin
git -C "$REPO" worktree add --detach "$ROOT/$SLUG" "origin/$BRANCH"
```

Gibt es den Branch nur lokal, `"$BRANCH"` statt `"origin/$BRANCH"` verwenden.
Für einen neuen Branch aus dem Default-Branch:

```bash
git -C "$REPO" worktree add -b "preview/$SLUG" "$ROOT/$SLUG" "origin/HEAD"
```

### Worktree für einen PR

GitHub stellt `refs/pull/<n>/head` auch bei Fork-PRs im Zielrepo bereit. Das
funktioniert ohne `gh`:

```bash
git -C "$REPO" fetch origin "pull/$PR/head:refs/remotes/wrapt/pr-$PR"
git -C "$REPO" worktree add --detach "$ROOT/pr-$PR" "refs/remotes/wrapt/pr-$PR"
```

Mit `gh` vorher die Metadaten lesen, damit die Übergabe den PR-Titel nennt:

```bash
gh pr view "$PR" --json number,title,headRefName,isCrossRepository
```

Schlägt der Fetch fehl, ist der PR geschlossen, das Repo privat ohne Zugriff
oder die Nummer falsch. Nicht raten, Fehler melden.

### Abhängigkeiten

Im Worktree installieren, nicht im Main:

```bash
cd "$WORKDIR"
if [ -f pnpm-lock.yaml ]; then pnpm install --frozen-lockfile
elif [ -f yarn.lock ]; then yarn install --frozen-lockfile
elif [ -f package-lock.json ]; then npm ci
elif [ -f bun.lock ] || [ -f bun.lockb ]; then bun install --frozen-lockfile
fi
```

Scheitert `--frozen-lockfile`, nicht sofort ohne Flag wiederholen. Erst die
Ursache lesen. Ein veralteter Lockfile ist ein Befund, kein Grund für einen
stillschweigenden Vollinstall.

`.env` nur kopieren, wenn sie fehlt, und niemals ausgeben:

```bash
for file in .env .env.local; do
  [ -f "$WORKDIR/$file" ] || [ -f "$REPO/$file" ] && cp -n "$REPO/$file" "$WORKDIR/$file" 2>/dev/null || true
done
```

## 3. Ports wählen

Zwei Ports pro Preview: Dev-Port (loopback) und Public-Port (Tailscale).

### Dev-Port

Frei, nicht belegt, nicht von der Workbench genutzt:

```bash
ss -ltnH | awk '{print $4}' | sed 's/.*://' | sort -n | uniq
```

Nicht verwenden: `3010` (Workbench), `3773` (T3 Code), `3774` (OpenCode Web)
und alles, was bereits lauscht. Bereich `3000–7999`, aufsteigend suchen.

### Public-Port

Bereich `8450–8499`. Prüfen, ob Tailscale den Port schon belegt:

```bash
tailscale serve status 2>/dev/null | grep -q ":$PORT " && echo belegt
```

Zusätzlich `ss -ltnH` prüfen. Nie einen Port wiederverwenden, der im Register
einer anderen Preview steht.

### Register

Eine Markdown-Datei pro Preview, außerhalb des Repos:

```text
~/.wrapt/previews/<repo>/<slug>.md
```

Inhalt:

```markdown
# main

- branch: main
- worktree: /home/user/projects/app
- devPort: 5173
- publicPort: 8450
- url: https://host.tailnet.ts.net:8450/
- tmux: wrapt-preview-main
- started: 2026-12-03T13:00:00Z
```

Vor dem Start lesen. Existiert die Datei und läuft die tmux-Sitzung, ist die
Preview schon da — dann nur prüfen und die URL nennen, nicht doppelt starten.

## 4. Devserver starten

Immer in tmux, damit der Server einen Agenten-Neustart überlebt:

```bash
SESSION="wrapt-preview-$NAME-$SLUG"
tmux new-session -d -s "$SESSION" -c "$WORKDIR" \
  "PORT=$DEV_PORT bash -lc '<startbefehl>'"
```

Den Startbefehl aus `package.json` ableiten, nicht raten:

```bash
node -e 'const p=require("./package.json");console.log(p.scripts?.dev||p.scripts?.start||"")'
```

Häufige Fälle:

| Framework | Startbefehl |
| --- | --- |
| Vite / SvelteKit | `pnpm dev -- --port $DEV_PORT --strictPort --host 127.0.0.1` |
| Next.js | `pnpm dev -- -p $DEV_PORT` |
| Astro | `pnpm dev -- --port $DEV_PORT` |
| Nuxt | `pnpm dev -- --port $DEV_PORT` |
| Eigener Server | `PORT=$DEV_PORT pnpm dev` |

Bei npm/yarn die entsprechenden Befehle nehmen. Wenn das Projekt einen
Monorepo-Filter braucht, den Filter aus dem Root-Script übernehmen.

### Bereitschaft prüfen

```bash
for i in $(seq 1 60); do
  code="$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$DEV_PORT/" || true)"
  [ "$code" != "000" ] && break
  sleep 1
done
```

`000` heißt: kein HTTP. Dann Log lesen:

```bash
tmux capture-pane -p -t "$SESSION" -S -200
```

**Wichtig:** Manche Devserver ignorieren `PORT` und binden einen festen Port.
Dann den tatsächlichen Port aus dem Log nehmen (`Local: http://localhost:5173`)
oder über den Prozessbaum suchen. Nicht den Devserver killen, nur weil der Port
anders ist. Der gefundene Port wird veröffentlicht.

## 5. Kurze Tailscale-URL veröffentlichen

```bash
tailscale serve --bg --https="$PUBLIC_PORT" "http://127.0.0.1:$DEV_PORT"
```

Prüfen:

```bash
curl -fsS --max-time 15 "https://$TS_HOST:$PUBLIC_PORT/" >/dev/null
```

Zertifikat braucht beim ersten Mal kurz. Dreimal mit zwei Sekunden Pause
wiederholen, dann Fehler melden.

Die URL ist immer:

```text
https://$TS_HOST:$PUBLIC_PORT/
```

### Warum kein Pfad

Pfad-Previews wie `/p/foo/` wirken kürzer, brechen aber absolute Asset-Pfade,
SPA-Routing und WebSockets. Ein eigener HTTPS-Port pro Preview ist die
robusteste kurze URL. Deshalb: immer Root `/`, nie Query-Token.

### Wenn Tailscale fehlt

Kein `tailscale` oder kein Tailnet: lokal bleiben und das klar sagen.

```text
http://127.0.0.1:$DEV_PORT/
```

Nicht öffentlich freigeben und keinen Funnel als Ersatz vorschlagen.

## 6. Im Browser prüfen

Im T3-Browser:

1. `preview_open` mit der Tailscale-URL.
2. `preview_snapshot` — Titel und sichtbarer Inhalt.
3. Konsole und Netzwerk auf Fehler prüfen.
4. Bei HMR: `[vite] connected` in der Konsole erwarten, nicht nur „Seite lädt".

In anderen Harnesses die URL im Browser öffnen und dasselbe prüfen. Ein
`curl`-Erfolg allein ist keine Browser-Prüfung.

## 7. Mehrere Dienste

Full-Stack-Projekte: API zuerst starten, dann das Frontend. Nur den
Frontend-Port veröffentlichen, wenn das Frontend die API über seinen Dev-Proxy
erreicht. Braucht der Browser die API direkt, bekommt sie einen eigenen
Public-Port und eine eigene URL. Beide Ports ins Register.

Keine Service-Graphen, keine Slot-Zuweisung, keine Storage-Profile. Was der
Browser braucht, wird gestartet; was nicht gebraucht wird, bleibt aus.

## 8. Aktualisieren

Für einen neuen PR-Stand oder Branch:

```bash
git -C "$REPO" fetch origin "pull/$PR/head:refs/remotes/wrapt/pr-$PR"
git -C "$WORKDIR" reset --hard "refs/remotes/wrapt/pr-$PR"
```

Nur wenn der Worktree keine eigenen Änderungen hat. Vorher `git -C "$WORKDIR"
status --short` prüfen. Gibt es Änderungen, nicht überschreiben, sondern melden.
Hat sich der Lockfile geändert, neu installieren und den Devserver neu starten.

## 9. Aufräumen

Nur die eigene Preview:

```bash
tmux kill-session -t "$SESSION" 2>/dev/null || true
tailscale serve --https="$PUBLIC_PORT" off
rm -f "$STATE_FILE"
git -C "$REPO" worktree remove "$WORKDIR"   # nur Worktree, nie Main
```

Vor `worktree remove` prüfen, dass keine Änderungen darin liegen. Sonst stehen
lassen und melden. Nie `tailscale serve reset`, nie `tmux kill-server`, nie
`pkill` auf Devserver.

## Fehlerfälle

| Symptom | Ursache | Vorgehen |
| --- | --- | --- |
| `tailscale serve`: Port belegt | anderer Serve-Eintrag | nächsten Public-Port nehmen |
| Zertifikatsfehler | HTTPS im Tailnet noch nicht bereit | warten, erneut prüfen, `tailscale cert` prüfen |
| Seite leer, Assets 404 | App erwartet anderen Host/Pfad | Root-URL prüfen, Konsole lesen, kein Pfad-Prefix erzwingen |
| Devserver startet nicht | fehlende Env oder Dependency | Log lesen, `.env` prüfen, Installation wiederholen |
| Port im Log anders | Devserver ignoriert `PORT` | echten Port veröffentlichen |
| HMR verbindet nicht | WebSocket über Proxy | `--host 127.0.0.1`, HMR-Client-Port prüfen |
| Worktree belegt Branch | Branch schon ausgecheckt | `--detach` verwenden |
| PR-Fetch schlägt fehl | Nummer, Rechte oder geschlossen | Fehler melden, nicht raten |
| Installation scheitert | Lockfile oder Registry | Ursache lesen, nicht blind ohne Frozen wiederholen |

## Abschlussmeldung

Kurz und vollständig:

- URL
- Branch oder PR
- Worktree-Pfad
- Dev-Port und Public-Port
- tmux-Sitzung
- wie stoppen

Keine langen Logs, keine Secrets, keine internen Ports als eigentliche URL.
