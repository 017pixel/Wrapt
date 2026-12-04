#!/usr/bin/env bash
# Aktualisiert alle öffentlichen Wrapt-Screenshots aus einer isolierten
# Demo-Instanz. Die laufende Workbench, persönliche Daten und apps/web/dist
# bleiben unberührt.
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$repo_root"

fixture_root="${WRAPT_SCREENSHOT_ROOT:-/tmp/opencode/wrapt-screenshots-all}"
web_dist="${WRAPT_SCREENSHOT_WEB_DIST:-/tmp/opencode/wrapt-screenshots-web}"
base_url="http://127.0.0.1:3410"

cleanup() {
  WRAPT_SCREENSHOT_ROOT="$fixture_root" node scripts/start-screenshot-server.mjs --stop >/dev/null 2>&1 || true
}
trap cleanup EXIT

echo "Baue den aktuellen Stand in den temporären Web-Build ..."
WRAPT_E2E_WEB_OUT_DIR="$web_dist" pnpm build

echo "Starte die isolierte Screenshot-Instanz ..."
WRAPT_SCREENSHOT_ROOT="$fixture_root" WRAPT_SCREENSHOT_WEB_DIST="$web_dist" \
  node scripts/start-screenshot-server.mjs --reset

health="$(curl -fsS "$base_url/api/v1/health")"
version="$(printf '%s' "$health" | node -e '
let raw = "";
process.stdin.on("data", (chunk) => { raw += chunk; });
process.stdin.on("end", () => process.stdout.write(JSON.parse(raw).version ?? "?"));
')"
echo "Fixture läuft mit Version $version."

echo "Landingpage-Motive ..."
node scripts/capture-landing-screenshots.mjs landing

echo "Dokumentations- und README-Motive ..."
WRAPT_SCREENSHOT_OUT_DIR="$repo_root/docs-webseite/assets" \
WRAPT_SCREENSHOT_VIEWPORT="1728x1117" \
  node scripts/capture-landing-screenshots.mjs \
  docs-dashboard docs-terminal docs-usage docs-plugins docs-mobile docs-mobil-notizen

echo "README-Hero und Social Preview ..."
python3 scripts/derive-readme-hero.py
node scripts/capture-social-preview.mjs

echo "Baue Doku und Landingpage ..."
node docs-webseite/build.mjs
(
  cd "Landing Page"
  node build.mjs
)

echo
echo "Fertig. Screenshots, README-Hero und Social Preview sind aktualisiert."
echo "Prüfe die Bilder visuell und baue bei Bedarf erneut. Es wurde nichts committet oder gepusht."
