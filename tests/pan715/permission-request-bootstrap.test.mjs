import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, chmodSync, readFileSync, statSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { nativeFixture527 } from '../pan527/helpers.mjs';
import { createPermissionRequestBootstrapV1, isPermissionRequestBootstrapV1, BOOTSTRAP_EXAMPLE_REQUEST_TYPE_V1 } from '../../src/pan715/permission-request-bootstrap.mjs';

async function fixture({ explicitDenials = [] } = {}) {
  const tls = await nativeFixture527();
  const sessions = tls.gateway.sessionAdapter('tenant-a');
  const stateRoot = mkdtempSync(join(tmpdir(), 'pan715-'));
  chmodSync(stateRoot, 0o700);
  const owner = createPermissionRequestBootstrapV1({ sessions, stateRoot, explicitDenials });
  const issue = (subjectId, role = 'reader') => {
    const issued = sessions.issueOwnerSession({ subjectId, role, expiresAtMs: Date.now() + 600000 });
    return { cookie: issued.cookieHeader, origin: tls.origin };
  };
  const headersA = issue('synthetic:bootstrap-a');
  const headersB = issue('synthetic:bootstrap-b');
  const command = () => ({
    schemaVersion: 'pansphaira.permission-request-bootstrap/request/v1',
    requestTypeId: BOOTSTRAP_EXAMPLE_REQUEST_TYPE_V1.requestTypeId,
    operation: BOOTSTRAP_EXAMPLE_REQUEST_TYPE_V1.operation,
    workloadId: BOOTSTRAP_EXAMPLE_REQUEST_TYPE_V1.workloadId,
    scope: { tenantId: 'tenant-a', ...BOOTSTRAP_EXAMPLE_REQUEST_TYPE_V1.scope },
  });
  return { tls, sessions, stateRoot, owner, issue, headersA, headersB, command,
    async close() { owner.close(); await tls.close(); } };
}
async function use(fn, opts) { const f = await fixture(opts); try { await fn(f); } finally { await f.close(); } }

test('M1-1/M1-2 authenticated no-rights user files and re-reads own PENDING request; no Fachread, idempotent, durable', () => use(async (f) => {
  assert.equal(isPermissionRequestBootstrapV1(f.owner, f.sessions.binding), true);
  assert.equal(isPermissionRequestBootstrapV1({ ...f.owner }, f.sessions.binding), false);
  const elig = f.owner.eligibility(f.headersA);
  assert.equal(elig.requestable, true); assert.equal(elig.reason, 'DEFAULT_DENY_REQUESTABLE');
  assert.equal(elig.authorityGranted, false); assert.equal(elig.fachReads, 0);
  const r1 = f.owner.request(f.headersA, f.command());
  assert.equal(r1.status, 'PENDING'); assert.equal(r1.authorityGranted, false); assert.equal(r1.fachReads, 0);
  assert.equal(r1.businessEffectProduced, false); assert.equal(r1.selfApprovalAllowed, false);
  assert.deepEqual(r1.scope, { tenantId: 'tenant-a', ...BOOTSTRAP_EXAMPLE_REQUEST_TYPE_V1.scope });
  assert.equal(r1.requestedBy.subjectId, 'synthetic:bootstrap-a');
  assert.deepEqual(f.owner.request(f.headersA, f.command()), r1);
  assert.deepEqual(f.owner.read(f.headersA, { requestId: r1.requestId }), r1);
  assert.deepEqual(f.owner.list(f.headersA), [r1]);
  assert.deepEqual(f.owner.list(f.headersB), []);
  const mode = statSync(join(f.stateRoot, 'permission-requests.json')).mode & 0o777;
  assert.equal(mode, 0o600);
  assert.ok(readFileSync(join(f.stateRoot, 'permission-requests.json'), 'utf8').includes(r1.requestId));
  const reopened = createPermissionRequestBootstrapV1({ sessions: f.sessions, stateRoot: f.stateRoot, explicitDenials: [] });
  try { assert.deepEqual(reopened.read(f.headersA, { requestId: r1.requestId }), r1); } finally { reopened.close(); }
}));

test('M1-2 negative: foreign request rejected, forged scope/type/role denied, unauthenticated denied', () => use(async (f) => {
  const r = f.owner.request(f.headersA, f.command());
  assert.throws(() => f.owner.read(f.headersB, { requestId: r.requestId }), /PERMISSION_REQUEST_NOT_OWNED/);
  assert.throws(() => f.owner.read(f.headersA, { requestId: '0'.repeat(64) }), /PERMISSION_REQUEST_NOT_OWNED/);
  assert.throws(() => f.owner.request(f.headersA, { ...f.command(), operation: 'invoice.delete' }), /SCOPE_DENIED/);
  assert.throws(() => f.owner.request(f.headersA, { ...f.command(), scope: { ...f.command().scope, tenantId: 'tenant-b' } }), /SCOPE_DENIED/);
  assert.throws(() => f.owner.request(f.headersA, { ...f.command(), requestTypeId: 'pan715.example.other' }), /SCOPE_DENIED/);
  assert.throws(() => f.owner.request(f.headersA, { ...f.command(), extra: 1 }), /BOOTSTRAP_REQUEST_DENIED/);
  assert.throws(() => f.owner.request({}, f.command()), /HOSTED_SESSION_DENIED/);
  assert.throws(() => f.owner.read(f.headersB, { requestId: r.requestId, role: 'reviewer' }), /BOOTSTRAP_REQUEST_DENIED/);
}));

test('M1-2 explicit denial locks the example type; default-deny stays requestable (other denial does not lock)', () => use(async (f) => {
  assert.throws(() => f.owner.request(f.headersA, f.command()), /PERMISSION_REQUEST_EXPLICITLY_DENIED/);
  assert.equal(f.owner.eligibility(f.headersA).requestable, false);
  assert.equal(f.owner.eligibility(f.headersA).reason, 'EXPLICITLY_DENIED');
  assert.deepEqual(f.owner.list(f.headersA), []);
}, { explicitDenials: ['pan715.example.invoice-read'] }));

test('M1-2 explicit denial by operation or workload also locks the example type', () => use(async (f) => {
  assert.throws(() => f.owner.request(f.headersA, f.command()), /PERMISSION_REQUEST_EXPLICITLY_DENIED/);
  assert.equal(f.owner.eligibility(f.headersA).requestable, false);
  assert.equal(f.owner.eligibility(f.headersA).reason, 'EXPLICITLY_DENIED');
  assert.deepEqual(f.owner.list(f.headersA), []);
}, { explicitDenials: ['erv.invoice.read'] }));

test('M1-2 explicit denial by scope module also locks the example type', () => use(async (f) => {
  assert.throws(() => f.owner.request(f.headersA, f.command()), /PERMISSION_REQUEST_EXPLICITLY_DENIED/);
  assert.equal(f.owner.eligibility(f.headersA).requestable, false);
  assert.equal(f.owner.eligibility(f.headersA).reason, 'EXPLICITLY_DENIED');
  assert.deepEqual(f.owner.list(f.headersA), []);
}, { explicitDenials: ['pan.erv'] }));

test('M1-2 explicit denial by scope resource kind also locks the example type', () => use(async (f) => {
  assert.throws(() => f.owner.request(f.headersA, f.command()), /PERMISSION_REQUEST_EXPLICITLY_DENIED/);
  assert.equal(f.owner.eligibility(f.headersA).requestable, false);
  assert.equal(f.owner.eligibility(f.headersA).reason, 'EXPLICITLY_DENIED');
  assert.deepEqual(f.owner.list(f.headersA), []);
}, { explicitDenials: ['invoice'] }));

test('M1-2 explicit denial of another type does not lock the example type', () => use(async (f) => {
  assert.equal(f.owner.eligibility(f.headersA).requestable, true);
  assert.equal(f.owner.eligibility(f.headersA).reason, 'DEFAULT_DENY_REQUESTABLE');
  assert.equal(f.owner.request(f.headersA, f.command()).status, 'PENDING');
}, { explicitDenials: ['pan715.example.other'] }));

test('M1-1/M1-3 planted symlink store file is UNKNOWN, never followed', () => use(async (f) => {
  f.owner.request(f.headersA, f.command());
  const store = join(f.stateRoot, 'permission-requests.json');
  const victim = join(tmpdir(), 'pan715-victim-' + process.pid + '.json');
  writeFileSync(victim, '{"schemaVersion":"forged"}\n', { mode: 0o600 });
  try {
    unlinkSync(store);
    symlinkSync(victim, store);
    assert.throws(() => f.owner.list(f.headersA), /BOOTSTRAP_STORE_UNKNOWN/);
    assert.throws(() => f.owner.request(f.headersA, f.command()), /BOOTSTRAP_STORE_UNKNOWN/);
  } finally { unlinkSync(victim); }
}));

test('M1-3 no self-approval surface: owner has no decide/approve/grant and status cannot leave PENDING', () => use(async (f) => {
  for (const name of ['decide', 'approve', 'grant', 'execute', 'readFach']) assert.equal(Object.hasOwn(f.owner, name), false, name);
  const r = f.owner.request(f.headersA, f.command());
  assert.equal(f.owner.read(f.headersA, { requestId: r.requestId }).status, 'PENDING');
}));

test('M1-3 constructor requires real protected session adapter and private state root', () => use(async (f) => {
  assert.throws(() => createPermissionRequestBootstrapV1({ sessions: { ...f.sessions }, stateRoot: f.stateRoot, explicitDenials: [] }), /BOOTSTRAP_OWNER_DENIED/);
  assert.throws(() => createPermissionRequestBootstrapV1({ sessions: f.sessions, stateRoot: '/tmp', explicitDenials: [] }), /BOOTSTRAP_STATE_ROOT_DENIED/);
  assert.throws(() => createPermissionRequestBootstrapV1({ sessions: f.sessions, stateRoot: f.stateRoot, explicitDenials: ['BAD ID'] }), /BOOTSTRAP_OWNER_DENIED/);
}));
