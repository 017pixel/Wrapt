# [4.0.0] - 2026-12-03

### Entfernt
- Die Preview-Oberfläche, der Preview-Hub, die Slot-Verwaltung, die Preview-API, die Preview-Datenbank, die eingebetteten Preview-Panels und die lokale Portverwaltung sind entfernt.
- `preview.config.json`, Preview-Ports und Preview-Feature-Flags werden nicht mehr gelesen.

### Erstellt
- Der Projekt-Skill `wrapt-previews` startet Devserver für Main, Branch-Worktrees und Pull Requests und veröffentlicht sie über kurze Tailscale-URLs.
- `scripts/install-skills.sh` verlinkt die Projekt-Skills dynamisch in die globalen Ordner von OpenCode, Claude Code, Codex und Hermes.

### Verändert
- Das Setup fragt, ob die Projekt-Skills global verlinkt werden sollen.
- Die Dokumentation beschreibt den agentengestützten Preview-Ablauf statt der entfernten Oberfläche.

---
