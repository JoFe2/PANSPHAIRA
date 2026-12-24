# PAN530 — Portable export bundle (local slice of #530)

`src/pan530/portable-export-bundle.mjs` implements the bundle-level part of
PAN-H08: a synthetic data + configuration store is exported as one
self-contained bundle, restored only from the bundle bytes, and reimported
with an identical business probe.

## What is delivered

- `createExportBundleV1` — ExportBundle + CheckpointManifest binding
  `dataDigest`, `configDigest`, `payloadDigest` (SHA-256 over canonical JSON),
  `contractVersion`, `runtimeVersion`, `generation`, `exportedAt`, tombstones,
  retained backups and an honest `deletionStatus`. Integrity is HMAC-SHA256
  over manifest + payload. The key is never stored in or derivable from the
  bundle, and creation refuses payloads that embed the key.
- `verifyExportBundleV1` — typed denials: `PAN530_KEY_DENIED` (missing/invalid
  key), `PAN530_INTEGRITY_DENIED` (tampered payload/manifest digest),
  `PAN530_GENERATION_MISMATCH`, `PAN530_VERSION_MISMATCH`,
  `PAN530_BUNDLE_DENIED` (incomplete/ill-shaped bundle),
  `PAN530_CORRUPT` (unparsable). Verification failures carry
  `quarantined: true` and are never reported Ready.
- `restoreExportBundleV1` — writes `data.json`, `config.json`, `manifest.json`
  and `integrity.json` (the bundle's HMAC block, mode 0600) only into a
  fresh, empty target directory. There is no source parameter: the origin
  store is never read, so a restore from the original store is impossible
  by construction. A non-empty target is refused and a failed verification
  writes nothing.
- `reimportExportBundleV1` — requires the key (`PAN530_KEY_DENIED` without
  one: digest self-consistency alone is not authentication, so a forged
  `data.json` with recomputed manifest digests is denied). It reads the
  restored files back, re-verifies all three digests and the manifest shape,
  then recomputes the original bundle HMAC over the on-disk files and
  compares it (timing-safe) against the stored `integrity.json`. It never
  rebuilds a bundle from on-disk data as proof. A missing integrity block
  is `PAN530_CORRUPT`.

## Product-path layer (feedback follow-up)

`src/pan530/profile-store-export.mjs` runs the same bundle contract against
the real pan543 `createBrowserProfileStoreV1` SQLite store:

- `exportProfileStoreV1` reads through the product store (released
  v0->v1 migration applied), binds contract/runtime version, generation and
  digests, and writes the bundle file atomically. `config.catalogVersion`
  is derived from the version the live store actually resolved (all catalog
  entries must agree; mixed/missing versions are denied) or taken from an
  explicit `catalogVersion` argument — never hard-coded. Product-store
  errors crossing this boundary (corrupt SQLite read, invalid principal,
  failed write) are re-thrown as typed, quarantined `PAN530_CORRUPT` /
  `PAN530_BUNDLE_DENIED`, never as raw `ERR_SQLITE_*` / `PROFILE_*` errors.
  (Constructing a store on an already-corrupt file still fails in pan543
  itself, before `exportProfileStoreV1` is entered.)
- `restoreProfileStoreV1` verifies first, then creates a fresh 0700 target
  strictly inside an owned root and writes through the product store. It
  takes no origin parameter; the restore catalog must also match the
  `catalogVersion` bound at export (`PAN530_VERSION_MISMATCH`, no target
  created, before any store write); a test mutates the origin DB after export and
  proves the restore still yields the exported snapshot, with the origin
  file byte-identical before/after. A second restore of the same bundle
  into the same target is a resume (`resumed: true`); differing content is
  refused, never overwritten. A new connection re-reads the restored
  profile identically (persistence), and a legacy v0 row is exported as
  migrated v1 and restored as v1 (upgrade boundary). Resume is only
  recognised when the target carries the `.pan530-restored.json` marker
  (payloadDigest+generation plus an HMAC proof made with the restore key,
  written after a verified restore), so a pre-seeded marker written without
  the key is not a resume and pointing `targetRoot` at the origin itself is
  refused even when the origin still re-reads identically; declared
  `originRoots`/`forbiddenRoots` are also rejected by the owned-path guard.
  File-as-target and stale `.tmp` export files are quarantined `PAN530_*`
  denials, never raw ENOTDIR/EEXIST. A corrupt SQLite file fails closed
  (export and restore-target) without modifying the file. Revision-0
  (unwritten) exports restore as an empty store whose readback is revision
  0 with the identical default profile — the product store cannot write
  revision 0 — and a failed restore rolls the target back so a retry is
  not blocked as non-fresh.
- `cleanupPan530OwnedArtifactsV1` guards every path before deleting any:
  absolute, normalized, strict descendant of the owned root, no symlink
  component, and not the origin/retained-backup root (`forbiddenRoots`).
  Foreign paths and symlinks are denied and left untouched. Directory
  deletion always requires the explicit `allowUnprotectedDirectoryCleanup`
  opt-in — declaring an unrelated `forbiddenRoot` does not unlock it, and
  `forbiddenRoots` protect only the roots they name. The whole batch is
  validated before any deletion.

Still NOT delivered: restore on real, separate infrastructure (separate
authorization), runtime/container migration, and UI. Retained backups are
carried as manifest declarations only; cleanup never deletes a retained
backup and never claims a tombstone is purged.

## Verification

`npm run pan530:test` (also part of `pretest`): 24 tests — 11 bundle-level
and 13 product-path (real SQLite store: origin-mutation independence,
origin-as-target refusal, corrupt SQLite fail-closed, v0->v1 upgrade, wrong
key/generation/runtime/principal, resume, revision-0 restore, scoped cleanup
incl. unrelated-forbiddenRoot directory refusal, tombstone honesty,
forged-reimport and keyless-reimport rejection, plus the feedback
regressions: non-array tombstone/retainedBackups declarations, file-as-target
and stale `.tmp` as quarantined `PAN530_*`, unkeyed pre-seeded resume
markers refused, and profile-level quarantine: corrupt-store read,
invalid principal and catalog-version mismatch (restore at 9.9.9 vs bound
1.0.0) surface as typed `PAN530_*`/`quarantined: true`, with the bound
`catalogVersion` derived from the resolved catalog, not hard-coded).
