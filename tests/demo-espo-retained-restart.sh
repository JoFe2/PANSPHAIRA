#!/usr/bin/env bash
# Native regression: run from a completed, explicitly owned synthetic E2E installation.
# Never purge volumes or replace an installation. The outer harness owns cleanup.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd); cd "$root"
config=.chimpmaera-demo/config.env
project=${CM_DEMO_RUN_OWNER:?explicit E2E project required}
[[ $project =~ ^pansphaira-e2e-[1-9][0-9]{0,19}-[1-9][0-9]{0,5}$ ]]
grep -Fxq "CM_DEMO_RUN_OWNER=$project" "$config"
grep -Fxq "COMPOSE_PROJECT_NAME=$project" "$config"
compose=(docker compose --project-name "$project" --env-file "$config" -f demo/compose.yaml)
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
# Compare actual authenticated provider fixtures before and after container recreation.
verify() { ./demo/readback.sh | jq -ceS 'select(.status=="READY_VERIFIED" and .providerBootstrap.seedVerified==true) | .providerBootstrap.authenticatedFixtureCounts'; }
verify > "$tmp/before"
before=$("${compose[@]}" ps -q espocrm); test -n "$before"
./demo/uninstall.sh
timeout 180 "${compose[@]}" up --no-build --pull never -d --wait
after=$("${compose[@]}" ps -q espocrm); test -n "$after"; test "$after" != "$before"
"${compose[@]}" exec -T espocrm php bin/command app-info >/dev/null
verify > "$tmp/after"; cmp "$tmp/before" "$tmp/after"
# Exercise the installer’s retained-volume preflight after a second normal stop.
./demo/uninstall.sh
timeout 180 ./demo/install.sh </dev/null > "$tmp/regular-install.log"
verify > "$tmp/regular"; cmp "$tmp/before" "$tmp/regular"
