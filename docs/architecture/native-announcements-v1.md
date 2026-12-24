# PAN601 — Native Hinweise privat und dedupliziert ankündigen

Backend-only announcement service: `src/pan601/native-announcements.mjs`

Consumes the closed pan544 contract: the only accepted kind is
`ERV_LOCAL_EVIDENCE_APPROVAL_REQUIRED` (`WORKSPACE_NOTIFICATION_KIND_V1` in
`packages/contracts/src/workspace-notifications-v1.ts`, PRIVATE). The registry
must contain exactly that kind; invented, extra or re-classified kinds and
subscriptions for other kinds are denied at construction. Feed form
(`pansphaira.workspace-notifications/event/v1`: `target` and
`taskIdentityDigest` are mandatory and validated) is supplied by the trusted
backend owner. It is deliberately not wired into the model tool catalog
(`MODEL_TOOL_CATALOG` is empty) and has no HTTP route: `deliver` is a trusted
backend operation only.

State transitions are separate: `PENDING -> ANNOUNCED -> PLAYED`, with
`markRead` and `complete` only via explicit calls. Announcing or playing never
sets personal read, heard (except explicit `confirmPlayed`) or business
completion. Delivery/playback loss becomes `*_UNKNOWN` and is never reported
as heard; `deliver()` is then locked and recovery requires explicit
`retryDelivery()` with a new audio lease. Quiet hours may wrap midnight;
subscriptions, expiry, quota and rights are re-evaluated server-side at
delivery. Audio leases bind event identity, event revision, recipient, source
epoch, a single audio target and the supplied lease id; duplicate
intake/replay and reconnect do not re-announce.
A PRIVATE kind on a SHARED audio target (`audioTargetPrivacy`) is spoken only
as a neutral notice. Stale intake is denied at `intake()` itself (shared
`assertNotStale` with `replay()`): a lower revision or a different source
epoch for a known eventId throws `PAN601_STALE_REPLAY_DENIED` and creates no
record; the delivery gate likewise denies a previously intaked lower revision
once a higher revision for the same event/recipient/epoch is known. `restore()` strictly validates snapshot schema, record
fields and state-transition invariants (e.g. `heard` only together with a
confirmed `playedAtMs` in `PLAYED`/`COMPLETED`, `announcedAtMs` iff attempts
>= 1, per-state loss markers); a denied restore leaves current state intact.
Quota history is structured `{recipientSubjectId, key, atMs}` (never a
string prefix, so `|` in an id cannot leak across recipients), is not
destructively pruned by the gate (the window is a filter only), and
`restore()` cross-checks it exactly: one entry per record `attempts`, bound
to that record's key/recipient, with an entry at `announcedAtMs` — emptied,
duplicated, phantom or mis-bound history is denied. Registry, subscriptions,
quota and quietHours are deep-copied and frozen at construction; later
caller mutation of any of them cannot change the gate. `restore()` also
denies `announcedAtMs`/`playedAtMs` before `createdAtMs`.
`tzOffsetMinutes` and a supplied `leaseId` are strictly typed — no silent
coercion to UTC / skipped lease binding.

Remaining external work (not done locally, no evidence fabricated): wiring
the service into the pan527/pan541 session path with a real audio sink,
registration in `verification/verification-dag-v2.json` and `SHA256SUMS`,
CI, independent review and release. Real audio/device proof is not claimed
by the local synthetic tests.

Test: `npm run pan601:test`
