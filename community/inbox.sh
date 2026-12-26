#!/usr/bin/env bash
# Launch the local task inbox in a dedicated Web home, keeping the normal DSH profile intact.
set -euo pipefail
root="$(cd -- "$(dirname -- "$0")/.." && pwd)"
cli="$root/apps/cli/lib/bin.js"
if [[ ! -f "$cli" || ! -f "$root/apps/web/dist/index.html" ]]; then
  echo 'Run pnpm run build in the Meshfin checkout before launching the inbox.' >&2
  exit 1
fi
export DSH_HOME="${MESHFIN_INBOX_HOME:-$HOME/.local/share/meshfin/inbox}"
if [[ "${1:-}" == --demo ]]; then
  shift
  export DSH_HOME="${MESHFIN_DEMO_HOME:-$HOME/.local/share/meshfin/inbox-demo}"
  node "$root/community/bundles/meshfin-inbox/demo.mjs"
fi
manifest="$DSH_HOME/profiles/web/package.json"
if [[ ! -f "$manifest" ]] || ! node --input-type=module -e '
  import { readFileSync } from "node:fs"
  const profile = JSON.parse(readFileSync(process.argv[1], "utf8"))
  process.exitCode = Object.hasOwn(profile.dependencies ?? {}, "@muwinds/dsh-meshfin-inbox") ? 0 : 1
' "$manifest"; then
  node "$cli" plugin --profile web add "$root/community/bundles/meshfin-inbox"
fi
exec node "$cli" web --host 127.0.0.1 "$@"
