#!/usr/bin/env bash
# Builds the read-only demo site into deploy/demo/site.
# 1. builds the app, 2. runs it in demo mode on a throwaway database,
# 3. takes the landing-page screenshots, 4. records every page, 5. writes ai.json.
# Then deploy with: npx wrangler deploy -c deploy/demo/wrangler.jsonc
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
WEB="$ROOT/apps/web"
PORT="${DEMO_PORT:-4600}"
DATA="$(mktemp -d)"

start() {
  (cd "$WEB" && SIGNALYST_DEMO=1 SIGNALYST_DATA_DIR="$DATA" npx next start -H 127.0.0.1 -p "$PORT" >/dev/null 2>&1) &
  SERVER=$!
  for _ in $(seq 60); do curl -sf "http://127.0.0.1:$PORT/" >/dev/null && return; sleep 1; done
  echo "demo server did not start" >&2; exit 1
}
stop() { pkill -f "next start -H 127.0.0.1 -p $PORT" || true; wait "$SERVER" 2>/dev/null || true; }
trap 'stop; rm -rf "$DATA"' EXIT

(cd "$ROOT" && pnpm build)
start
(cd "$WEB" && node "$HERE/screens.mjs" "http://127.0.0.1:$PORT")
node "$HERE/snapshot.mjs" "http://127.0.0.1:$PORT"
node -e '
const f = require(process.argv[1]);
const pid = Object.keys(f.settings).find((k) => k.startsWith("action_detail:"));
require("fs").writeFileSync(process.argv[2], JSON.stringify({ ask: f.ask, actions: pid ? f.settings[pid] : {} }));
' "$WEB/demo/fixtures.json" "$HERE/ai.json"
echo "Demo site ready in $HERE/site"
