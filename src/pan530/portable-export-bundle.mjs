// PAN530 — portable export bundle with checkpoint manifest.
//
// Bundle-level slice of #530: a synthetic data + configuration store is
// exported as one self-contained, keyed-integrity bundle whose manifest binds
// payload digests, contract/runtime versions and generation. Restore works
// ONLY from the bundle bytes into a fresh, empty target directory — it never
// reads an origin store. Corruption, missing/wrong keys, version or
// generation mismatch, or an incomplete bundle is quarantined, never Ready.
// The key is never stored in or derivable from the bundle. Tombstone and
// retained-backup declarations are carried through honestly: a retained
// backup is not claimed deleted, and a tombstone is not claimed purged.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync, readFileSync } from 'node:fs';
import path from 'node:path';

export const PAN530_EXPORT_BUNDLE_SCHEMA_V1 = 'pansphaira.portable-export-bundle/v1';
export const PAN530_CHECKPOINT_MANIFEST_SCHEMA_V1 = 'pansphaira.checkpoint-manifest/v1';
export const PAN530_DELETION_STATUSES_V1 = Object.freeze(['NONE', 'TOMBSTONED', 'DELETED']);

const VERSION_PATTERN = /^[a-z][a-z0-9._/-]{0,63}$/;
const HEX64 = /^[a-f0-9]{64}$/;

export function fail(code, detail) {
  const error = new Error(detail ? `${code}: ${detail}` : code);
  error.code = code;
  if (detail) error.quarantined = true;
  throw error;
}

export function canonicalJson(value) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) fail('PAN530_BUNDLE_DENIED', 'non-finite number');
    return JSON.stringify(value);
  }
  if (!Array.isArray(value) && typeof value !== 'object') fail('PAN530_BUNDLE_DENIED', 'non-JSON value');
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (Object.getPrototypeOf(value) !== Object.prototype) fail('PAN530_BUNDLE_DENIED', 'non-plain object');
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(',')}}`;
}

const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
const isStringList = (v) => Array.isArray(v) && v.every((x) => typeof x === 'string' && x.length >= 1 && x.length <= 256);

function requireKey(key) {
  if (typeof key !== 'string' || key.length < 16 || key.length > 4096) fail('PAN530_KEY_DENIED', 'missing or invalid integrity key');
}

function assertJsonValue(value, label) {
  try { canonicalJson(value); } catch (error) { fail('PAN530_BUNDLE_DENIED', `${label} is not finite plain JSON`); }
  if (value === undefined) fail('PAN530_BUNDLE_DENIED', `${label} is undefined`);
}

export function validateManifestShape(manifest) {
  if (!isPlain(manifest) || manifest.schemaVersion !== PAN530_CHECKPOINT_MANIFEST_SCHEMA_V1) fail('PAN530_BUNDLE_DENIED', 'manifest schema');
  if (!VERSION_PATTERN.test(manifest.contractVersion ?? '') || !VERSION_PATTERN.test(manifest.runtimeVersion ?? '')) fail('PAN530_BUNDLE_DENIED', 'versions');
  if (!Number.isSafeInteger(manifest.generation) || manifest.generation < 1) fail('PAN530_BUNDLE_DENIED', 'generation');
  if (typeof manifest.exportedAt !== 'string' || Number.isNaN(Date.parse(manifest.exportedAt))) fail('PAN530_BUNDLE_DENIED', 'exportedAt');
  for (const field of ['dataDigest', 'configDigest', 'payloadDigest']) if (!HEX64.test(manifest[field] ?? '')) fail('PAN530_BUNDLE_DENIED', field);
  if (!isStringList(manifest.tombstones) || new Set(manifest.tombstones).size !== manifest.tombstones.length) fail('PAN530_BUNDLE_DENIED', 'tombstones');
  if (!isStringList(manifest.retainedBackups) || new Set(manifest.retainedBackups).size !== manifest.retainedBackups.length) fail('PAN530_BUNDLE_DENIED', 'retainedBackups');
  if (!PAN530_DELETION_STATUSES_V1.includes(manifest.deletionStatus)) fail('PAN530_BUNDLE_DENIED', 'deletionStatus');
  // Honesty: tombstones present means the deletion claim is at most TOMBSTONED.
  if (manifest.tombstones.length > 0 && manifest.deletionStatus !== 'TOMBSTONED') fail('PAN530_BUNDLE_DENIED', 'tombstones require TOMBSTONED');
  if (manifest.tombstones.length === 0 && manifest.deletionStatus === 'TOMBSTONED') fail('PAN530_BUNDLE_DENIED', 'TOMBSTONED without tombstones');
}

export function createExportBundleV1({ data, config, contractVersion, runtimeVersion, generation, exportedAt, tombstones = [], retainedBackups = [], deletionStatus = 'NONE', key } = {}) {
  requireKey(key);
  // Declarations must be actual arrays: spreading a string would silently
  // split it into single characters and accept a forged manifest.
  if (!Array.isArray(tombstones) || !Array.isArray(retainedBackups)) fail('PAN530_BUNDLE_DENIED', 'tombstones and retainedBackups must be arrays');
  assertJsonValue(data, 'data');
  assertJsonValue(config, 'config');
  if (!isPlain(data) || !isPlain(config)) fail('PAN530_BUNDLE_DENIED', 'data/config must be plain objects');
  if (!VERSION_PATTERN.test(contractVersion ?? '') || !VERSION_PATTERN.test(runtimeVersion ?? '')) fail('PAN530_BUNDLE_DENIED', 'versions');
  if (!Number.isSafeInteger(generation) || generation < 1) fail('PAN530_BUNDLE_DENIED', 'generation');
  if (typeof exportedAt !== 'string' || Number.isNaN(Date.parse(exportedAt))) fail('PAN530_BUNDLE_DENIED', 'exportedAt');
  const manifest = {
    schemaVersion: PAN530_CHECKPOINT_MANIFEST_SCHEMA_V1,
    contractVersion, runtimeVersion, generation, exportedAt,
    dataDigest: sha256(canonicalJson(data)),
    configDigest: sha256(canonicalJson(config)),
    payloadDigest: sha256(canonicalJson({ data, config })),
    tombstones: [...tombstones], retainedBackups: [...retainedBackups], deletionStatus,
  };
  validateManifestShape(manifest);
  const payload = { data: structuredClone(data), config: structuredClone(config) };
  const integrity = createHmac('sha256', key).update(canonicalJson({ manifest, payload })).digest('hex');
  const bundle = { schemaVersion: PAN530_EXPORT_BUNDLE_SCHEMA_V1, manifest, payload, integrity: { algorithm: 'hmac-sha256', digest: integrity } };
  // The key must never leak into the serialized export, even via payload data.
  if (JSON.stringify(bundle).includes(key)) fail('PAN530_BUNDLE_DENIED', 'key material present in export');
  return bundle;
}

export function verifyExportBundleV1(bundle, { key, expectedGeneration, expectedContractVersion, expectedRuntimeVersion } = {}) {
  requireKey(key);
  if (!isPlain(bundle) || bundle.schemaVersion !== PAN530_EXPORT_BUNDLE_SCHEMA_V1) fail('PAN530_BUNDLE_DENIED', 'bundle schema');
  if (!isPlain(bundle.manifest) || !isPlain(bundle.payload) || !isPlain(bundle.integrity)) fail('PAN530_BUNDLE_DENIED', 'incomplete bundle');
  if (!HEX64.test(bundle.integrity.digest ?? '') || bundle.integrity.algorithm !== 'hmac-sha256') fail('PAN530_BUNDLE_DENIED', 'integrity block');
  validateManifestShape(bundle.manifest);
  if (!isPlain(bundle.payload.data) || !isPlain(bundle.payload.config)) fail('PAN530_BUNDLE_DENIED', 'payload');
  const expected = createHmac('sha256', key).update(canonicalJson({ manifest: bundle.manifest, payload: bundle.payload })).digest('hex');
  if (!timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(bundle.integrity.digest, 'hex'))) fail('PAN530_INTEGRITY_DENIED', 'digest mismatch');
  if (bundle.manifest.dataDigest !== sha256(canonicalJson(bundle.payload.data))
    || bundle.manifest.configDigest !== sha256(canonicalJson(bundle.payload.config))
    || bundle.manifest.payloadDigest !== sha256(canonicalJson(bundle.payload))) fail('PAN530_INTEGRITY_DENIED', 'manifest digest mismatch');
  if (expectedGeneration !== undefined && bundle.manifest.generation !== expectedGeneration) fail('PAN530_GENERATION_MISMATCH', 'generation');
  if (expectedContractVersion !== undefined && bundle.manifest.contractVersion !== expectedContractVersion) fail('PAN530_VERSION_MISMATCH', 'contractVersion');
  if (expectedRuntimeVersion !== undefined && bundle.manifest.runtimeVersion !== expectedRuntimeVersion) fail('PAN530_VERSION_MISMATCH', 'runtimeVersion');
  return { status: 'READY', manifest: structuredClone(bundle.manifest) };
}

export function parseExportBundleV1(text) {
  let bundle;
  try { bundle = JSON.parse(text); } catch { fail('PAN530_CORRUPT', 'unparsable bundle'); }
  if (!isPlain(bundle)) fail('PAN530_CORRUPT', 'bundle is not an object');
  return bundle;
}

// Restores ONLY from bundle bytes into a fresh target directory. Never reads
// an origin store: there is no source parameter. On any verification failure
// nothing is written and the error carries quarantined:true. The HMAC
// integrity block is written alongside the files (integrity.json, 0600) so
// reimport can bind the restored files to THIS bundle instead of rebuilding
// a self-consistent bundle from whatever is on disk.
export function restoreExportBundleV1(bundle, { key, targetDir, expectedGeneration, expectedContractVersion, expectedRuntimeVersion } = {}) {
  if (typeof targetDir !== 'string' || targetDir.length === 0) fail('PAN530_BUNDLE_DENIED', 'targetDir');
  const { manifest } = verifyExportBundleV1(bundle, { key, expectedGeneration, expectedContractVersion, expectedRuntimeVersion });
  if (existsSync(targetDir)) {
    // A regular file / symlink as target is a quarantined denial, never a
    // raw ENOTDIR from readdirSync.
    let stat;
    try { stat = lstatSync(targetDir); } catch { fail('PAN530_BUNDLE_DENIED', 'target directory is not accessible'); }
    if (stat.isSymbolicLink() || !stat.isDirectory()) fail('PAN530_BUNDLE_DENIED', 'target is not a directory');
    let entries;
    try { entries = readdirSync(targetDir); } catch { fail('PAN530_BUNDLE_DENIED', 'target directory is not readable'); }
    if (entries.length !== 0) fail('PAN530_BUNDLE_DENIED', 'target directory is not fresh');
  }
  try {
    mkdirSync(targetDir, { recursive: true });
    writeFileSync(path.join(targetDir, 'data.json'), `${canonicalJson(bundle.payload.data)}\n`, { mode: 0o600 });
    writeFileSync(path.join(targetDir, 'config.json'), `${canonicalJson(bundle.payload.config)}\n`, { mode: 0o600 });
    writeFileSync(path.join(targetDir, 'manifest.json'), `${canonicalJson(manifest)}\n`, { mode: 0o600 });
    writeFileSync(path.join(targetDir, 'integrity.json'), `${canonicalJson(bundle.integrity)}\n`, { mode: 0o600 });
  } catch (error) {
    if (error?.code?.startsWith('PAN530_')) throw error;
    fail('PAN530_BUNDLE_DENIED', 'target directory could not be written');
  }
  return { status: 'RESTORED', manifest, files: ['data.json', 'config.json', 'manifest.json', 'integrity.json'] };
}

export function reimportExportBundleV1(targetDir, { key } = {}) {
  // The key is mandatory: without the HMAC only self-consistency of the
  // on-disk digests could be checked, and a forged data.json with
  // recomputed manifest digests would pass. Missing key is quarantined.
  requireKey(key);
  if (typeof targetDir !== 'string' || !existsSync(targetDir)) fail('PAN530_BUNDLE_DENIED', 'target directory missing');
  let manifest, data, config, integrity;
  try {
    manifest = JSON.parse(readFileSync(path.join(targetDir, 'manifest.json'), 'utf8'));
    data = JSON.parse(readFileSync(path.join(targetDir, 'data.json'), 'utf8'));
    config = JSON.parse(readFileSync(path.join(targetDir, 'config.json'), 'utf8'));
    integrity = JSON.parse(readFileSync(path.join(targetDir, 'integrity.json'), 'utf8'));
  } catch { fail('PAN530_CORRUPT', 'restored files unreadable or integrity block missing'); }
  validateManifestShape(manifest);
  if (!isPlain(integrity) || integrity.algorithm !== 'hmac-sha256' || !HEX64.test(integrity.digest ?? '')) fail('PAN530_BUNDLE_DENIED', 'integrity block missing or malformed');
  if (sha256(canonicalJson(data)) !== manifest.dataDigest || sha256(canonicalJson(config)) !== manifest.configDigest
    || sha256(canonicalJson({ data, config })) !== manifest.payloadDigest) fail('PAN530_INTEGRITY_DENIED', 'restored digest mismatch');
  if (key !== undefined) {
    // Authoritative check: recompute the ORIGINAL bundle HMAC over the files
    // as read from disk and compare against the stored integrity block.
    // Rebuilding a bundle from the on-disk payload would only prove the
    // files are self-consistent, so it is never used as the proof.
    requireKey(key);
    const expected = createHmac('sha256', key).update(canonicalJson({ manifest, payload: { data, config } })).digest('hex');
    if (!timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(integrity.digest, 'hex'))) fail('PAN530_INTEGRITY_DENIED', 'restored integrity mismatch (tampered or forged manifest)');
  }
  return { status: 'REIMPORTED', manifest, data, config };
}
