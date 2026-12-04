#!/usr/bin/env bash
# Prüft eine Wrapt-Installation, ohne etwas zu verändern.
# Kein sudo, keine Schreibzugriffe und keine Ausgabe von Secrets.
# Exit 1, sobald mindestens ein FAIL vorliegt.
set -uo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)" || exit 1
cd "$repo_root" || exit 1
export XDG_RUNTIME_DIR="${XDG_RUNTIME_DIR:-/run/user/$(id -u)}"

failures=0
warnings=0

ok() { printf 'OK    %s\n' "$*"; }
warn() { printf 'WARN  %s\n' "$*"; warnings=$((warnings + 1)); }
fail() { printf 'FAIL  %s\n' "$*"; failures=$((failures + 1)); }
section() { printf '\n%s\n' "$*"; }

have_node=false
have_curl=false
have_systemctl=false
command -v node >/dev/null 2>&1 && have_node=true
command -v curl >/dev/null 2>&1 && have_curl=true
command -v systemctl >/dev/null 2>&1 && have_systemctl=true

check_user_unit() {
  local unit="$1"
  local required="$2"
  local state

  if ! systemctl --user cat "$unit" >/dev/null 2>&1; then
    if [[ "$required" == "required" ]]; then
      fail "$unit ist nicht eingerichtet"
    else
      ok "$unit ist nicht eingerichtet (optional)"
    fi
    return
  fi

  state="$(systemctl --user is-active "$unit" 2>/dev/null || true)"
  if [[ "$state" == "active" ]]; then
    ok "$unit ist aktiv"
  elif [[ "$required" == "required" ]]; then
    fail "$unit ist nicht aktiv (Status: ${state:-unbekannt})"
  else
    warn "$unit ist eingerichtet, aber nicht aktiv (Status: ${state:-unbekannt})"
  fi
}

check_system_unit() {
  local unit="$1"
  local state

  if ! systemctl cat "$unit" >/dev/null 2>&1; then
    ok "$unit ist nicht eingerichtet (optional)"
    return
  fi

  state="$(systemctl is-active "$unit" 2>/dev/null || true)"
  if [[ "$state" == "active" ]]; then
    ok "$unit ist aktiv"
  else
    warn "$unit ist eingerichtet, aber nicht aktiv (Status: ${state:-unbekannt})"
  fi
}

section "Werkzeuge"

if [[ "$have_node" == true ]]; then
  node_version="$(node -v 2>/dev/null || true)"
  node_major="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || true)"
  if [[ "$node_major" =~ ^[0-9]+$ ]] && (( node_major >= 22 )); then
    ok "Node.js ${node_version} (>= 22)"
  else
    fail "Node.js ${node_version:-unbekannt} ist zu alt (>= 22 nötig)"
  fi
else
  fail "Node.js fehlt (>= 22 nötig)"
fi

if command -v pnpm >/dev/null 2>&1; then
  pnpm_version="$(pnpm -v 2>/dev/null || true)"
  pnpm_major="${pnpm_version%%.*}"
  if [[ "$pnpm_major" =~ ^[0-9]+$ ]] && (( pnpm_major >= 10 )); then
    ok "pnpm ${pnpm_version} (>= 10)"
  else
    fail "pnpm ${pnpm_version:-unbekannt} ist zu alt (>= 10 nötig)"
  fi
else
  fail "pnpm fehlt (>= 10 nötig)"
fi

if command -v tmux >/dev/null 2>&1; then
  ok "tmux ist vorhanden"
else
  fail "tmux fehlt (für persistente Terminals nötig)"
fi

if command -v git >/dev/null 2>&1; then
  ok "git ist vorhanden"
else
  fail "git fehlt (für Repository und Updates nötig)"
fi

if [[ "$have_curl" == true ]]; then
  ok "curl ist vorhanden"
else
  fail "curl fehlt (für Health- und UI-Prüfung nötig)"
fi

if command -v jq >/dev/null 2>&1; then
  ok "jq ist vorhanden"
else
  warn "jq fehlt (optional, für Tailscale-Serve-Rollback nötig)"
fi

section "Konfiguration"

config_file=""
if [[ -f config/wrapt.local.json ]]; then
  config_file="config/wrapt.local.json"
elif [[ -f config/workbench.local.json ]]; then
  config_file="config/workbench.local.json"
fi

if [[ -z "$config_file" ]]; then
  fail "config/wrapt.local.json fehlt"
elif [[ "$have_node" != true ]]; then
  warn "Konfigurationsprüfung übersprungen, Node.js fehlt"
elif ! node -e 'JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8"))' \
  "$config_file" >/dev/null 2>&1; then
  fail "$config_file ist kein valides JSON"
else
  ok "$config_file ist valides JSON"
  if auth_message="$(
    node -e '
const fs = require("node:fs");
const config = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
const users = Array.isArray(config?.tailscale?.allowedUsers) ? config.tailscale.allowedUsers : [];
const placeholder = (value) =>
  typeof value !== "string"
  || !value.trim()
  || /^(your-user|user@example\.com)$/i.test(value.trim())
  || /@example\.com$/i.test(value.trim());
const realUsers = users.filter((value) => !placeholder(value));
if (config?.security?.localLoopbackTrust === true || realUsers.length > 0) {
  console.log("Anmeldung ist konfiguriert (Loopback oder Tailscale-Identität)");
  process.exit(0);
}
console.error("Keine gültige Anmeldung: localLoopbackTrust ist aus und allowedUsers enthält nur Platzhalter");
process.exit(1);
' "$config_file" 2>&1
  )"; then
    ok "$auth_message"
  else
    fail "$auth_message"
  fi
fi

if [[ -f .env ]]; then
  ok ".env ist vorhanden"
else
  fail ".env fehlt"
fi

section "Build"

if [[ -f apps/server/dist/index.js ]]; then
  ok "Server-Build ist vorhanden"
else
  fail "Server-Build fehlt (pnpm build ausführen)"
fi

if [[ -f apps/web/dist/index.html ]]; then
  ok "Web-Build ist vorhanden"
else
  fail "Web-Build fehlt (pnpm build ausführen)"
fi

section "Laufzeit"

if [[ "$have_curl" == true ]]; then
  health_url="http://127.0.0.1:3010/api/v1/health"
  if health_body="$(curl -fsS --max-time 5 "$health_url" 2>/dev/null)"; then
    health_summary=""
    if [[ "$have_node" == true ]]; then
      health_summary="$(
        printf '%s' "$health_body" | node -e '
let raw = "";
process.stdin.on("data", (chunk) => { raw += chunk; });
process.stdin.on("end", () => {
  const health = JSON.parse(raw);
  if (health.status !== "ok") process.exit(2);
  process.stdout.write(`${health.appName ?? "Wrapt"} ${health.version ?? "?"}`);
});
' 2>/dev/null
      )" || health_summary=""
    fi
    if [[ -n "$health_summary" ]]; then
      ok "Health erreichbar: $health_summary"
    else
      fail "Health-Antwort ist kein gültiges Wrapt-JSON"
    fi
  else
    fail "Health nicht erreichbar: $health_url"
  fi

  if curl -sS --max-time 3 -o /dev/null "http://127.0.0.1:3010/" 2>/dev/null; then
    ok "Port 3010 antwortet"
  else
    fail "Port 3010 antwortet nicht"
  fi

  if ui_body="$(curl -fsS --max-time 5 "http://127.0.0.1:3010/wrapt/" 2>/dev/null)" \
    && grep -q 'id="root"' <<<"$ui_body"; then
    ok "UI unter /wrapt/ liefert die App"
  else
    fail "UI unter /wrapt/ liefert keine Wrapt-Oberfläche"
  fi
else
  fail "Health-, Port- und UI-Prüfung ohne curl nicht möglich"
fi

section "Dienste"

if [[ "$have_systemctl" == true ]]; then
  check_user_unit wrapt.service required
  check_user_unit wrapt-terminal-supervisor.service required
else
  fail "systemctl fehlt — systemd-User-Dienste sind nicht prüfbar"
fi

section "Optionale Dienste"

if [[ "$have_systemctl" == true ]]; then
  check_user_unit t3-code.service optional
  check_user_unit code-server.service optional
  check_user_unit opencode-web.service optional
  check_user_unit hermes-dashboard.service optional
  check_user_unit hermes-gateway.service optional
  check_system_unit codexbar.service
else
  warn "systemd fehlt — optionale Dienste nicht geprüft"
fi

if command -v tailscale >/dev/null 2>&1; then
  ok "Tailscale ist installiert"
else
  ok "Tailscale ist nicht installiert (optional, nur für Remote-Zugriff)"
fi

section "Ergebnis"

if (( failures > 0 )); then
  printf 'FAIL  %d Problem(e), %d Hinweis(e).\n' "$failures" "$warnings"
  exit 1
fi

if (( warnings > 0 )); then
  printf 'OK    Keine FAIL, %d WARN.\n' "$warnings"
else
  printf 'OK    Alle Prüfungen bestanden.\n'
fi
