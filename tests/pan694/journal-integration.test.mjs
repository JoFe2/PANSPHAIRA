import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {createNativeUiContextJournalV1} from '../../src/pan548/native-context-journal-v1.mjs';
import {canonicalJson} from '../../dist/packages/contracts/src/canonical-json.js';
import {projectTimeline, timelineAt, eventDigest} from '../../src/pan694/timeline-v1.mjs';

const digest = v => createHash('sha256').update(canonicalJson(v)).digest('hex');
const PRINCIPAL = 'a'.repeat(64);
const BINDING = {principalDigest: PRINCIPAL, privacyEpoch: 1};

function makeJournal() {
  const db = new DatabaseSync(':memory:');
  db.exec("CREATE TABLE settings(id INTEGER PRIMARY KEY, completion_key TEXT NOT NULL); INSERT INTO settings VALUES(1,'pan694-test-key');");
  db.exec("CREATE TABLE workspace_ui_tasks_v2(command_id TEXT PRIMARY KEY, request_digest TEXT NOT NULL, original_command TEXT NOT NULL, principal_digest TEXT NOT NULL, state TEXT NOT NULL, revision INTEGER NOT NULL, result_json TEXT);");
  const transaction = fn => { db.exec('BEGIN'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } };
  const journal = createNativeUiContextJournalV1({
    db, transaction, binding: {tenantId: 'panskys-zoo-demo'},
    principal: () => ({digest: PRINCIPAL}),
    readRow: id => db.prepare('SELECT * FROM workspace_ui_tasks_v2 WHERE command_id=?').get(id),
    bootEpoch: 1,
  });
  const taskId = 'checkpoint:' + 'b'.repeat(32);
  const cmd = {schemaVersion: 'pansphaira.workspace-context-projection/checkpoint-task/v1', commandId: taskId,
    arguments: {kind: 'LOCAL_OFFER_PREPARATION', proposalDigest: 'c'.repeat(64), actionDigest: 'd'.repeat(64)},
    scope: {tenantId: 'panskys-zoo-demo'}, expiresAtMs: 9999999999,
    resourceRefs: {objectRef: {objectId: 'SYN-OFFER-01/1'}, documentRef: null, target: {kind: 'LOCAL_OFFER_PROPOSAL', surfaceId: null}}};
  db.prepare('INSERT INTO workspace_ui_tasks_v2 VALUES(?,?,?,?,?,?,?)').run(taskId, digest(cmd), canonicalJson(cmd), PRINCIPAL, 'ACCEPTED', 1, null);
  journal.accepted({}, taskId);
  db.prepare("UPDATE workspace_ui_tasks_v2 SET state='COMPLETED', revision=2, result_json=? WHERE command_id=?")
    .run(canonicalJson({phase: 'PROPOSAL_PREPARED'}), taskId);
  journal.record({}, taskId, 'INTENT_COMPLETED');
  return {db, journal, taskId};
}

test('real journal.stream() feeds the timeline reader with its HMAC-verified head', () => {
  const {db, journal} = makeJournal();
  try {
    const {events, head} = journal.stream({digest: PRINCIPAL});
    assert.equal(events.length, 2);
    assert.equal(head.seq, 2);
    const p = projectTimeline(events, BINDING, head);
    assert.deepEqual(p.entries.map(e => e.kind), ['INTENT_ACCEPTED', 'INTENT_COMPLETED']);
    assert.equal(p.entries[0].capability, 'pan.workspace.context.checkpoint/v1');
    assert.equal(p.headDigest, head.digest);
    assert.equal(p.effectProduced, false);
    assert.equal(p.executionAuthorityGranted, false);
    // Scrubbing against the real anchored stream is a pure prefix.
    const prefix = timelineAt(events, BINDING, 1, head);
    assert.equal(prefix.entries.length, 1);
    assert.equal(prefix.headDigest, eventDigest(events[0]));
    assert.equal(prefix.effectProduced, false);
    // Foreign principal binding is denied against real events.
    assert.throws(() => projectTimeline(events, {principalDigest: 'f'.repeat(64), privacyEpoch: 1}, head), /TIMELINE_CHAIN_DENIED/);
    // The anchor must be the stream head, not a self-computed one for a prefix.
    assert.throws(() => projectTimeline(events, BINDING, {seq: 1, digest: 'e'.repeat(64)}), /HEAD_ANCHOR_DENIED/);
  } finally { db.close(); }
});

test('tampering with stored event bytes is caught by the journal before the reader sees it', () => {
  const {db, journal} = makeJournal();
  try {
    // Change a payload byte in the durable outbox without re-signing: the
    // HMAC-verifying stream() must deny, so the reader never projects it.
    const row = db.prepare('SELECT bytes FROM workspace_ui_context_outbox_v1 WHERE principal_digest=? AND seq=2').get(PRINCIPAL);
    const tampered = JSON.parse(row.bytes);
    tampered.payload.capability = 'pan.workspace.document.display/v2';
    db.prepare('UPDATE workspace_ui_context_outbox_v1 SET bytes=? WHERE principal_digest=? AND seq=2').run(canonicalJson(tampered), PRINCIPAL);
    assert.throws(() => journal.stream({digest: PRINCIPAL}), /CONTEXT_OWNER_SIGNATURE_DENIED/);
  } finally { db.close(); }
});

test('empty real stream is denied, not projected as an empty timeline', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec("CREATE TABLE settings(id INTEGER PRIMARY KEY, completion_key TEXT NOT NULL); INSERT INTO settings VALUES(1,'pan694-test-key');");
    db.exec("CREATE TABLE workspace_ui_tasks_v2(command_id TEXT PRIMARY KEY, request_digest TEXT NOT NULL, original_command TEXT NOT NULL, principal_digest TEXT NOT NULL, state TEXT NOT NULL, revision INTEGER NOT NULL, result_json TEXT);");
    const transaction = fn => { db.exec('BEGIN'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } };
    const journal = createNativeUiContextJournalV1({db, transaction, binding: {}, principal: () => ({digest: PRINCIPAL}), readRow: () => undefined, bootEpoch: 1});
    const {events, head} = journal.stream({digest: PRINCIPAL});
    assert.deepEqual(events, []);
    assert.equal(head.seq, 0);
    assert.throws(() => projectTimeline(events, BINDING, head), /TIMELINE_EMPTY_DENIED/);
  } finally { db.close(); }
});
