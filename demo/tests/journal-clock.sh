#!/usr/bin/env bash
# Run with bash. Only this process's journal UTC labels are injected.
set -euo pipefail
source "$(dirname "$0")/../lib/journal.sh"
state=$(mktemp -d); trap 'rm -rf "$state"' EXIT
# Simulate a host without a usable proc clock; do not mock the fallback clock.
awk() { return 1; }
journal_utc() { printf '%s\n' "$utc"; }
utc=2026-01-02T00:00:00.000Z
journal_init
journal_phase_start sample digest
sleep 0.1
utc=2026-01-01T00:00:00.000Z
journal_phase_complete digest
journal_finish completed digest
jq -e '{startedUtc,endedUtc,durationMs,startedMonotonicMs,endedMonotonicMs} | select(.endedUtc < .startedUtc and .durationMs == .endedMonotonicMs - .startedMonotonicMs and .durationMs >= 90 and .durationMs < 10000)' "$CM_RECEIPTS/sample.json"
jq -es 'all(.[]; .runElapsedMs >= 0) and (.[-1].monotonicMs >= .[0].monotonicMs)' "$CM_EVENTS"
# Losing the selected source must not switch epochs, even if proc is back.
unset -f awk
python3() { return 1; }
if journal_mono_ms; then exit 1; fi
awk() { return 1; }
if journal_init; then exit 1; fi
