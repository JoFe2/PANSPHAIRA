// PAN #694 (REC-05 / ACT-02): exactly-once approval bound to one concrete,
// typed action. The approval carries no payload of its own: it is a digest
// binding (actor, tenant, action digest, lifetime, nonce). A model text, a
// browser profile, an old UI context or a historical grant never satisfies
// it, because consume() re-checks actor/tenant/lifetime against the live
// call and the action digest against the live action. Consumption is recorded
// before any dispatch, so LostReply/UNKNOWN never becomes a silent retry.
// This module grants no recurring authority; a scoped rule is a separate,
// separately activated decision (see docs/architecture/pan694-agent-recorder-v1.md).
import {createHash} from 'node:crypto';
import {checkOffer, localOfferProvider} from '../pan704/local-offer-line-v1.mjs';

export const ONCE_APPROVAL_SCHEMA = 'pansphaira.agent-recorder/once-approval/v1';
const HEX64 = /^[a-f0-9]{64}$/;
const NONCE = /^[a-f0-9]{32}$/;

export function canonicalJson(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']';
  return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonicalJson(value[k])).join(',') + '}';
}
const digest = value => createHash('sha256').update(canonicalJson(value)).digest('hex');
export const actionDigest = action => digest(action);

function freeze(value) {
  if (value && typeof value === 'object') { for (const child of Object.values(value)) freeze(child); Object.freeze(value); }
  return value;
}
function isActor(v) {
  // The policy owner signs; browser profiles and model text are not approvers.
  // Normalise FIRST, then split: splitting the raw string on ':' misses a
  // fullwidth colon U+FF1A, which NFKC only turns into ':' afterwards, so
  // "owner：local" used to slip through (review probe). Case- and
  // whitespace-insensitive: "Owner:local", "MODEL:gpt" or " owner" must not
  // bypass the prefix check either.
  if (typeof v !== 'string' || !v || v !== v.trim()) return false;
  // Strip combining marks BEFORE NFKC: otherwise NFKC composes e.g.
  // "browser\u0301" into "browse\u0155", whose non-ASCII letter would
  // truncate the head comparison and hide the blocked word.
  const normalized = v.replace(/[\p{M}]/gu, '').normalize('NFKC');
  if (normalized !== normalized.trim()) return false;
  // Fail closed on any remaining non-ASCII character: a confusable
  // (Cyrillic о U+043E, Greek δ U+03B4 / ο U+03BF, ...) in the head segment
  // must not collapse to a harmless fragment when headAlnum strips
  // non-ASCII, and a non-ASCII separator ("/", "＝" already NFKC-folded)
  // must not hide a blocked word either. Legitimate approver identities
  // here are ASCII slugs (e.g. "agent:admin-ai-poc"); a non-ASCII actor
  // is never a safer approver, so deny instead of mapping confusables.
  if (/[^\x00-\x7F]/.test(normalized)) return false;
  // Invisible/format/control characters anywhere in the actor deny it
  // outright (checked on raw and normalised form): U+200B/U+200C/U+200D/
  // U+2060/U+FEFF, soft hyphen U+00AD, bidi controls, etc. must not be able
  // to hide inside (or in front of) a blocked prefix. A legitimate approver
  // identity never needs them.
  for (const candidate of [v, normalized]) {
    if (/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(candidate)) return false;
  }
  // Prefix = everything before the first separator in the NORMALISED string.
  // Compare it case-/whitespace-/combining-mark-insensitively: drop whitespace
  // and Unicode marks (Mn/Mc/Me), so "owner :local", "owner\t:local",
  // fullwidth "owner" and "o\u0301wner:local" all reduce to a blocked head.
  // The alphanumeric-only form additionally catches a separator variant
  // between the blocked word's parts, e.g. "browser＝profile:local"
  // (NFKC turns ＝ into '=', not '-').
  const head = normalized.split(/[^a-zA-Z0-9]+/u)[0]
    .replace(/[\p{M}]/gu, '').toLowerCase();
  const headAlnum = normalized.split(':')[0]
    .replace(/[\p{M}\s]/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!head || !headAlnum) return false;
  // headAlnum must include the bare word too: interleaved separators
  // ("b r o w s e r:x", "b.r.o.w.s.e.r:x") collapse to "browser" there,
  // while head only sees the first fragment ("b") — without 'browser' in
  // this list such an actor slipped through (feedback probe).
  return !['owner', 'model', 'browser'].includes(head)
    && !['owner', 'model', 'browser', 'browserprofile'].includes(headAlnum);
}

export function createOnceApproval({approvalId, actor, tenant, action, issuedAtMs, expiresAtMs, nonce}) {
  if (typeof approvalId !== 'string' || !approvalId || !isActor(actor) || typeof tenant !== 'string' || !tenant
    || !action || typeof action !== 'object' || Array.isArray(action)
    || !Number.isSafeInteger(issuedAtMs) || issuedAtMs < 0
    || !Number.isSafeInteger(expiresAtMs) || expiresAtMs <= issuedAtMs
    || typeof nonce !== 'string' || !NONCE.test(nonce))
    throw new Error('ONCE_APPROVAL_INVALID_DENIED');
  return freeze({
    schemaVersion: ONCE_APPROVAL_SCHEMA, approvalId, actor, tenant,
    actionDigest: digest(action), issuedAtMs, expiresAtMs, nonce,
  });
}

export class OnceApprovalRegistry {
  #approvals = new Map();
  #nonces = new Set();
  #consumed = new Set();
  #consumedDigests = new Set();
  #replayKeys = new Set();
  #tokens = new WeakSet();
  #dispatched = new WeakSet();

  issue(approval) {
    if (!approval || approval.schemaVersion !== ONCE_APPROVAL_SCHEMA || !HEX64.test(approval.actionDigest ?? '')
      || !isActor(approval.actor) || typeof approval.tenant !== 'string' || !approval.tenant
      || typeof approval.approvalId !== 'string' || !approval.approvalId
      || !Number.isSafeInteger(approval.issuedAtMs) || !Number.isSafeInteger(approval.expiresAtMs)
      || approval.expiresAtMs <= approval.issuedAtMs || !NONCE.test(approval.nonce ?? ''))
      throw new Error('ONCE_APPROVAL_REGISTRATION_DENIED');
    if (this.#approvals.has(approval.approvalId)) throw new Error('ONCE_APPROVAL_DUPLICATE_DENIED');
    // A nonce identifies one approval within this registry: reusing it for a
    // different approvalId would make the two grants indistinguishable.
    if (this.#nonces.has(approval.nonce)) throw new Error('ONCE_APPROVAL_NONCE_REUSED_DENIED');
    this.#nonces.add(approval.nonce);
    this.#approvals.set(approval.approvalId, freeze({ ...approval }));
    return this.#approvals.get(approval.approvalId);
  }

  // Records consumption synchronously, before the caller dispatches. A second
  // consume — even after UNKNOWN — is denied; there is no blind retry path.
  consume({approvalId, action, actor, tenant, nowMs, replayKey}) {
    const a = this.#approvals.get(approvalId);
    if (!a) throw new Error('ONCE_APPROVAL_UNKNOWN_DENIED');
    if (this.#consumed.has(approvalId)) throw new Error('ONCE_APPROVAL_ALREADY_CONSUMED');
    if (typeof replayKey !== 'string' || !replayKey) throw new Error('ONCE_APPROVAL_REPLAY_KEY_DENIED');
    if (this.#replayKeys.has(replayKey)) throw new Error('ONCE_APPROVAL_REPLAY_KEY_REUSED');
    if (!Number.isSafeInteger(nowMs) || nowMs < a.issuedAtMs || nowMs >= a.expiresAtMs)
      throw new Error('ONCE_APPROVAL_NOT_YET_VALID_OR_EXPIRED');
    if (actor !== a.actor || tenant !== a.tenant) throw new Error('ONCE_APPROVAL_ACTOR_OR_TENANT_DENIED');
    if (!action || digest(action) !== a.actionDigest) throw new Error('ONCE_APPROVAL_ACTION_DIGEST_DENIED');
    // Exactly once per action, not only per approval/replayKey: a second
    // approval for the same action with a fresh replayKey must not mint a
    // second dispatch token for the same digest (direct consume() callers
    // do not go through authorizeOfferOnce's replayKey binding).
    if (this.#consumedDigests.has(a.actionDigest)) throw new Error('ONCE_APPROVAL_ACTION_ALREADY_CONSUMED');
    this.#consumed.add(approvalId);
    this.#consumedDigests.add(a.actionDigest);
    this.#replayKeys.add(replayKey);
    const token = freeze({schemaVersion: 'pansphaira.agent-recorder/once-consumption/v1', approvalId, actionDigest: a.actionDigest, replayKey, consumedAtMs: nowMs, executionAuthorityGranted: false});
    this.#tokens.add(token);
    return token;
  }

  // Only a token minted by this registry's consume() may be presented to a
  // dispatch path; a copied or hand-built token is not authority.
  assertDispatchable(token) {
    if (!token || !this.#tokens.has(token)) throw new Error('ONCE_CONSUMPTION_TOKEN_DENIED');
    return token;
  }

  // Single dispatch redemption: the token must be one this registry minted,
  // bound by digest to the live action, and never redeemed before. Marking
  // happens synchronously before the caller mutates, so a LostReply/Retry
  // with the same token is denied instead of mutating a second time.
  redeemForDispatch(token, action) {
    this.assertDispatchable(token);
    if (!action || typeof action !== 'object' || digest(action) !== token.actionDigest)
      throw new Error('ONCE_CONSUMPTION_ACTION_DENIED');
    if (this.#dispatched.has(token)) throw new Error('ONCE_CONSUMPTION_ALREADY_DISPATCHED');
    this.#dispatched.add(token);
    return token;
  }
}

// The only live-action gate for the existing synthetic offer line: the typed
// action must first pass the pan704 canonical-action check, then the once
// approval must be consumed for exactly that action. Returns the consumption
// token; the caller must then dispatch through
// gatedLocalOfferProvider(root, registry).mutate(action, token) and verify
// the real readback (checkLine) — dispatching through the ungated
// localOfferProvider with this token is not a PAN694 path. This gate
// itself never mutates anything.
export function authorizeOfferOnce({registry, approvalId, action, actor, tenant, nowMs}) {
  if (!registry || typeof registry.consume !== 'function') throw new Error('ONCE_APPROVAL_REGISTRY_DENIED');
  checkOffer(action);
  return registry.consume({approvalId, action, actor, tenant, nowMs, replayKey: action.replayKey});
}

// PAN #694 dispatch gate over the low-level PAN704 provider. localOfferProvider
// itself is a typed primitive reachable only through pre-existing owner gates;
// this wrapper is the only PAN694 dispatch path, and its mutate() enforces the
// once-consumption token before delegating. Reads are unaffected (no effect).
export function gatedLocalOfferProvider(root, registry) {
  if (!registry || typeof registry.redeemForDispatch !== 'function') throw new Error('ONCE_APPROVAL_REGISTRY_DENIED');
  const base = localOfferProvider(root);
  return Object.freeze({
    read: a => base.read(a),
    readAuthoritativeSnapshot: a => base.readAuthoritativeSnapshot(a),
    readback: a => base.readback(a),
    reconcile: a => base.reconcile(a),
    mutate(a, token) {
      registry.redeemForDispatch(token, a);
      return base.mutate(a);
    },
  });
}
