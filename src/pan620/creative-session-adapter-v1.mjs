// PAN620 narrow adapter: binds creative app commands to an existing
// protected session (pan527) and a server-side creative session record.
// No new session store, identity provider, task engine or HTTP route.
// The protected adapter stays the only authority for authentication,
// role and CSRF; this module only adds document/branch/writer-epoch,
// lifecycle, expiry, revision and pinned-schema checks before any
// cache access or document effect.
import { createHash, randomBytes } from 'node:crypto';
import { isProtectedSessionAdapterV1 } from '../pan527/origin-session-adapter.mjs';

export const CREATIVE_SESSION_FACTORY_ID = 'pan620.creative-document/v1';
export const CREATIVE_SESSION_COMMAND_SCHEMA = 'pansphaira.creative-session/command/v1';
export const CREATIVE_SESSION_OPERATIONS = Object.freeze(['read', 'update']);

const ID_RE = /^[a-z0-9][a-z0-9:_-]{0,79}$/;
const BRANCH_RE = /^[a-z0-9][a-z0-9/_-]{0,63}$/;
const MAX_TEXT_CHARS = 4096;
const MAX_TTL_MS = 1800000;
const owned = new WeakMap();
const hash = (value) => createHash('sha256').update(value).digest('hex');

function exact(value, keys, code) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype) throw new Error(code);
  const ds = Object.getOwnPropertyDescriptors(value);
  if (Reflect.ownKeys(ds).length !== keys.length || Reflect.ownKeys(ds).some((k) => typeof k !== 'string' || !keys.includes(k))
    || Object.values(ds).some((d) => !d.enumerable || !('value' in d))) throw new Error(code);
  return value;
}
function safeInt(value, min, code) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min) throw new Error(code);
  return value;
}
function clock() {
  const now = Date.now();
  if (!Number.isSafeInteger(now) || now < 1) throw new Error('CS_CLOCK_UNAVAILABLE');
  return now;
}
function frozen(value) { return Object.freeze(value); }

export function createCreativeSessionAdapterV1(options) {
  exact(options, ['sessions'], 'CS_OWNER_DENIED');
  const { sessions } = options;
  if (!isProtectedSessionAdapterV1(sessions, sessions?.binding?.tenantId)) throw new Error('CS_OWNER_DENIED');
  const binding = sessions.binding;
  const documents = new Map(); // documentId -> {documentId, revision, content, digest, writerEpoch, writerSessionId}
  const sessionsById = new Map(); // sessionId -> creative session record
  const cache = new Map(); // `${documentId}:${branch}` -> {revision, content, digest}
  const cacheStats = { hits: 0, misses: 0 };
  let closed = false;

  function assertOpen() { if (closed) throw new Error('CS_OWNER_CLOSED'); }
  function sessionIdFromCookie(headers) {
    const cookie = headers?.cookie;
    if (typeof cookie !== 'string') throw new Error('HOSTED_SESSION_DENIED');
    const pair = cookie.split(';').map((v) => v.trim()).find((v) => v.startsWith('__Host-pan527-session='));
    if (!pair) throw new Error('HOSTED_SESSION_DENIED');
    return 'session:' + hash(pair);
  }
  function authenticate(headers) { return sessions.authenticate(headers); }
  function authorizeMutation(headers) { return sessions.authorizeMutation(headers); }

  // Resolve and fully bind the server-side creative session. This runs
  // before any cache lookup or document read/mutation in every path.
  function boundSession(headers, claimedSessionId, principal) {
    const derived = sessionIdFromCookie(headers);
    if (claimedSessionId !== derived) throw new Error('CS_SESSION_BINDING_DENIED');
    const record = sessionsById.get(derived);
    if (!record) throw new Error('CS_SESSION_NOT_FOUND');
    if (record.tenantId !== principal.tenantId || record.instanceId !== principal.instanceId
      || record.generation !== principal.generation || record.subjectId !== principal.subjectId
      || record.role !== principal.role || record.tenantId !== binding.tenantId) throw new Error('CS_SESSION_BINDING_DENIED');
    if (record.lifecycle === 'CLOSED') throw new Error('CS_SESSION_TERMINAL');
    if (record.lifecycle === 'REVOKED') throw new Error('CS_SESSION_REVOKED');
    if (record.lifecycle !== 'ACTIVE') throw new Error('CS_SESSION_TERMINAL');
    if (clock() >= record.expiresAtMs) throw new Error('CS_SESSION_EXPIRED');
    return record;
  }
  function checkDocumentClaims(record, command) {
    if (command.documentId !== record.documentId || command.branch !== record.branch) throw new Error('CS_DOCUMENT_BINDING_DENIED');
  }

  const owner = Object.freeze({
    createDocument(headers, value) {
      assertOpen();
      const principal = authorizeMutation(headers);
      exact(value, ['documentId', 'initialContent'], 'CS_DOCUMENT_DENIED');
      if (typeof value.documentId !== 'string' || !ID_RE.test(value.documentId)) throw new Error('CS_DOCUMENT_DENIED');
      if (typeof value.initialContent !== 'string' || value.initialContent.length < 1 || value.initialContent.length > MAX_TEXT_CHARS) throw new Error('CS_DOCUMENT_DENIED');
      if (documents.has(value.documentId)) throw new Error('CS_DOCUMENT_EXISTS');
      const doc = { documentId: value.documentId, revision: 1, content: value.initialContent, digest: hash(value.initialContent), writerEpoch: 1, writerSessionId: null };
      documents.set(value.documentId, doc);
      return frozen({ schemaVersion: 'pansphaira.creative-session/document/v1', documentId: doc.documentId, revision: doc.revision, digest: doc.digest, writerEpoch: doc.writerEpoch, executionAuthorityGranted: false });
    },

    openSession(headers, value) {
      assertOpen();
      const hasTakeover = value !== null && typeof value === 'object' && Object.hasOwn(value, 'takeover');
      exact(value, ['documentId', 'branch', 'mode', 'ttlMs', ...(hasTakeover ? ['takeover', 'expectedWriterEpoch'] : [])], 'CS_OPEN_DENIED');
      if (typeof value.documentId !== 'string' || !ID_RE.test(value.documentId)) throw new Error('CS_OPEN_DENIED');
      if (typeof value.branch !== 'string' || !BRANCH_RE.test(value.branch)) throw new Error('CS_OPEN_DENIED');
      if (!['WRITER', 'READONLY'].includes(value.mode)) throw new Error('CS_OPEN_DENIED');
      safeInt(value.ttlMs, 1, 'CS_OPEN_DENIED');
      if (value.ttlMs > MAX_TTL_MS) throw new Error('CS_OPEN_DENIED');
      if (hasTakeover && typeof value.takeover !== 'boolean') throw new Error('CS_OPEN_DENIED');
      if (hasTakeover && value.takeover) safeInt(value.expectedWriterEpoch, 1, 'CS_TAKEOVER_EPOCH_DENIED');
      const doc = documents.get(value.documentId);
      if (!doc) throw new Error('CS_DOCUMENT_NOT_FOUND');
      // Mutation authority is decided by the protected adapter now, not by
      // any caller claim: WRITER (and takeover) needs reviewer + CSRF.
      const principal = value.mode === 'WRITER' ? authorizeMutation(headers) : authenticate(headers);
      const sessionId = sessionIdFromCookie(headers);
      const existing = sessionsById.get(sessionId);
      if (existing && existing.lifecycle === 'ACTIVE' && clock() < existing.expiresAtMs) throw new Error('CS_SESSION_ALREADY_OPEN');
      if (value.mode === 'WRITER') {
        const writerTaken = doc.writerSessionId !== null && doc.writerSessionId !== sessionId
          && sessionsById.get(doc.writerSessionId)?.lifecycle === 'ACTIVE'
          && clock() < sessionsById.get(doc.writerSessionId).expiresAtMs;
        if (writerTaken) {
          if (!hasTakeover || value.takeover !== true) throw new Error('CS_WRITER_CONCURRENT_DENIED');
          // Takeover requires the current writer epoch presented at this
          // moment; a stale epoch or a reader (already rejected above)
          // cannot fence the incumbent writer.
          if (value.expectedWriterEpoch !== doc.writerEpoch) throw new Error('CS_TAKEOVER_EPOCH_DENIED');
          doc.writerEpoch += 1;
          const incumbent = sessionsById.get(doc.writerSessionId);
          if (incumbent) incumbent.writerFenced = true;
        }
      }
      const now = clock();
      const record = {
        sessionId, subjectId: principal.subjectId, role: principal.role, tenantId: principal.tenantId,
        instanceId: principal.instanceId, generation: principal.generation, documentId: value.documentId,
        branch: value.branch, mode: value.mode, writerEpoch: doc.writerEpoch, writerFenced: false,
        lifecycle: 'ACTIVE', issuedAtMs: now, expiresAtMs: now + value.ttlMs, contextEpoch: doc.revision,
      };
      if (value.mode === 'WRITER') doc.writerSessionId = sessionId;
      sessionsById.set(sessionId, record);
      return frozen({ schemaVersion: 'pansphaira.creative-session/session/v1', sessionId, documentId: record.documentId,
        branch: record.branch, mode: record.mode, writerEpoch: record.writerEpoch, revision: doc.revision,
        contextEpoch: record.contextEpoch, expiresAtMs: record.expiresAtMs, executionAuthorityGranted: false });
    },

    execute(headers, command) {
      assertOpen();
      exact(command, ['schemaVersion', 'factoryId', 'factoryVersion', 'operation', 'sessionId', 'branch', 'documentId', 'expectedRevision', 'writerEpoch', 'contextEpoch', 'args'], 'CS_COMMAND_DENIED');
      // Pinned factory/schema check first: unknown factory, version or
      // operation is rejected before authentication effects, cache or store.
      if (command.schemaVersion !== CREATIVE_SESSION_COMMAND_SCHEMA || command.factoryId !== CREATIVE_SESSION_FACTORY_ID
        || command.factoryVersion !== 'v1' || !CREATIVE_SESSION_OPERATIONS.includes(command.operation)) throw new Error('CS_OPERATION_DENIED');
      safeInt(command.expectedRevision, 1, 'CS_COMMAND_DENIED');
      safeInt(command.writerEpoch, 1, 'CS_COMMAND_DENIED');
      safeInt(command.contextEpoch, 1, 'CS_COMMAND_DENIED');
      if (typeof command.sessionId !== 'string' || typeof command.branch !== 'string' || typeof command.documentId !== 'string') throw new Error('CS_COMMAND_DENIED');
      if (typeof command.args !== 'object' || command.args === null || Array.isArray(command.args)) throw new Error('CS_COMMAND_DENIED');
      // Native-effect authority before any cache/store access.
      const principal = command.operation === 'update' ? authorizeMutation(headers) : authenticate(headers);
      const record = boundSession(headers, command.sessionId, principal);
      checkDocumentClaims(record, command);
      const doc = documents.get(command.documentId);
      if (!doc) throw new Error('CS_DOCUMENT_NOT_FOUND');
      // Every command (read and update alike) is bound to the current
      // writer epoch before cache or document effects. A fenced writer
      // stays fenced even if it presents the current epoch, and a stale
      // epoch never reaches the cache.
      if (record.writerFenced) throw new Error('CS_WRITER_EPOCH_FENCED');
      if (command.writerEpoch !== doc.writerEpoch || record.mode === 'WRITER' && record.writerEpoch !== doc.writerEpoch) throw new Error('CS_WRITER_EPOCH_FENCED');
      if (command.contextEpoch !== doc.revision || command.expectedRevision !== doc.revision) throw new Error('CS_REVISION_STALE');
      if (command.operation === 'read') {
        exact(command.args, [], 'CS_ARGS_DENIED');
        const key = command.documentId + ':' + command.branch;
        const hit = cache.get(key);
        // Successful binding refreshes the stored context snapshot, so a
        // reader that read with current revision/context does not keep a
        // stale stored contextEpoch for later binding decisions.
        record.contextEpoch = doc.revision;
        if (hit && hit.revision === doc.revision) {
          cacheStats.hits += 1;
          return frozen({ schemaVersion: 'pansphaira.creative-session/result/v1', operation: 'read', sessionId: record.sessionId,
            documentId: doc.documentId, branch: record.branch, revision: doc.revision, content: hit.content, digest: hit.digest,
            writerEpoch: doc.writerEpoch, contextEpoch: record.contextEpoch, cache: 'HIT', executionAuthorityGranted: false });
        }
        cacheStats.misses += 1;
        cache.set(key, { revision: doc.revision, content: doc.content, digest: doc.digest });
        return frozen({ schemaVersion: 'pansphaira.creative-session/result/v1', operation: 'read', sessionId: record.sessionId,
          documentId: doc.documentId, branch: record.branch, revision: doc.revision, content: doc.content, digest: doc.digest,
          writerEpoch: doc.writerEpoch, contextEpoch: record.contextEpoch, cache: 'MISS', executionAuthorityGranted: false });
      }
      // update: writer-only, epoch-fenced, then closed pinned arguments.
      if (record.mode !== 'WRITER') throw new Error('CS_READONLY_DENIED');
      if (record.writerFenced || record.writerEpoch !== doc.writerEpoch || command.writerEpoch !== doc.writerEpoch) throw new Error('CS_WRITER_EPOCH_FENCED');
      exact(command.args, ['text'], 'CS_ARGS_DENIED');
      if (typeof command.args.text !== 'string' || command.args.text.length < 1 || command.args.text.length > MAX_TEXT_CHARS) throw new Error('CS_ARGS_DENIED');
      doc.content = command.args.text;
      doc.revision += 1;
      doc.digest = hash(doc.content);
      record.contextEpoch = doc.revision;
      cache.set(command.documentId + ':' + command.branch, { revision: doc.revision, content: doc.content, digest: doc.digest });
      return frozen({ schemaVersion: 'pansphaira.creative-session/result/v1', operation: 'update', sessionId: record.sessionId,
        documentId: doc.documentId, branch: record.branch, revision: doc.revision, digest: doc.digest,
        writerEpoch: doc.writerEpoch, contextEpoch: doc.revision, executionAuthorityGranted: false });
    },

    closeSession(headers, value) {
      assertOpen();
      exact(value, ['sessionId'], 'CS_CLOSE_DENIED');
      const record = boundSession(headers, value.sessionId, authenticate(headers));
      record.lifecycle = 'CLOSED';
      const doc = documents.get(record.documentId);
      if (doc && doc.writerSessionId === record.sessionId) doc.writerSessionId = null;
      return frozen({ schemaVersion: 'pansphaira.creative-session/session/v1', sessionId: record.sessionId, lifecycle: 'CLOSED', executionAuthorityGranted: false });
    },

    revokeSession(headers, value) {
      assertOpen();
      exact(value, ['sessionId'], 'CS_REVOKE_DENIED');
      // Revocation is a mutation: reviewer + CSRF, decided server-side.
      const principal = authorizeMutation(headers);
      if (principal.tenantId !== binding.tenantId) throw new Error('CS_REVOKE_DENIED');
      const record = sessionsById.get(value.sessionId);
      if (!record || record.tenantId !== binding.tenantId) throw new Error('CS_SESSION_NOT_FOUND');
      if (record.lifecycle !== 'ACTIVE') throw new Error('CS_SESSION_TERMINAL');
      record.lifecycle = 'REVOKED';
      const doc = documents.get(record.documentId);
      if (doc && doc.writerSessionId === record.sessionId) { doc.writerSessionId = null; doc.writerEpoch += 1; }
      return frozen({ schemaVersion: 'pansphaira.creative-session/session/v1', sessionId: record.sessionId, lifecycle: 'REVOKED', executionAuthorityGranted: false });
    },

    cacheStats(headers) {
      assertOpen();
      const principal = authenticate(headers);
      // Stats are only for a caller with a live creative session bound to
      // this protected session, not for bare authentication.
      const record = sessionsById.get(sessionIdFromCookie(headers));
      if (!record) throw new Error('CS_SESSION_NOT_FOUND');
      if (record.tenantId !== principal.tenantId || record.instanceId !== principal.instanceId
        || record.generation !== principal.generation || record.subjectId !== principal.subjectId
        || record.role !== principal.role || record.tenantId !== binding.tenantId) throw new Error('CS_SESSION_BINDING_DENIED');
      if (record.lifecycle === 'REVOKED') throw new Error('CS_SESSION_REVOKED');
      if (record.lifecycle !== 'ACTIVE') throw new Error('CS_SESSION_TERMINAL');
      if (clock() >= record.expiresAtMs) throw new Error('CS_SESSION_EXPIRED');
      return frozen({ hits: cacheStats.hits, misses: cacheStats.misses });
    },

    close() { closed = true; sessionsById.clear(); cache.clear(); owned.delete(owner); },
  });
  owned.set(owner, { binding });
  return owner;
}

export const isCreativeSessionAdapterV1 = (owner, binding) => owned.has(owner) && owned.get(owner).binding === binding;
