import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {projectTimeline, timelineAt, validateEventChain, eventDigest, ZERO_DIGEST, canonicalJson} from '../../src/pan694/timeline-v1.mjs';

const PRINCIPAL = 'a'.repeat(64);
const BINDING = {principalDigest: PRINCIPAL, privacyEpoch: 1};
const cj = canonicalJson;
const digest = v => createHash('sha256').update(cj(v)).digest('hex');

function makeEvents() {
  const events = [];
  let previous = ZERO_DIGEST;
  const specs = [
    ['INTENT_ACCEPTED', 1, 'pan.workspace.view.preview/v1'],
    ['TARGET_ATTEMPTED', 1, 'pan.workspace.view.preview/v1'],
    ['INTENT_COMPLETED', 2, 'pan.workspace.view.preview/v1'],
  ];
  for (const [kind, taskRevision, capability] of specs) {
    const taskId = 'invocation:' + 'b'.repeat(32);
    const e = {schemaVersion: 'pansphaira.workspace-context/event/v1', seq: events.length + 1,
      eventKey: `${taskId}:${taskRevision}:${kind}`, taskId, taskRevision, kind,
      principalDigest: PRINCIPAL, privacyEpoch: 1, previousDigest: previous,
      payload: {capability, requestDigest: 'c'.repeat(64), argumentDigest: 'd'.repeat(64), resultDigest: kind === 'INTENT_COMPLETED' ? 'e'.repeat(64) : null}};
    events.push(e); previous = digest(e);
  }
  return events;
}
const headOf = events => ({seq: events.length, digest: eventDigest(events[events.length - 1])});

test('timeline projects whitelisted entries and claims no effect or authority', () => {
  const events = makeEvents();
  const p = projectTimeline(events, BINDING, headOf(events));
  assert.equal(p.schemaVersion, 'pansphaira.agent-recorder/timeline/v1');
  assert.equal(p.headSeq, 3);
  assert.equal(p.headDigest, eventDigest(events[2]));
  assert.deepEqual(p.entries.map(e => e.kind), ['INTENT_ACCEPTED', 'TARGET_ATTEMPTED', 'INTENT_COMPLETED']);
  assert.equal(p.entries[0].capability, 'pan.workspace.view.preview/v1');
  assert.equal(p.effectProduced, false);
  assert.equal(p.executionAuthorityGranted, false);
  assert.ok(!('payload' in p.entries[0]) && !('resourceRefs' in p.entries[0]));
  assert.throws(() => { p.entries.push({}); }, TypeError);
  // No anchor at all is denied: chain arithmetic alone cannot prove the head.
  assert.throws(() => projectTimeline(events, BINDING), /HEAD_ANCHOR_DENIED/);
});

test('scrubbing is a pure prefix: timelineAt(1) shows only the first event, no state change', () => {
  const events = makeEvents();
  const before = cj(events);
  assert.equal(timelineAt(events, BINDING, 1, headOf(events)).entries.length, 1);
  assert.equal(timelineAt(events, BINDING, 3, headOf(events)).entries.length, 3);
  assert.equal(cj(events), before);
  assert.throws(() => timelineAt(events, BINDING, 0, headOf(events)), /TIMELINE_SEQ_DENIED/);
  assert.throws(() => timelineAt(events, BINDING, 4, headOf(events)), /TIMELINE_SEQ_DENIED/);
});

test('negatives: foreign principal, old epoch, gap, tampered payload, bad key all denied', () => {
  const events = makeEvents();
  assert.throws(() => projectTimeline(events, {principalDigest: 'f'.repeat(64), privacyEpoch: 1}, headOf(events)), /TIMELINE_CHAIN_DENIED/);
  assert.throws(() => projectTimeline(events, {principalDigest: PRINCIPAL, privacyEpoch: 2}, headOf(events)), /TIMELINE_CHAIN_DENIED/);
  assert.throws(() => projectTimeline([events[0], events[2]], BINDING, headOf(events)), /TIMELINE_CHAIN_DENIED/);
  const tampered = makeEvents(); tampered[1].payload.capability = 'pan.workspace.document.display/v2';
  assert.throws(() => validateEventChain(tampered, BINDING, headOf(makeEvents())), /TIMELINE_CHAIN_DENIED/);
  const badKey = makeEvents(); badKey[0].eventKey = 'forged';
  assert.throws(() => projectTimeline(badKey, BINDING, headOf(makeEvents())), /TIMELINE_CHAIN_DENIED/);
  assert.throws(() => projectTimeline([], BINDING, headOf(events)), /TIMELINE_EMPTY_DENIED/);
  assert.throws(() => projectTimeline(events, {principalDigest: 'short', privacyEpoch: 1}, headOf(events)), /TIMELINE_BINDING_DENIED/);
});

test('head tampering is denied by the stream anchor, including scrub after the point', () => {
  // Review probe 1: changing only the last event's capability used to pass.
  const headTampered = makeEvents();
  headTampered[2].payload.capability = 'pan.workspace.document.display/v2';
  assert.throws(() => projectTimeline(headTampered, BINDING, headOf(makeEvents())), /HEAD_ANCHOR_DENIED/);
  assert.throws(() => timelineAt(headTampered, BINDING, 1, headOf(makeEvents())), /HEAD_ANCHOR_DENIED/);
  // A self-consistent forged chain (recomputed links) is denied by the anchor too.
  const forged = [];
  let previous = ZERO_DIGEST;
  for (const [kind, taskRevision] of [['INTENT_ACCEPTED', 1], ['TARGET_ATTEMPTED', 1], ['INTENT_COMPLETED', 2]]) {
    const taskId = 'invocation:' + 'b'.repeat(32);
    const e = {schemaVersion: 'pansphaira.workspace-context/event/v1', seq: forged.length + 1,
      eventKey: `${taskId}:${taskRevision}:${kind}`, taskId, taskRevision, kind,
      principalDigest: PRINCIPAL, privacyEpoch: 1, previousDigest: previous,
      payload: {capability: 'pan.workspace.document.display/v2', requestDigest: 'c'.repeat(64), argumentDigest: 'd'.repeat(64), resultDigest: null}};
    forged.push(e); previous = digest(e);
  }
  assert.throws(() => projectTimeline(forged, BINDING, headOf(makeEvents())), /HEAD_ANCHOR_DENIED/);
  assert.throws(() => projectTimeline(makeEvents(), BINDING, {seq: 3, digest: 'f'.repeat(64)}), /HEAD_ANCHOR_DENIED/);
  assert.throws(() => projectTimeline(makeEvents(), BINDING, {seq: 2, digest: eventDigest(makeEvents()[2])}), /HEAD_ANCHOR_DENIED/);
});

test('anchor is mandatory in every entry point, including timelineAt scrub (review probe)', () => {
  const events = makeEvents();
  // A valid, untampered chain without any anchor is denied everywhere.
  assert.throws(() => timelineAt(events, BINDING, 1), /HEAD_ANCHOR_DENIED/);
  assert.throws(() => timelineAt(events, BINDING, 3), /HEAD_ANCHOR_DENIED/);
  assert.throws(() => validateEventChain(events, BINDING), /HEAD_ANCHOR_DENIED/);
  assert.throws(() => validateEventChain(events, BINDING, undefined), /HEAD_ANCHOR_DENIED/);
  // Feedback probe: last-event capability tampered, scrubbed to seq 1,
  // previously ACCEPTED without an anchor.
  const headTampered = makeEvents();
  headTampered[2].payload.capability = 'pan.workspace.document.display/v2';
  assert.throws(() => timelineAt(headTampered, BINDING, 1), /HEAD_ANCHOR_DENIED/);
  // Malformed anchors are denied, not treated as absent.
  assert.throws(() => timelineAt(events, BINDING, 1, {seq: '3', digest: 'f'.repeat(64)}), /HEAD_ANCHOR_DENIED/);
  assert.throws(() => timelineAt(events, BINDING, 1, {seq: 3, digest: 'short'}), /HEAD_ANCHOR_DENIED/);
  // With the genuine anchor the same scrub still works and stays a prefix.
  assert.equal(timelineAt(events, BINDING, 1, headOf(events)).headDigest, eventDigest(events[0]));
});
