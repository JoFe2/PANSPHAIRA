// PAN601 backend-only private, deduplicated native announcement.
// Consumes pan544-shaped events (pansphaira.workspace-notifications/event/v1).
// No model-callable tool is exposed: delivery is a trusted backend operation.
// Announcement/playback never set personal read or business completion.
import { createHash } from 'node:crypto';

export const PAN601_SCHEMA = 'pansphaira.pan601/native-announcement/v1';
export const PAN544_EVENT_SCHEMA = 'pansphaira.workspace-notifications/event/v1';
// Closed #544 contract (packages/contracts/src/workspace-notifications-v1.ts:
// WORKSPACE_NOTIFICATION_KIND_V1). No other kind is registered or accepted.
export const PAN544_KIND = 'ERV_LOCAL_EVIDENCE_APPROVAL_REQUIRED';
// Backend-only by design: intentionally empty. `events.deliver` must never appear here.
export const MODEL_TOOL_CATALOG = Object.freeze([]);

const HEX64 = /^[a-f0-9]{64}$/;
const fail = (code) => { throw new Error(code); };
const isRecord = (v) => !!v && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
const exactKeys = (v, keys, code) => {
  if (!isRecord(v)) fail(code);
  const ks = Reflect.ownKeys(Object.getOwnPropertyDescriptors(v));
  if (ks.length !== keys.length || ks.some((k) => typeof k !== 'string' || !keys.includes(k))) fail(code);
};
const frozen = (v) => { if (v && typeof v === 'object') { Object.values(v).forEach(frozen); Object.freeze(v); } return v; };
export const digest = (v) => createHash('sha256').update(JSON.stringify(v)).digest('hex');

function minuteOfDay(dateMs, tzOffsetMinutes = 0) {
  const d = new Date(dateMs + tzOffsetMinutes * 60000);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}
// Quiet window may wrap midnight, e.g. 22:00 (1320) -> 07:00 (420).
function inQuiet(nowMs, quiet, tzOffsetMinutes) {
  if (!quiet) return false;
  const m = minuteOfDay(nowMs, tzOffsetMinutes);
  return quiet.start <= quiet.end ? (m >= quiet.start && m < quiet.end) : (m >= quiet.start || m < quiet.end);
}

export function createNativeAnnouncementService(options) {
  if (!isRecord(options) || Reflect.ownKeys(Object.getOwnPropertyDescriptors(options)).some((k) => !['registry', 'subscriptions', 'quietHours', 'quota', 'rights', 'audio', 'clock', 'tzOffsetMinutes'].includes(k))) fail('PAN601_OPTIONS_DENIED');
  exactKeys(options, Object.hasOwn(options, 'tzOffsetMinutes') ? ['registry', 'subscriptions', 'quietHours', 'quota', 'rights', 'audio', 'clock', 'tzOffsetMinutes'] : ['registry', 'subscriptions', 'quietHours', 'quota', 'rights', 'audio', 'clock'], 'PAN601_OPTIONS_DENIED');
  const { registry, subscriptions, quietHours, quota, rights, audio, clock } = options;
  // Closed registry: exactly the single kind of the #544 contract, PRIVATE.
  // Any additional, renamed or re-classified kind is denied at construction.
  if (!isRecord(registry) || Object.keys(registry).length !== 1 || !Object.hasOwn(registry, PAN544_KIND)
    || !isRecord(registry[PAN544_KIND])) fail('PAN601_REGISTRY_DENIED');
  exactKeys(registry[PAN544_KIND], ['privacyClass'], 'PAN601_REGISTRY_DENIED');
  if (registry[PAN544_KIND].privacyClass !== 'PRIVATE') fail('PAN601_REGISTRY_DENIED');
  // Copy + freeze at construction (as for subscriptions): later mutation of
  // the caller's registry must not re-classify kinds or change the gate.
  const frozenRegistry = Object.freeze({ [PAN544_KIND]: Object.freeze({ privacyClass: registry[PAN544_KIND].privacyClass }) });
  if (!isRecord(subscriptions) || typeof rights !== 'function' || typeof audio !== 'function' || typeof clock !== 'function') fail('PAN601_OPTIONS_DENIED');
  for (const subs of Object.values(subscriptions)) {
    if (!Array.isArray(subs) || subs.some((k) => k !== PAN544_KIND)) fail('PAN601_OPTIONS_DENIED');
  }
  // Copy at construction: later mutation of the caller's object must not
  // silently change gate behaviour without re-validation.
  const subscriptionByRecipient = {};
  for (const [recipient, subs] of Object.entries(subscriptions)) {
    Object.defineProperty(subscriptionByRecipient, recipient, {
      value: Object.freeze([...subs]), enumerable: true, writable: false, configurable: false,
    });
  }
  exactKeys(quota, ['maxPerWindow', 'windowMs'], 'PAN601_QUOTA_DENIED');
  if (!Number.isSafeInteger(quota.maxPerWindow) || quota.maxPerWindow < 1 || quota.maxPerWindow > 128
    || !Number.isSafeInteger(quota.windowMs) || quota.windowMs < 1) fail('PAN601_QUOTA_DENIED');
  const frozenQuota = Object.freeze({ maxPerWindow: quota.maxPerWindow, windowMs: quota.windowMs });
  const quietInput = quietHours ?? null;
  if (quietInput && (!isRecord(quietInput) || Object.keys(quietInput).length !== 2 || !Number.isSafeInteger(quietInput.start) || !Number.isSafeInteger(quietInput.end)
    || quietInput.start < 0 || quietInput.start > 1439 || quietInput.end < 0 || quietInput.end > 1439 || quietInput.start === quietInput.end)) fail('PAN601_QUIET_HOURS_DENIED');
  // Copy + freeze: later caller mutation must not open/close the quiet window.
  const quiet = quietInput ? Object.freeze({ start: quietInput.start, end: quietInput.end }) : null;
  // Strict: a present but non-integer/out-of-range offset is a denial, never
  // silently coerced to UTC (quiet hours would be computed in the wrong zone).
  const tzOffsetMinutes = Object.hasOwn(options, 'tzOffsetMinutes') ? options.tzOffsetMinutes : 0;
  if (!Number.isSafeInteger(tzOffsetMinutes) || Math.abs(tzOffsetMinutes) > 840) fail('PAN601_QUIET_HOURS_DENIED');

  // key: eventId|eventRevision|recipientSubjectId|sourceEpoch
  const records = new Map();
  // Structured {recipientSubjectId, key, atMs} for quota: only successful
  // announcements. Recipient is a field, never a string prefix, so an id
  // containing '|' cannot bleed into another recipient's quota. The full
  // history is retained (the gate filters by window) so restore() can
  // cross-check every entry against its record exactly.
  const attempts = [];

  function keyOf(b) { return `${b.eventId}|${b.eventRevision}|${b.recipientSubjectId}|${b.sourceEpoch}`; }

  // Real #544 feed form (src/pan544/native-notifications.mjs feed() and
  // packages/contracts workspace-notifications-v1.ts): target + taskIdentityDigest
  // are mandatory parts of the versioned handoff, not optional extras.
  function validateTarget(target, code = 'PAN601_EVENT_DENIED') {
    exactKeys(target, ['pluginId', 'routeId', 'params'], code);
    exactKeys(target.params, ['objectId', 'revision'], code);
    if (target.pluginId !== 'pan.erv' || target.routeId !== 'pan.erv.route'
      || !['AP-PAN516-MATCHED-01', 'AP-PAN516-PARTIAL-01'].includes(target.params.objectId)
      || !Number.isSafeInteger(target.params.revision) || target.params.revision < 1) fail(code);
  }
  const EVENT_STATUSES = ['OPEN', 'DONE', 'REMOVED', 'OBSOLETE', 'PLUGIN_REMOVED', 'PLUGIN_DISABLED', 'EXPIRED'];

  function validateIntake(event, binding) {
    exactKeys(event, ['schemaVersion', 'eventId', 'eventRevision', 'kind', 'target', 'taskIdentityDigest', 'status', 'read', 'createdAtMs', 'expiresAtMs'], 'PAN601_EVENT_DENIED');
    exactKeys(binding, ['recipientSubjectId', 'sourceEpoch', 'audioTargetId', 'audioTargetPrivacy', 'text'], 'PAN601_BINDING_DENIED');
    if (event.schemaVersion !== PAN544_EVENT_SCHEMA || typeof event.eventId !== 'string' || !HEX64.test(event.eventId)
      || !Number.isSafeInteger(event.eventRevision) || event.eventRevision < 1
      || typeof event.kind !== 'string' || event.kind !== PAN544_KIND
      || !HEX64.test(event.taskIdentityDigest)
      || typeof event.read !== 'boolean' || !Number.isSafeInteger(event.createdAtMs) || event.createdAtMs < 1 || !Number.isSafeInteger(event.expiresAtMs)
      || event.expiresAtMs <= event.createdAtMs || !EVENT_STATUSES.includes(event.status)) fail('PAN601_EVENT_DENIED');
    validateTarget(event.target);
    if (typeof binding.recipientSubjectId !== 'string' || binding.recipientSubjectId.length < 1 || binding.recipientSubjectId.length > 256
      || typeof binding.sourceEpoch !== 'string' || !HEX64.test(binding.sourceEpoch)
      || typeof binding.audioTargetId !== 'string' || binding.audioTargetId.length < 1 || binding.audioTargetId.length > 128
      || !['PRIVATE', 'SHARED'].includes(binding.audioTargetPrivacy)
      || typeof binding.text !== 'string' || binding.text.length < 1 || binding.text.length > 500) fail('PAN601_BINDING_DENIED');
    return binding;
  }

  // A known record for the same eventId makes a lower revision, or an
  // intake under a different source epoch, stale. Shared by intake() and
  // replay() so the normal intake path cannot bypass the replay guard.
  function assertNotStale(event, binding) {
    for (const r of records.values()) {
      if (r.eventId !== event.eventId) continue;
      if (r.eventRevision > event.eventRevision || r.sourceEpoch !== binding.sourceEpoch) fail('PAN601_STALE_REPLAY_DENIED');
    }
  }

  // Trusted backend intake only. Returns a pending record; no audio yet.
  function intake(event, binding) {
    validateIntake(event, binding);
    const key = keyOf({ eventId: event.eventId, eventRevision: event.eventRevision, recipientSubjectId: binding.recipientSubjectId, sourceEpoch: binding.sourceEpoch });
    const existing = records.get(key);
    if (existing) return frozen({ outcome: 'DUPLICATE_NO_NEW_EFFECT', key, state: existing.state, read: existing.read, completed: existing.completed, heard: existing.heard });
    assertNotStale(event, binding);
    const rec = {
      key, eventId: event.eventId, eventRevision: event.eventRevision, kind: event.kind,
      target: structuredClone(event.target), taskIdentityDigest: event.taskIdentityDigest, status: event.status,
      recipientSubjectId: binding.recipientSubjectId, sourceEpoch: binding.sourceEpoch,
      audioTargetId: binding.audioTargetId, audioTargetPrivacy: binding.audioTargetPrivacy, text: binding.text,
      privacyClass: frozenRegistry[event.kind].privacyClass,
      createdAtMs: event.createdAtMs, expiresAtMs: event.expiresAtMs,
      state: 'PENDING', announcedAtMs: null, playedAtMs: null, read: event.read, completed: false, heard: false,
      attempts: 0, lastError: null, lastLeaseId: null,
    };
    records.set(key, rec);
    return frozen({ outcome: 'INTAKED', key, state: rec.state, read: rec.read, completed: false, heard: false });
  }

  function lookup(key) { const r = records.get(key); if (!r) fail('PAN601_RECORD_DENIED'); return r; }

  // Server-side gates re-evaluated at delivery time. Throws a coded denial; returns spoken text.
  function gate(rec, nowMs) {
    // A higher revision for the same event/recipient/epoch known by the time
    // of delivery makes this record stale, even if it was intaked first.
    for (const r of records.values()) {
      if (r !== rec && r.eventId === rec.eventId && r.recipientSubjectId === rec.recipientSubjectId
        && r.sourceEpoch === rec.sourceEpoch && r.eventRevision > rec.eventRevision) fail('PAN601_STALE_REPLAY_DENIED');
    }
    if (!subscriptionByRecipient[rec.recipientSubjectId]?.includes(rec.kind)) fail('PAN601_NOT_SUBSCRIBED_DENIED');
    if (rec.status !== 'OPEN') fail('PAN601_EVENT_NOT_OPEN_DENIED');
    if (nowMs >= rec.expiresAtMs) fail('PAN601_EVENT_EXPIRED_DENIED');
    if (inQuiet(nowMs, quiet, tzOffsetMinutes)) fail('PAN601_QUIET_HOURS_DENIED');
    const cutoff = nowMs - frozenQuota.windowMs;
    // Exact recipient field + window filter; do not destructively prune:
    // pruning would make a snapshot's attempts history unrecoverable and
    // restore() could not verify quota history against records.
    if (attempts.filter((a) => a.recipientSubjectId === rec.recipientSubjectId && a.atMs > cutoff).length >= frozenQuota.maxPerWindow) fail('PAN601_QUOTA_EXCEEDED_DENIED');
    // Rights are re-checked immediately before delivery, never cached from intake.
    if (rights({ eventId: rec.eventId, eventRevision: rec.eventRevision, recipientSubjectId: rec.recipientSubjectId, sourceEpoch: rec.sourceEpoch, audioTargetId: rec.audioTargetId }) !== true) fail('PAN601_RIGHTS_REVOKED_DENIED');
    // Neutral when either the kind is SHARED or the actual audio target is
    // shared: a PRIVATE event must never leak full text on a shared speaker.
    return rec.privacyClass === 'PRIVATE' && rec.audioTargetPrivacy === 'PRIVATE' ? rec.text : 'Sie haben eine neue Nachricht.';
  }

  function deliver(key, opts = {}) {
    if (!isRecord(opts) || Reflect.ownKeys(Object.getOwnPropertyDescriptors(opts)).some((k) => !['viaModel', 'leaseId'].includes(k)) || (Object.hasOwn(opts, 'viaModel') && typeof opts.viaModel !== 'boolean')) fail('PAN601_DELIVER_DENIED');
    if (opts.viaModel === true) fail('PAN601_MODEL_DELIVERY_DENIED');
    const rec = lookup(key);
    const nowMs = clock();
    if (rec.state === 'ANNOUNCED' || rec.state === 'PLAYED') return frozen({ outcome: 'DUPLICATE_NO_NEW_EFFECT', key, state: rec.state, read: rec.read, completed: rec.completed, heard: rec.heard });
    if (rec.state === 'COMPLETED' || rec.state === 'READ') fail('PAN601_TERMINAL_DENIED');
    // Unknown delivery/playback: never silently re-announce (double announcement).
    // Recovery only via explicit retryDelivery() with a new audio lease.
    if (rec.state === 'DELIVERY_UNKNOWN' || rec.state === 'PLAYBACK_UNKNOWN') fail('PAN601_REANNOUNCE_DENIED');
    // A supplied leaseId must be a string and must match the lease reply;
    // a numeric/boolean/object leaseId is denied, never skipped by a
    // typeof-string guard (same strictness as retryDelivery()).
    if (Object.hasOwn(opts, 'leaseId') && (typeof opts.leaseId !== 'string' || opts.leaseId.length < 1 || opts.leaseId.length > 128)) fail('PAN601_AUDIO_LEASE_DENIED');
    const spoken = gate(rec, nowMs);
    // Audio lease is bound to event identity, event revision, recipient,
    // source epoch, one audio target and (when supplied) the lease id.
    const lease = audio({ eventId: rec.eventId, eventRevision: rec.eventRevision, recipientSubjectId: rec.recipientSubjectId, sourceEpoch: rec.sourceEpoch, audioTargetId: rec.audioTargetId, leaseId: opts.leaseId });
    if (!isRecord(lease) || lease.granted !== true || lease.eventId !== rec.eventId || lease.audioTargetId !== rec.audioTargetId || lease.sourceEpoch !== rec.sourceEpoch
      || lease.eventRevision !== rec.eventRevision || lease.recipientSubjectId !== rec.recipientSubjectId
      || (Object.hasOwn(opts, 'leaseId') && lease.leaseId !== opts.leaseId)) fail('PAN601_AUDIO_LEASE_DENIED');
    rec.state = 'ANNOUNCED'; rec.announcedAtMs = nowMs; rec.attempts += 1; rec.lastError = null;
    rec.lastLeaseId = typeof opts.leaseId === 'string' ? opts.leaseId : null;
    attempts.push({ recipientSubjectId: rec.recipientSubjectId, key, atMs: nowMs });
    // Announcing does not mark read, heard or completed; report the real record.
    return frozen({ outcome: 'ANNOUNCED', key, state: rec.state, read: rec.read, completed: rec.completed, heard: rec.heard, spoken });
  }

  // Sink confirms playback. Only this sets heard=true, and never read/completed.
  function confirmPlayed(key) {
    const rec = lookup(key);
    if (rec.state === 'ANNOUNCED') { rec.state = 'PLAYED'; rec.playedAtMs = clock(); rec.heard = true; }
    return frozen({ outcome: rec.state === 'PLAYED' ? 'PLAYED' : 'DUPLICATE_NO_NEW_EFFECT', key, state: rec.state, read: rec.read, completed: rec.completed, heard: rec.heard });
  }

  // Loss handling: unknown silent delivery / playback is never reported as heard.
  function markDeliveryLost(key) {
    const rec = lookup(key);
    if (rec.state === 'PENDING') { rec.state = 'DELIVERY_UNKNOWN'; rec.lastError = 'DELIVERY_LOST'; rec.heard = false; }
    return frozen({ outcome: rec.state === 'DELIVERY_UNKNOWN' ? 'DELIVERY_UNKNOWN' : 'DUPLICATE_NO_NEW_EFFECT', key, state: rec.state, read: rec.read, completed: rec.completed, heard: rec.heard });
  }
  function markPlaybackLost(key) {
    const rec = lookup(key);
    if (rec.state === 'ANNOUNCED') { rec.state = 'PLAYBACK_UNKNOWN'; rec.lastError = 'PLAYBACK_LOST'; rec.heard = false; }
    return frozen({ outcome: rec.state === 'PLAYBACK_UNKNOWN' ? 'PLAYBACK_UNKNOWN' : 'DUPLICATE_NO_NEW_EFFECT', key, state: rec.state, read: rec.read, completed: rec.completed, heard: rec.heard });
  }
  // Retry only from an *_UNKNOWN state, and only with a new leaseId distinct
  // from the lease that was used for the previous attempt.
  function retryDelivery(key, opts = {}) {
    if (!isRecord(opts) || Reflect.ownKeys(Object.getOwnPropertyDescriptors(opts)).some((k) => !['viaModel', 'leaseId'].includes(k))
      || typeof opts.leaseId !== 'string' || opts.leaseId.length < 1 || opts.leaseId.length > 128) fail('PAN601_RETRY_DENIED');
    const rec = lookup(key);
    if (rec.state !== 'DELIVERY_UNKNOWN' && rec.state !== 'PLAYBACK_UNKNOWN') fail('PAN601_RETRY_DENIED');
    if (rec.lastLeaseId && opts.leaseId === rec.lastLeaseId) fail('PAN601_RETRY_DENIED');
    const prevState = rec.state;
    const prevHeard = rec.heard;
    const prevLastError = rec.lastError;
    rec.state = 'PENDING'; rec.heard = false;
    try {
      return deliver(key, opts);
    } catch (err) {
      // Failed retry must not unlock the record: restore the *_UNKNOWN
      // state so plain deliver() stays locked until a successful retry.
      // deliver() only mutates state on success, so restoring the
      // pre-retry state (and the loss marker) is sufficient and exact.
      rec.state = prevState; rec.heard = prevHeard; rec.lastError = prevLastError;
      throw err;
    }
  }

  // Stale replay: older revision, wrong recipient or old epoch must not revive a record.
  function replay(event, binding) {
    validateIntake(event, binding);
    const key = keyOf({ eventId: event.eventId, eventRevision: event.eventRevision, recipientSubjectId: binding.recipientSubjectId, sourceEpoch: binding.sourceEpoch });
    const existing = records.get(key);
    if (existing) return frozen({ outcome: 'DUPLICATE_NO_NEW_EFFECT', key, state: existing.state, read: existing.read, completed: existing.completed, heard: existing.heard });
    assertNotStale(event, binding);
    return intake(event, binding);
  }

  // Reconnect: pending records only. Announced/played records are returned as-is, never re-announced.
  function reconnect() {
    return [...records.values()].map((r) => frozen({ key: r.key, state: r.state, read: r.read, completed: r.completed, heard: r.heard, action: r.state === 'PENDING' ? 'RETRY_DELIVERY' : 'NO_REANNOUNCE' }));
  }

  // Explicit transitions only.
  function markRead(key) {
    const rec = lookup(key);
    if (rec.read) return frozen({ outcome: 'ALREADY_READ_CONFIRMED', key, state: rec.state, read: true, completed: rec.completed, heard: rec.heard });
    rec.read = true;
    return frozen({ outcome: 'READ_CONFIRMED', key, state: rec.state, read: true, completed: rec.completed, heard: rec.heard });
  }
  function complete(key) {
    const rec = lookup(key);
    if (rec.completed) return frozen({ outcome: 'ALREADY_COMPLETED', key, state: rec.state, read: rec.read, completed: true, heard: rec.heard });
    rec.completed = true; rec.state = 'COMPLETED';
    return frozen({ outcome: 'COMPLETED', key, state: rec.state, read: rec.read, completed: true, heard: rec.heard });
  }

  function snapshot() {
    return frozen({ schemaVersion: PAN601_SCHEMA, records: [...records.values()].map((r) => ({ ...r })), attempts: attempts.map((a) => ({ ...a })) });
  }
  const RECORD_KEYS = ['key', 'eventId', 'eventRevision', 'kind', 'target', 'taskIdentityDigest', 'status', 'recipientSubjectId', 'sourceEpoch', 'audioTargetId', 'audioTargetPrivacy', 'text', 'privacyClass', 'createdAtMs', 'expiresAtMs', 'state', 'announcedAtMs', 'playedAtMs', 'read', 'completed', 'heard', 'attempts', 'lastError', 'lastLeaseId'];
  const RECORD_STATES = ['PENDING', 'ANNOUNCED', 'PLAYED', 'DELIVERY_UNKNOWN', 'PLAYBACK_UNKNOWN', 'COMPLETED'];
  const isTsOrNull = (v) => v === null || (Number.isSafeInteger(v) && v >= 1);
  function validateSnapshotRecord(r) {
    const code = 'PAN601_SNAPSHOT_DENIED';
    exactKeys(r, RECORD_KEYS, code);
    if (typeof r.eventId !== 'string' || !HEX64.test(r.eventId)
      || !Number.isSafeInteger(r.eventRevision) || r.eventRevision < 1
      || r.kind !== PAN544_KIND || !HEX64.test(r.taskIdentityDigest)
      || !EVENT_STATUSES.includes(r.status) || typeof r.read !== 'boolean'
      || !Number.isSafeInteger(r.createdAtMs) || r.createdAtMs < 1
      || !Number.isSafeInteger(r.expiresAtMs) || r.expiresAtMs <= r.createdAtMs
      || typeof r.recipientSubjectId !== 'string' || r.recipientSubjectId.length < 1 || r.recipientSubjectId.length > 256
      || typeof r.sourceEpoch !== 'string' || !HEX64.test(r.sourceEpoch)
      || typeof r.audioTargetId !== 'string' || r.audioTargetId.length < 1 || r.audioTargetId.length > 128
      || !['PRIVATE', 'SHARED'].includes(r.audioTargetPrivacy)
      || typeof r.text !== 'string' || r.text.length < 1 || r.text.length > 500
      || r.privacyClass !== 'PRIVATE' || !RECORD_STATES.includes(r.state)
      || !isTsOrNull(r.announcedAtMs) || !isTsOrNull(r.playedAtMs)
      || typeof r.completed !== 'boolean' || typeof r.heard !== 'boolean'
      || !Number.isSafeInteger(r.attempts) || r.attempts < 0
      || !(r.lastError === null || r.lastError === 'DELIVERY_LOST' || r.lastError === 'PLAYBACK_LOST')
      || !(r.lastLeaseId === null || (typeof r.lastLeaseId === 'string' && r.lastLeaseId.length >= 1 && r.lastLeaseId.length <= 128))) fail(code);
    validateTarget(r.target, code);
    if (r.key !== keyOf(r)) fail(code);
    // Global transition invariants reachable only via the service's own
    // transitions: heard exactly when playback was confirmed, announced
    // exactly when an announcement succeeded, completed exactly in COMPLETED.
    if (r.heard !== (r.playedAtMs !== null)) fail(code);
    if (r.heard && r.state !== 'PLAYED' && r.state !== 'COMPLETED') fail(code);
    if (r.playedAtMs !== null && (r.announcedAtMs === null || r.playedAtMs < r.announcedAtMs)) fail(code);
    if ((r.announcedAtMs !== null && r.announcedAtMs < r.createdAtMs) || (r.playedAtMs !== null && r.playedAtMs < r.createdAtMs)) fail(code);
    if ((r.announcedAtMs !== null) !== (r.attempts >= 1)) fail(code);
    if (r.completed !== (r.state === 'COMPLETED')) fail(code);
    switch (r.state) {
      case 'PENDING':
        if (r.announcedAtMs !== null || r.playedAtMs !== null || r.heard || r.lastError !== null || r.lastLeaseId !== null) fail(code);
        break;
      case 'ANNOUNCED':
        if (r.announcedAtMs === null || r.playedAtMs !== null || r.heard || r.lastError !== null) fail(code);
        break;
      case 'PLAYED':
        if (r.announcedAtMs === null || r.playedAtMs === null || !r.heard || r.lastError !== null) fail(code);
        break;
      case 'DELIVERY_UNKNOWN':
        if (r.announcedAtMs !== null || r.playedAtMs !== null || r.heard || r.lastError !== 'DELIVERY_LOST' || r.lastLeaseId !== null) fail(code);
        break;
      case 'PLAYBACK_UNKNOWN':
        if (r.announcedAtMs === null || r.playedAtMs !== null || r.heard || r.lastError !== 'PLAYBACK_LOST') fail(code);
        break;
      case 'COMPLETED':
        // complete() preserves the prior announcement/playback/loss facts.
        if (r.lastError !== null && r.state === 'COMPLETED') {
          // DELIVERY_LOST only from PENDING, PLAYBACK_LOST only from ANNOUNCED.
          if (r.lastError === 'DELIVERY_LOST' && r.announcedAtMs !== null) fail(code);
          if (r.lastError === 'PLAYBACK_LOST' && r.announcedAtMs === null) fail(code);
        }
        break;
    }
  }
  function restore(snap) {
    exactKeys(snap, ['schemaVersion', 'records', 'attempts'], 'PAN601_SNAPSHOT_DENIED');
    if (snap.schemaVersion !== PAN601_SCHEMA || !Array.isArray(snap.records) || !Array.isArray(snap.attempts)) fail('PAN601_SNAPSHOT_DENIED');
    // Validate everything into fresh structures first; a denied restore
    // must leave the current state untouched.
    const next = new Map();
    for (const r of snap.records) {
      validateSnapshotRecord(r);
      if (next.has(r.key)) fail('PAN601_SNAPSHOT_DENIED');
      next.set(r.key, { ...r, target: structuredClone(r.target) });
    }
    const nextAttempts = snap.attempts.map((a) => {
      exactKeys(a, ['recipientSubjectId', 'key', 'atMs'], 'PAN601_SNAPSHOT_DENIED');
      if (typeof a.recipientSubjectId !== 'string' || a.recipientSubjectId.length < 1 || a.recipientSubjectId.length > 256
        || typeof a.key !== 'string' || a.key.length < 1 || !Number.isSafeInteger(a.atMs) || a.atMs < 1) fail('PAN601_SNAPSHOT_DENIED');
      // Exact binding: the entry must name an existing record by its full
      // record key AND that record's exact recipient — never a prefix match.
      const rec = next.get(a.key);
      if (!rec || rec.recipientSubjectId !== a.recipientSubjectId) fail('PAN601_SNAPSHOT_DENIED');
      return { ...a };
    });
    // Cross-check quota history against records: exactly one entry per
    // successful announcement (record.attempts), so neither deleting nor
    // inventing history survives restore. The latest entry must carry the
    // record's announcedAtMs (deliver() sets both from the same clock read).
    const counts = new Map();
    for (const a of nextAttempts) counts.set(a.key, (counts.get(a.key) ?? 0) + 1);
    for (const r of next.values()) {
      if ((counts.get(r.key) ?? 0) !== r.attempts) fail('PAN601_SNAPSHOT_DENIED');
      if (r.attempts >= 1 && !nextAttempts.some((a) => a.key === r.key && a.atMs === r.announcedAtMs)) fail('PAN601_SNAPSHOT_DENIED');
    }
    records.clear();
    for (const [k, v] of next) records.set(k, v);
    attempts.length = 0;
    attempts.push(...nextAttempts);
    return frozen({ outcome: 'RESTORED', count: records.size });
  }

  return Object.freeze({
    intake, deliver, confirmPlayed, markDeliveryLost, markPlaybackLost, retryDelivery,
    replay, reconnect, markRead, complete, snapshot, restore,
    getModelToolCatalog: () => MODEL_TOOL_CATALOG,
  });
}
