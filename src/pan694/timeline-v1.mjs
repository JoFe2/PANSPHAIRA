// PAN #694 (REC-01 / ACT-01): side-effect-free historical timeline over events
// already returned by the verified PAN548 owner journal (journal.stream()).
// This reader never reads a database, never signs, never dispatches and never
// calls a provider. Scrubbing (timelineAt) is a pure prefix projection: it
// cannot produce an effect, a pause or an approval. HMAC verification stays
// with the journal; this module re-checks only the public chain arithmetic
// (contiguity, previous-digest linkage, principal/epoch, event-key shape)
// so a tampered or foreign-epoch copy is denied instead of displayed.
import {createHash} from 'node:crypto';

export const TIMELINE_SCHEMA = 'pansphaira.agent-recorder/timeline/v1';
export const ZERO_DIGEST = '0'.repeat(64);
export const EVENT_KINDS = new Set([
  'INTENT_ACCEPTED', 'TARGET_ATTEMPTED', 'PROPOSAL_VALIDATED', 'TARGET_ACCEPTED',
  'TARGET_RENDERED', 'INTENT_COMPLETED', 'OUTCOME_UNKNOWN', 'INTENT_REVOKED',
  'USER_CONSTRAINT', 'CHECKPOINT_PREPARED', 'REQUEST_INCLUDED', 'RESULT_CHECKED',
  'PLAN_INVALIDATED',
]);
const TASK_ID = /^(?:display|invocation|checkpoint):[a-f0-9]{32}$/;
const HEX64 = /^[a-f0-9]{64}$/;

export function canonicalJson(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']';
  return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonicalJson(value[k])).join(',') + '}';
}
export const eventDigest = value => createHash('sha256').update(canonicalJson(value)).digest('hex');

function freeze(value) {
  if (value && typeof value === 'object') { for (const child of Object.values(value)) freeze(child); Object.freeze(value); }
  return value;
}
function bindingOrDeny(binding) {
  if (!binding || typeof binding.principalDigest !== 'string' || !HEX64.test(binding.principalDigest)
    || !Number.isSafeInteger(binding.privacyEpoch) || binding.privacyEpoch < 1)
    throw new Error('TIMELINE_BINDING_DENIED');
  return binding;
}

function headOrDeny(expectedHead) {
  if (!expectedHead || !Number.isSafeInteger(expectedHead.seq) || expectedHead.seq < 1
    || typeof expectedHead.digest !== 'string' || !HEX64.test(expectedHead.digest))
    throw new Error('TIMELINE_HEAD_ANCHOR_DENIED');
  return expectedHead;
}

export function validateEventChain(events, binding, expectedHead) {
  bindingOrDeny(binding);
  if (!Array.isArray(events) || events.length === 0) throw new Error('TIMELINE_EMPTY_DENIED');
  let previous = ZERO_DIGEST;
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (!e || typeof e !== 'object' || e.schemaVersion !== 'pansphaira.workspace-context/event/v1'
      || e.seq !== i + 1 || !TASK_ID.test(e.taskId ?? '') || !Number.isSafeInteger(e.taskRevision) || e.taskRevision < 1
      || !EVENT_KINDS.has(e.kind) || e.eventKey !== `${e.taskId}:${e.taskRevision}:${e.kind}`
      || e.principalDigest !== binding.principalDigest || e.privacyEpoch !== binding.privacyEpoch
      || e.previousDigest !== previous || !HEX64.test(e.previousDigest ?? '')
      || !e.payload || typeof e.payload !== 'object' || Array.isArray(e.payload))
      throw new Error('TIMELINE_CHAIN_DENIED');
    for (const field of ['capability', 'requestDigest', 'argumentDigest', 'resultDigest']) {
      const v = e.payload[field];
      if (v !== undefined && v !== null && typeof v !== 'string') throw new Error('TIMELINE_CHAIN_DENIED');
      if (field !== 'capability' && v !== undefined && v !== null && !HEX64.test(v)) throw new Error('TIMELINE_CHAIN_DENIED');
    }
    previous = eventDigest(e);
  }
  // Chain arithmetic alone cannot anchor the head: a tampered last event
  // still forms a self-consistent chain. The head returned by the
  // HMAC-verifying journal.stream() ({seq, digest}) is therefore mandatory
  // for every validation, not optional: a missing or mismatched anchor
  // denies the whole projection instead of displaying it.
  if (expectedHead === undefined) throw new Error('TIMELINE_HEAD_ANCHOR_DENIED');
  const anchor = headOrDeny(expectedHead);
  if (anchor.seq !== events.length || anchor.digest !== previous) throw new Error('TIMELINE_HEAD_ANCHOR_DENIED');
  return freeze({headSeq: events.length, headDigest: previous});
}

function entry(e) {
  const payload = e.payload && typeof e.payload === 'object' ? e.payload : {};
  return {
    seq: e.seq, kind: e.kind, taskId: e.taskId, taskRevision: e.taskRevision,
    eventDigest: eventDigest(e),
    capability: typeof payload.capability === 'string' ? payload.capability : null,
    requestDigest: typeof payload.requestDigest === 'string' ? payload.requestDigest : null,
    argumentDigest: typeof payload.argumentDigest === 'string' ? payload.argumentDigest : null,
    resultDigest: typeof payload.resultDigest === 'string' ? payload.resultDigest : null,
  };
}

// Whitelisted projection only: no payload bytes, no resource refs, no proof
// material, no authority. A rendered timeline can therefore never be mistaken
// for a dispatch, pause or approval handle. expectedHead is mandatory and
// must be journal.stream().head — without the externally verified anchor a
// tampered head event is undetectable from the chain alone.
export function projectTimeline(events, binding, expectedHead) {
  if (expectedHead === undefined) throw new Error('TIMELINE_HEAD_ANCHOR_DENIED');
  bindingOrDeny(binding);
  const head = validateEventChain(events, binding, expectedHead);
  return freeze({
    schemaVersion: TIMELINE_SCHEMA,
    principalDigest: binding.principalDigest, privacyEpoch: binding.privacyEpoch,
    headSeq: head.headSeq, headDigest: head.headDigest,
    entries: events.map(entry),
    effectProduced: false, executionAuthorityGranted: false,
  });
}

// Historical scrub: pure prefix of the validated chain. No state, no I/O.
// The full chain is anchored first, so a prefix cannot be smuggled in by
// tampering with the events after the scrub point.
export function timelineAt(events, binding, seq, expectedHead) {
  if (!Number.isSafeInteger(seq) || seq < 1) throw new Error('TIMELINE_SEQ_DENIED');
  if (!Array.isArray(events) || seq > events.length) throw new Error('TIMELINE_SEQ_DENIED');
  // Anchor the FULL chain first, before taking any prefix: validating only
  // the prefix (or skipping the anchor) would let a tampered tail hide.
  // validateEventChain requires expectedHead; no unanchored second pass.
  validateEventChain(events, binding, expectedHead);
  const prefix = events.slice(0, seq);
  // The prefix was already chain-validated as part of the anchored full
  // chain; its head is the digest of its last (already validated) event.
  const head = freeze({headSeq: prefix.length, headDigest: eventDigest(prefix[prefix.length - 1])});
  return freeze({
    schemaVersion: TIMELINE_SCHEMA,
    principalDigest: binding.principalDigest, privacyEpoch: binding.privacyEpoch,
    headSeq: head.headSeq, headDigest: head.headDigest,
    entries: prefix.map(entry),
    effectProduced: false, executionAuthorityGranted: false,
  });
}
