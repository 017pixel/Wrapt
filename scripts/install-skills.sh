#!/usr/bin/env bash
# Verlinkt die Projekt-Skills aus .agents/skills in die globalen Skill-Ordner
# der Coding-Harnesses. Die Ziele werden aus der Umgebung erkannt; es gibt
# keine Annahme über einen bestimmten persönlichen Skill-Ordner.
#
#   bash scripts/install-skills.sh            # installieren
#   bash scripts/install-skills.sh --check    # nur zeigen, nichts ändern
#   bash scripts/install-skills.sh --uninstall
#
# Idempotent: korrekte Links bleiben unangetastet, echte Ordner werden nie
# überschrieben, fremde Links werden nur gemeldet.
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
source_root="$repo_root/.agents/skills"

mode="install"
case "${1:-}" in
  --check|--dry-run) mode="check" ;;
  --uninstall|--remove) mode="uninstall" ;;
  -h|--help)
    sed -n '2,12p' "$0"
    exit 0
    ;;
  "") ;;
  *)
    echo "Unbekannte Option: $1" >&2
    echo "Erlaubt: --check, --uninstall, --help" >&2
    exit 2
    ;;
esac

log() { printf '\033[1;34m[skills]\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m[warn]\033[0m %s\n' "$*"; }

if [ ! -d "$source_root" ]; then
  echo "Kein Skill-Ordner gefunden: $source_root" >&2
  exit 1
fi

# Der Repo-Pfad kann Symlinks enthalten. Für den Vergleich lösen wir ihn auf.
resolve_path() {
  local path="$1"
  if [ -d "$path" ]; then
    (cd "$path" && pwd -P)
    return
  fi
  local dir base
  dir="$(dirname "$path")"
  base="$(basename "$path")"
  if [ -d "$dir" ]; then
    printf '%s/%s\n' "$(cd "$dir" && pwd -P)" "$base"
  else
    printf '%s\n' "$path"
  fi
}

link_target_path() {
  local link="$1" raw
  raw="$(readlink "$link")"
  case "$raw" in
    /*) resolve_path "$raw" ;;
    *) resolve_path "$(dirname "$link")/$raw" ;;
  esac
}

frontmatter_name() {
  awk '/^---$/{count++; next} count==1 && /^name:/{sub(/^name:[[:space:]]*/, ""); gsub(/^"|"$/, ""); print; exit}' "$1"
}

# Hermes führt Skills in mehreren Kategorien. Ein Projekt-Skill mit gleichem
# Frontmatter-Namen würde einen vorhandenen Hermes-Skill mehrdeutig machen.
# Dann lieber überspringen und den vorhandenen Skill unangetastet lassen.
hermes_conflict() {
  local skill_name="$1" target_root="$2" hermes_root file candidate
  hermes_root="$(dirname "$target_root")"
  # Das Glob folgt auch Symlinks, damit die aus dem zentralen Skill-Repo
  # verlinkten Hermes-Skills erkannt werden.
  for file in "$hermes_root"/*/*/SKILL.md; do
    [ -f "$file" ] || continue
    case "$file" in
      "$target_root"/*) continue ;;
    esac
    candidate="$(frontmatter_name "$file")"
    if [ "$candidate" = "$skill_name" ]; then
      printf '%s\n' "${file#"$hermes_root"/}" | sed 's#/SKILL\.md$##'
      return 0
    fi
  done
  return 1
}

source_resolved="$(resolve_path "$source_root")"

# Ziele dynamisch bestimmen. Ein Ziel zählt, wenn sein Ordner schon existiert
# oder das zugehörige CLI installiert ist. So bekommt jeder Nutzer nur die
# Harnesses, die er tatsächlich verwendet.
declare -a target_names=()
declare -a target_dirs=()

add_target() {
  local name="$1" dir="$2" binary="$3"
  if [ -d "$dir" ] || command -v "$binary" >/dev/null 2>&1; then
    target_names+=("$name")
    target_dirs+=("$dir")
  fi
}

config_home="${XDG_CONFIG_HOME:-$HOME/.config}"
add_target "OpenCode" "${OPENCODE_CONFIG_DIR:-$config_home/opencode}/skills" "opencode"
add_target "Claude Code" "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/skills" "claude"
add_target "Codex" "${CODEX_HOME:-$HOME/.codex}/skills" "codex"
add_target "Hermes" "${HERMES_HOME:-$HOME/.hermes}/skills/personal" "hermes"

if [ "${#target_dirs[@]}" -eq 0 ]; then
  warn "Kein Harness erkannt. Installation übersprungen."
  warn "Setze OPENCODE_CONFIG_DIR, CLAUDE_CONFIG_DIR, CODEX_HOME oder HERMES_HOME und starte erneut."
  exit 0
fi

# Skill-Namen aus den Ordnern mit SKILL.md. Der Frontmatter-Name muss passen,
# sonst ignoriert OpenCode den Skill.
declare -a skill_names=()
declare -a skill_dirs=()
for skill in "$source_root"/*/; do
  [ -f "$skill/SKILL.md" ] || continue
  name="$(basename "$skill")"
  skill_name="$(frontmatter_name "$skill/SKILL.md")"
  if [ "$skill_name" != "$name" ]; then
    warn "Übersprungen: $name (Frontmatter-Name '${skill_name:-fehlt}' passt nicht zum Ordner)"
    continue
  fi
  skill_names+=("$name")
  skill_dirs+=("$skill")
done

if [ "${#skill_dirs[@]}" -eq 0 ]; then
  warn "Keine gültigen Skills in $source_root gefunden."
  exit 0
fi

linked=0
skipped=0
removed=0

for index in "${!target_dirs[@]}"; do
  target_root="${target_dirs[$index]}"
  target_name="${target_names[$index]}"

  if [ "$mode" = "uninstall" ]; then
    [ -d "$target_root" ] || continue
    for skill_dir in "${skill_dirs[@]}"; do
      name="$(basename "$skill_dir")"
      target="$target_root/$name"
      if [ ! -L "$target" ]; then
        continue
      fi
      resolved="$(link_target_path "$target")"
      case "$resolved" in
        "$source_resolved"/*)
          rm -f "$target"
          log "entfernt: $target_name/$name"
          removed=$((removed + 1))
          ;;
        *)
          warn "Fremder Link bleibt: $target -> $(readlink "$target")"
          skipped=$((skipped + 1))
          ;;
      esac
    done
    continue
  fi

  if [ "$mode" = "check" ]; then
    log "Ziel $target_name: $target_root"
  else
    mkdir -p "$target_root"
  fi

  for skill_dir in "${skill_dirs[@]}"; do
    name="$(basename "$skill_dir")"
    target="$target_root/$name"
    source_path="$(resolve_path "$skill_dir")"

    if [ "$target_name" = "Hermes" ] && conflict="$(hermes_conflict "$name" "$target_root")"; then
      if [ "$mode" = "check" ]; then
        warn "würde überspringen: $target_name/$name (Namenskollision mit $conflict)"
        skipped=$((skipped + 1))
      elif [ -L "$target" ] && [ "$(link_target_path "$target")" = "$source_path" ]; then
        rm -f "$target"
        log "entfernt: $target_name/$name (Namenskollision mit $conflict)"
        removed=$((removed + 1))
      else
        warn "Übersprungen: $target_name/$name (Namenskollision mit $conflict)"
        skipped=$((skipped + 1))
      fi
      continue
    fi

    if [ -L "$target" ]; then
      if [ "$(link_target_path "$target")" = "$source_path" ]; then
        [ "$mode" = "check" ] && log "ok: $target_name/$name"
        continue
      fi
      warn "Link zeigt woandershin, bleibt unverändert: $target -> $(readlink "$target")"
      skipped=$((skipped + 1))
      continue
    fi
    if [ -e "$target" ]; then
      warn "Echter Eintrag existiert, wird nicht überschrieben: $target"
      skipped=$((skipped + 1))
      continue
    fi

    if [ "$mode" = "check" ]; then
      log "würde verlinken: $target_name/$name"
    else
      ln -s "$source_path" "$target"
      log "verlinkt: $target_name/$name -> $target"
    fi
    linked=$((linked + 1))
  done
done

case "$mode" in
  install) log "Fertig: $linked neu verlinkt, $removed entfernt, $skipped übersprungen." ;;
  check) log "Prüfung beendet: $linked fehlen, $skipped übersprungen." ;;
  uninstall) log "Entfernt: $removed Links, $skipped fremde Links übersprungen." ;;
esac

if [ "$mode" = "install" ] && [ "$linked" -gt 0 ]; then
  log "Neue Skills sind in laufenden Harness-Sitzungen erst nach einem Neustart sichtbar."
fi
