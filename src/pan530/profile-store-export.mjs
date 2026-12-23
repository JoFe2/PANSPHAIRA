// PAN530 (AC2/AC4/AC5) — portable export/restore on the REAL pan543
// browser-profile SQLite store, not on an isolated synthetic object.
//
//   exportProfileStoreV1   reads the live store through the product path
//                          (createBrowserProfileStoreV1().read(), which applies
//                          the released v0->v1 migration) and binds the result
//                          in the existing PAN530 ExportBundle.
//   restoreProfileStoreV1  verifies the bundle first, then creates a FRESH
//                          target root (0700, strict descendant of an owned
//                          root) and writes through the same product store
//                          (write with expectedRevision 0). It never takes an
//                          origin-store parameter, so a restore cannot read
//                          the origin. A target that already holds exactly
//                          this bundle's profile is a resume, not a refusal
//                          and never an overwrite of differing content.
//   cleanupPan530OwnedArtifactsV1  deletes only named, owned, non-symlink
//                          paths strictly inside an owned root, never the
//                          origin/retained-backup roots, and refuses foreign
//                          paths before deleting anything in that batch entry.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createBrowserProfileStoreV1 } from '../pan543/profile-store.mjs';
import { canonicalJson, createExportBundleV1, fail, verifyExportBundleV1 } from './portable-export-bundle.mjs';

export const PAN530_PROFILE_CONTRACT_VERSION_V1 = 'pansphaira.browser-profile/v1';
export const PAN530_PROFILE_RUNTIME_VERSION_V1 = `node-${process.versions.node}`;

const isStrictDescendant = (parent, child) => {
  const rel = path.relative(parent, child);
  return rel !== '' && !rel.startsWith(`..${path.sep}`) && rel !== '..' && !path.isAbsolute(rel);
};
const hasSymlinkComponent = (parent, child) => {
  let current = parent;
  for (const part of path.relative(parent, child).split(path.sep)) {
    if (!part || part === '.') continue;
    current = path.join(current, part);
    try { if (lstatSync(current).isSymbolicLink()) return true; } catch { return false; }
  }
  return false;
};
// Every product-store error crossing the PAN530 boundary is re-thrown as a
// typed, quarantined PAN530_* denial — never a raw PROFILE_*/ERR_SQLITE_*
// leak. Fail-closed semantics are unchanged; only the quarantine type is
// guaranteed, as documented. PAN530_* errors pass through untouched.
function wrapProductError(error, detail = 'product store operation failed') {
  if (error?.code?.startsWith('PAN530_')) throw error;
  const message = String(error?.message ?? 'product store error');
  const corrupt = error?.code === 'ERR_SQLITE_ERROR' || String(error?.code ?? '').startsWith('ERR_SQLITE')
    || /not a database|malformed|database disk image is malformed/i.test(message);
  fail(corrupt ? 'PAN530_CORRUPT' : 'PAN530_BUNDLE_DENIED', `${detail}: ${message}`);
}

const CATALOG_VERSION_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
// A catalog has a bindable version only when every entry agrees on it.
// Mixed, missing or ill-shaped versions are denied rather than guessed
// (the previous hard-coded '1.0.0' asserted a version nobody proved).
function deriveCatalogVersion(items, label = 'catalog') {
  if (!Array.isArray(items) || items.length === 0 || items.some((i) => !i || typeof i.version !== 'string' || !CATALOG_VERSION_PATTERN.test(i.version)))
    fail('PAN530_BUNDLE_DENIED', `${label} has no well-formed version`);
  const versions = new Set(items.map((i) => i.version));
  if (versions.size !== 1) fail('PAN530_BUNDLE_DENIED', `${label} versions disagree`);
  return [...versions][0];
}
function catalogVersionFor(principal, catalog) {
  try { return deriveCatalogVersion(catalog(principal), 'catalog'); }
  catch (error) { wrapProductError(error, 'catalog lookup failed'); }
}

function guardOwnedPath({ dir, ownedRoot, forbidden = [] }) {
  if (typeof dir !== 'string' || !path.isAbsolute(dir) || dir !== path.resolve(dir) || dir.includes('..')) fail('PAN530_BUNDLE_DENIED', 'artifact path must be absolute and normalized');
  if (typeof ownedRoot !== 'string' || !path.isAbsolute(ownedRoot) || ownedRoot !== path.resolve(ownedRoot)) fail('PAN530_BUNDLE_DENIED', 'ownedRoot must be absolute and normalized');
  if (!existsSync(ownedRoot) || lstatSync(ownedRoot).isSymbolicLink() || !lstatSync(ownedRoot).isDirectory()) fail('PAN530_BUNDLE_DENIED', 'ownedRoot missing or not a directory');
  if (!isStrictDescendant(ownedRoot, dir)) fail('PAN530_BUNDLE_DENIED', 'artifact is outside the owned root (foreign resource)');
  if (hasSymlinkComponent(ownedRoot, dir)) fail('PAN530_BUNDLE_DENIED', 'artifact path contains a symlink');
  for (const other of forbidden) {
    if (typeof other === 'string' && other && (path.resolve(other) === dir || isStrictDescendant(path.resolve(other), dir) || isStrictDescendant(dir, path.resolve(other)))) {
      fail('PAN530_BUNDLE_DENIED', 'artifact is the origin/retained-backup root or contains it');
    }
  }
  return dir;
}

export function exportProfileStoreV1({ store, principal, generation, exportedAt, key, tombstones = [], retainedBackups = [], deletionStatus = 'NONE', catalogVersion } = {}) {
  if (!store || typeof store.read !== 'function' || typeof store.write !== 'function') fail('PAN530_BUNDLE_DENIED', 'a real profile store is required');
  let read;
  try { read = store.read(principal); } catch (error) { wrapProductError(error, 'profile read failed'); }
  if (!read || !Number.isSafeInteger(read.revision) || read.revision < 0 || !read.profile || typeof read.profile !== 'object') fail('PAN530_BUNDLE_DENIED', 'profile readback malformed');
  let boundCatalogVersion;
  if (catalogVersion !== undefined) {
    if (typeof catalogVersion !== 'string' || !CATALOG_VERSION_PATTERN.test(catalogVersion)) fail('PAN530_BUNDLE_DENIED', 'catalogVersion');
    boundCatalogVersion = catalogVersion;
  } else {
    // Bind the version the live store actually resolved, not an assumed one.
    boundCatalogVersion = deriveCatalogVersion(read.catalog, 'resolved catalog');
  }
  const bundle = createExportBundleV1({
    data: { tenantId: principal.tenantId, subjectId: principal.subjectId, revision: read.revision, profile: structuredClone(read.profile), migration: read.migration },
    config: { profileContractVersion: PAN530_PROFILE_CONTRACT_VERSION_V1, catalogVersion: boundCatalogVersion },
    contractVersion: PAN530_PROFILE_CONTRACT_VERSION_V1,
    runtimeVersion: PAN530_PROFILE_RUNTIME_VERSION_V1,
    generation, exportedAt, key, tombstones, retainedBackups, deletionStatus,
  });
  return { bundle, read };
}

// Writes the bundle bytes to a file inside ownedRoot, atomically (temp+rename
// in the same directory). A crash leaves at most a `.tmp` file, which the
// scoped cleanup can remove before a resumed export.
export function writeExportBundleFileV1({ bundle, ownedRoot, fileName }) {
  if (!bundle || typeof bundle !== 'object' || typeof fileName !== 'string' || !/^[a-z0-9][a-z0-9._-]{0,63}\.json$/.test(fileName)) fail('PAN530_BUNDLE_DENIED', 'bundle file name');
  const target = path.join(ownedRoot, fileName);
  guardOwnedPath({ dir: target, ownedRoot });
  const tmp = `${target}.tmp`;
  try {
    writeFileSync(tmp, `${JSON.stringify(bundle, null, 2)}\n`, { mode: 0o600, flag: 'wx' });
    renameSync(tmp, target);
  } catch (error) {
    // A stale .tmp (crashed earlier export) is EEXIST: a quarantined
    // PAN530_* denial, never a raw error. The stale file is left in place
    // for scoped cleanup; nothing is overwritten.
    if (error?.code?.startsWith('PAN530_')) throw error;
    try { if (error?.code !== 'EEXIST') rmSync(tmp, { force: true }); } catch { /* original error stands */ }
    fail('PAN530_BUNDLE_DENIED', 'bundle file could not be written');
  }
  return target;
}

const RESTORE_MARKER = '.pan530-restored.json';
// The marker is HMAC-bound with the restore key (like the bundle itself):
// a pre-seeded marker carrying only payloadDigest+generation, written
// without the key, can never prove a genuine restore, so it is not a resume.
const markerFor = (manifest, key) => JSON.stringify({
  marker: 'pan530.restore/v1', payloadDigest: manifest.payloadDigest, generation: manifest.generation,
  proof: createHmac('sha256', key).update(canonicalJson({ marker: 'pan530.restore/v1', payloadDigest: manifest.payloadDigest, generation: manifest.generation })).digest('hex'),
});
const hasRestoreMarker = (targetRoot, manifest, key) => {
  try {
    const parsed = JSON.parse(readFileSync(path.join(targetRoot, RESTORE_MARKER), 'utf8'));
    if (parsed?.marker !== 'pan530.restore/v1' || parsed?.payloadDigest !== manifest.payloadDigest
      || parsed?.generation !== manifest.generation || typeof parsed?.proof !== 'string' || !/^[a-f0-9]{64}$/.test(parsed.proof)) return false;
    const expected = createHmac('sha256', key).update(canonicalJson({ marker: 'pan530.restore/v1', payloadDigest: manifest.payloadDigest, generation: manifest.generation })).digest('hex');
    return timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(parsed.proof, 'hex'));
  } catch { return false; }
};

export function restoreProfileStoreV1({ bundle, key, targetRoot, ownedRoot, catalog, principal, expectedGeneration, expectedContractVersion = PAN530_PROFILE_CONTRACT_VERSION_V1, expectedRuntimeVersion, originRoots = [], forbiddenRoots = [] } = {}) {
  if (typeof catalog !== 'function' || !principal || typeof principal.tenantId !== 'string' || typeof principal.subjectId !== 'string') fail('PAN530_BUNDLE_DENIED', 'catalog and principal required');
  const { manifest } = verifyExportBundleV1(bundle, { key, expectedGeneration, expectedContractVersion, expectedRuntimeVersion });
  guardOwnedPath({ dir: targetRoot, ownedRoot, forbidden: [...originRoots, ...forbiddenRoots] });
  const data = bundle.payload?.data;
  if (!data || data.tenantId !== principal.tenantId || data.subjectId !== principal.subjectId || !data.profile || !Number.isSafeInteger(data.revision)) fail('PAN530_BUNDLE_DENIED', 'bundle payload is not this principal');
  if (manifest.deletionStatus === 'TOMBSTONED' && manifest.tombstones.length === 0) fail('PAN530_BUNDLE_DENIED', 'tombstone claim without tombstones');
  // Bind the restore catalog to the version the export actually bound:
  // a catalog at another version is a version mismatch, denied before any
  // target is created — not a raw PROFILE_CONTRIBUTION_DENIED from write.
  const boundCatalogVersion = bundle.payload?.config?.catalogVersion;
  if (typeof boundCatalogVersion !== 'string' || !CATALOG_VERSION_PATTERN.test(boundCatalogVersion)) fail('PAN530_BUNDLE_DENIED', 'bundle config catalogVersion missing');
  if (catalogVersionFor(principal, catalog) !== boundCatalogVersion) fail('PAN530_VERSION_MISMATCH', 'catalogVersion');

  const alreadyRestored = () => {
    if (!hasRestoreMarker(targetRoot, manifest, key)) return false;
    let store;
    try {
      store = createBrowserProfileStoreV1({ root: targetRoot, catalog });
      const current = store.read(principal);
      return current.revision === data.revision && JSON.stringify(current.profile) === JSON.stringify(data.profile);
    } catch { return false; } finally { store?.close?.(); }
  };

  if (existsSync(targetRoot)) {
    // A regular file / symlink as target is a quarantined PAN530_* denial,
    // never a raw ENOTDIR from readdirSync.
    let stat;
    try { stat = lstatSync(targetRoot); } catch { fail('PAN530_BUNDLE_DENIED', 'target root is not accessible'); }
    if (stat.isSymbolicLink() || !stat.isDirectory()) fail('PAN530_BUNDLE_DENIED', 'target root is not a directory');
    if (alreadyRestored()) return { status: 'RESTORED', resumed: true, manifest, revision: data.revision };
    let entries;
    try { entries = readdirSync(targetRoot); } catch { fail('PAN530_BUNDLE_DENIED', 'target root is not readable'); }
    if (entries.length !== 0) fail('PAN530_BUNDLE_DENIED', 'target directory is not fresh and does not match this bundle (origin or foreign store refused)');
  }
  const createdTarget = !existsSync(targetRoot);
  try { mkdirSync(targetRoot, { recursive: true, mode: 0o700 }); } catch (error) {
    if (error?.code?.startsWith('PAN530_')) throw error;
    fail('PAN530_BUNDLE_DENIED', 'target root could not be created');
  }
  try {
    let store;
    try {
      store = createBrowserProfileStoreV1({ root: targetRoot, catalog });
      if (data.revision === 0) {
        // Unwritten (revision 0) exports bind the store's default profile;
        // the product store cannot write revision 0 (rows are >= 1), so
        // restoring must leave the fresh store empty and let the readback
        // below prove revision 0 + identical default profile.
      } else {
        // The product store only appends revisions; replay the same profile
        // until the restored revision equals the exported revision exactly.
        let written = store.write(principal, { expectedRevision: 0, profile: structuredClone(data.profile) });
        while (written.revision < data.revision) written = store.write(principal, { expectedRevision: written.revision, profile: structuredClone(data.profile) });
        if (written.revision !== data.revision) fail('PAN530_INTEGRITY_DENIED', 'restored revision mismatch');
        if (JSON.stringify(written.profile) !== JSON.stringify(data.profile)) fail('PAN530_INTEGRITY_DENIED', 'restored profile mismatch');
      }
    } finally { store?.close?.(); }
    // Persistence proof at the product path: a brand-new connection re-reads
    // exactly what was restored, with no origin involvement.
    const reopened = createBrowserProfileStoreV1({ root: targetRoot, catalog });
    try {
      const readback = reopened.read(principal);
      if (readback.revision !== data.revision || JSON.stringify(readback.profile) !== JSON.stringify(data.profile)) fail('PAN530_INTEGRITY_DENIED', 'restored store did not persist identically');
      // Only now, after the persisted readback matches, mark this target as a
      // restore of this bundle — a direct product-store origin has no marker.
      writeFileSync(path.join(targetRoot, RESTORE_MARKER), `${markerFor(manifest, key)}\n`, { mode: 0o600 });
      return { status: 'RESTORED', resumed: false, manifest, revision: data.revision, readback };
    } finally { reopened.close(); }
  } catch (error) {
    // Roll back a failed restore: a target we created is removed entirely,
    // a pre-existing empty target is returned to emptiness, so a retry is
    // not blocked as non-fresh by a half-written store.
    try {
      if (createdTarget) rmSync(targetRoot, { recursive: true, force: true });
      else { rmSync(path.join(targetRoot, 'browser-profiles.sqlite'), { force: true }); rmSync(path.join(targetRoot, RESTORE_MARKER), { force: true }); }
    } catch { /* rollback best effort; original error stands */ }
    // Re-throw as typed PAN530_* quarantine (rollback above already ran),
    // never as a raw PROFILE_*/ERR_SQLITE_* product error.
    wrapProductError(error, 'restore failed');
  }
}

export function cleanupPan530OwnedArtifactsV1({ ownedRoot, paths, forbiddenRoots = [], allowUnprotectedDirectoryCleanup = false } = {}) {
  if (!Array.isArray(paths) || paths.length === 0 || paths.some((p) => typeof p !== 'string' || !p)) fail('PAN530_BUNDLE_DENIED', 'paths must be a non-empty string array');
  const guarded = paths.map((p) => guardOwnedPath({ dir: p, ownedRoot, forbidden: forbiddenRoots }));
  // Validate the whole batch before deleting anything: every entry must
  // exist only as a non-symlink, and any directory requires an explicit
  // opt-in. Declaring some unrelated forbiddenRoot must NOT unlock
  // directory deletion — a retained-backup directory that was not declared
  // is exactly what the owned-root check alone cannot protect.
  for (const p of guarded) {
    if (existsSync(p)) {
      if (lstatSync(p).isSymbolicLink()) fail('PAN530_BUNDLE_DENIED', 'refusing to delete a symlink');
      if (lstatSync(p).isDirectory() && !allowUnprotectedDirectoryCleanup) {
        fail('PAN530_BUNDLE_DENIED', 'directory cleanup requires explicit allowUnprotectedDirectoryCleanup; declaring forbiddenRoots protects only those roots');
      }
    }
  }
  const removed = [];
  for (const p of guarded) {
    if (!existsSync(p)) continue;
    rmSync(p, { recursive: true, force: true });
    removed.push(p);
  }
  return { status: 'CLEANED', removed };
}
