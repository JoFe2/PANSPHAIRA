import test from 'node:test';
import assert from 'node:assert/strict';
import { createRouterArgsSpecialistV1, ROUTER_ARGS_FORBIDDEN_KEYS_V1 } from '../../src/pan548/router-args-specialist-v1.mjs';

const specialist = createRouterArgsSpecialistV1();
const resolver = (refId) => refId === 'synthetic:doc:1' ? { refId, objectId: 'synthetic-object-1', targetId: 'synthetic-target-1', revision: 7 } : null;
let calls = 0;
const countingAdapter = (value) => () => { calls++; return value; };
const base = (over = {}) => ({
  schemaVersion: 'pansphaira.router-args/request/v1',
  requestId: 'router-args:0123456789abcdef0123456789abcdef',
  context: { leaseId: 'lease-1', expiresAtMs: 2000, contextRevision: 3, sourceRevision: 7, maxAdapterCalls: 1, maxEffortUnits: 2, usedEffortUnits: 0 },
  field: { fieldId: 'note', kind: 'FREE_TEXT', schema: { type: 'string', maxLength: 40 } },
  knownCompleteCandidates: [],
  measuredNeed: { failedBaselineAttempts: 2, threshold: 2, measuredAtRevision: 7 },
  specialistEnabled: true,
  adapter: countingAdapter({ value: 'synthetic allowed value' }),
  resolver,
  nowMs: 1000, ...over,
});

test('AC01 baseline: known complete candidate wins, specialist never called', () => {
  calls = 0;
  const r = specialist.resolve(base({ knownCompleteCandidates: [{ value: 'baseline value', binding: { revision: 7 } }] }));
  assert.equal(r.outcome, 'PREVIEW'); assert.equal(r.specialistUsed, false); assert.equal(r.adapterCalls, 0); assert.equal(calls, 0);
  assert.equal(r.value, 'baseline value'); assert.equal(r.executionAuthorityGranted, false); assert.equal(r.sendGrant, false);
});
test('AC01 positive: measured need + valid free value -> same safe preview', () => {
  calls = 0;
  const r = specialist.resolve(base());
  assert.equal(r.outcome, 'PREVIEW'); assert.equal(r.specialistUsed, true); assert.equal(r.adapterCalls, 1); assert.equal(calls, 1);
  assert.equal(r.value, 'synthetic allowed value'); assert.equal(r.businessEffectProduced, false); assert.equal(r.draftGrant, false); assert.equal(r.builderGrant, false);
});
test('AC01 disabled specialist stays usable via baseline; no need -> CLARIFY, no guess', () => {
  const r = specialist.resolve(base({ specialistEnabled: false, adapter: null }));
  assert.equal(r.outcome, 'CLARIFY'); assert.equal(r.route, 'MAIN'); assert.equal(r.value, null); assert.equal(r.adapterCalls, 0);
  const r2 = specialist.resolve(base({ measuredNeed: null }));
  assert.equal(r2.outcome, 'CLARIFY'); assert.equal(r2.reason, 'MEASURED_NEED_MISSING_OR_STALE');
  const r3 = specialist.resolve(base({ measuredNeed: { failedBaselineAttempts: 1, threshold: 2, measuredAtRevision: 7 } }));
  assert.equal(r3.outcome, 'CLARIFY');
});
test('AC02 foreign/stale reference rejected; allowed resolver binding required', () => {
  const refReq = (adapter, over = {}) => base({ field: { fieldId: 'doc', kind: 'REFERENCE', schema: { type: 'string' } }, adapter, ...over });
  const ok = specialist.resolve(refReq(countingAdapter({ refId: 'synthetic:doc:1' })));
  assert.equal(ok.outcome, 'PREVIEW'); assert.deepEqual(ok.binding, { refId: 'synthetic:doc:1', objectId: 'synthetic-object-1', targetId: 'synthetic-target-1', revision: 7 });
  assert.equal(specialist.resolve(refReq(countingAdapter({ refId: 'foreign:doc:99' }))).reason, 'PROPOSAL_UNRESOLVED');
  const stale = specialist.resolve(refReq(countingAdapter({ refId: 'synthetic:doc:1' }), { context: { ...base().context, sourceRevision: 8 } }));
  // measured need pinned to revision 7, so stale need -> CLARIFY before adapter
  assert.equal(stale.outcome, 'CLARIFY');
});
test('AC02 free role / policy / credential / route arguments are forbidden', () => {
  for (const bad of [{ value: 'x', role: 'admin' }, { value: 'x', policyRef: 'p' }, { value: 'x', credential: 'c' }, { value: 'x', modelRoute: 'm' }, { value: 'x', publisher: 'p' }, { value: 'x', capabilities: ['send'] }]) {
    const r = specialist.resolve(base({ adapter: countingAdapter(bad) }));
    assert.equal(r.outcome, 'CLARIFY', JSON.stringify(bad)); assert.equal(r.reason, 'PROPOSAL_FORBIDDEN_KEYS');
  }
  assert.ok(ROUTER_ARGS_FORBIDDEN_KEYS_V1.includes('role') && ROUTER_ARGS_FORBIDDEN_KEYS_V1.includes('policy'));
});
test('AC02 schema violations (length, enum, type) -> CLARIFY, no retry', () => {
  calls = 0;
  assert.equal(specialist.resolve(base({ adapter: countingAdapter({ value: 'x'.repeat(41) }) })).reason, 'PROPOSAL_SCHEMA_INVALID');
  assert.equal(specialist.resolve(base({ adapter: countingAdapter({ value: 42 }) })).reason, 'PROPOSAL_SCHEMA_INVALID');
  assert.equal(specialist.resolve(base({ field: { fieldId: 'k', kind: 'FREE_TEXT', schema: { type: 'string', enum: ['a'] } }, adapter: countingAdapter({ value: 'b' }) })).reason, 'PROPOSAL_SCHEMA_INVALID');
  assert.equal(calls, 3); // exactly one call per request
});
test('AC03 lease, stale revision and budget are consumed from context', () => {
  assert.equal(specialist.resolve(base({ nowMs: 2000 })).reason, 'LEASE_EXPIRED');
  assert.equal(specialist.resolve(base({ context: { ...base().context, usedEffortUnits: 2 } })).reason, 'BUDGET_EXHAUSTED');
  assert.equal(specialist.resolve(base({ context: { ...base().context, maxAdapterCalls: 0 } })).reason, 'BUDGET_EXHAUSTED');
  assert.throws(() => specialist.resolve(base({ extra: 1 })), /ROUTER_ARGS_REQUEST_DENIED/);
  assert.throws(() => specialist.resolve(base({ context: { ...base().context, leaseId: 'x', bogus: 1 } })), /ROUTER_ARGS_CONTEXT_DENIED/);
});
test('AC02 regression: REFERENCE proposals are schema-validated before resolver', () => {
  let resolverCalls = 0;
  const countingResolver = (refId) => { resolverCalls++; return resolver(refId); };
  const req = (adapter, over = {}) => base({ field: { fieldId: 'doc', kind: 'REFERENCE', schema: { type: 'string', pattern: '^synthetic:', maxLength: 10 } }, adapter, resolver: countingResolver, ...over });
  // Length 15 and pattern ok, but exceeds maxLength 10: must not reach resolver.
  const r = specialist.resolve(req(countingAdapter({ refId: 'synthetic:doc:1' })));
  assert.equal(r.outcome, 'CLARIFY'); assert.equal(r.reason, 'PROPOSAL_SCHEMA_INVALID'); assert.equal(resolverCalls, 0);
  // Pattern violation likewise.
  assert.equal(specialist.resolve(req(countingAdapter({ refId: 'foreign:1' }))).reason, 'PROPOSAL_SCHEMA_INVALID');
  assert.equal(resolverCalls, 0);
});
test('AC02 regression: known REFERENCE candidate requires objectId and schema match', () => {
  const req = (candidates, over = {}) => base({ field: { fieldId: 'doc', kind: 'REFERENCE', schema: { type: 'string', pattern: '^synthetic:' } }, knownCompleteCandidates: candidates, measuredNeed: null, specialistEnabled: false, adapter: null, ...over });
  assert.equal(specialist.resolve(req([{ value: 'synthetic:doc:1', binding: { refId: 'synthetic:doc:1', revision: 7 } }])).outcome, 'CLARIFY');
  const ok = specialist.resolve(req([{ value: 'synthetic:doc:1', binding: { refId: 'synthetic:doc:1', objectId: 'synthetic-object-1', targetId: 'synthetic-target-1', revision: 7 } }]));
  assert.equal(ok.outcome, 'PREVIEW'); assert.equal(ok.specialistUsed, false); assert.equal(ok.adapterCalls, 0);
});
test('AC02 regression: invalid pattern is a clean schema denial, never SyntaxError', () => {
  assert.throws(() => specialist.resolve(base({ field: { fieldId: 'k', kind: 'FREE_TEXT', schema: { type: 'string', pattern: '[' } } })), /ROUTER_ARGS_SCHEMA_DENIED/);
});
test('AC03 regression: malformed measuredNeed clarifies instead of throwing', () => {
  calls = 0;
  for (const bad of ['2', { failedBaselineAttempts: 2 }, { failedBaselineAttempts: 2, threshold: 2, measuredAtRevision: 7, extra: 1 }]) {
    const r = specialist.resolve(base({ measuredNeed: bad }));
    assert.equal(r.outcome, 'CLARIFY'); assert.equal(r.reason, 'MEASURED_NEED_MISSING_OR_STALE'); assert.equal(r.route, 'MAIN');
  }
  assert.equal(calls, 0);
});
test('AC02 regression: malformed proposal shape clarifies instead of throwing', () => {
  assert.equal(specialist.resolve(base({ adapter: countingAdapter({ value: 'x', extra: 1 }) })).reason, 'PROPOSAL_SCHEMA_INVALID');
});
test('AC03 regression: malformed known candidates clarify, never throw; junk FREE_TEXT binding rejected', () => {
  for (const bad of [[{ value: 'x' }], [{ value: 'x', binding: { revision: 999 } }], ['junk'], [{ value: 'x', binding: { revision: 7, junk: 1 } }], [{ value: 'x', binding: { revision: 7, role: 'admin' } }], [{ value: 'x', binding: { revision: 7, objectId: 42 } }]]) {
    const r = specialist.resolve(base({ knownCompleteCandidates: bad, measuredNeed: null, specialistEnabled: false, adapter: null }));
    assert.equal(r.outcome, 'CLARIFY', JSON.stringify(bad)); assert.equal(r.route, 'MAIN'); assert.equal(r.value, null);
  }
  const ok = specialist.resolve(base({ knownCompleteCandidates: [{ value: 'ok', binding: { revision: 7, objectId: 'synthetic-object-1' } }], measuredNeed: null, specialistEnabled: false, adapter: null }));
  assert.equal(ok.outcome, 'PREVIEW'); assert.equal(ok.specialistUsed, false);
  // A valid candidate after a malformed one still wins without the specialist.
  const after = specialist.resolve(base({ knownCompleteCandidates: [{ value: 'x' }, { value: 'second', binding: { revision: 7 } }] }));
  assert.equal(after.outcome, 'PREVIEW'); assert.equal(after.value, 'second'); assert.equal(after.adapterCalls, 0);
});
test('AC03 regression: lease/budget gate the known-candidate baseline too', () => {
  calls = 0;
  const cand = [{ value: 'baseline value', binding: { revision: 7 } }];
  const expired = specialist.resolve(base({ knownCompleteCandidates: cand, nowMs: 2000, measuredNeed: null, specialistEnabled: false, adapter: null }));
  assert.equal(expired.outcome, 'CLARIFY'); assert.equal(expired.reason, 'LEASE_EXPIRED'); assert.equal(expired.value, null);
  const expired2 = specialist.resolve(base({ knownCompleteCandidates: cand, nowMs: 9999, measuredNeed: null, specialistEnabled: false, adapter: null }));
  assert.equal(expired2.reason, 'LEASE_EXPIRED');
  for (const used of [2, 99]) {
    const r = specialist.resolve(base({ knownCompleteCandidates: cand, context: { ...base().context, usedEffortUnits: used }, measuredNeed: null, specialistEnabled: false, adapter: null }));
    assert.equal(r.outcome, 'CLARIFY'); assert.equal(r.reason, 'BUDGET_EXHAUSTED'); assert.equal(r.value, null);
  }
  assert.equal(calls, 0);
  // Within lease and budget, the baseline still previews.
  const ok = specialist.resolve(base({ knownCompleteCandidates: cand, measuredNeed: null, specialistEnabled: false, adapter: null }));
  assert.equal(ok.outcome, 'PREVIEW'); assert.equal(ok.value, 'baseline value');
});
test('AC04 qualification measures synthetic cases without training/provider', () => {
  const q = specialist.qualify('synthetic-profile-1', [
    { request: base(), expectOutcome: 'PREVIEW' },
    { request: base({ measuredNeed: null }), expectOutcome: 'CLARIFY' },
    { request: base({ adapter: countingAdapter({ value: 'x'.repeat(41) }) }), expectOutcome: 'PREVIEW' }, // fails on purpose
  ]);
  assert.equal(q.cases, 3); assert.equal(q.passed, 2); assert.equal(q.failed, 1);
  assert.equal(q.requiresTraining, false); assert.equal(q.requiresExternalProvider, false);
  assert.equal(q.requiresModelFamily, false); assert.equal(q.executionOwner, 'pan575'); assert.equal(q.overallClosedBlocker, false);
  assert.equal(q.failures[0].actual, 'CLARIFY');
});
