import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createBrowserProfileStoreV1 } from '../../src/pan543/profile-store.mjs';
import { parseExportBundleV1, verifyExportBundleV1 } from '../../src/pan530/portable-export-bundle.mjs';
import {
  PAN530_PROFILE_CONTRACT_VERSION_V1, PAN530_PROFILE_RUNTIME_VERSION_V1,
  cleanupPan530OwnedArtifactsV1, exportProfileStoreV1, restoreProfileStoreV1, writeExportBundleFileV1,
} from '../../src/pan530/profile-store-export.mjs';

const KEY = 'pan530-profile-test-key-0123456789';
const catalog = () => ['shell.main', 'shell.widgets', 'pan.workspace.boundary', 'pan.erv.information']
  .map((id) => ({ id, version: '1.0.0', state: 'AVAILABLE' }));
const owner = { tenantId: 'tenant-a', subjectId: 'synthetic-profile-reader' };
const sha = (t) => createHash('sha256').update(t).digest('hex');
const ownedRoot = () => { const r = mkdtempSync(path.join(os.tmpdir(), 'pan530-owned-')); chmodSync(r, 0o700); return r; };
const openStore = (root) => createBrowserProfileStoreV1({ root, catalog });
const savedProfile = (contract) => {
  const p = contract.defaultBrowserProfileV1(); p.items[3].visible = true; p.items.reverse(); p.items[0].size = 'large'; return p;
};
const contract = await import('../../dist/packages/contracts/src/browser-profile-v1.js');

test('AC4/AC2: export from real pan543 store, origin mutated after export, restore into fresh root is identical and persists', () => {
  const root = ownedRoot(); const origin = path.join(root, 'origin'); const target = path.join(root, 'restored');
  mkdirSync(origin, { recursive: true, mode: 0o700 });
  const store = openStore(origin);
  const profile = savedProfile(contract);
  assert.equal(store.write(owner, { expectedRevision: 0, profile }).revision, 1);
  const exported = exportProfileStoreV1({ store, principal: owner, generation: 3, exportedAt: '2026-12-22T00:00:00Z', key: KEY });
  assert.equal(exported.bundle.manifest.contractVersion, PAN530_PROFILE_CONTRACT_VERSION_V1);
  assert.equal(exported.bundle.manifest.runtimeVersion, PAN530_PROFILE_RUNTIME_VERSION_V1);
  assert.equal(verifyExportBundleV1(exported.bundle, { key: KEY }).status, 'READY');
  const file = writeExportBundleFileV1({ bundle: exported.bundle, ownedRoot: root, fileName: 'export.json' });
  store.close();
  // Origin is now changed behind the bundle's back: restore must not see it.
  const db = new DatabaseSync(path.join(origin, 'browser-profiles.sqlite'));
  db.prepare('UPDATE browser_profiles SET profile=?').run(JSON.stringify({ schemaVersion: 'pansphaira.browser-profile/v1', items: [] }));
  db.close();
  const originBefore = sha(readFileSync(path.join(origin, 'browser-profiles.sqlite')));
  const restored = restoreProfileStoreV1({ bundle: parseExportBundleV1(readFileSync(file, 'utf8')), key: KEY, targetRoot: target, ownedRoot: root, catalog, principal: owner, expectedGeneration: 3 });
  assert.equal(restored.status, 'RESTORED'); assert.equal(restored.resumed, false);
  assert.equal(restored.readback.revision, 1);
  assert.deepEqual(restored.readback.profile, profile);
  assert.equal(sha(readFileSync(path.join(origin, 'browser-profiles.sqlite'))), originBefore, 'restore must not touch the origin');
  // Persistence: brand-new product-store connection on the restored root.
  const again = openStore(target); assert.deepEqual(again.read(owner).profile, profile); again.close();
});

test('AC4 upgrade: legacy v0 row is migrated by the real store, exported, and restored as v1', () => {
  const root = ownedRoot(); const origin = path.join(root, 'origin'); const target = path.join(root, 'restored');
  mkdirSync(origin, { recursive: true, mode: 0o700 });
  const store = openStore(origin);
  const db = new DatabaseSync(path.join(origin, 'browser-profiles.sqlite'));
  db.prepare('INSERT INTO browser_profiles VALUES(?,?,?,?)').run(owner.tenantId, owner.subjectId, 1,
    JSON.stringify({ schemaVersion: 'pansphaira.browser-profile/v0', items: [{ id: 'pan.erv.information', version: '1.0.0', visible: true, size: 2 }] }));
  db.close();
  const migrated = store.read(owner);
  assert.equal(migrated.migration, 'V0_TO_V1'); assert.equal(migrated.profile.items[0].size, 'regular');
  const { bundle } = exportProfileStoreV1({ store, principal: owner, generation: 1, exportedAt: '2026-12-22T00:00:00Z', key: KEY });
  store.close();
  const restored = restoreProfileStoreV1({ bundle, key: KEY, targetRoot: target, ownedRoot: root, catalog, principal: owner });
  assert.equal(restored.readback.migration, 'NONE');
  assert.deepEqual(restored.readback.profile, migrated.profile);
  const reopened = openStore(target); assert.equal(reopened.read(owner).migration, 'NONE'); reopened.close();
});

test('AC2/AC3: wrong key, wrong generation/runtime and wrong principal create no target', () => {
  const root = ownedRoot(); const origin = path.join(root, 'origin');
  mkdirSync(origin, { recursive: true, mode: 0o700 });
  const store = openStore(origin); store.write(owner, { expectedRevision: 0, profile: savedProfile(contract) });
  const { bundle } = exportProfileStoreV1({ store, principal: owner, generation: 5, exportedAt: '2026-12-22T00:00:00Z', key: KEY }); store.close();
  const attempt = (opts, target) => assert.throws(() => restoreProfileStoreV1({ bundle, key: KEY, targetRoot: target, ownedRoot: root, catalog, principal: owner, ...opts }), /PAN530_/);
  attempt({ key: 'pan530-profile-test-key-9999999999' }, path.join(root, 't1'));
  assert.throws(() => restoreProfileStoreV1({ bundle, key: 'pan530-profile-test-key-9999999999', targetRoot: path.join(root, 't1'), ownedRoot: root, catalog, principal: owner }), { code: 'PAN530_INTEGRITY_DENIED' });
  attempt({ expectedGeneration: 6 }, path.join(root, 't2'));
  attempt({ expectedRuntimeVersion: 'node-0.0.0' }, path.join(root, 't3'));
  assert.equal(existsSync(path.join(root, 't1')), false); assert.equal(existsSync(path.join(root, 't2')), false); assert.equal(existsSync(path.join(root, 't3')), false);
  assert.throws(() => restoreProfileStoreV1({ bundle, key: KEY, targetRoot: path.join(root, 't4'), ownedRoot: root, catalog, principal: { ...owner, subjectId: 'other-user' } }), { code: 'PAN530_BUNDLE_DENIED' });
  assert.equal(existsSync(path.join(root, 't4')), false);
});

test('AC5 resume: second restore of the same bundle into the same target resumes, differing content is refused', () => {
  const root = ownedRoot(); const origin = path.join(root, 'origin'); const target = path.join(root, 'restored');
  mkdirSync(origin, { recursive: true, mode: 0o700 });
  const store = openStore(origin); const profile = savedProfile(contract);
  store.write(owner, { expectedRevision: 0, profile });
  const { bundle } = exportProfileStoreV1({ store, principal: owner, generation: 2, exportedAt: '2026-12-22T00:00:00Z', key: KEY }); store.close();
  assert.equal(restoreProfileStoreV1({ bundle, key: KEY, targetRoot: target, ownedRoot: root, catalog, principal: owner }).resumed, false);
  assert.equal(restoreProfileStoreV1({ bundle, key: KEY, targetRoot: target, ownedRoot: root, catalog, principal: owner }).resumed, true);
  // Tamper the restored store, then a restore must refuse rather than overwrite.
  const db = new DatabaseSync(path.join(target, 'browser-profiles.sqlite'));
  db.prepare('UPDATE browser_profiles SET profile=?').run(JSON.stringify({ schemaVersion: 'pansphaira.browser-profile/v1', items: [] })); db.close();
  assert.throws(() => restoreProfileStoreV1({ bundle, key: KEY, targetRoot: target, ownedRoot: root, catalog, principal: owner }), { code: 'PAN530_BUNDLE_DENIED' });
});

test('AC5 scoped cleanup: removes only owned export artifacts, never foreign, origin or retained backups', () => {
  const root = ownedRoot(); const foreign = ownedRoot();
  const origin = path.join(root, 'origin'); const target = path.join(root, 'restored'); const retained = path.join(root, 'retained-backup');
  for (const d of [origin, target, retained]) mkdirSync(d, { recursive: true, mode: 0o700 });
  writeFileSync(path.join(origin, 'keep.txt'), 'origin'); writeFileSync(path.join(retained, 'keep.txt'), 'retained');
  writeFileSync(path.join(target, 'stale.tmp'), 'partial'); writeFileSync(path.join(foreign, 'foreign.txt'), 'foreign');
  const link = path.join(root, 'link'); symlinkSync(path.join(foreign, 'foreign.txt'), link);
  assert.throws(() => cleanupPan530OwnedArtifactsV1({ ownedRoot: root, paths: [path.join(foreign, 'foreign.txt')] }), { code: 'PAN530_BUNDLE_DENIED' });
  assert.throws(() => cleanupPan530OwnedArtifactsV1({ ownedRoot: root, paths: [origin], forbiddenRoots: [origin] }), { code: 'PAN530_BUNDLE_DENIED' });
  assert.throws(() => cleanupPan530OwnedArtifactsV1({ ownedRoot: root, paths: [retained], forbiddenRoots: [retained] }), { code: 'PAN530_BUNDLE_DENIED' });
  assert.throws(() => cleanupPan530OwnedArtifactsV1({ ownedRoot: root, paths: [link] }), { code: 'PAN530_BUNDLE_DENIED' });
  assert.equal(readFileSync(path.join(foreign, 'foreign.txt'), 'utf8'), 'foreign');
  assert.equal(readFileSync(path.join(retained, 'keep.txt'), 'utf8'), 'retained');
  // Batch with one foreign entry must not delete the valid entry either
  // (guard runs for all paths before any removal).
  assert.throws(() => cleanupPan530OwnedArtifactsV1({ ownedRoot: root, paths: [path.join(target, 'stale.tmp'), path.join(foreign, 'foreign.txt')] }), { code: 'PAN530_BUNDLE_DENIED' });
  assert.equal(existsSync(path.join(target, 'stale.tmp')), true);
  const cleaned = cleanupPan530OwnedArtifactsV1({ ownedRoot: root, paths: [path.join(target, 'stale.tmp')], forbiddenRoots: [origin, retained] });
  assert.deepEqual(cleaned.removed, [path.join(target, 'stale.tmp')]);
  assert.equal(existsSync(path.join(target, 'stale.tmp')), false);
  rmSync(root, { recursive: true, force: true }); rmSync(foreign, { recursive: true, force: true });
});

test('AC2 origin-as-target: restoring into the origin itself is refused, not resumed; declared originRoots also deny it', () => {
  const root = ownedRoot(); const origin = path.join(root, 'origin');
  mkdirSync(origin, { recursive: true, mode: 0o700 });
  const store = openStore(origin); const profile = savedProfile(contract);
  store.write(owner, { expectedRevision: 0, profile });
  const { bundle } = exportProfileStoreV1({ store, principal: owner, generation: 2, exportedAt: '2026-12-22T00:00:00Z', key: KEY }); store.close();
  const before = sha(readFileSync(path.join(origin, 'browser-profiles.sqlite')));
  // Unmutated origin re-reads identically — without a restore marker this
  // must NOT be reported as a resume of this bundle.
  assert.throws(() => restoreProfileStoreV1({ bundle, key: KEY, targetRoot: origin, ownedRoot: root, catalog, principal: owner }), { code: 'PAN530_BUNDLE_DENIED' });
  assert.throws(() => restoreProfileStoreV1({ bundle, key: KEY, targetRoot: origin, ownedRoot: root, catalog, principal: owner, originRoots: [origin] }), { code: 'PAN530_BUNDLE_DENIED' });
  assert.equal(sha(readFileSync(path.join(origin, 'browser-profiles.sqlite'))), before);
  // A fresh target still restores, and its second restore resumes (marker).
  const target = path.join(root, 'restored');
  assert.equal(restoreProfileStoreV1({ bundle, key: KEY, targetRoot: target, ownedRoot: root, catalog, principal: owner, originRoots: [origin] }).resumed, false);
  assert.equal(restoreProfileStoreV1({ bundle, key: KEY, targetRoot: target, ownedRoot: root, catalog, principal: owner, originRoots: [origin] }).resumed, true);
});

test('AC3 corrupt SQLite store: export and restore targets fail closed without modifying the file', () => {
  const root = ownedRoot(); const origin = path.join(root, 'origin');
  mkdirSync(origin, { recursive: true, mode: 0o700 });
  writeFileSync(path.join(origin, 'browser-profiles.sqlite'), 'not a sqlite database', { mode: 0o600 });
  const before = sha(readFileSync(path.join(origin, 'browser-profiles.sqlite')));
  assert.throws(() => { const s = openStore(origin); try { return exportProfileStoreV1({ store: s, principal: owner, generation: 1, exportedAt: '2026-12-22T00:00:00Z', key: KEY }); } finally { s.close?.(); } }); // construction fails in pan543 before export is entered
  assert.equal(sha(readFileSync(path.join(origin, 'browser-profiles.sqlite'))), before);
  // A restore into a target whose DB file is corrupt is non-fresh/non-matching.
  const good = path.join(root, 'good'); mkdirSync(good, { recursive: true, mode: 0o700 });
  const store = openStore(good); store.write(owner, { expectedRevision: 0, profile: savedProfile(contract) });
  const { bundle } = exportProfileStoreV1({ store, principal: owner, generation: 1, exportedAt: '2026-12-22T00:00:00Z', key: KEY }); store.close();
  const corruptTarget = path.join(root, 'corrupt-target'); mkdirSync(corruptTarget, { recursive: true, mode: 0o700 });
  writeFileSync(path.join(corruptTarget, 'browser-profiles.sqlite'), 'garbage', { mode: 0o600 });
  assert.throws(() => restoreProfileStoreV1({ bundle, key: KEY, targetRoot: corruptTarget, ownedRoot: root, catalog, principal: owner }), { code: 'PAN530_BUNDLE_DENIED' });
  assert.equal(readFileSync(path.join(corruptTarget, 'browser-profiles.sqlite'), 'utf8'), 'garbage');
});

test('AC5 cleanup without declared protected roots refuses directories (retained backup preserved)', () => {
  const root = ownedRoot();
  const retained = path.join(root, 'retained-backup');
  mkdirSync(retained, { recursive: true, mode: 0o700 });
  writeFileSync(path.join(retained, 'keep.txt'), 'retained');
  assert.throws(() => cleanupPan530OwnedArtifactsV1({ ownedRoot: root, paths: [retained] }), { code: 'PAN530_BUNDLE_DENIED' });
  assert.equal(readFileSync(path.join(retained, 'keep.txt'), 'utf8'), 'retained');
  // Declaring the protected root (even alongside the request) still denies it.
  assert.throws(() => cleanupPan530OwnedArtifactsV1({ ownedRoot: root, paths: [retained], forbiddenRoots: [retained] }), { code: 'PAN530_BUNDLE_DENIED' });
});

test('AC5 tombstone honesty through the real store export', () => {
  const root = ownedRoot(); const origin = path.join(root, 'origin');
  mkdirSync(origin, { recursive: true, mode: 0o700 });
  const store = openStore(origin); store.write(owner, { expectedRevision: 0, profile: savedProfile(contract) });
  assert.throws(() => exportProfileStoreV1({ store, principal: owner, generation: 1, exportedAt: '2026-12-22T00:00:00Z', key: KEY, tombstones: ['rec-9'], deletionStatus: 'DELETED' }), { code: 'PAN530_BUNDLE_DENIED' });
  const { bundle } = exportProfileStoreV1({ store, principal: owner, generation: 1, exportedAt: '2026-12-22T00:00:00Z', key: KEY, tombstones: ['rec-9'], retainedBackups: ['backup-2026-12-21'], deletionStatus: 'TOMBSTONED' });
  assert.equal(bundle.manifest.deletionStatus, 'TOMBSTONED');
  assert.deepEqual(bundle.manifest.retainedBackups, ['backup-2026-12-21']);
  store.close();
});

test('AC2/AC4 revision 0: unwritten profile exports, restores as revision 0, resumes and persists', () => {
  const root = ownedRoot(); const origin = path.join(root, 'origin'); const target = path.join(root, 'restored');
  mkdirSync(origin, { recursive: true, mode: 0o700 });
  const store = openStore(origin);
  assert.equal(store.read(owner).revision, 0);
  const { bundle, read } = exportProfileStoreV1({ store, principal: owner, generation: 1, exportedAt: '2026-12-22T00:00:00Z', key: KEY });
  assert.equal(bundle.payload.data.revision, 0);
  store.close();
  const restored = restoreProfileStoreV1({ bundle, key: KEY, targetRoot: target, ownedRoot: root, catalog, principal: owner });
  assert.equal(restored.status, 'RESTORED'); assert.equal(restored.resumed, false);
  assert.equal(restored.revision, 0);
  assert.deepEqual(restored.readback.profile, read.profile);
  assert.equal(restoreProfileStoreV1({ bundle, key: KEY, targetRoot: target, ownedRoot: root, catalog, principal: owner }).resumed, true);
  const again = openStore(target); assert.equal(again.read(owner).revision, 0); assert.deepEqual(again.read(owner).profile, read.profile); again.close();
  rmSync(root, { recursive: true, force: true });
});

test('AC2/AC3 file-as-target and stale .tmp are quarantined PAN530_*; pre-seeded unkeyed marker is not a resume', () => {
  const root = ownedRoot();
  const origin = path.join(root, 'origin'); mkdirSync(origin, { recursive: true, mode: 0o700 });
  const store = openStore(origin); const profile = savedProfile(contract);
  store.write(owner, { expectedRevision: 0, profile });
  const { bundle } = exportProfileStoreV1({ store, principal: owner, generation: 2, exportedAt: '2026-12-22T00:00:00Z', key: KEY }); store.close();
  // Regular file inside the owned root as targetRoot: no raw ENOTDIR.
  const fileTarget = path.join(root, 'file-target'); writeFileSync(fileTarget, 'keep', { mode: 0o600 });
  let caught;
  try { restoreProfileStoreV1({ bundle, key: KEY, targetRoot: fileTarget, ownedRoot: root, catalog, principal: owner }); } catch (error) { caught = error; }
  assert.equal(caught?.code, 'PAN530_BUNDLE_DENIED'); assert.equal(caught?.quarantined, true);
  assert.equal(readFileSync(fileTarget, 'utf8'), 'keep');
  // Stale .tmp: no raw EEXIST, stale file preserved, no target file created.
  writeFileSync(path.join(root, 'export.json.tmp'), 'stale', { mode: 0o600 });
  try { writeExportBundleFileV1({ bundle, ownedRoot: root, fileName: 'export.json' }); assert.fail('expected PAN530_BUNDLE_DENIED'); } catch (error) {
    assert.equal(error.code, 'PAN530_BUNDLE_DENIED'); assert.equal(error.quarantined, true);
  }
  assert.equal(readFileSync(path.join(root, 'export.json.tmp'), 'utf8'), 'stale');
  assert.equal(existsSync(path.join(root, 'export.json')), false);
  // Never-restored target with identical store content and a pre-seeded
  // marker written without the key must be refused, not reported resumed.
  const fake = path.join(root, 'fake'); mkdirSync(fake, { recursive: true, mode: 0o700 });
  const direct = openStore(fake); direct.write(owner, { expectedRevision: 0, profile }); direct.close();
  writeFileSync(path.join(fake, '.pan530-restored.json'), `${JSON.stringify({ marker: 'pan530.restore/v1', payloadDigest: bundle.manifest.payloadDigest, generation: bundle.manifest.generation })}\n`, { mode: 0o600 });
  assert.throws(() => restoreProfileStoreV1({ bundle, key: KEY, targetRoot: fake, ownedRoot: root, catalog, principal: owner }), { code: 'PAN530_BUNDLE_DENIED' });
  // A genuine restore into a fresh target still resumes on the second call.
  const target = path.join(root, 'restored');
  assert.equal(restoreProfileStoreV1({ bundle, key: KEY, targetRoot: target, ownedRoot: root, catalog, principal: owner }).resumed, false);
  assert.equal(restoreProfileStoreV1({ bundle, key: KEY, targetRoot: target, ownedRoot: root, catalog, principal: owner }).resumed, true);
  rmSync(root, { recursive: true, force: true });
});

test('AC5 cleanup: declaring an unrelated forbiddenRoot does not unlock deletion of an undeclared retained-backup directory', () => {
  const root = ownedRoot();
  const origin = path.join(root, 'origin'); const retained = path.join(root, 'retained-backup');
  mkdirSync(origin, { recursive: true, mode: 0o700 }); mkdirSync(retained, { recursive: true, mode: 0o700 });
  writeFileSync(path.join(origin, 'keep.txt'), 'origin'); writeFileSync(path.join(retained, 'keep.txt'), 'retained');
  // Feedback PROBE1: forbiddenRoots=[origin] previously allowed deleting retained.
  assert.throws(() => cleanupPan530OwnedArtifactsV1({ ownedRoot: root, paths: [retained], forbiddenRoots: [origin] }), { code: 'PAN530_BUNDLE_DENIED' });
  assert.equal(readFileSync(path.join(retained, 'keep.txt'), 'utf8'), 'retained');
  // Explicit opt-in deletes a directory that is not itself forbidden.
  const scratch = path.join(root, 'scratch'); mkdirSync(scratch, { recursive: true, mode: 0o700 }); writeFileSync(path.join(scratch, 'x.txt'), 'x');
  assert.deepEqual(cleanupPan530OwnedArtifactsV1({ ownedRoot: root, paths: [scratch], forbiddenRoots: [origin], allowUnprotectedDirectoryCleanup: true }).removed, [scratch]);
  assert.equal(existsSync(scratch), false);
  assert.equal(readFileSync(path.join(retained, 'keep.txt'), 'utf8'), 'retained');
  rmSync(root, { recursive: true, force: true });
});

test('AC1/AC3 profile quarantine: corrupt store, bad principal and catalog-version mismatch are typed PAN530_*', () => {
  const root = ownedRoot();
  const origin = path.join(root, 'origin'); mkdirSync(origin, { recursive: true, mode: 0o700 });
  const store = openStore(origin); store.write(owner, { expectedRevision: 0, profile: savedProfile(contract) });
  // Derived, not assumed: the live catalog resolves uniformly to 1.0.0.
  const { bundle } = exportProfileStoreV1({ store, principal: owner, generation: 1, exportedAt: '2026-12-22T00:00:00Z', key: KEY });
  assert.equal(bundle.payload.config.catalogVersion, '1.0.0');
  // Explicit catalogVersion is bound instead of the resolved one.
  const explicit = exportProfileStoreV1({ store, principal: owner, generation: 1, exportedAt: '2026-12-22T00:00:00Z', key: KEY, catalogVersion: '2.0.0' });
  assert.equal(explicit.bundle.payload.config.catalogVersion, '2.0.0');
  assert.throws(() => exportProfileStoreV1({ store, principal: owner, generation: 1, exportedAt: '2026-12-22T00:00:00Z', key: KEY, catalogVersion: 'bad version!' }),
    (e) => e.code === 'PAN530_BUNDLE_DENIED' && e.quarantined === true);
  store.close();
  // Missing/invalid principal: raw PROFILE_PRINCIPAL_DENIED must not leak.
  const store2 = openStore(origin);
  assert.throws(() => exportProfileStoreV1({ store: store2, principal: undefined, generation: 1, exportedAt: '2026-12-22T00:00:00Z', key: KEY }),
    (e) => e.code === 'PAN530_BUNDLE_DENIED' && e.quarantined === true);
  assert.throws(() => exportProfileStoreV1({ store: store2, principal: { tenantId: 'BAD TENANT', subjectId: 'x' }, generation: 1, exportedAt: '2026-12-22T00:00:00Z', key: KEY }),
    (e) => e.code === 'PAN530_BUNDLE_DENIED' && e.quarantined === true);
  store2.close();
  // Corrupt store read: a live store whose DB file is then replaced by
  // garbage must surface as PAN530_CORRUPT/quarantined, not ERR_SQLITE_ERROR.
  const corruptRoot = path.join(root, 'corrupt-read'); mkdirSync(corruptRoot, { recursive: true, mode: 0o700 });
  const corruptStore = openStore(corruptRoot);
  writeFileSync(path.join(corruptRoot, 'browser-profiles.sqlite'), 'not a sqlite database', { mode: 0o600 });
  assert.throws(() => exportProfileStoreV1({ store: corruptStore, principal: owner, generation: 1, exportedAt: '2026-12-22T00:00:00Z', key: KEY }),
    (e) => e.code === 'PAN530_CORRUPT' && e.quarantined === true);
  corruptStore.close();
  // Restore against a catalog at 9.9.9: typed version mismatch, no target,
  // and a retry with the bound catalog still restores (rollback/proof).
  const wrongCatalog = () => catalog().map((i) => ({ ...i, version: '9.9.9' }));
  const target = path.join(root, 'restored');
  assert.throws(() => restoreProfileStoreV1({ bundle, key: KEY, targetRoot: target, ownedRoot: root, catalog: wrongCatalog, principal: owner }),
    (e) => e.code === 'PAN530_VERSION_MISMATCH' && e.quarantined === true);
  assert.equal(existsSync(target), false);
  assert.equal(restoreProfileStoreV1({ bundle, key: KEY, targetRoot: target, ownedRoot: root, catalog, principal: owner }).status, 'RESTORED');
  rmSync(root, { recursive: true, force: true });
});
