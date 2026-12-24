# PAN #611 [ROUTER-ARGS] — Optional free-value specialist, no rights expansion

Owner: PAN548 native invocation/context path. Additive gate in front of the
existing owners; it grants nothing itself.

Module: `src/pan548/router-args-specialist-v1.mjs`
Product path: `routerArgumentPreview(headers, value)` on
`createNativeWorkspaceInvocationsV1` (`src/pan548/native-model-free-invocations-v1.mjs`),
which verifies the caller's context selection first and takes the lease /
revision envelope only from that verified context. This owner has no admitted
generative adapter, so it always calls the specialist disabled
(`adapter:null`, non-binding resolver): known complete candidates yield a
preview, everything else is `CLARIFY`/`MAIN`. Malformed known candidates are
skipped as incomplete (never thrown), and FREE_TEXT/REFERENCE bindings accept
only their closed key sets at the current source revision.
Tests: `tests/pan611/router-args-specialist.test.mjs` via
`scripts/run-pan611-router-args-tests.mjs` (`npm run pan611:test`, in pretest),
plus the product-path test in `tests/pan608/native-invocations.test.mjs`.

## Behaviour

1. Known complete candidates (rule-based baseline) are used first; the
   specialist is never invoked. The baseline stays usable with the specialist
   disabled.
2. Only with concretely measured need (failed baseline attempts >= threshold,
   pinned to the current source revision) may an already-admitted generative
   adapter be called — exactly once, single-shot, no planner, no second
   tool loop. The proposal request carries only field schema + revision pins.
3. Proposals are strictly validated: closed key sets, schema type/length/
   pattern/enum, and a forbidden-key ban (roles, capabilities, policy,
   model route, publisher, credentials, send/draft/builder grants, execution
   authority). References must bind through the injected allowed resolver at
   the current source revision; foreign or stale ids are rejected.
4. Lease expiry and effort budget gate every preview path, including the
   known-candidate baseline; the adapter-call limit applies on the specialist
   path only. Context/source revisions and all other constraints are consumed
   from the request context. Missing, invalid or unresolvable values return
   `CLARIFY` routed to `MAIN` — never a guessed value. Results are previews
   only: `executionAuthorityGranted:false`, no send/draft/builder grants, no
   business effect.
5. `qualify(profileId, cases)` measures a chosen profile on synthetic cases
   and reports pass/fail counts. It requires no training, no model family and
   no external provider; #575 execution remains the owner and qualification is
   not an overall CLOSED blocker.

## Handoffs (immutable sub-contracts only)

- #607 context projection: lease/revision/budget envelope shape only.
- #608 invocations: safe-preview / no-effects shape only.
- #575: execution owner; this module never executes or admits.

## Not done locally (external / controller gates)

- Real generative-adapter admission, provider access and browser/UI evidence
  (desktop + 390px) — no provider or network in this sandbox. The product path
  therefore runs the specialist disabled (`adapter:null`); only the baseline
  is reachable there.
- A dedicated verification-DAG node / public-release builder entry for the new
  PAN611 files. The hashes of the two pre-existing pinned inputs modified by
  this change (`src/pan548/native-model-free-invocations-v1.mjs`,
  `tests/pan608/native-invocations.test.mjs`) are refreshed in SHA256SUMS and
  `verification/verification-dag-v2.json` (graph version/node counts
  unchanged); release, merge and issue closure are the controller's.
