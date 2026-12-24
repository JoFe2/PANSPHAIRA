import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  PAN530_EXPORT_BUNDLE_SCHEMA_V1,
  canonicalJson,
  createExportBundleV1,
  parseExportBundleV1,
  reimportExportBundleV1,
  restoreExportBundleV1,
  verifyExportBundleV1,
} from '../../src/pan530/portable-export-bundle.mjs';

const KEY = 'pan530-local-test-key-0123456789';
const DATA = { records: [{ id: 'r-1', amount: 120, currency: 'EUR' }, { id: 'r-2', amount: 30, currency: 'EUR' }], warehouse: 'WH-1' };
const CONFIG = { contract: 'demo', limits: { maxRecords: 100 } };
const BASE = { data: DATA, config: CONFIG, contractVersion: 'pan530.contract/v1', runtimeVersion: 'pan530.runtime/v1', generation: 7, exportedAt: '2026-12-22T00:00:00Z', key: KEY };
const sha = (text) => createHash('sha256').update(text).digest('hex');
const tmp = () => mkdtempSync(path.join(os.tmpdir(), 'pan530-'));
const probe = (data) => ({ count: data.records.length, total: data.records.reduce((sum, r) => sum + r.amount, 0), warehouse: data.warehouse });

test('export binds digests, versions and generation; key never appears in the bundle', () => {
  const bundle = createExportBundleV1(BASE);
  assert.equal(bundle.schemaVersion, PAN530_EXPORT_BUNDLE_SCHEMA_V1);
  assert.equal(bundle.manifest.dataDigest, sha(canonicalJson(DATA)));
  assert.equal(bundle.manifest.configDigest, sha(canonicalJson(CONFIG)));
  assert.equal(bundle.manifest.payloadDigest, sha(canonicalJson({ data: DATA, config: CONFIG })));
  assert.equal(bundle.manifest.generation, 7);
  assert.equal(JSON.stringify(bundle).includes(KEY), false);
  assert.deepEqual(verifyExportBundleV1(bundle, { key: KEY }), { status: 'READY', manifest: bundle.manifest });
});

test('export -> restore into fresh directory -> reimport yields identical business probe', () => {
  const target = path.join(tmp(), 'restored');
  const bundle = createExportBundleV1(BASE);
  const restored = restoreExportBundleV1(bundle, { key: KEY, targetDir: target });
  assert.equal(restored.status, 'RESTORED');
  assert.deepEqual(readdirSync(target).sort(), ['config.json', 'data.json', 'integrity.json', 'manifest.json']);
  const reimported = reimportExportBundleV1(target, { key: KEY });
  assert.equal(reimported.status, 'REIMPORTED');
  assert.deepEqual(probe(reimported.data), probe(DATA));
  assert.deepEqual(reimported.config, CONFIG);
});

test('restore reads only bundle bytes: an origin store is never consulted and stays untouched', () => {
  const origin = tmp();
  writeFileSync(path.join(origin, 'origin-store.json'), JSON.stringify({ secretStore: true }));
  const before = sha(readFileSync(path.join(origin, 'origin-store.json'), 'utf8'));
  const target = path.join(tmp(), 'restored');
  restoreExportBundleV1(createExportBundleV1(BASE), { key: KEY, targetDir: target });
  assert.equal(sha(readFileSync(path.join(origin, 'origin-store.json'), 'utf8')), before);
  assert.deepEqual(reimportExportBundleV1(target, { key: KEY }).data, DATA);
});

test('wrong or missing key is denied and restore writes nothing', () => {
  const bundle = createExportBundleV1(BASE);
  assert.throws(() => verifyExportBundleV1(bundle, { key: 'pan530-local-test-key-9999999999' }), { code: 'PAN530_INTEGRITY_DENIED' });
  assert.throws(() => verifyExportBundleV1(bundle, {}), { code: 'PAN530_KEY_DENIED' });
  const target = path.join(tmp(), 'restored');
  assert.throws(() => restoreExportBundleV1(bundle, { key: 'pan530-local-test-key-9999999999', targetDir: target }), { code: 'PAN530_INTEGRITY_DENIED' });
  assert.equal(existsSync(target), false);
});

test('tampered data or manifest digest is quarantined, not Ready', () => {
  const bundle = createExportBundleV1(BASE);
  const tampered = structuredClone(bundle);
  tampered.payload.data.records[0].amount = 999;
  let caught;
  try { verifyExportBundleV1(tampered, { key: KEY }); } catch (error) { caught = error; }
  assert.equal(caught?.code, 'PAN530_INTEGRITY_DENIED');
  assert.equal(caught?.quarantined, true);
  const incomplete = structuredClone(bundle);
  delete incomplete.manifest;
  assert.throws(() => verifyExportBundleV1(incomplete, { key: KEY }), { code: 'PAN530_BUNDLE_DENIED' });
  assert.throws(() => parseExportBundleV1('{not json'), { code: 'PAN530_CORRUPT' });
});

test('generation and version expectations are enforced at restore', () => {
  const bundle = createExportBundleV1(BASE);
  assert.throws(() => verifyExportBundleV1(bundle, { key: KEY, expectedGeneration: 8 }), { code: 'PAN530_GENERATION_MISMATCH' });
  assert.throws(() => verifyExportBundleV1(bundle, { key: KEY, expectedContractVersion: 'other/v1' }), { code: 'PAN530_VERSION_MISMATCH' });
  assert.throws(() => verifyExportBundleV1(bundle, { key: KEY, expectedRuntimeVersion: 'other/v1' }), { code: 'PAN530_VERSION_MISMATCH' });
  assert.equal(verifyExportBundleV1(bundle, { key: KEY, expectedGeneration: 7, expectedContractVersion: 'pan530.contract/v1', expectedRuntimeVersion: 'pan530.runtime/v1' }).status, 'READY');
});

test('restore refuses a non-empty target and creation rejects non-JSON or key-leaking payloads', () => {
  const target = tmp();
  writeFileSync(path.join(target, 'occupied.txt'), 'x');
  assert.throws(() => restoreExportBundleV1(createExportBundleV1(BASE), { key: KEY, targetDir: target }), { code: 'PAN530_BUNDLE_DENIED' });
  assert.throws(() => createExportBundleV1({ ...BASE, data: { fn: () => 1 } }), { code: 'PAN530_BUNDLE_DENIED' });
  assert.throws(() => createExportBundleV1({ ...BASE, data: { leaked: KEY } }), { code: 'PAN530_BUNDLE_DENIED' });
  assert.throws(() => createExportBundleV1({ ...BASE, generation: 0 }), { code: 'PAN530_BUNDLE_DENIED' });
  assert.throws(() => createExportBundleV1({ ...BASE, key: 'short' }), { code: 'PAN530_KEY_DENIED' });
});

test('reimport with the key rejects forged data plus recomputed manifest digests', () => {
  const target = path.join(tmp(), 'restored');
  restoreExportBundleV1(createExportBundleV1(BASE), { key: KEY, targetDir: target });
  // Feedback probe: forge data.json and rewrite manifest digests to match.
  // Digests alone are self-consistent, so only the stored HMAC can catch it.
  const forged = { records: [{ id: 'r-1', amount: 99999, currency: 'EUR' }, { id: 'r-2', amount: 30, currency: 'EUR' }], warehouse: 'WH-1' };
  writeFileSync(path.join(target, 'data.json'), `${JSON.stringify(forged)}\n`);
  const manifest = JSON.parse(readFileSync(path.join(target, 'manifest.json'), 'utf8'));
  manifest.dataDigest = sha(canonicalJson(forged));
  manifest.payloadDigest = sha(canonicalJson({ data: forged, config: CONFIG }));
  writeFileSync(path.join(target, 'manifest.json'), `${JSON.stringify(manifest)}\n`);
  assert.throws(() => reimportExportBundleV1(target, { key: KEY }), { code: 'PAN530_INTEGRITY_DENIED' });
  assert.throws(() => reimportExportBundleV1(target, { key: 'pan530-local-test-key-9999999999' }), { code: 'PAN530_INTEGRITY_DENIED' });
  // Missing key is quarantined, even for an untouched restore (digest
  // self-consistency alone is not authentication).
  assert.throws(() => reimportExportBundleV1(target), { code: 'PAN530_KEY_DENIED' });
  assert.throws(() => reimportExportBundleV1(target, {}), { code: 'PAN530_KEY_DENIED' });
  assert.throws(() => reimportExportBundleV1(target, { key: 'short' }), { code: 'PAN530_KEY_DENIED' });
  // Deleting the integrity block is corruption, not a valid reimport.
  rmSync(path.join(target, 'integrity.json'));
  assert.throws(() => reimportExportBundleV1(target, { key: KEY }), { code: 'PAN530_CORRUPT' });
});

test('tombstones/retainedBackups must be arrays: string declarations are not split into characters', () => {
  // Feedback AC1: 'ab' used to become ['a','b'] via [...value].
  for (const bad of [{ tombstones: 'ab', deletionStatus: 'TOMBSTONED' }, { retainedBackups: 'backup-x' }, { tombstones: 42 }, { retainedBackups: { id: 'b' } }]) {
    let caught;
    try { createExportBundleV1({ ...BASE, ...bad }); } catch (error) { caught = error; }
    assert.equal(caught?.code, 'PAN530_BUNDLE_DENIED');
    assert.equal(caught?.quarantined, true);
  }
});

test('restore into a regular file target is quarantined PAN530_*, file untouched', () => {
  const dir = tmp();
  const fileTarget = path.join(dir, 'not-a-dir');
  writeFileSync(fileTarget, 'keep-me');
  let caught;
  try { restoreExportBundleV1(createExportBundleV1(BASE), { key: KEY, targetDir: fileTarget }); } catch (error) { caught = error; }
  assert.equal(caught?.code, 'PAN530_BUNDLE_DENIED');
  assert.equal(caught?.quarantined, true);
  assert.equal(readFileSync(fileTarget, 'utf8'), 'keep-me');
});

test('tombstones and retained backups are carried through honestly', () => {
  const bundle = createExportBundleV1({ ...BASE, tombstones: ['r-9'], retainedBackups: ['backup-2026-12-21'], deletionStatus: 'TOMBSTONED' });
  assert.equal(bundle.manifest.deletionStatus, 'TOMBSTONED');
  assert.deepEqual(bundle.manifest.retainedBackups, ['backup-2026-12-21']);
  const target = path.join(tmp(), 'restored');
  restoreExportBundleV1(bundle, { key: KEY, targetDir: target });
  assert.deepEqual(reimportExportBundleV1(target, { key: KEY }).manifest.tombstones, ['r-9']);
  // Claiming a plain delete while tombstones exist, or TOMBSTONED without any, is denied.
  assert.throws(() => createExportBundleV1({ ...BASE, tombstones: ['r-9'], deletionStatus: 'DELETED' }), { code: 'PAN530_BUNDLE_DENIED' });
  assert.throws(() => createExportBundleV1({ ...BASE, deletionStatus: 'TOMBSTONED' }), { code: 'PAN530_BUNDLE_DENIED' });
});
