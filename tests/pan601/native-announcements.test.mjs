import test from 'node:test';
import assert from 'node:assert/strict';
import { createNativeAnnouncementService, MODEL_TOOL_CATALOG } from '../../src/pan601/native-announcements.mjs';

const RECIPIENT = 'synthetic:approver';
const EPOCH = 'a'.repeat(64);
const base = Date.UTC(2026, 11, 22, 12, 0, 0); // 12:00 UTC, outside quiet hours

function makeService(overrides = {}) {
  let now = overrides.now ?? base;
  let rightsOk = overrides.rightsOk ?? true;
  let leaseOk = overrides.leaseOk ?? true;
  const leases = [];
  const svc = createNativeAnnouncementService({
    registry: { ERV_LOCAL_EVIDENCE_APPROVAL_REQUIRED: { privacyClass: 'PRIVATE' } },
    subscriptions: { [RECIPIENT]: ['ERV_LOCAL_EVIDENCE_APPROVAL_REQUIRED'], other: [] },
    quietHours: { start: 1320, end: 420 }, // 22:00 -> 07:00, wraps midnight
    quota: { maxPerWindow: 2, windowMs: 60_000 },
    rights: () => rightsOk,
    audio: (req) => { leases.push(req); return leaseOk ? { granted: true, ...req } : { granted: false }; },
    clock: () => now,
    ...(overrides.extra ?? {}),
  });
  return { svc, setNow: (v) => { now = v; }, setRights: (v) => { rightsOk = v; }, setLease: (v) => { leaseOk = v; }, leases };
}
let n = 0;
function event(rev = 1, kind = 'ERV_LOCAL_EVIDENCE_APPROVAL_REQUIRED') {
  n += 1;
  return { schemaVersion: 'pansphaira.workspace-notifications/event/v1', eventId: String(n).padStart(64, '0'), eventRevision: rev, kind,
    target: { pluginId: 'pan.erv', routeId: 'pan.erv.route', params: { objectId: 'AP-PAN516-MATCHED-01', revision: 1 } },
    taskIdentityDigest: 'c'.repeat(64), status: 'OPEN', read: false, createdAtMs: base - 1000, expiresAtMs: base + 3_600_000 };
}
function binding(overrides = {}) { return { recipientSubjectId: RECIPIENT, sourceEpoch: EPOCH, audioTargetId: 'private-speaker-1', audioTargetPrivacy: 'PRIVATE', text: 'Synthetischer Hinweis', ...overrides }; }

test('AC01/AC02 positive: private announcement does not set read, heard or completed; confirmPlayed sets heard only', () => {
  const { svc } = makeService();
  const e = event(); const { key } = svc.intake(e, binding());
  const r = svc.deliver(key);
  assert.equal(r.outcome, 'ANNOUNCED'); assert.equal(r.spoken, 'Synthetischer Hinweis');
  assert.equal(r.read, false); assert.equal(r.completed, false); assert.equal(r.heard, false);
  const p = svc.confirmPlayed(key);
  assert.equal(p.state, 'PLAYED'); assert.equal(p.heard, true); assert.equal(p.read, false); assert.equal(p.completed, false);
  // Second deliver is a duplicate, no double announcement.
  assert.equal(svc.deliver(key).outcome, 'DUPLICATE_NO_NEW_EFFECT');
  // Explicit transitions only.
  assert.equal(svc.markRead(key).read, true);
  assert.equal(svc.complete(key).completed, true);
});

test('AC01 unregistered kind, unsubscribed recipient and expired event are denied server-side', () => {
  const { svc } = makeService();
  assert.throws(() => svc.intake({ ...event(), kind: 'UNKNOWN_KIND' }, binding()), /PAN601_EVENT_DENIED/);
  const foreign = svc.intake(event(), binding({ recipientSubjectId: 'other' }));
  assert.throws(() => svc.deliver(foreign.key), /PAN601_NOT_SUBSCRIBED_DENIED/);
  const expired = svc.intake({ ...event(), expiresAtMs: base - 1, createdAtMs: base - 2000 }, binding());
  assert.throws(() => svc.deliver(expired.key), /PAN601_EVENT_EXPIRED_DENIED/);
});

test('AC02 model delivery denied and no tool catalog entry exists', () => {
  const { svc } = makeService();
  assert.deepEqual(MODEL_TOOL_CATALOG, []);
  assert.deepEqual(svc.getModelToolCatalog(), []);
  const { key } = svc.intake(event(), binding());
  assert.throws(() => svc.deliver(key, { viaModel: true }), /PAN601_MODEL_DELIVERY_DENIED/);
});

test('AC02 two speakers / lease mismatch denied', () => {
  const { svc, setLease } = makeService();
  const { key } = svc.intake(event(), binding());
  setLease(false);
  assert.throws(() => svc.deliver(key), /PAN601_AUDIO_LEASE_DENIED/);
});

test('AC01 closed #544 registry: invented/extra kinds and subscriptions denied', () => {
  const { svc } = makeService();
  // Invented kind is not the single #544 kind.
  assert.throws(() => svc.intake(event(1, 'SHARED_NOTICE'), binding()), /PAN601_EVENT_DENIED/);
  const baseOpts = { subscriptions: { [RECIPIENT]: ['ERV_LOCAL_EVIDENCE_APPROVAL_REQUIRED'] }, quietHours: null,
    quota: { maxPerWindow: 1, windowMs: 1000 }, rights: () => true, audio: (r) => ({ granted: true, ...r }), clock: () => base };
  assert.throws(() => createNativeAnnouncementService({ ...baseOpts,
    registry: { ERV_LOCAL_EVIDENCE_APPROVAL_REQUIRED: { privacyClass: 'PRIVATE' }, SHARED_NOTICE: { privacyClass: 'SHARED' } } }), /PAN601_REGISTRY_DENIED/);
  assert.throws(() => createNativeAnnouncementService({ ...baseOpts,
    registry: { ERV_LOCAL_EVIDENCE_APPROVAL_REQUIRED: { privacyClass: 'SHARED' } } }), /PAN601_REGISTRY_DENIED/);
  assert.throws(() => createNativeAnnouncementService({ ...baseOpts,
    registry: { ERV_LOCAL_EVIDENCE_APPROVAL_REQUIRED: { privacyClass: 'PRIVATE' } },
    subscriptions: { [RECIPIENT]: ['SHARED_NOTICE'] } }), /PAN601_OPTIONS_DENIED/);
});

test('AC02 audio lease bound to eventId (and leaseId): wrong eventId denied even if all else matches', () => {
  const svc = createNativeAnnouncementService({
    registry: { ERV_LOCAL_EVIDENCE_APPROVAL_REQUIRED: { privacyClass: 'PRIVATE' } },
    subscriptions: { [RECIPIENT]: ['ERV_LOCAL_EVIDENCE_APPROVAL_REQUIRED'] }, quietHours: null,
    quota: { maxPerWindow: 5, windowMs: 60_000 }, rights: () => true, clock: () => base,
    audio: (req) => ({ ...req, granted: true, eventId: '9'.repeat(64) }),
  });
  const { key } = svc.intake(event(), binding());
  assert.throws(() => svc.deliver(key), /PAN601_AUDIO_LEASE_DENIED/);
  const svc2 = createNativeAnnouncementService({
    registry: { ERV_LOCAL_EVIDENCE_APPROVAL_REQUIRED: { privacyClass: 'PRIVATE' } },
    subscriptions: { [RECIPIENT]: ['ERV_LOCAL_EVIDENCE_APPROVAL_REQUIRED'] }, quietHours: null,
    quota: { maxPerWindow: 5, windowMs: 60_000 }, rights: () => true, clock: () => base,
    audio: (req) => ({ ...req, granted: true, leaseId: 'other-lease' }),
  });
  const k2 = svc2.intake(event(), binding()).key;
  assert.throws(() => svc2.deliver(k2, { leaseId: 'lease-1' }), /PAN601_AUDIO_LEASE_DENIED/);
});

test('AC03 rights re-checked at delivery: revoke after intake denies', () => {
  const { svc, setRights } = makeService();
  const { key } = svc.intake(event(), binding());
  setRights(false);
  assert.throws(() => svc.deliver(key), /PAN601_RIGHTS_REVOKED_DENIED/);
});

test('AC04 quiet hours wrap midnight: 23:59:59 and 06:59 denied, 07:00 allowed', () => {
  const { svc, setNow } = makeService();
  const { key } = svc.intake({ ...event(), expiresAtMs: Date.UTC(2026, 11, 24, 12, 0, 0) }, binding());
  setNow(Date.UTC(2026, 11, 22, 23, 59, 59));
  assert.throws(() => svc.deliver(key), /PAN601_QUIET_HOURS_DENIED/);
  setNow(Date.UTC(2026, 11, 23, 6, 59, 0));
  assert.throws(() => svc.deliver(key), /PAN601_QUIET_HOURS_DENIED/);
  setNow(Date.UTC(2026, 11, 23, 7, 0, 0));
  assert.equal(svc.deliver(key).outcome, 'ANNOUNCED');
});

test('AC04 delivery loss is unknown, not heard; retry after loss announces once', () => {
  const { svc } = makeService();
  const { key } = svc.intake(event(), binding());
  assert.equal(svc.markDeliveryLost(key).heard, false);
  assert.throws(() => svc.deliver(key), /PAN601_REANNOUNCE_DENIED/);
  assert.throws(() => svc.retryDelivery(key), /PAN601_RETRY_DENIED/); // new lease required
  assert.equal(svc.retryDelivery(key, { leaseId: 'lease-retry-1' }).outcome, 'ANNOUNCED');
  assert.equal(svc.deliver(key).outcome, 'DUPLICATE_NO_NEW_EFFECT');
});

test('AC04 playback loss is not reported as heard; reconnect does not re-announce', () => {
  const { svc } = makeService();
  const { key } = svc.intake(event(), binding());
  svc.deliver(key);
  const lost = svc.markPlaybackLost(key);
  assert.equal(lost.state, 'PLAYBACK_UNKNOWN'); assert.equal(lost.heard, false);
  assert.deepEqual(svc.reconnect(), [{ key, state: 'PLAYBACK_UNKNOWN', read: false, completed: false, heard: false, action: 'NO_REANNOUNCE' }]);
});

test('AC04 stale replay (older revision / old epoch) and duplicate intake are denied/deduped', () => {
  const { svc } = makeService();
  const e2 = event(2);
  const { key } = svc.intake(e2, binding());
  assert.equal(svc.intake(e2, binding()).outcome, 'DUPLICATE_NO_NEW_EFFECT');
  assert.throws(() => svc.replay({ ...e2, eventRevision: 1 }, binding()), /PAN601_STALE_REPLAY_DENIED/);
  assert.throws(() => svc.replay(e2, binding({ sourceEpoch: 'b'.repeat(64) })), /PAN601_STALE_REPLAY_DENIED/);
});

test('AC04 stale intake: lower revision / old epoch via intake() is denied, no record, newer still deliverable', () => {
  const { svc } = makeService();
  const e2 = event(2);
  const { key: newerKey } = svc.intake(e2, binding());
  assert.throws(() => svc.intake({ ...e2, eventRevision: 1 }, binding()), /PAN601_STALE_REPLAY_DENIED/);
  assert.throws(() => svc.intake(e2, binding({ sourceEpoch: 'b'.repeat(64) })), /PAN601_STALE_REPLAY_DENIED/);
  assert.equal(svc.snapshot().records.length, 1);
  assert.throws(() => svc.deliver(`${e2.eventId}|1|${RECIPIENT}|${EPOCH}`), /PAN601_RECORD_DENIED/);
  assert.equal(svc.deliver(newerKey).outcome, 'ANNOUNCED');
  // Higher revision after a lower one is legitimate supersession.
  const { svc: svc2 } = makeService();
  const e1 = event(1);
  svc2.intake(e1, binding());
  assert.equal(svc2.intake({ ...e1, eventRevision: 2 }, binding()).outcome, 'INTAKED');
});

test('AC04 delivery gate: previously intaked lower revision is stale once higher revision is known', () => {
  const { svc } = makeService();
  const e1 = event(1);
  const staleKey = svc.intake(e1, binding()).key;
  const newerKey = svc.intake({ ...e1, eventRevision: 2 }, binding()).key;
  assert.throws(() => svc.deliver(staleKey), /PAN601_STALE_REPLAY_DENIED/);
  assert.equal(svc.snapshot().records.find((r) => r.key === staleKey).state, 'PENDING');
  assert.equal(svc.deliver(newerKey).outcome, 'ANNOUNCED');
});

test('AC01 quota is enforced server-side per recipient window', () => {
  const { svc } = makeService();
  const keys = [event(), event(), event()].map((e) => svc.intake(e, binding()).key);
  svc.deliver(keys[0]); svc.deliver(keys[1]);
  assert.throws(() => svc.deliver(keys[2]), /PAN601_QUOTA_EXCEEDED_DENIED/);
});

test('snapshot/restore preserves dedup state across reconnect', () => {
  const { svc } = makeService();
  const { key } = svc.intake(event(), binding());
  svc.deliver(key);
  const { svc: restored } = makeService();
  restored.restore(JSON.parse(JSON.stringify(svc.snapshot())));
  assert.equal(restored.deliver(key).outcome, 'DUPLICATE_NO_NEW_EFFECT');
});

test('AC01 real #544 feed form accepted; missing/malformed target or taskIdentityDigest denied', () => {
  const { svc } = makeService();
  const e = event();
  assert.equal(svc.intake(e, binding()).state, 'PENDING');
  const { target, ...noTarget } = event();
  assert.throws(() => svc.intake(noTarget, binding()), /PAN601_EVENT_DENIED/);
  const { taskIdentityDigest, ...noDigest } = event();
  assert.throws(() => svc.intake(noDigest, binding()), /PAN601_EVENT_DENIED/);
  assert.throws(() => svc.intake({ ...event(), taskIdentityDigest: 'not-hex' }, binding()), /PAN601_EVENT_DENIED/);
  assert.throws(() => svc.intake({ ...event(), target: { ...event().target, pluginId: 'other' } }, binding()), /PAN601_EVENT_DENIED/);
  assert.throws(() => svc.intake({ ...event(), target: { ...event().target, params: { objectId: 'AP-PAN516-MATCHED-01' } } }, binding()), /PAN601_EVENT_DENIED/);
  assert.throws(() => svc.intake({ ...event(), target: { ...event().target, params: { objectId: 'OTHER-01', revision: 1 } } }, binding()), /PAN601_EVENT_DENIED/);
  // Valid feed shape but not OPEN: intake ok, delivery denied.
  const done = svc.intake({ ...event(), status: 'DONE' }, binding());
  assert.throws(() => svc.deliver(done.key), /PAN601_EVENT_NOT_OPEN_DENIED/);
});

test('AC03 PRIVATE event on SHARED audio target speaks only neutral notice', () => {
  const { svc } = makeService();
  const { key } = svc.intake(event(), binding({ audioTargetId: 'shared-speaker', audioTargetPrivacy: 'SHARED', text: 'Geheimer Inhalt' }));
  assert.equal(svc.deliver(key).spoken, 'Sie haben eine neue Nachricht.');
  assert.throws(() => svc.intake(event(), binding({ audioTargetPrivacy: 'UNKNOWN' })), /PAN601_BINDING_DENIED/);
});

test('AC02/AC04 playback loss: deliver locked, retry needs new lease, read preserved from record', () => {
  const { svc } = makeService();
  const { key } = svc.intake(event(), binding());
  assert.equal(svc.deliver(key, { leaseId: 'lease-1' }).outcome, 'ANNOUNCED');
  svc.markRead(key);
  const lost = svc.markPlaybackLost(key);
  assert.equal(lost.state, 'PLAYBACK_UNKNOWN'); assert.equal(lost.heard, false); assert.equal(lost.read, true);
  assert.throws(() => svc.deliver(key), /PAN601_REANNOUNCE_DENIED/);
  assert.throws(() => svc.retryDelivery(key, { leaseId: 'lease-1' }), /PAN601_RETRY_DENIED/); // same lease
  const r = svc.retryDelivery(key, { leaseId: 'lease-2' });
  assert.equal(r.outcome, 'ANNOUNCED'); assert.equal(r.read, true); assert.equal(r.heard, false); assert.equal(r.completed, false);
});

test('AC04 failed retry (model/lease/gate) keeps *_UNKNOWN lock: plain deliver still denied', () => {
  // viaModel retry must not unlock (feedback reproduction 1)
  const { svc } = makeService();
  const { key } = svc.intake(event(), binding());
  svc.markDeliveryLost(key);
  assert.throws(() => svc.retryDelivery(key, { leaseId: 'l2', viaModel: true }), /PAN601_MODEL_DELIVERY_DENIED/);
  assert.throws(() => svc.deliver(key), /PAN601_REANNOUNCE_DENIED/);
  assert.equal(svc.retryDelivery(key, { leaseId: 'l2' }).outcome, 'ANNOUNCED');

  // Bad lease retry must not unlock (feedback reproduction 2)
  const { svc: svc2, setLease } = makeService();
  const k2 = svc2.intake(event(), binding()).key;
  svc2.markDeliveryLost(k2);
  setLease(false);
  assert.throws(() => svc2.retryDelivery(k2, { leaseId: 'bad' }), /PAN601_AUDIO_LEASE_DENIED/);
  setLease(true);
  assert.throws(() => svc2.deliver(k2, { leaseId: 'good' }), /PAN601_REANNOUNCE_DENIED/);
  assert.equal(svc2.snapshot().records[0].state, 'DELIVERY_UNKNOWN');
  assert.equal(svc2.retryDelivery(k2, { leaseId: 'good' }).outcome, 'ANNOUNCED');

  // Gate failure (rights revoked) on retry must not unlock either
  const { svc: svc3, setRights } = makeService();
  const k3 = svc3.intake(event(), binding()).key;
  svc3.deliver(k3);
  svc3.markPlaybackLost(k3);
  setRights(false);
  assert.throws(() => svc3.retryDelivery(k3, { leaseId: 'lease-2' }), /PAN601_RIGHTS_REVOKED_DENIED/);
  setRights(true);
  assert.throws(() => svc3.deliver(k3), /PAN601_REANNOUNCE_DENIED/);
  assert.equal(svc3.snapshot().records[0].state, 'PLAYBACK_UNKNOWN');
  assert.equal(svc3.retryDelivery(k3, { leaseId: 'lease-2' }).outcome, 'ANNOUNCED');
});

test('AC03 intake preserves native read bit from #544 feed; announcement does not change it', () => {
  const { svc } = makeService();
  const alreadyRead = svc.intake({ ...event(), read: true }, binding());
  assert.equal(alreadyRead.read, true);
  assert.equal(svc.deliver(alreadyRead.key).read, true);
  assert.equal(svc.snapshot().records.find((r) => r.key === alreadyRead.key).read, true);
  const unread = svc.intake({ ...event(), read: false }, binding());
  assert.equal(unread.read, false);
  assert.equal(svc.deliver(unread.key).read, false);
});

test('AC01 createdAtMs must be >= 1 (contract epoch-ms, not 0)', () => {
  const { svc } = makeService();
  assert.throws(() => svc.intake({ ...event(), createdAtMs: 0, expiresAtMs: 1000 }, binding()), /PAN601_EVENT_DENIED/);
  assert.throws(() => svc.intake({ ...event(), createdAtMs: -5, expiresAtMs: 1000 }, binding()), /PAN601_EVENT_DENIED/);
});

test('AC02 deliver rejects non-string leaseId instead of skipping the lease binding', () => {
  for (const bad of [123, true, null, {}, '', 'x'.repeat(129)]) {
    const { svc } = makeService();
    const { key } = svc.intake(event(), binding());
    assert.throws(() => svc.deliver(key, { leaseId: bad }), /PAN601_AUDIO_LEASE_DENIED/, String(bad));
    assert.equal(svc.snapshot().records[0].state, 'PENDING');
  }
  const { svc } = makeService();
  const { key } = svc.intake(event(), binding());
  assert.equal(svc.deliver(key, { leaseId: 'lease-1' }).outcome, 'ANNOUNCED');
});

test('AC04 non-integer or out-of-range tzOffsetMinutes is denied, not coerced to UTC', () => {
  for (const bad of ['x', 1.5, NaN, 841, -841, null]) {
    assert.throws(() => makeService({ extra: { tzOffsetMinutes: bad } }), /PAN601_QUIET_HOURS_DENIED/, String(bad));
  }
  // Boundary offsets are accepted and actually shift the quiet window.
  const { svc, setNow } = makeService({ extra: { tzOffsetMinutes: 60 } });
  const { key } = svc.intake({ ...event(), expiresAtMs: Date.UTC(2026, 11, 24, 12, 0, 0) }, binding());
  setNow(Date.UTC(2026, 11, 22, 21, 0, 0)); // 22:00 local (+60) -> quiet
  assert.throws(() => svc.deliver(key), /PAN601_QUIET_HOURS_DENIED/);
  setNow(Date.UTC(2026, 11, 22, 12, 0, 0)); // 13:00 local -> allowed
  assert.equal(svc.deliver(key).outcome, 'ANNOUNCED');
});

test('AC04 forged restore snapshots are denied and leave current state intact', () => {
  const { svc } = makeService();
  const { key } = svc.intake(event(), binding());
  const baseSnap = () => JSON.parse(JSON.stringify(svc.snapshot()));
  const { svc: target } = makeService();
  const keep = target.intake(event(), binding());
  const forged = [
    (s) => { s.records[0].state = 'PLAYED'; s.records[0].heard = true; s.records[0].playedAtMs = base; }, // heard without announce/play
    (s) => { s.records[0].heard = true; }, // PENDING heard
    (s) => { s.records[0].state = 'ANNOUNCED'; s.records[0].heard = true; s.records[0].announcedAtMs = base; s.records[0].attempts = 1; },
    (s) => { s.records[0].state = 'PLAYED'; s.records[0].playedAtMs = base; s.records[0].announcedAtMs = base; s.records[0].attempts = 1; }, // heard false in PLAYED
    (s) => { s.records[0].state = 'DELIVERY_UNKNOWN'; s.records[0].lastError = 'PLAYBACK_LOST'; },
    (s) => { s.records[0].state = 'UNKNOWN'; },
    (s) => { s.records[0].extra = true; },
    (s) => { s.records[0].createdAtMs = 0; },
    (s) => { s.records.push({ ...s.records[0] }); }, // duplicate key
    (s) => { s.attempts.push({ key: 'nobody|x', atMs: base }); },
    (s) => { s.schemaVersion = 'other/v9'; },
  ];
  for (const forge of forged) {
    const snap = baseSnap(); forge(snap);
    assert.throws(() => target.restore(snap), /PAN601_SNAPSHOT_DENIED/);
    assert.equal(target.snapshot().records[0].key, keep.key); // untouched
    assert.equal(target.snapshot().records[0].state, 'PENDING');
  }
});

test('AC01 quota is isolated per exact recipient even when ids share a prefix / contain "|"', () => {
  const svc = createNativeAnnouncementService({
    registry: { ERV_LOCAL_EVIDENCE_APPROVAL_REQUIRED: { privacyClass: 'PRIVATE' } },
    subscriptions: { 'u|v': ['ERV_LOCAL_EVIDENCE_APPROVAL_REQUIRED'], 'u': ['ERV_LOCAL_EVIDENCE_APPROVAL_REQUIRED'] },
    quietHours: null, quota: { maxPerWindow: 1, windowMs: 60_000 }, rights: () => true,
    audio: (r) => ({ granted: true, ...r }), clock: () => base,
  });
  const bindFor = (r) => binding({ recipientSubjectId: r });
  const uv1 = svc.intake(event(), bindFor('u|v')).key;
  const u1 = svc.intake(event(), bindFor('u')).key;
  assert.equal(svc.deliver(uv1).outcome, 'ANNOUNCED');
  // Feedback reproduction 1: 'u' must not be charged for 'u|v' (prefix 'u|').
  assert.equal(svc.deliver(u1).outcome, 'ANNOUNCED');
  const uv2 = svc.intake(event(), bindFor('u|v')).key;
  const u2 = svc.intake(event(), bindFor('u')).key;
  assert.throws(() => svc.deliver(uv2), /PAN601_QUOTA_EXCEEDED_DENIED/);
  assert.throws(() => svc.deliver(u2), /PAN601_QUOTA_EXCEEDED_DENIED/);
  // Quota history survives restore, still isolated per exact recipient.
  const restoredSvc = createNativeAnnouncementService({
    registry: { ERV_LOCAL_EVIDENCE_APPROVAL_REQUIRED: { privacyClass: 'PRIVATE' } },
    subscriptions: { 'u|v': ['ERV_LOCAL_EVIDENCE_APPROVAL_REQUIRED'], 'u': ['ERV_LOCAL_EVIDENCE_APPROVAL_REQUIRED'] },
    quietHours: null, quota: { maxPerWindow: 1, windowMs: 60_000 }, rights: () => true,
    audio: (r) => ({ granted: true, ...r }), clock: () => base,
  });
  assert.equal(restoredSvc.restore(JSON.parse(JSON.stringify(svc.snapshot()))).outcome, 'RESTORED');
  assert.throws(() => restoredSvc.deliver(uv2), /PAN601_QUOTA_EXCEEDED_DENIED/);
  assert.throws(() => restoredSvc.deliver(u2), /PAN601_QUOTA_EXCEEDED_DENIED/);
});

test('AC01/AC04 restore cross-checks attempts history against records', () => {
  const { svc } = makeService();
  const { key } = svc.intake(event(), binding());
  svc.deliver(key); // attempts=1, one structured attempt entry
  const clean = () => JSON.parse(JSON.stringify(svc.snapshot()));
  const { svc: target } = makeService();
  const keep = target.intake(event(), binding());
  const forged = [
    (s) => { s.attempts = []; }, // emptied quota history for ANNOUNCED record
    (s) => { s.attempts.push({ ...s.attempts[0] }); }, // duplicate: 2 entries, attempts=1
    (s) => { s.attempts[0].atMs = base + 1; }, // latest entry no longer matches announcedAtMs
    (s) => { s.attempts[0].recipientSubjectId = 'u|v'; }, // entry bound to wrong recipient
    (s) => { s.attempts[0].key = 'nobody'; }, // unknown record
    (s) => { s.attempts[0] = { key: s.records[0].key, atMs: base }; }, // old un-structured form
  ];
  for (const forge of forged) {
    const snap = clean(); forge(snap);
    assert.throws(() => target.restore(snap), /PAN601_SNAPSHOT_DENIED/);
    assert.equal(target.snapshot().records[0].key, keep.key); // untouched
  }
  // Phantom attempt for a PENDING record (attempts=0).
  const { svc: pendingSvc } = makeService();
  const pk = pendingSvc.intake(event(), binding()).key;
  const phantom = JSON.parse(JSON.stringify(pendingSvc.snapshot()));
  phantom.attempts.push({ recipientSubjectId: RECIPIENT, key: pk, atMs: base });
  assert.throws(() => target.restore(phantom), /PAN601_SNAPSHOT_DENIED/);
  // Legitimate announced snapshot restores and quota still applies.
  assert.equal(target.restore(clean()).outcome, 'RESTORED');
  assert.equal(target.snapshot().attempts.length, 1);
  assert.equal(target.snapshot().records.find((r) => r.key === key).attempts, 1);
});

test('AC01 subscriptions are copied at construction; later caller mutation does not change the gate', () => {
  const subs = { [RECIPIENT]: ['ERV_LOCAL_EVIDENCE_APPROVAL_REQUIRED'], other: [] };
  const svc = createNativeAnnouncementService({
    registry: { ERV_LOCAL_EVIDENCE_APPROVAL_REQUIRED: { privacyClass: 'PRIVATE' } },
    subscriptions: subs, quietHours: null, quota: { maxPerWindow: 5, windowMs: 60_000 },
    rights: () => true, audio: (r) => ({ granted: true, ...r }), clock: () => base,
  });
  subs[RECIPIENT] = []; // revoke from the outside after construction
  subs.other = ['ERV_LOCAL_EVIDENCE_APPROVAL_REQUIRED']; // grant from the outside
  assert.equal(svc.deliver(svc.intake(event(), binding()).key).outcome, 'ANNOUNCED');
  assert.throws(() => svc.deliver(svc.intake(event(), binding({ recipientSubjectId: 'other' })).key), /PAN601_NOT_SUBSCRIBED_DENIED/);
});

test('AC01/AC04 registry, quota and quietHours are copied at construction; later caller mutation does not change the gate', () => {
  const registry = { ERV_LOCAL_EVIDENCE_APPROVAL_REQUIRED: { privacyClass: 'PRIVATE' } };
  const quietHours = { start: 1320, end: 420 };
  const quota = { maxPerWindow: 2, windowMs: 60_000 };
  let now = base;
  const svc = createNativeAnnouncementService({
    registry, subscriptions: { [RECIPIENT]: ['ERV_LOCAL_EVIDENCE_APPROVAL_REQUIRED'] }, quietHours, quota,
    rights: () => true, audio: (r) => ({ granted: true, ...r }), clock: () => now,
  });
  const keys = [event(), event(), event()].map((e) => svc.intake(e, binding()).key);
  svc.deliver(keys[0]); svc.deliver(keys[1]);
  // Mutate all three caller-owned configs after construction.
  quota.maxPerWindow = 99; quota.windowMs = 1;
  quietHours.start = 0; quietHours.end = 1; // would disable quiet hours
  registry.ERV_LOCAL_EVIDENCE_APPROVAL_REQUIRED.privacyClass = 'SHARED';
  // Quota gate still uses the frozen maxPerWindow=2.
  assert.throws(() => svc.deliver(keys[2]), /PAN601_QUOTA_EXCEEDED_DENIED/);
  // New intake still binds the frozen PRIVATE class, not the mutated SHARED.
  const fresh = svc.intake({ ...event(), expiresAtMs: Date.UTC(2026, 11, 24, 12, 0, 0) }, binding());
  assert.equal(fresh.state, 'PENDING');
  assert.equal(svc.snapshot().records.find((r) => r.key === fresh.key).privacyClass, 'PRIVATE');
  // Quiet hours still use the frozen 22:00->07:00 window.
  now = Date.UTC(2026, 11, 22, 23, 59, 59);
  assert.throws(() => svc.deliver(fresh.key), /PAN601_QUIET_HOURS_DENIED/);
  now = Date.UTC(2026, 11, 23, 12, 0, 0);
  // Still quota-blocked at the frozen window: the earlier two attempts are
  // inside 60s of the original base? No — clock moved past it, so deliverable.
  assert.equal(svc.deliver(fresh.key).outcome, 'ANNOUNCED');
});

test('AC04 restore denies announcedAtMs / playedAtMs before createdAtMs', () => {
  const { svc } = makeService();
  const { key } = svc.intake(event(), binding());
  svc.deliver(key); svc.confirmPlayed(key);
  const forged = JSON.parse(JSON.stringify(svc.snapshot()));
  forged.records[0].announcedAtMs = forged.records[0].createdAtMs - 1;
  forged.records[0].playedAtMs = forged.records[0].createdAtMs; // >= announced, but announced < created
  forged.attempts[0].atMs = forged.records[0].announcedAtMs;
  const { svc: target } = makeService();
  const keep = target.intake(event(), binding());
  assert.throws(() => target.restore(forged), /PAN601_SNAPSHOT_DENIED/);
  assert.equal(target.snapshot().records[0].key, keep.key);
  // playedAtMs alone before createdAtMs (announced kept valid) is also denied.
  const forged2 = JSON.parse(JSON.stringify(svc.snapshot()));
  forged2.records[0].playedAtMs = forged2.records[0].createdAtMs - 1;
  forged2.records[0].announcedAtMs = forged2.records[0].createdAtMs - 2;
  forged2.attempts[0].atMs = forged2.records[0].announcedAtMs;
  assert.throws(() => target.restore(forged2), /PAN601_SNAPSHOT_DENIED/);
  // Legitimate round-trip still restores.
  assert.equal(target.restore(JSON.parse(JSON.stringify(svc.snapshot()))).outcome, 'RESTORED');
});
test('AC04 legitimate snapshot/restore round-trips for PLAYED, PLAYBACK_UNKNOWN and COMPLETED', () => {
  const { svc } = makeService({ extra: { quota: { maxPerWindow: 5, windowMs: 60_000 } } });
  const played = svc.intake(event(), binding());
  svc.deliver(played.key, { leaseId: 'l1' }); svc.confirmPlayed(played.key);
  const lost = svc.intake(event(), binding());
  svc.deliver(lost.key, { leaseId: 'l2' }); svc.markPlaybackLost(lost.key);
  const done = svc.intake(event(), binding());
  svc.deliver(done.key); svc.complete(done.key);
  const { svc: restored } = makeService({ extra: { quota: { maxPerWindow: 5, windowMs: 60_000 } } });
  assert.equal(restored.restore(JSON.parse(JSON.stringify(svc.snapshot()))).outcome, 'RESTORED');
  assert.deepEqual(restored.snapshot().records.map((r) => [r.state, r.heard, r.completed]), svc.snapshot().records.map((r) => [r.state, r.heard, r.completed]));
  assert.equal(restored.deliver(played.key).heard, true);
  assert.throws(() => restored.deliver(lost.key), /PAN601_REANNOUNCE_DENIED/);
  assert.equal(restored.retryDelivery(lost.key, { leaseId: 'l3' }).outcome, 'ANNOUNCED');
});
