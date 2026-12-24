# PAN #703 / REC-04 — Scoped, revocable rule (first slice)

Status: local implementation only. Not a release, not an issue closure.
Predecessor #702 (single approval) is not re-implemented; this slice reuses
the existing policy-owner identity (`owner:local-demo`, as in
`demo/runtime/approval-workbench.mjs`) and canonical digest helpers from
`demo/runtime/enforcement-gate.mjs`.

## Delivered first slice

`src/pan703/scoped-rule-v1.mjs`:

- One known operation only: `CREATE_LOCAL_SYNTHETIC_OFFER_LINE`, one tenant
  (`panskys-zoo-demo`), one object class (`OfferDraftLine`), one pinned
  capability version (`capability:local-offer-line/v1`). No wildcard grants.
- A rule binds agent, tenant, operation, purpose, scope, object class,
  quantity/price/amount limits, expiry, and a digest-bound revision.
- Agent proposals are drafts (`grant: false`). Only the policy owner
  activates or revokes. Browser profiles and agent suggestions are denied.
  Admission is provenance-based, not digest-only: `registerActiveRule`
  accepts only the exact object returned by `activateRule` (tracked in a
  module-private `WeakSet`). A hand-built rule with a self-computed digest
  and `activatedBy: "owner:local-demo"`, and any JSON/spread copy of an
  issued rule, are denied with `SCOPED_RULE_NOT_OWNER_ACTIVATED_DENIED`.
  This is an in-process boundary: callers of `activateRule` assert the
  existing owner identity; no cryptographic owner signature is claimed.
- `ScopedRuleRegistry.authorizeUseAndDispatch` re-checks immediately before
  dispatch and again after any awaited barrier: revocation during the await
  blocks the effect. Every use (allowed, denied, or dispatched) is journaled
  with rule id, revision, digest, action digest, outcome, and time. A
  barrier that throws is journaled as `DENIED` and dispatch does not run.
  Only an
  explicit `PASS` dispatch result is a pass; `UNKNOWN`, `ERROR`, missing or
  any other status is reported and journaled as `UNKNOWN`.
- Stored rules are deep-frozen clones and their digest is re-verified on
  every use, so mutating a returned rule cannot widen stored limits. A
  revoked rule carries a new digest over the revoked core (status,
  `revokedBy`, `revokedAtMs`), not the stale `ACTIVE` digest.
- Exact limits are allowed; limit + 1 is denied. Foreign tenant/agent,
  capability-version mismatch, backdated actions, and replayed replay keys
  are denied.
- Widening in place and once-approval-to-rule conversion are denied; a
  wider rule needs a fresh explicit owner activation. Registry replacement
  without citing the stored digest and advancing exactly one revision is
  denied (`SCOPED_RULE_SUPERSEDES_REQUIRED_DENIED`); a first registration
  for a ruleId must be revision 1 with no `supersedesDigest` — citing any
  digest (including a foreign rule's) for a new ruleId is denied, so a
  revision history cannot be fabricated. A second supersede
  must pass `supersedesRevision` explicitly, and a superseding rule may
  not silently change the bound agent.
- A successful `checkUse` consumes its replay key, so the same key is
  denied on a second check even without a dispatch.
- Bound agents must be plain agent identities: `owner:` and
  `browser-profile:` identities cannot be bound as the acting party.
- Future-dated actions (`atMs > now`) are denied in addition to backdated
  and expired actions.
- `classifyGrant` / `describeGrantForUi` distinguish `ONCE_APPROVED`,
  `BOUNDED_RULE`, and `NO_GRANT` (Einmalzustimmung / Begrenzte Regel /
  Keine Freigabe). `src/pan703/grant-status-ui-v1.mjs`
  (`grantStatusView` / `renderGrantStatusHtml`) is the first UI surface
  consuming them: it renders the three states distinctly and, for a bounded
  rule, its binding (id, revision, digest, limits, expiry). This is
  server-side HTML generation; no browser readback is claimed.

## Not delivered (explicitly out of first slice)

General grant forms, multiple operations/tenants, shared budgets across
tabs/subagents, relative/absolute deadline chains, AND/OR conflicts, and
persistence beyond the in-memory registry. No live browser UI was changed;
no browser readback is claimed.

## Tests

    node --test tests/pan703/scoped-rule.test.mjs
    npm run pan703:test
