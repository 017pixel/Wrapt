#!/usr/bin/env bash
# Installiert (oder aktualisiert) die systemd-**User**-Unit für den
# Serverdaten-Dienst. Root wird nicht gebraucht: Die Unit landet in
# ~/.config/systemd/user/. Idempotent — unveränderte Unit und ein vorhandenes
# Token werden nicht neu geschrieben. Tokenwerte werden nie ausgegeben.
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export XDG_RUNTIME_DIR="${XDG_RUNTIME_DIR:-/run/user/$(id -u)}"

unit_name="wrapt-server-data.service"
target_dir="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
target="$target_dir/$unit_name"
backup_dir="$repo_root/deploy/backups"
config_dir="$repo_root/config"
config_file="$config_dir/server-data.local.json"
config_template="$config_dir/server-data.example.json"
env_file="$config_dir/server-data.env"
entrypoint="$repo_root/apps/server-data/dist/index.js"

log()  { printf '\033[1;34m[server-data]\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m[warn]\033[0m %s\n' "$*"; }
err()  { printf '\033[1;31m[fehler]\033[0m %s\n' "$*" >&2; }

command -v node >/dev/null 2>&1 || { err "node fehlt im PATH."; exit 1; }
if [[ ! -f "$entrypoint" ]]; then
  err "Der Serverdaten-Dienst ist nicht gebaut: ${entrypoint#"$repo_root"/}"
  err "Zuerst bauen: pnpm --filter @wrapt/server-data build"
  exit 1
fi
if ! systemctl --user show-environment >/dev/null 2>&1; then
  err "systemd --user ist nicht erreichbar. Läuft dieser Befehl in einer Benutzersitzung?"
  exit 1
fi

# 1. Lokale Config aus der Vorlage anlegen. Bestehende Werte bleiben unangetastet.
if [[ ! -f "$config_file" ]]; then
  if [[ ! -f "$config_template" ]]; then
    err "Vorlage fehlt: ${config_template#"$repo_root"/}"
    exit 1
  fi
  install -m 0600 "$config_template" "$config_file"
  log "config/server-data.local.json aus der Vorlage angelegt."
fi

# 2. Token sicherstellen. Das Inline-Skript liest den ENV-Namen aus der Config,
#    erzeugt bei Bedarf ein neues Token und gibt ausschließlich Name und Status
#    aus — niemals den Wert selbst.
token_state="$(
  node - "$config_file" "$env_file" <<'NODE'
const { randomBytes } = require("node:crypto");
const { chmodSync, readFileSync, writeFileSync } = require("node:fs");

const [configPath, envPath] = process.argv.slice(2);
let config;
try {
  config = JSON.parse(readFileSync(configPath, "utf8"));
} catch (error) {
  console.error(`Config konnte nicht gelesen werden: ${error.message}`);
  process.exit(1);
}

const tokenEnv = config?.auth?.tokenEnv ?? "WRAPT_SERVER_DATA_TOKEN";
if (!/^[A-Z][A-Z0-9_]*$/.test(tokenEnv)) {
  console.error(`auth.tokenEnv ist ungültig: ${tokenEnv}`);
  process.exit(1);
}

let envText = "";
try {
  envText = readFileSync(envPath, "utf8");
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

const pattern = new RegExp(`^\\s*(?:export\\s+)?${tokenEnv}\\s*=\\s*(.*)$`);
const lines = envText.split("\n");
let found = false;
let valid = false;
for (const line of lines) {
  const match = line.match(pattern);
  if (!match) continue;
  found = true;
  const value = match[1].trim().replace(/^["']|["']$/g, "");
  const hasControlCharacter = [...value].some((character) => {
    const code = character.codePointAt(0) ?? 0;
    return code < 0x20 || code === 0x7f;
  });
  if (value.length >= 24 && !/\s/.test(value) && !hasControlCharacter) valid = true;
}

if (valid) {
  chmodSync(envPath, 0o600);
  console.log(`vorhanden env=${tokenEnv}`);
  process.exit(0);
}

const token = randomBytes(32).toString("base64url");
const line = `${tokenEnv}=${token}`;
if (found) {
  const next = lines.map((entry) => (pattern.test(entry) ? line : entry));
  writeFileSync(envPath, next.join("\n"), { mode: 0o600 });
  chmodSync(envPath, 0o600);
  console.log(`ersetzt env=${tokenEnv}`);
} else {
  const header = "# Zugangstoken für den Wrapt-Serverdaten-Dienst. Nicht committen.\n";
  const body = envText.trim().length > 0
    ? `${envText.replace(/\s*$/, "")}\n${line}\n`
    : `${header}${line}\n`;
  writeFileSync(envPath, body, { mode: 0o600 });
  chmodSync(envPath, 0o600);
  console.log(`erzeugt env=${tokenEnv}`);
}
NODE
)"

case "$token_state" in
  vorhanden*) log "Token ist bereits gesetzt (Variable ${token_state#*env=})." ;;
  erzeugt*)   log "Neues Token erzeugt (Variable ${token_state#*env=})." ;;
  ersetzt*)   warn "Vorhandenes Token war ungültig und wurde ersetzt (Variable ${token_state#*env=})." ;;
  *)          err "Token-Status unerwartet: $token_state"; exit 1 ;;
esac

# 3. Unit frisch rendern und prüfen. So folgt sie Änderungen an Config und Pfaden.
node "$repo_root/deploy/systemd/render-units.mjs" >/dev/null
generated="$repo_root/deploy/systemd/generated/$unit_name"
if [[ ! -f "$generated" ]]; then
  err "Gerenderte Unit fehlt: ${generated#"$repo_root"/}"
  exit 1
fi
if command -v systemd-analyze >/dev/null 2>&1; then
  if ! systemd-analyze verify "$generated"; then
    err "systemd-analyze verify meldet Fehler für $unit_name."
    exit 1
  fi
fi

# 4. Installieren, vorhandene Unit vorher sichern. Unverändert = kein Schreiben.
backup=""
unit_replaced=0
rollback() {
  trap - ERR
  if [[ "$unit_replaced" != "1" ]]; then
    err "Installation abgebrochen; die vorhandene Unit bleibt unverändert."
    return 0
  fi
  # Immer stoppen und deaktivieren: Eine fehlerhafte Config oder ein
  # fehlerhaftes Token würde sonst mit Restart=always alle 5 Sekunden neu
  # starten. Der Operator startet nach der Korrektur bewusst neu.
  systemctl --user disable --now "$unit_name" >/dev/null 2>&1 || true
  if [[ -n "$backup" && -f "$backup" ]]; then
    install -m 0644 "$backup" "$target"
    systemctl --user daemon-reload >/dev/null 2>&1 || true
    err "Vorherige Unit wiederhergestellt: ${backup#"$repo_root"/}. Der Dienst bleibt gestoppt; nach der Fehlerbehebung Installer erneut ausführen."
  else
    rm -f "$target"
    systemctl --user daemon-reload >/dev/null 2>&1 || true
    err "$unit_name wurde deaktiviert und entfernt, damit keine Neustartschleife entsteht."
  fi
}
trap rollback ERR

if [[ -f "$target" ]]; then
  mkdir -p "$backup_dir"
  backup="$backup_dir/$unit_name.$(date -u +%Y%m%dT%H%M%SZ).bak"
  cp --preserve=mode,timestamps "$target" "$backup"
  log "Bestehende Unit gesichert: ${backup#"$repo_root"/}"
fi
if [[ -f "$target" ]] && cmp -s "$generated" "$target"; then
  log "$unit_name ist bereits aktuell."
else
  mkdir -p "$target_dir"
  unit_replaced=1
  install -m 0644 "$generated" "$target"
  log "$unit_name geschrieben nach $target"
fi
unit_replaced=1

systemctl --user daemon-reload

# 5. Aktivieren und immer neu starten. So übernimmt eine laufende Unit auch
#    geänderte Config- oder Token-Werte; ohne diese Änderung würde der
#    unauthentifizierte Health-Check fälschlich „bereit“ melden.
systemctl --user enable --now "$unit_name"
systemctl --user restart "$unit_name"
log "$unit_name aktiviert und neu gestartet."

# 6. Auf /healthz warten. Der Endpunkt ist unauthentifiziert; das Token bleibt
#    in config/server-data.env und taucht in keiner Ausgabe auf.
health_url="$(
  node - "$config_file" <<'NODE'
const { readFileSync } = require("node:fs");
const config = JSON.parse(readFileSync(process.argv[2], "utf8"));
let host = config?.bind?.host ?? "127.0.0.1";
const port = config?.bind?.port ?? 4010;
if (host === "0.0.0.0" || host === "::" || host === "[::]") host = "127.0.0.1";
if (host.includes(":") && !host.startsWith("[")) host = `[${host}]`;
process.stdout.write(`http://${host}:${port}/healthz`);
NODE
)"

ready=false
for _ in {1..30}; do
  if curl --fail --silent --show-error --max-time 2 "$health_url" >/dev/null 2>&1; then
    ready=true
    break
  fi
  sleep 1
done
if [[ "$ready" != true ]] || ! systemctl --user is-active --quiet "$unit_name"; then
  err "$unit_name antwortet nicht unter $health_url."
  err "Diagnose: journalctl --user -u $unit_name -n 100 --no-pager"
  rollback
  exit 1
fi
trap - ERR

log "Serverdaten-Dienst ist bereit: $health_url"
log "Token bleibt in config/server-data.env (Modus 600)."
