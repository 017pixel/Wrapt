# Lokale Previews

Previews sind kein Teil der Workbench mehr. Es gibt keine Preview-Seite, keine Slots, keine
Preview-Datenbank und keine eingebetteten Preview-Panels.

Der Agent startet den Devserver selbst und veröffentlicht ihn über Tailscale. Der vollständige
Ablauf steht im Skill [`wrapt-previews`](../.agents/skills/wrapt-previews/SKILL.md).

Kurz:

- Main, Branch-Worktree und Pull Request werden gleich behandelt.
- Jede Preview bekommt einen freien Dev-Port und einen eigenen HTTPS-Port.
- Die URL ist `https://<tailscale-host>:<port>/` — kein Pfad, kein Token.
- Laufende Devserver des Nutzers werden nie beendet.
- Worktrees sind Ansichtskopien, keine Arbeitskopien.
