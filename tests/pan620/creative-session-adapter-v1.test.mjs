import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createProtectedSessionAdapterV1 } from '../../src/pan527/origin-session-adapter.mjs';
import { createCreativeSessionAdapterV1, isCreativeSessionAdapterV1, CREATIVE_SESSION_FACTORY_ID } from '../../src/pan620/creative-session-adapter-v1.mjs';
import { shapeIdentity527 } from '../pan527/helpers.mjs';

function fixture() {
  const parent = mkdtempSync(join(tmpdir(), 'pan620-'));
  const authRoot = join(parent, 'auth'); mkdirSync(authRoot, { mode: 0o700 });
  const sessions = createProtectedSessionAdapterV1({ optIn: true, origin: 'https://pan620.test:4443', identity: shapeIdentity527('tenant-a'), stateRoot: authRoot });
  const adapter = createCreativeSessionAdapterV1({ sessions });
  function issue(subjectId, role = 'reviewer') {
    const s = sessions.issueOwnerSession({ subjectId, role, expiresAtMs: Date.now() + 60000 });
    return { cookie: s.cookieHeader, origin: sessions.origin, 'x-pan527-csrf': s.csrf };
  }
  return { parent, sessions, adapter, issue, close() { adapter.close(); rmSync(parent, { recursive: true, force: true }); } };
}
const cmd = (over) => ({ schemaVersion: 'pansphaira.creative-session/command/v1', factoryId: CREATIVE_SESSION_FACTORY_ID,
  factoryVersion: 'v1', operation: 'read', sessionId: null, branch: 'main', documentId: 'doc-1',
  expectedRevision: 1, writerEpoch: 1, contextEpoch: 1, args: {}, ...over });
function setupDoc(f, headers) {
  f.adapter.createDocument(headers, { documentId: 'doc-1', initialContent: 'initial' });
}
function openWriter(f, headers, extra = {}) {
  return f.adapter.openSession(headers, { documentId: 'doc-1', branch: 'main', mode: 'WRITER', ttlMs: 60000, ...extra });
}

test('CS-SESSION-AC01/AC04 positive: two real sessions, writer updates and reader reads back the same document', () => {
  const f = fixture();
  try {
    const human = f.issue('synthetic:human'), agent = f.issue('synthetic:agent');
    setupDoc(f, human);
    const hs = openWriter(f, human), as = f.adapter.openSession(agent, { documentId: 'doc-1', branch: 'main', mode: 'READONLY', ttlMs: 60000 });
    const updated = f.adapter.execute(human, cmd({ operation: 'update', sessionId: hs.sessionId, args: { text: 'v2' } }));
    assert.equal(updated.revision, 2); assert.equal(updated.contextEpoch, 2);
    const read = f.adapter.execute(agent, cmd({ sessionId: as.sessionId, expectedRevision: 2, contextEpoch: 2 }));
    assert.equal(read.content, 'v2'); assert.equal(read.revision, 2);
    assert.equal(isCreativeSessionAdapterV1(f.adapter, f.sessions.binding), true);
    assert.equal(isCreativeSessionAdapterV1(f.adapter, { ...f.sessions.binding }), false);
  } finally { f.close(); }
});

test('CS-SESSION-AC01 cross-session, foreign claim and stale context mutate/read nothing', () => {
  const f = fixture();
  try {
    const human = f.issue('synthetic:human'), agent = f.issue('synthetic:agent');
    setupDoc(f, human); const hs = openWriter(f, human);
    // Agent presents human's sessionId: derived cookie session differs.
    assert.throws(() => f.adapter.execute(agent, cmd({ operation: 'update', sessionId: hs.sessionId, args: { text: 'forged' } })), /CS_SESSION_BINDING_DENIED/);
    // Wrong document/branch claims.
    assert.throws(() => f.adapter.execute(human, cmd({ operation: 'update', sessionId: hs.sessionId, documentId: 'doc-other', args: { text: 'x' } })), /CS_DOCUMENT_BINDING_DENIED/);
    assert.throws(() => f.adapter.execute(human, cmd({ operation: 'update', sessionId: hs.sessionId, branch: 'other', args: { text: 'x' } })), /CS_DOCUMENT_BINDING_DENIED/);
    const ok = f.adapter.execute(human, cmd({ operation: 'update', sessionId: hs.sessionId, args: { text: 'v2' } }));
    assert.equal(ok.revision, 2);
    // Stale context/revision after the update.
    assert.throws(() => f.adapter.execute(human, cmd({ operation: 'update', sessionId: hs.sessionId, args: { text: 'v3' } })), /CS_REVISION_STALE/);
    assert.equal(f.adapter.execute(human, cmd({ sessionId: hs.sessionId, expectedRevision: 2, contextEpoch: 2 })).content, 'v2');
  } finally { f.close(); }
});

test('CS-SESSION-AC02 readonly/expired/terminal sessions do not mutate; cache is not consulted after expiry', async () => {
  const f = fixture();
  try {
    const human = f.issue('synthetic:human'), reader = f.issue('synthetic:reader', 'reader');
    setupDoc(f, human);
    const ro = f.adapter.openSession(reader, { documentId: 'doc-1', branch: 'main', mode: 'READONLY', ttlMs: 60000 });
    assert.equal(f.adapter.execute(reader, cmd({ sessionId: ro.sessionId })).content, 'initial');
    assert.throws(() => f.adapter.execute(reader, cmd({ operation: 'update', sessionId: ro.sessionId, args: { text: 'no' } })), /HOSTED_ROLE_DENIED/);
    const before = f.adapter.cacheStats(reader);
    // Expired creative session: short lease, then wait past it.
    const short = f.issue('synthetic:short');
    const ss = f.adapter.openSession(short, { documentId: 'doc-1', branch: 'main', mode: 'READONLY', ttlMs: 30 });
    await new Promise((r) => setTimeout(r, 60));
    assert.throws(() => f.adapter.execute(short, cmd({ sessionId: ss.sessionId })), /CS_SESSION_EXPIRED/);
    assert.deepEqual(f.adapter.cacheStats(reader), before, 'denied read must not touch the cache');
    // Terminal: close then use.
    const hs = openWriter(f, human);
    f.adapter.closeSession(human, { sessionId: hs.sessionId });
    assert.throws(() => f.adapter.execute(human, cmd({ sessionId: hs.sessionId })), /CS_SESSION_TERMINAL/);
  } finally { f.close(); }
});

test('CS-SESSION-AC02 takeover requires current reviewer+CSRF and fences the old writer at the app boundary', () => {
  const f = fixture();
  try {
    const human = f.issue('synthetic:human'), agent = f.issue('synthetic:agent'), reader = f.issue('synthetic:reader', 'reader');
    setupDoc(f, human); const hs = openWriter(f, human);
    // Reader cannot take over; writer without CSRF cannot; stale epoch cannot.
    assert.throws(() => f.adapter.openSession(reader, { documentId: 'doc-1', branch: 'main', mode: 'WRITER', ttlMs: 60000, takeover: true, expectedWriterEpoch: 1 }), /HOSTED_ROLE_DENIED/);
    assert.throws(() => f.adapter.openSession({ cookie: agent.cookie, origin: agent.origin }, { documentId: 'doc-1', branch: 'main', mode: 'WRITER', ttlMs: 60000, takeover: true, expectedWriterEpoch: 1 }), /HOSTED_CSRF_DENIED/);
    assert.throws(() => f.adapter.openSession(agent, { documentId: 'doc-1', branch: 'main', mode: 'WRITER', ttlMs: 60000, takeover: true, expectedWriterEpoch: 99 }), /CS_TAKEOVER_EPOCH_DENIED/);
    assert.throws(() => f.adapter.openSession(agent, { documentId: 'doc-1', branch: 'main', mode: 'WRITER', ttlMs: 60000 }), /CS_WRITER_CONCURRENT_DENIED/);
    const as = f.adapter.openSession(agent, { documentId: 'doc-1', branch: 'main', mode: 'WRITER', ttlMs: 60000, takeover: true, expectedWriterEpoch: 1 });
    assert.equal(as.writerEpoch, 2);
    // Old writer fenced despite a still-valid protected session.
    assert.throws(() => f.adapter.execute(human, cmd({ operation: 'update', sessionId: hs.sessionId, writerEpoch: 1, args: { text: 'old-writer' } })), /CS_WRITER_EPOCH_FENCED/);
    const updated = f.adapter.execute(agent, cmd({ operation: 'update', sessionId: as.sessionId, writerEpoch: 2, args: { text: 'taken-over' } }));
    assert.equal(updated.revision, 2);
    // Revocation of the new writer fences it immediately.
    f.adapter.revokeSession(human, { sessionId: as.sessionId });
    assert.throws(() => f.adapter.execute(agent, cmd({ operation: 'update', sessionId: as.sessionId, expectedRevision: 2, writerEpoch: 2, contextEpoch: 2, args: { text: 'after-revoke' } })), /CS_SESSION_REVOKED/);
  } finally { f.close(); }
});

test('CS-SESSION-AC03 pinned schemas reject unknown operation/factory/version and bad numbers before any change', () => {
  const f = fixture();
  try {
    const human = f.issue('synthetic:human');
    setupDoc(f, human); const hs = openWriter(f, human);
    const bad = [
      cmd({ operation: 'delete', sessionId: hs.sessionId }),
      cmd({ factoryId: 'pan620.other/v1', sessionId: hs.sessionId }),
      cmd({ factoryVersion: 'v2', sessionId: hs.sessionId }),
      cmd({ operation: 'update', sessionId: hs.sessionId, expectedRevision: Number.MAX_SAFE_INTEGER + 1, args: { text: 'x' } }),
      cmd({ operation: 'update', sessionId: hs.sessionId, expectedRevision: Infinity, args: { text: 'x' } }),
      cmd({ operation: 'update', sessionId: hs.sessionId, expectedRevision: 9007199254740993n, args: { text: 'x' } }),
      cmd({ operation: 'update', sessionId: hs.sessionId, args: { text: 'x', extra: 1 } }),
      cmd({ operation: 'update', sessionId: hs.sessionId, args: {} }),
      cmd({ operation: 'update', sessionId: hs.sessionId, args: { text: '' } }),
      cmd({ operation: 'update', sessionId: hs.sessionId, args: { text: 'x'.repeat(4097) } }),
      cmd({ operation: 'update', sessionId: hs.sessionId, args: { text: 42 } }),
      { ...cmd({ operation: 'update', sessionId: hs.sessionId, args: { text: 'x' } }), grant: true },
    ];
    bad.forEach((c, i) => assert.throws(() => f.adapter.execute(human, c), undefined, 'bad-case-' + i));
    // Document unchanged: revision 1, initial content, cache still a MISS first read.
    assert.equal(f.adapter.execute(human, cmd({ sessionId: hs.sessionId })).content, 'initial');
    assert.equal(f.adapter.execute(human, cmd({ sessionId: hs.sessionId })).cache, 'HIT');
  } finally { f.close(); }
});

test('CS-SESSION-AC04 competing human/agent updates on the same revision: first wins, second is stale', () => {
  const f = fixture();
  try {
    const human = f.issue('synthetic:human'), agent = f.issue('synthetic:agent');
    setupDoc(f, human);
    const hs = openWriter(f, human);
    // Agent takes over legitimately, then both race on revision 1.
    const as = f.adapter.openSession(agent, { documentId: 'doc-1', branch: 'main', mode: 'WRITER', ttlMs: 60000, takeover: true, expectedWriterEpoch: 1 });
    assert.equal(f.adapter.execute(agent, cmd({ operation: 'update', sessionId: as.sessionId, writerEpoch: 2, args: { text: 'agent-wins' } })).revision, 2);
    assert.throws(() => f.adapter.execute(agent, cmd({ operation: 'update', sessionId: as.sessionId, writerEpoch: 2, args: { text: 'agent-again-stale' } })), /CS_REVISION_STALE/);
    // Old writer, current revision/context but stale writerEpoch: fenced by epoch, not by staleness.
    assert.throws(() => f.adapter.execute(human, cmd({ operation: 'update', sessionId: hs.sessionId, expectedRevision: 2, contextEpoch: 2, writerEpoch: 1, args: { text: 'human-late' } })), /CS_WRITER_EPOCH_FENCED/);
    assert.equal(f.adapter.execute(agent, cmd({ sessionId: as.sessionId, expectedRevision: 2, contextEpoch: 2, writerEpoch: 2 })).content, 'agent-wins');
  } finally { f.close(); }
});

test('CS-SESSION-AC01/AC02 read is epoch- and fence-bound before cache; cacheStats needs a live creative session', () => {
  const f = fixture();
  try {
    const human = f.issue('synthetic:human'), agent = f.issue('synthetic:agent'), reader = f.issue('synthetic:reader', 'reader');
    setupDoc(f, human); const hs = openWriter(f, human);
    const ro = f.adapter.openSession(reader, { documentId: 'doc-1', branch: 'main', mode: 'READONLY', ttlMs: 60000 });
    assert.equal(f.adapter.execute(reader, cmd({ sessionId: ro.sessionId })).cache, 'MISS');
    const before = f.adapter.cacheStats(reader);
    // Feedback probe 1: read with a wrong writerEpoch must not reach the cache.
    assert.throws(() => f.adapter.execute(reader, cmd({ sessionId: ro.sessionId, writerEpoch: 999 })), /CS_WRITER_EPOCH_FENCED/);
    assert.throws(() => f.adapter.execute(human, cmd({ sessionId: hs.sessionId, writerEpoch: 0 })), /CS_COMMAND_DENIED|CS_WRITER_EPOCH_FENCED/);
    assert.deepEqual(f.adapter.cacheStats(reader), before, 'epoch-denied read must not touch the cache');
    f.adapter.execute(human, cmd({ operation: 'update', sessionId: hs.sessionId, args: { text: 'v2' } }));
    assert.throws(() => f.adapter.execute(reader, cmd({ sessionId: ro.sessionId, expectedRevision: 1, contextEpoch: 1 })), /CS_REVISION_STALE/);
    assert.equal(f.adapter.execute(reader, cmd({ sessionId: ro.sessionId, expectedRevision: 2, contextEpoch: 2, writerEpoch: 1 })).content, 'v2');
    // Takeover fences the old writer for reads too, even with the current epoch.
    const as = f.adapter.openSession(agent, { documentId: 'doc-1', branch: 'main', mode: 'WRITER', ttlMs: 60000, takeover: true, expectedWriterEpoch: 1 });
    assert.throws(() => f.adapter.execute(human, cmd({ sessionId: hs.sessionId, expectedRevision: 2, contextEpoch: 2, writerEpoch: 2 })), /CS_WRITER_EPOCH_FENCED/);
    assert.throws(() => f.adapter.execute(human, cmd({ sessionId: hs.sessionId, expectedRevision: 2, contextEpoch: 2, writerEpoch: 1 })), /CS_WRITER_EPOCH_FENCED/);
    // A reader presenting the current epoch may still read after takeover.
    assert.equal(f.adapter.execute(reader, cmd({ sessionId: ro.sessionId, expectedRevision: 2, contextEpoch: 2, writerEpoch: 2 })).content, 'v2');
    // cacheStats: bare authentication without a creative session is denied.
    const stranger = f.issue('synthetic:stranger');
    assert.throws(() => f.adapter.cacheStats(stranger), /CS_SESSION_NOT_FOUND/);
    assert.throws(() => f.adapter.cacheStats({ cookie: 'nope', origin: agent.origin }), /HOSTED_SESSION_DENIED|CS_SESSION_NOT_FOUND/);
  } finally { f.close(); }
});
