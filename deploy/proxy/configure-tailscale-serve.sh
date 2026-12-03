#!/usr/bin/env bash
# Veröffentlicht Wrapt privat im Tailnet über einen eigenen HTTPS-Port.
# Hostname und Port stammen aus config/wrapt.local.json (tailscale.*).
# Previews werden nicht mehr hier verwaltet; der Skill wrapt-previews setzt
# pro Preview einen eigenen HTTPS-Port über `tailscale serve`.
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
backup_directory="$repo_root/deploy/backups"
timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
backup_config="$backup_directory/tailscale-serve.$timestamp.json"

mapfile -t serve_config < <(node -e '
  const { readFileSync } = require("node:fs");
  const { join } = require("node:path");
  const dir = join(process.argv[1], "config");
  for (const name of ["wrapt.local.json", "wrapt.example.json", "workbench.local.json"]) {
    try {
      const c = JSON.parse(readFileSync(join(dir, name), "utf8"));
      console.log(`${c.tailscale.hostname} ${c.tailscale.httpsPort ?? 8443}`);
      process.exit(0);
    } catch (e) { if (e.code !== "ENOENT") throw e; }
  }
  throw new Error("config/wrapt.local.json oder config/wrapt.example.json fehlt.");
' "$repo_root")
read -r tailscale_host https_port <<<"${serve_config[0]}"

wrapt_url="https://${tailscale_host}:${https_port}/api/v1/health"

mkdir -p "$backup_directory"
# Der aktuelle Tailscale-CLI-Zweig trennt Service- und Node-Konfigurationen.
# Die Statuskopie dient der Nachvollziehbarkeit; ein Rollback entfernt nur den
# vom Skript angelegten Endpunkt und lässt Port 443 unangetastet.
sudo tailscale serve status --json > "$backup_config"

rollback() {
  local key="${tailscale_host}:${https_port}"
  local old_proxy
  old_proxy="$(jq -r --arg key "$key" '.Web[$key].Handlers["/"].Proxy // empty' "$backup_config")"
  if [[ -n "$old_proxy" ]]; then
    sudo tailscale serve --bg --https="$https_port" "$old_proxy" || true
  else
    sudo tailscale serve --https="$https_port" off || true
  fi
}
trap rollback ERR

# Port 443 bleibt unverändert. Die Workbench erhält einen eigenen HTTPS-Port.
sudo tailscale serve --bg --https="$https_port" http://127.0.0.1:3010
curl --fail --silent --show-error --max-time 15 "$wrapt_url" >/dev/null
trap - ERR

echo "Wrapt ist privat über Port ${https_port} erreichbar (${tailscale_host})."
echo "Previews richtet der Skill wrapt-previews mit eigenen Ports ein."
