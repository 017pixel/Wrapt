# Lokale Previews

Wrapt zeigt keine eingebettete Preview-Oberfläche mehr. Ein Coding-Agent startet den Devserver
und veröffentlicht ihn über Tailscale. Das funktioniert für den Main-Stand, für Branch-Worktrees
und für Pull Requests.

## Ablauf

1. Der Agent wählt den Stand: Main, Worktree oder PR.
2. Er startet den Devserver in tmux auf einem freien Loopback-Port.
3. Er veröffentlicht ihn mit `tailscale serve` auf einem eigenen HTTPS-Port.
4. Die URL ist kurz und stabil aufgebaut: `https://<tailscale-host>:<port>/`.
5. Der Agent prüft die Seite im Browser und meldet URL, Branch und Port.

Der vollständige Ablauf steht im Skill
[`wrapt-previews`](https://github.com/017pixel/Wrapt/blob/master/.agents/skills/wrapt-previews/SKILL.md).

## Worktrees und Pull Requests

Ein Worktree oder PR bekommt eine eigene Arbeitskopie außerhalb des Haupt-Repos, eigene
Abhängigkeiten und einen eigenen Port. Der Main-Stand bleibt unberührt. Worktree-Previews sind
zum Ansehen gedacht, nicht zum Bearbeiten.

## Grenzen

- Keine Slot-Isolation und keine getrennten Storage-Profile. `localStorage` und IndexedDB hängen
  am Port; Cookies gelten hostweit.
- Kein vollständiger Geräteemulator. Die Prüfung im Browser ersetzt keine echte Hardware.
- Kein Tailscale Funnel. Previews bleiben im Tailnet.
- Laufende Devserver des Nutzers werden nie beendet.

## Wenn eine Preview nicht erreichbar ist

Prüfe zuerst den Devserver und den veröffentlichten Port. Ein belegter Port wird gewechselt,
nicht freigekämpft. Tailscale-Zertifikate brauchen beim ersten Aufruf kurz Zeit. Der Agent liest
bei Bedarf das Devserver-Log und nennt die konkrete Ursache.

## Weiterlesen

- [Coding-Werkzeuge](./werkzeuge.md)
- [Konfigurationsreferenz](https://github.com/017pixel/Wrapt/blob/master/docs/configuration.md)
- [Lokale Previews im Repository](https://github.com/017pixel/Wrapt/blob/master/docs/previews.md)
