#!/usr/bin/env bash
# Nur den Datenanbieter installieren. Keine Workbench und keine Netzfreigabe.
set -euo pipefail
cd "$(dirname "$0")/.."
pnpm --filter @wrapt/server-data install --frozen-lockfile
pnpm --filter @wrapt/server-data build
bash scripts/install-server-data-unit.sh
echo 'T3 Custom Frontend einmal auf dem Frontend-Host einrichten:'
echo 'https://github.com/017pixel/t3-custom-frontend#einrichten'
