# PAN716 M1: dispatch-path boundary for one named PAN548 -> PAN597 path

Status: local synthetic evidence for the M1 slice only. Not a release,
production, host, kernel, device, or general isolation claim. The overall
issue stays open for its remaining scope.

## The one named path (M1-1)

- Workload/tenant: synthetic local fixture `tenant-a`, subject
  `synthetic:erv-reviewer`, role `reviewer` (tests/pan546 native fixture).
- Entry: PAN548 model-free invocation owner
  `createNativeWorkspaceInvocationsV1` (`resolve` -> `admit` -> `execute`),
  capability `pan.workspace.document.display/v2`, final text
  "Zeige das ausgewählte Dokument rechts".
- Target: a second PAN597 surface registered by the same principal/session
  (`createNativeWorkspaceSurfacesV2`), reached only through the executor's
  `surfaces.accept(headers, candidate.argumentBytes)` after
  `begin` / `revalidate` / `dispatch`.
- Credentials actually used (never caller-declared): session cookie, CSRF
  header, `x-pan548-session` digest, and the per-surface
  `x-pan597-surface` / `x-pan597-proof` pair. A forged surface proof is
  denied; a foreign principal cannot reuse the candidate bytes.
- The durable effect is two rows by design: the PAN548 invocation task and
  the PAN597 display-child task.

## Proved locally (M1-2)

- Allowed owner dispatch completes (`DOCUMENT_ACCEPTED` / task `COMPLETED`)
  and is independently read back through `owner.read` (separate read owner)
  and `owner.observe` (`RESULT_CONFIRMED`), plus a target-side surface load.
- Direct PAN597 `accept` by the target actor, by a foreign principal, by
  the source actor claiming itself as target, or with a forged proof is
  denied and creates no task.
- The source actor also cannot bypass PAN548 admission with the exact
  resolve-issued candidate bytes, nor with a derived command that reuses
  their binding: `resolve` marks the candidate's binding (all fields except
  the volatile `commandId`/`expiresAtMs`) as admission-gated, and
  `surfaces.accept` takes any command reusing that binding only while a
  PAN548 `begin()` ACCEPTED invocation row carries byte-identical candidate
  bytes (admit alone does not open the gate). Mutating only `commandId`,
  only `expiresAtMs`, or both is denied (`SURFACE_ADMISSION_GATE_DENIED`)
  and creates no task. A command with a binding no `resolve` issued is the
  separate, pre-existing PAN597 direct entry, not a PAN548 candidate;
  no claim is made beyond gated bindings.
- A forged admission token at the executor is denied
  (`INVOCATION_ADMISSION_REQUIRED`); replay after completion is denied.
- Privacy revocation (`contextJournal.revoke`) before dispatch denies an
  already-admitted invocation: no task, no `TARGET_ATTEMPTED`.
- Target-surface revocation before dispatch denies the same admission.
- Revocation after a possible dispatch promises no rollback: the existing
  `failed`/UNKNOWN handling is untouched by this slice.

## Preserved counterevidence (M1-3)

The PAN454 journey-mediation evidence
(`docs/architecture/pan454-journey-mediation-evidence-v1.md`) is unchanged
and retained as a falsification, not a capability: decision
`BOUNDED_FALSIFICATION_OF_COMPLETE_INTRA_CONTAINER_MEDIATION`,
`implemented isolation capability: false`. This M1 slice does not weaken,
relabel, or extend that result. A test asserts the decision text remains.

## Explicitly NOT tested / NOT claimed

- Cross-tenant dispatch: the local fixture is single-tenant (`tenant-a`).
  Foreign-principal tests use a different subject in the same tenant.
- Child processes, loopback, browser cookies beyond the fixture headers,
  additional credential paths, real providers, production hosts.
- That a source actor with valid surface credentials cannot use the
  separate, pre-existing direct PAN597 `accept` surface path with a
  caller-authored fresh command whose binding no `resolve` issued: that is
  a distinct PAN597 entry, not a PAN548-admitted invocation, and this slice
  makes no claim about it. Only bindings issued by `resolve` are gated
  (see above).
- Admission-TTL timing (waiting past `expiresAtMs`): code checks it in
  `begin`/`revalidate`, but no wall-clock expiry test is run locally.
- Physical pixel sight (`physicalPixelSightCertified` stays false),
  personal-view persistence, sending, or model use (`model: NOT_RUN`).

## Reproduce

Build the generated browser bundle first (fixture prerequisite), then:

    npm run pan716:test

No `OPENSSL_CONF` workaround is needed: the shared PAN527 fixture pins
`OPENSSL_CONF=/dev/null` for its synthetic local test-certificate generation,
so a missing/broken host `openssl.cnf` cannot fail the fixture before the
assertions run. The tests use synthetic local fixtures only.
