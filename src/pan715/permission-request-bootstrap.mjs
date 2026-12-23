// PAN #715 M1: data-free permission-request bootstrap.
// An authenticated principal with no Fachrechte files a request for ONE
// code-owned example type. This owner authenticates through the EXISTING
// protected session adapter only: it receives no native reader, context
// selection, catalog or Fach source, so no Kunden-/Invoice-/other Fachread
// can be triggered. It grants nothing and exposes no decide/approve/grant
// method: the status can only ever be PENDING and erteilung stays with the
// existing legitimated owner. Default-deny (no grant, no explicit denial)
// is requestable; an explicit denial of the example type is locked.
import { createHash, randomBytes } from 'node:crypto';
import { closeSync, fsyncSync, lstatSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { canonicalJson } from '../../dist/packages/contracts/src/canonical-json.js';
import { isProtectedSessionAdapterV1 } from '../pan527/origin-session-adapter.mjs';

export const BOOTSTRAP_EXAMPLE_REQUEST_TYPE_V1 = Object.freeze({
  requestTypeId: 'pan715.example.invoice-read',
  operation: 'erv.invoice.read',
  workloadId: 'pan.erv.view',
  scope: Object.freeze({ moduleId: 'pan.erv', viewId: 'pan.erv.view', resourceKind: 'invoice' }),
});
const SCHEMA = 'pansphaira.permission-request-bootstrap/request/v1';
const STORE_SCHEMA = 'pansphaira.permission-request-bootstrap/store/v1';

const owned = new WeakMap();
const hash = (value) => createHash('sha256').update(typeof value === 'string' ? value : canonicalJson(value)).digest('hex');

function exact(value, keys, code) {
  if (!value || typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype) throw new Error(code);
  const ds = Object.getOwnPropertyDescriptors(value);
  if (Reflect.ownKeys(ds).length !== keys.length || keys.some((k) => !Object.hasOwn(ds, k))
    || Object.values(ds).some((d) => !d.enumerable || !('value' in d) || d.get || d.set)) throw new Error(code);
}
function freeze(value) {
  if (value && typeof value === 'object') { for (const v of Object.values(value)) freeze(v); Object.freeze(value); }
  return value;
}
function privateRoot(path) {
  if (typeof path !== 'string' || !resolve(path).startsWith('/')) throw new Error('BOOTSTRAP_STATE_ROOT_DENIED');
  let stat;
  try { stat = lstatSync(path); } catch { throw new Error('BOOTSTRAP_STATE_ROOT_DENIED'); }
  if (!stat.isDirectory() || stat.isSymbolicLink() || (stat.mode & 0o777) !== 0o700 || stat.uid !== process.getuid()) throw new Error('BOOTSTRAP_STATE_ROOT_DENIED');
  return resolve(path);
}
function expectedScope(binding) {
  return { tenantId: binding.tenantId, ...BOOTSTRAP_EXAMPLE_REQUEST_TYPE_V1.scope };
}

export function createPermissionRequestBootstrapV1(options) {
  exact(options, ['sessions', 'stateRoot', 'explicitDenials'], 'BOOTSTRAP_OWNER_DENIED');
  const { sessions, explicitDenials } = options;
  if (!isProtectedSessionAdapterV1(sessions, sessions?.binding?.tenantId)) throw new Error('BOOTSTRAP_OWNER_DENIED');
  if (!Array.isArray(explicitDenials) || Object.getPrototypeOf(explicitDenials) !== Array.prototype
    || explicitDenials.length > 16
    || explicitDenials.some((v) => typeof v !== 'string' || !/^[a-z][a-z0-9.-]{2,80}$/.test(v))
    || new Set(explicitDenials).size !== explicitDenials.length) throw new Error('BOOTSTRAP_OWNER_DENIED');
  const root = privateRoot(options.stateRoot);
  const file = join(root, 'permission-requests.json');
  const binding = sessions.binding;
  // An explicit denial locks the example type under any of its identifiers:
  // request type, operation, workload, or any scope identifier (module,
  // view, resource kind). A denial naming something else (e.g. a different
  // request type) does not lock this example type.
  const explicitlyDenied = [BOOTSTRAP_EXAMPLE_REQUEST_TYPE_V1.requestTypeId,
    BOOTSTRAP_EXAMPLE_REQUEST_TYPE_V1.operation, BOOTSTRAP_EXAMPLE_REQUEST_TYPE_V1.workloadId,
    BOOTSTRAP_EXAMPLE_REQUEST_TYPE_V1.scope.moduleId,
    BOOTSTRAP_EXAMPLE_REQUEST_TYPE_V1.scope.viewId,
    BOOTSTRAP_EXAMPLE_REQUEST_TYPE_V1.scope.resourceKind]
    .some((id) => explicitDenials.includes(id));
  let closed = false;

  function load() {
    let stat;
    try { stat = lstatSync(file); } catch (e) { if (e.code === 'ENOENT') return { schemaVersion: STORE_SCHEMA, binding, requests: [] }; throw new Error('BOOTSTRAP_STORE_UNKNOWN'); }
    // Never follow a planted symlink or read a store the owner did not write
    // as a private regular file (same standard as the pan527 privateBytes).
    if (stat.isSymbolicLink() || !stat.isFile() || (stat.mode & 0o777) !== 0o600 || stat.uid !== process.getuid()) throw new Error('BOOTSTRAP_STORE_UNKNOWN');
    let parsed;
    try { parsed = JSON.parse(readFileSync(file, 'utf8')); } catch { throw new Error('BOOTSTRAP_STORE_UNKNOWN'); }
    exact(parsed, ['schemaVersion', 'binding', 'requests'], 'BOOTSTRAP_STORE_UNKNOWN');
    if (parsed.schemaVersion !== STORE_SCHEMA || canonicalJson(parsed.binding) !== canonicalJson(binding)
      || !Array.isArray(parsed.requests) || parsed.requests.length > 256) throw new Error('BOOTSTRAP_STORE_UNKNOWN');
    for (const entry of parsed.requests) {
      exact(entry, ['requestId', 'requestTypeId', 'operation', 'workloadId', 'scope', 'requestedBy', 'status', 'createdAtMs', 'authorityGranted', 'businessEffectProduced', 'fachReads'], 'BOOTSTRAP_STORE_UNKNOWN');
      exact(entry.scope, ['tenantId', 'moduleId', 'viewId', 'resourceKind'], 'BOOTSTRAP_STORE_UNKNOWN');
      exact(entry.requestedBy, ['subjectId', 'tenantId', 'instanceId', 'generation'], 'BOOTSTRAP_STORE_UNKNOWN');
      if (!/^[a-f0-9]{64}$/.test(entry.requestId) || entry.status !== 'PENDING' || entry.authorityGranted !== false
        || entry.businessEffectProduced !== false || entry.fachReads !== 0 || !Number.isSafeInteger(entry.createdAtMs)) throw new Error('BOOTSTRAP_STORE_UNKNOWN');
      if (entry.requestTypeId !== BOOTSTRAP_EXAMPLE_REQUEST_TYPE_V1.requestTypeId
        || entry.operation !== BOOTSTRAP_EXAMPLE_REQUEST_TYPE_V1.operation
        || entry.workloadId !== BOOTSTRAP_EXAMPLE_REQUEST_TYPE_V1.workloadId
        || canonicalJson(entry.scope) !== canonicalJson(expectedScope(binding))) throw new Error('BOOTSTRAP_STORE_UNKNOWN');
    }
    return parsed;
  }
  function save(store) {
    const tmp = file + '.' + randomBytes(12).toString('hex') + '.tmp';
    try {
      writeFileSync(tmp, canonicalJson(store) + '\n', { flag: 'wx', mode: 0o600 });
      renameSync(tmp, file);
      const fd = openSync(root, 'r'); try { fsyncSync(fd); } finally { closeSync(fd); }
    } finally { try { unlinkSync(tmp); } catch (e) { if (e.code !== 'ENOENT') throw e; } }
  }

  function principal(headers) {
    if (closed) throw new Error('BOOTSTRAP_CLOSED');
    const p = sessions.authenticate(headers);
    if (p.tenantId !== binding.tenantId || p.instanceId !== binding.instanceId || p.generation !== binding.generation) throw new Error('BOOTSTRAP_SCOPE_DENIED');
    return p;
  }
  function view(entry) {
    return freeze({
      schemaVersion: SCHEMA, requestId: entry.requestId, requestTypeId: entry.requestTypeId,
      operation: entry.operation, workloadId: entry.workloadId, scope: { ...entry.scope },
      requestedBy: { ...entry.requestedBy }, status: entry.status,
      authorityGranted: false, fachReads: 0, businessEffectProduced: false,
      decisionOwner: 'LEGITIMATED_OWNER_ONLY', selfApprovalAllowed: false,
    });
  }
  const owner = Object.freeze({
    eligibility(headers) {
      principal(headers);
      return freeze({
        schemaVersion: 'pansphaira.permission-request-bootstrap/eligibility/v1',
        requestTypeId: BOOTSTRAP_EXAMPLE_REQUEST_TYPE_V1.requestTypeId,
        operation: BOOTSTRAP_EXAMPLE_REQUEST_TYPE_V1.operation,
        workloadId: BOOTSTRAP_EXAMPLE_REQUEST_TYPE_V1.workloadId,
        scope: expectedScope(binding),
        requestable: !explicitlyDenied,
        reason: explicitlyDenied ? 'EXPLICITLY_DENIED' : 'DEFAULT_DENY_REQUESTABLE',
        authorityGranted: false, fachReads: 0,
      });
    },
    request(headers, command) {
      const p = principal(headers);
      exact(command, ['schemaVersion', 'requestTypeId', 'operation', 'workloadId', 'scope'], 'BOOTSTRAP_REQUEST_DENIED');
      exact(command.scope, ['tenantId', 'moduleId', 'viewId', 'resourceKind'], 'BOOTSTRAP_REQUEST_DENIED');
      if (command.schemaVersion !== SCHEMA || command.requestTypeId !== BOOTSTRAP_EXAMPLE_REQUEST_TYPE_V1.requestTypeId
        || command.operation !== BOOTSTRAP_EXAMPLE_REQUEST_TYPE_V1.operation
        || command.workloadId !== BOOTSTRAP_EXAMPLE_REQUEST_TYPE_V1.workloadId
        || canonicalJson(command.scope) !== canonicalJson(expectedScope(binding))) throw new Error('BOOTSTRAP_REQUEST_SCOPE_DENIED');
      if (explicitlyDenied) throw new Error('PERMISSION_REQUEST_EXPLICITLY_DENIED');
      const store = load();
      const requestId = hash({ identityDigest: binding.identityDigest, subjectId: p.subjectId, requestTypeId: command.requestTypeId });
      const existing = store.requests.find((e) => e.requestId === requestId);
      if (existing) return view(existing);
      const entry = {
        requestId, requestTypeId: command.requestTypeId, operation: command.operation, workloadId: command.workloadId,
        scope: { ...command.scope },
        requestedBy: { subjectId: p.subjectId, tenantId: p.tenantId, instanceId: p.instanceId, generation: p.generation },
        status: 'PENDING', createdAtMs: Date.now(), authorityGranted: false, businessEffectProduced: false, fachReads: 0,
      };
      store.requests.push(entry); save(store); return view(entry);
    },
    read(headers, command) {
      const p = principal(headers);
      exact(command, ['requestId'], 'BOOTSTRAP_REQUEST_DENIED');
      if (typeof command.requestId !== 'string' || !/^[a-f0-9]{64}$/.test(command.requestId)) throw new Error('BOOTSTRAP_REQUEST_DENIED');
      const entry = load().requests.find((e) => e.requestId === command.requestId);
      if (!entry || entry.requestedBy.subjectId !== p.subjectId || entry.requestedBy.tenantId !== p.tenantId
        || entry.requestedBy.instanceId !== p.instanceId || entry.requestedBy.generation !== p.generation) throw new Error('PERMISSION_REQUEST_NOT_OWNED');
      return view(entry);
    },
    list(headers) {
      const p = principal(headers);
      return freeze(load().requests
        .filter((e) => e.requestedBy.subjectId === p.subjectId && e.requestedBy.tenantId === p.tenantId
          && e.requestedBy.instanceId === p.instanceId && e.requestedBy.generation === p.generation)
        .sort((a, b) => a.createdAtMs - b.createdAtMs || (a.requestId < b.requestId ? -1 : 1))
        .map(view));
    },
    close() { closed = true; owned.delete(owner); },
  });
  owned.set(owner, binding);
  return owner;
}
export const isPermissionRequestBootstrapV1 = (owner, binding) => {
  const b = owned.get(owner);
  return !!b && canonicalJson(b) === canonicalJson(binding);
};
