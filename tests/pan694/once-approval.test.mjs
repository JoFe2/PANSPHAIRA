import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, rmSync, existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createOnceApproval, OnceApprovalRegistry, authorizeOfferOnce, gatedLocalOfferProvider} from '../../src/pan694/once-approval-v1.mjs';
import {offerAction, checkLine} from '../../src/pan704/local-offer-line-v1.mjs';

const ACTOR = 'agent:admin-ai-poc';
const TENANT = 'panskys-zoo-demo';
const REPLAY = 'admin-ai:poc:offer:' + 'a'.repeat(40);
const action = () => offerAction(REPLAY);
function registryFor(act = action()) {
  const r = new OnceApprovalRegistry();
  const approval = createOnceApproval({approvalId: 'approval-1', actor: ACTOR, tenant: TENANT, action: act, issuedAtMs: 100, expiresAtMs: 1000, nonce: '1'.repeat(32)});
  r.issue(approval);
  return r;
}

test('once approval authorizes the exact typed offer action exactly once, with real readback', () => {
  const root = mkdtempSync(join(tmpdir(), 'pan694-'));
  try {
    const r = registryFor();
    const token = authorizeOfferOnce({registry: r, approvalId: 'approval-1', action: action(), actor: ACTOR, tenant: TENANT, nowMs: 500});
    r.assertDispatchable(token);
    const provider = gatedLocalOfferProvider(root, r);
    const result = provider.mutate(action(), token);
    assert.equal(result.id, 'SYN-OFFER-01/1');
    const line = provider.readback(action());
    checkLine(action(), line);
    assert.ok(existsSync(join(root, 'offer-draft-line-v1.json')));
    // Second use of the same approval, a forged token, and reusing the
    // already-redeemed token are denied.
    assert.throws(() => authorizeOfferOnce({registry: r, approvalId: 'approval-1', action: action(), actor: ACTOR, tenant: TENANT, nowMs: 500}), /ALREADY_CONSUMED/);
    assert.throws(() => r.assertDispatchable({...token}), /TOKEN_DENIED/);
    assert.throws(() => provider.mutate(action(), token), /ALREADY_DISPATCHED/);
  } finally { rmSync(root, {recursive: true, force: true}); }
});

test('gated provider denies mutation without a token, with a forged or wrong-action token, and writes nothing', () => {
  const root = mkdtempSync(join(tmpdir(), 'pan694-'));
  try {
    const r = registryFor();
    const provider = gatedLocalOfferProvider(root, r);
    assert.throws(() => provider.mutate(action()), /TOKEN_DENIED/);
    assert.throws(() => provider.mutate(action(), {schemaVersion: 'pansphaira.agent-recorder/once-consumption/v1', approvalId: 'approval-1', actionDigest: 'f'.repeat(64), replayKey: REPLAY, consumedAtMs: 500, executionAuthorityGranted: false}), /TOKEN_DENIED/);
    assert.ok(!existsSync(join(root, 'offer-draft-line-v1.json')));
    // Token minted for one replayKey must not dispatch a different action.
    const other = offerAction('admin-ai:poc:offer:' + 'b'.repeat(40));
    const otherRegistry = registryFor(other);
    const token = authorizeOfferOnce({registry: otherRegistry, approvalId: 'approval-1', action: other, actor: ACTOR, tenant: TENANT, nowMs: 500});
    assert.throws(() => gatedLocalOfferProvider(root, otherRegistry).mutate(action(), token), /ACTION_DENIED/);
    assert.ok(!existsSync(join(root, 'offer-draft-line-v1.json')));
    // Reads stay available without a token and report the absence honestly.
    assert.equal(provider.readback(action()), null);
  } finally { rmSync(root, {recursive: true, force: true}); }
});

test('negatives: changed action, foreign tenant/actor, expired, historical, duplicate replayKey', () => {
  const r = registryFor();
  assert.throws(() => authorizeOfferOnce({registry: r, approvalId: 'approval-1', action: offerAction('admin-ai:poc:offer:' + 'b'.repeat(40)), actor: ACTOR, tenant: TENANT, nowMs: 500}), /ACTION_DIGEST_DENIED/);
  assert.throws(() => authorizeOfferOnce({registry: r, approvalId: 'approval-1', action: action(), actor: 'agent:other', tenant: TENANT, nowMs: 500}), /ACTOR_OR_TENANT/);
  assert.throws(() => authorizeOfferOnce({registry: r, approvalId: 'approval-1', action: action(), actor: ACTOR, tenant: 'other-tenant', nowMs: 500}), /ACTOR_OR_TENANT/);
  assert.throws(() => authorizeOfferOnce({registry: r, approvalId: 'approval-1', action: action(), actor: ACTOR, tenant: TENANT, nowMs: 1000}), /EXPIRED/);
  assert.throws(() => authorizeOfferOnce({registry: r, approvalId: 'approval-1', action: action(), actor: ACTOR, tenant: TENANT, nowMs: 99}), /NOT_YET_VALID/);
  assert.throws(() => authorizeOfferOnce({registry: r, approvalId: 'nope', action: action(), actor: ACTOR, tenant: TENANT, nowMs: 500}), /UNKNOWN/);
  // A non-canonical action (extra field) fails the pan704 typed check before any approval is consumed.
  assert.throws(() => authorizeOfferOnce({registry: r, approvalId: 'approval-1', action: {...action(), extra: 1}, actor: ACTOR, tenant: TENANT, nowMs: 500}), /OFFER_ACTION_DENIED/);
});

test('invisible/format characters and whitespace inside blocked prefixes are not approvers (CP1)', () => {
  const blocked = [
    'owner\u200B:local', 'model\u200B:gpt', 'browser-profile\u200B:x',
    'owner\u00AD:local', 'model\u200C:gpt', '\u200Bowner:local',
    'owner\uFEFF:local', 'model\uFEFF:gpt', 'o\u2060wner:local',
    'owner :local', 'owner\t:local', '\uFF4F\uFF57\uFF4E\uFF45\uFF52:local',
    // Fullwidth colon U+FF1A (NFKC -> ':'): split must happen after NFKC.
    '\uFF4F\uFF57\uFF4E\uFF45\uFF52\uFF1Alocal', '\uFF4D\uFF4F\uFF44\uFF45\uFF4C\uFF1Agpt',
    'OWNER\uFF1Alocal', 'model\uFF1Agpt', 'browser-profile\uFF1Alocal',
    'owner\uFF1A local', 'owner\u3000:local', // fullwidth space -> whitespace
    // Combining marks inside a blocked word must not hide it.
    'o\u0301wner:local', 'm\u0301odel:gpt', 'browser\u0301-profile:local',
    // Separator variant between the parts of browser-profile.
    'browser\uFF1Dprofile:local',
    // Separators interleaved inside a blocked word itself: the first
    // fragment alone ("b") is not blocked, only the alnum-collapsed
    // headAlnum form is. 'browser' was missing from that list (feedback).
    'b r o w s e r:x', 'b.r.o.w.s.e.r:x', 'b\tr\no\vw\rs\re\tr:x',
    'o w n e r:local', 'm o d e l:gpt', 'b r o w s e r p r o f i l e:x',
    'B R O W S E R:x', 'b\u3000r\u3000o\u3000w\u3000s\u3000e\u3000r:x',
    'agent\u200B:admin-ai-poc', // invisible char in a non-blocked actor too
  ];
  for (const actor of blocked) {
    assert.throws(() => createOnceApproval({approvalId: 'x', actor, tenant: TENANT, action: action(), issuedAtMs: 1, expiresAtMs: 2, nonce: '2'.repeat(32)}), /INVALID_DENIED/, JSON.stringify(actor));
  }
  // A plain legitimate approver still passes.
  assert.doesNotThrow(() => createOnceApproval({approvalId: 'ok', actor: ACTOR, tenant: TENANT, action: action(), issuedAtMs: 1, expiresAtMs: 2, nonce: '2'.repeat(32)}));
});

test('same nonce for a different approvalId is denied within one registry (CP7)', () => {
  const r = new OnceApprovalRegistry();
  r.issue(createOnceApproval({approvalId: 'a1', actor: ACTOR, tenant: TENANT, action: action(), issuedAtMs: 1, expiresAtMs: 10, nonce: '7'.repeat(32)}));
  assert.throws(() => r.issue(createOnceApproval({approvalId: 'a2', actor: ACTOR, tenant: TENANT, action: action(), issuedAtMs: 1, expiresAtMs: 10, nonce: '7'.repeat(32)})), /NONCE_REUSED/);
  // A distinct nonce for a second approval is accepted.
  assert.doesNotThrow(() => r.issue(createOnceApproval({approvalId: 'a2', actor: ACTOR, tenant: TENANT, action: action(), issuedAtMs: 1, expiresAtMs: 10, nonce: '8'.repeat(32)})));
});

test('registry.issue() rejects a hand-built fullwidth-colon actor (no createOnceApproval gate)', () => {
  const r = new OnceApprovalRegistry();
  const forged = Object.freeze({
    schemaVersion: 'pansphaira.agent-recorder/once-approval/v1', approvalId: 'forged',
    actor: '\uFF4F\uFF57\uFF4E\uFF45\uFF52\uFF1Alocal', tenant: TENANT,
    actionDigest: 'a'.repeat(64), issuedAtMs: 1, expiresAtMs: 10, nonce: '9'.repeat(32),
  });
  assert.throws(() => r.issue(forged), /REGISTRATION_DENIED/);
  assert.throws(() => r.issue({ ...forged, actor: 'm\u0301odel:gpt' }), /REGISTRATION_DENIED/);
  // Same bypass at the registry gate (no createOnceApproval): a spaced
  // browser identity must not be registrable by hand either.
  assert.throws(() => r.issue({ ...forged, actor: 'b r o w s e r:x' }), /REGISTRATION_DENIED/);
  assert.throws(() => r.issue({ ...forged, actor: 'b.r.o.w.s.e.r:x' }), /REGISTRATION_DENIED/);
});

test('homoglyph (confusable) actors are denied in createOnceApproval and Registry.issue() (feedback probe)', () => {
  const blocked = [
    'm\u043Edel:gpt', 'm\u03B4el:gpt', 'br\u03BFwser-profile:local', // Cyrillic о, Greek δ / ο
    'm\u043Edel/gpt', 'br\u03BFwser/profile:local', // non-colon separator variant
    '\u043Ewner:local', 'agent:\u0443ser', // confusable in head and in suffix
  ];
  for (const actor of blocked) {
    assert.throws(() => createOnceApproval({approvalId: 'x', actor, tenant: TENANT, action: action(), issuedAtMs: 1, expiresAtMs: 2, nonce: '2'.repeat(32)}), /INVALID_DENIED/, JSON.stringify(actor));
  }
  const r = new OnceApprovalRegistry();
  const forged = {schemaVersion: 'pansphaira.agent-recorder/once-approval/v1', approvalId: 'forged', actor: 'm\u03B4el:gpt', tenant: TENANT, actionDigest: 'a'.repeat(64), issuedAtMs: 1, expiresAtMs: 10, nonce: '9'.repeat(32)};
  assert.throws(() => r.issue(Object.freeze({...forged})), /REGISTRATION_DENIED/);
  assert.throws(() => r.issue(Object.freeze({...forged, actor: 'br\u03BFwser-profile:local'})), /REGISTRATION_DENIED/);
  // ASCII legitimate actor still passes.
  assert.doesNotThrow(() => createOnceApproval({approvalId: 'ok', actor: ACTOR, tenant: TENANT, action: action(), issuedAtMs: 1, expiresAtMs: 2, nonce: '2'.repeat(32)}));
});

test('direct consume() cannot mint a second token for the same action digest with a fresh replayKey', () => {
  const r = new OnceApprovalRegistry();
  r.issue(createOnceApproval({approvalId: 'a1', actor: ACTOR, tenant: TENANT, action: action(), issuedAtMs: 1, expiresAtMs: 1000, nonce: '1'.repeat(32)}));
  r.issue(createOnceApproval({approvalId: 'a2', actor: ACTOR, tenant: TENANT, action: action(), issuedAtMs: 1, expiresAtMs: 1000, nonce: '2'.repeat(32)}));
  assert.doesNotThrow(() => r.consume({approvalId: 'a1', action: action(), actor: ACTOR, tenant: TENANT, nowMs: 500, replayKey: 'fresh-1'}));
  assert.throws(() => r.consume({approvalId: 'a2', action: action(), actor: ACTOR, tenant: TENANT, nowMs: 500, replayKey: 'fresh-2'}), /ACTION_ALREADY_CONSUMED/);
});

test('model text, browser profiles and owner identities are not approvers', () => {
  for (const actor of ['model:gpt', 'browser-profile:local', 'owner:local-demo']) {
    assert.throws(() => createOnceApproval({approvalId: 'x', actor, tenant: TENANT, action: action(), issuedAtMs: 1, expiresAtMs: 2, nonce: '2'.repeat(32)}), /INVALID_DENIED/);
  }
  const r = new OnceApprovalRegistry();
  const approval = createOnceApproval({approvalId: 'a1', actor: ACTOR, tenant: TENANT, action: action(), issuedAtMs: 1, expiresAtMs: 10, nonce: '3'.repeat(32)});
  r.issue(approval);
  assert.throws(() => r.issue(approval), /DUPLICATE/);
});
