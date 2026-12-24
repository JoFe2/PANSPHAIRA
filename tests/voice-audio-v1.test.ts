import assert from "node:assert/strict";
import { test } from "node:test";
import {
  assessVoiceTranscriptV1, frozenResultDigestV1, freezePan549AnnouncementV1, gateVoiceAudioStartV1, issueVoicePlaybackLeaseV1,
  recordPlaybackV1, renderNumberAnnouncementV1, renderPan549AnnouncementV1, requireFreshConsentAfterRestartV1, validateFrozenPan549AnnouncementV1,
  requireVoiceAudioConsentV1, revalidateFrozenResultV1, transferVoicePlaybackLeaseV1,
  transcriptIntentDigestV1, validateFrozenResultSnapshotV1, validatePlaybackLeaseV1,
  validateVoiceAudioConsentV1, validateVoicePlaybackLeaseV1, validateVoiceTransportRequestV1,
  voicePlaybackReceiptV1, VoicePlaybackLeaseRegistryV1,
  VOICE_AUDIO_CONSENT_SCHEMA_V1, VOICE_AUDIO_FROZEN_RESULT_SCHEMA_V1, VOICE_AUDIO_TRANSPORT_SCHEMA_V1,
} from "../packages/contracts/src/voice-audio-v1.js";
import { sha256HexBrowserV1 } from "../packages/contracts/src/sha256-hex-v1.js";
import { defaultWorkspaceModuleViewV1, invoiceOnlyViewFieldsV1, reduceWorkspaceModuleViewV1 } from "../packages/contracts/src/workspace-module-view-v1.js";
import { VoiceLocalStopV1 } from "../packages/browser-workspace/src/voice-playback-v1.js";
import { createVoiceLocalStopForStreamV1 } from "../packages/browser-workspace/src/voice-audio-gate-v1.js";
import { createHash } from "node:crypto";
import { canonicalJson } from "../packages/contracts/src/canonical-json.js";

const consent = { schemaVersion: VOICE_AUDIO_CONSENT_SCHEMA_V1, profileId: "profile-1", targetId: "target-1", purpose: "MICROPHONE", retention: "EPHEMERAL", diagnostics: false, budgetMs: 5000, grantedAtMs: 1000, expiresAtMs: 20000 };

// Real #546 fixture: a read that validateWorkspaceAgentReadV1 accepts for
// the context below, with a RESIZE proposal whose digests are then bound
// (or deliberately mis-bound) by the voice gate.
function make546Binding(overrides: { beforeDigest?: string; currentRevision?: number; currentViewDigest?: string; tamper?: (r: Record<string, unknown>) => void } = {}) {
  const binding = { origin: "https://localhost:8443", tenantId: "tenant-a", subjectId: "subject-1", sessionId: `session:${"1".repeat(64)}`, instanceId: "instance-1", generation: 1, tabId: `tab:${"2".repeat(32)}`, epoch: 1 };
  const context = { schemaVersion: "pansphaira.workspace-context/readback/v1", contextHandle: `context:${"3".repeat(64)}`, binding, moduleId: "pan.erv", viewId: "pan.erv.view", primaryObject: { objectId: "obj-1", revision: 1 }, revisions: { hostRevision: 1, domainRevision: 1, viewRevision: 1, catalogRevision: 1, selectionRevision: 1 }, selection: { elementId: "pan.erv.module-card", rowId: "invoice-value" }, lease: { issuedAtMs: 1000, expiresAtMs: 60000 }, capabilityIds: ["ui.context.read"], sourceMap: null, executionAuthorityGranted: false, effectsProduced: false };
  const beforeView = defaultWorkspaceModuleViewV1(invoiceOnlyViewFieldsV1);
  const afterView = reduceWorkspaceModuleViewV1(beforeView, { schemaVersion: "pansphaira.workspace-module-view/delta/v1", operations: [{ kind: "RESIZE", instanceId: "invoice-value", size: "large" }] }, invoiceOnlyViewFieldsV1);
  const beforeDigest = overrides.beforeDigest ?? "a".repeat(64);
  const read: Record<string, unknown> = { schemaVersion: "pansphaira.workspace-agent/readback/v1", runId: `operation:ui-${"4".repeat(48)}`, phase: "RESULT_READY", requestDigest: "5".repeat(64), binding, sourceDigest: "6".repeat(64), sourceRevisions: { erv: 1 }, modelMode: "SYNTHETIC_PROBE_ONLY", realModelAcceptance: false, proposal: { delta: { schemaVersion: "pansphaira.workspace-module-view/delta/v1", operations: [{ kind: "RESIZE", instanceId: "invoice-value", size: "large" }] }, beforeView, afterView, beforeDigest, afterDigest: "b".repeat(64), expectedRevision: 0, requiresSeparateNative546PreviewAndConfirmation: true, previewOnly: true, persistenceProduced: false, businessEffectProduced: false }, text: "Vorschlag", operations: { cancel: { available: false, reason: "NO_NATIVE_MODEL_TASK_CANCEL_CONTRACT" }, resume: { available: false, reason: "NO_NATIVE_MODEL_TASK_RESUME_CONTRACT" } }, budget: { model: { committedUnits: 0, consumedUnits: 0, remainingUnits: 0 }, runtime: { committedUnits: 0, consumedUnits: 0, remainingUnits: 0 }, reservations: 0 }, personalViewPersistenceProduced: false, businessEffectProduced: false, executionAuthorityGranted: false };
  overrides.tamper?.(read);
  return { agentRead: read, context: context as never, fields: invoiceOnlyViewFieldsV1, currentViewDigest: overrides.currentViewDigest ?? beforeDigest, currentRevision: overrides.currentRevision ?? 0 };
}

test("AC01 provider-neutral transport: TEXT and PTT share shape, unknown modes rejected", () => {
  assert.equal(validateVoiceTransportRequestV1({ schemaVersion: VOICE_AUDIO_TRANSPORT_SCHEMA_V1, mode: "TEXT", sessionId: "s-1", turnId: "t-1", purpose: "MICROPHONE" }), true);
  assert.equal(validateVoiceTransportRequestV1({ schemaVersion: VOICE_AUDIO_TRANSPORT_SCHEMA_V1, mode: "PTT", sessionId: "s-1", turnId: "t-1", purpose: "MICROPHONE" }), true);
  assert.equal(validateVoiceTransportRequestV1({ schemaVersion: VOICE_AUDIO_TRANSPORT_SCHEMA_V1, mode: "REMOTE_PROVIDER", sessionId: "s-1", turnId: "t-1", purpose: "MICROPHONE" }), false);
});

test("AC02 consent binding, budget, freshness, diagnostics separation, restart", () => {
  assert.equal(validateVoiceAudioConsentV1(consent), true);
  assert.throws(() => requireVoiceAudioConsentV1(consent, 5000, { profileId: "other", targetId: "target-1", purpose: "MICROPHONE", budgetMs: 1000 }), /BINDING_MISMATCH/);
  assert.throws(() => requireVoiceAudioConsentV1(consent, 5000, { profileId: "profile-1", targetId: "target-1", purpose: "MICROPHONE", budgetMs: 5001 }), /BUDGET_EXCEEDED/);
  assert.throws(() => requireVoiceAudioConsentV1(consent, 20000, { profileId: "profile-1", targetId: "target-1", purpose: "MICROPHONE", budgetMs: 1000 }), /NOT_CURRENT/);
  assert.throws(() => requireVoiceAudioConsentV1({ ...consent, diagnostics: true }, 5000, { profileId: "profile-1", targetId: "target-1", purpose: "MICROPHONE", budgetMs: 1000 }), /DIAGNOSTICS_SEPARATE/);
  assert.throws(() => requireFreshConsentAfterRestartV1(consent, 1000), /STALE_AFTER_RESTART/); // grantedAt == restart marker
  assert.throws(() => requireFreshConsentAfterRestartV1(consent, 9999), /STALE_AFTER_RESTART/);
});

test("AC03 local stop works with no sinks, fences old frames, never claims server cancel", () => {
  const stop = new VoiceLocalStopV1();
  assert.equal(stop.enqueueFrame(0), true);
  const receipt = stop.stopLocal();
  assert.deepEqual({ ...receipt }, { epoch: 1, outcome: "STOPPED_LOCAL", serverCancel: "NOT_ATTEMPTED", compensation: "NOT_ATTEMPTED", sinkErrors: [] });
  assert.equal(stop.bufferedFrames, 0);
  assert.equal(stop.acceptFrame(0), false);
  assert.equal(stop.enqueueFrame(0), false);
  assert.equal(stop.enqueueFrame(1), true);
  // Throwing sink does not block stop; unknown output likewise.
  const stop2 = new VoiceLocalStopV1({ stopPlayer: () => { throw new Error("BOOM"); } });
  assert.equal(stop2.stopLocal().sinkErrors.length, 1);
  assert.equal(stop2.epoch, 1);
});

test("AC04 single lease, fencing, transfer, cross-field durations, receipt proves no hearing", () => {
  const lease = issueVoicePlaybackLeaseV1({ leaseId: "lease-1", epoch: 1, holderId: "holder-1", issuedAtMs: 1000, expiresAtMs: 60000, maxDurationMs: 10000, generatedDurationMs: 8000, transportedDurationMs: 7000 });
  assert.equal(validateVoicePlaybackLeaseV1(lease), true);
  assert.throws(() => validatePlaybackLeaseV1(lease, 60000, { epoch: 1, holderId: "holder-1" }), /EXPIRED/);
  assert.throws(() => validatePlaybackLeaseV1(lease, 2000, { epoch: 2, holderId: "holder-1" }), /FENCED/);
  assert.throws(() => validatePlaybackLeaseV1(lease, 2000, { epoch: 1, holderId: "other" }), /HOLDER/);
  // Played > transported rejected at issue and at record time.
  assert.throws(() => issueVoicePlaybackLeaseV1({ leaseId: "x", epoch: 1, holderId: "h", issuedAtMs: 0, expiresAtMs: 10, maxDurationMs: 100, generatedDurationMs: 50, transportedDurationMs: 60 }), /LEASE_INVALID/);
  assert.throws(() => recordPlaybackV1(lease, 7001), /EXCEEDS_TRANSPORTED/);
  assert.equal(recordPlaybackV1(lease, 7000).playedDurationMs, 7000);
  const moved = transferVoicePlaybackLeaseV1(lease, { leaseId: "lease-2", holderId: "holder-2", issuedAtMs: 2000, expiresAtMs: 60000, maxDurationMs: 10000, generatedDurationMs: 8000, transportedDurationMs: 7000 }, 2000);
  assert.equal(moved.epoch, 2);
  // Transfer of an expired lease, or onto an already-expired window, is denied.
  assert.throws(() => transferVoicePlaybackLeaseV1(lease, { leaseId: "lease-3", holderId: "holder-3", issuedAtMs: 2000, expiresAtMs: 60000, maxDurationMs: 10000, generatedDurationMs: 8000, transportedDurationMs: 7000 }, 60000), /EXPIRED/);
  assert.throws(() => transferVoicePlaybackLeaseV1(lease, { leaseId: "lease-3", holderId: "holder-3", issuedAtMs: 2000, expiresAtMs: 3000, maxDurationMs: 10000, generatedDurationMs: 8000, transportedDurationMs: 7000 }, 4000), /STALE/);
  assert.throws(() => validatePlaybackLeaseV1(lease, 3000, { epoch: moved.epoch, holderId: "holder-1" }), /FENCED/);
  assert.equal(voicePlaybackReceiptV1(recordPlaybackV1(lease, 100), "PLAYED").humanHearingProven, false);
});

test("AC05 partial/corrected/negated transcripts, forged digests and missing confirmation have no effect", () => {
  const binding = make546Binding();
  const confirm = (text: string) => ({ confirmationId: "c-1", transcriptDigest: transcriptIntentDigestV1("t-1", text) });
  assert.equal(assessVoiceTranscriptV1({ turnId: "t-1", phase: "PARTIAL", text: "Speichere" }, null, binding).allowed, false);
  assert.equal(assessVoiceTranscriptV1({ turnId: "t-1", phase: "CORRECTED", text: "Speichere bitte" }, null, binding).allowed, false);
  assert.equal(assessVoiceTranscriptV1({ turnId: "t-1", phase: "FINAL", text: "Nein, nicht speichern" }, confirm("Nein, nicht speichern"), binding).allowed, false);
  // Feedback probe (AC05): indefinite/temporal negations must hit the
  // negation gate itself (not merely fail later at the #546 check), even
  // with a valid digest-bound confirmation AND a valid #546 binding —
  // otherwise they would become authority-free proposals.
  for (const negated of ["Keine Speicherung bitte", "Kein Speichern", "niemals speichern", "ohne Speicherung",
    "Keinen Eintrag speichern", "Speichere auf keinen Fall", "KEINE SPEICHERUNG!", "nie speichern",
    "Do not save this", "Not save please", "Without saving", "Never save", "Speichere nicht"]) {
    const result = assessVoiceTranscriptV1({ turnId: "t-1", phase: "FINAL", text: negated }, confirm(negated), binding);
    assert.equal(result.allowed, false, negated);
    assert.equal(result.reason, "VOICE_TRANSCRIPT_NEGATED", negated);
  }
  assert.equal(assessVoiceTranscriptV1({ turnId: "t-1", phase: "FINAL", text: "Speichere bitte" }, null, binding).allowed, false);
  assert.equal(assessVoiceTranscriptV1({ turnId: "t-1", phase: "FINAL", text: "Speichere bitte" }, { confirmationId: "c-1", transcriptDigest: "0".repeat(64) }, binding).allowed, false);
  // Invented before/after digests (old flag-mirroring shape) are not a preview.
  assert.equal(assessVoiceTranscriptV1({ turnId: "t-1", phase: "FINAL", text: "Speichere bitte" }, confirm("Speichere bitte"), { beforeDigest: "a".repeat(64), afterDigest: "b".repeat(64), expectedRevision: 999, requiresSeparateNative546PreviewAndConfirmation: true, previewOnly: true, persistenceProduced: false, businessEffectProduced: false } as never).allowed, false);
  // Forged read (business effect claimed) fails the real #546 validator.
  assert.equal(assessVoiceTranscriptV1({ turnId: "t-1", phase: "FINAL", text: "Speichere bitte" }, confirm("Speichere bitte"), make546Binding({ tamper: (r) => { r.businessEffectProduced = true; } })).allowed, false);
  // Proposal not bound to the current view digest / revision is denied.
  assert.equal(assessVoiceTranscriptV1({ turnId: "t-1", phase: "FINAL", text: "Speichere bitte" }, confirm("Speichere bitte"), make546Binding({ currentViewDigest: "0".repeat(64) })).allowed, false);
  assert.equal(assessVoiceTranscriptV1({ turnId: "t-1", phase: "FINAL", text: "Speichere bitte" }, confirm("Speichere bitte"), make546Binding({ currentRevision: 1 })).allowed, false);
  const ok = assessVoiceTranscriptV1({ turnId: "t-1", phase: "FINAL", text: "Speichere bitte" }, confirm("Speichere bitte"), binding);
  assert.equal(ok.allowed, true);
  if (ok.allowed) assert.deepEqual(ok.proposal, { authority: "NONE", effect: "NONE", turnId: "t-1", text: "Speichere bitte", transcriptDigest: transcriptIntentDigestV1("t-1", "Speichere bitte"), beforeDigest: "a".repeat(64), afterDigest: "b".repeat(64), expectedRevision: 0 });
});

test("AC06 frozen announcement renders stored values only, UNKNOWN, digest revalidation", () => {
  const base = { schemaVersion: VOICE_AUDIO_FROZEN_RESULT_SCHEMA_V1, revision: "rev-7", unit: "STK", periodFrom: "2026-12-01", periodTo: "2026-12-31", filters: { warehouse: "WH-01" }, values: { free: 42, runway: "UNKNOWN" as const } };
  const snapshot = { ...base, resultDigest: frozenResultDigestV1(base) };
  assert.equal(validateFrozenResultSnapshotV1(snapshot), true);
  assert.equal(renderNumberAnnouncementV1(snapshot, ["free", "runway"]), `Ergebnis rev-7, Zeitraum 2026-12-01 bis 2026-12-31, Filter warehouse=WH-01. free: 42 STK; runway: unbekannt STK. Beleg: ${snapshot.resultDigest}.`);
  assert.throws(() => renderNumberAnnouncementV1(snapshot, ["missing"]), /KEY_UNKNOWN/);
  assert.throws(() => renderNumberAnnouncementV1({ ...snapshot, values: { free: 43, runway: "UNKNOWN" } }, ["free"]), /FROZEN_RESULT_INVALID/); // source correction
  assert.equal(revalidateFrozenResultV1(snapshot, snapshot.resultDigest), true);
  assert.equal(revalidateFrozenResultV1(snapshot, "0".repeat(64)), false);
});

test("AC01/AC02 start gate requires transport+consent+freshness before any capture", () => {
  const request = { schemaVersion: VOICE_AUDIO_TRANSPORT_SCHEMA_V1, mode: "PTT", sessionId: "s-1", turnId: "t-1", purpose: "MICROPHONE" };
  assert.equal(gateVoiceAudioStartV1({ request, consent, nowMs: 5000, expected: { profileId: "profile-1", targetId: "target-1", purpose: "MICROPHONE", budgetMs: 1000 } }).gate, "ADMITTED_LOCAL");
  assert.throws(() => gateVoiceAudioStartV1({ request, consent, nowMs: 5000, expected: { profileId: "other", targetId: "target-1", purpose: "MICROPHONE", budgetMs: 1000 } }), /BINDING_MISMATCH/);
  assert.throws(() => gateVoiceAudioStartV1({ request, consent, nowMs: 5000, expected: { profileId: "profile-1", targetId: "target-1", purpose: "MICROPHONE", budgetMs: 1000 }, restartedAtMs: 2000 }), /STALE_AFTER_RESTART/);
  assert.throws(() => gateVoiceAudioStartV1({ request: { ...request, mode: "REMOTE" as never }, consent, nowMs: 5000, expected: { profileId: "profile-1", targetId: "target-1", purpose: "MICROPHONE", budgetMs: 1000 } }), /TRANSPORT_INVALID/);
});

test("AC04 registry enforces exactly one active lease", () => {
  const reg = new VoicePlaybackLeaseRegistryV1();
  const a = reg.issue({ leaseId: "l1", epoch: 1, holderId: "h1", issuedAtMs: 0, expiresAtMs: 60000, maxDurationMs: 10000, generatedDurationMs: 8000, transportedDurationMs: 7000 }, 100);
  assert.throws(() => reg.issue({ leaseId: "l2", epoch: 1, holderId: "h2", issuedAtMs: 0, expiresAtMs: 60000, maxDurationMs: 10000, generatedDurationMs: 8000, transportedDurationMs: 7000 }, 200), /ALREADY_ACTIVE/);
  assert.throws(() => reg.validateCurrent({ ...a, holderId: "h2" }, 200), /NOT_CURRENT/);
  const moved = reg.transfer({ leaseId: "l2", holderId: "h2", issuedAtMs: 300, expiresAtMs: 60000, maxDurationMs: 10000, generatedDurationMs: 8000, transportedDurationMs: 7000 }, 300);
  assert.equal(moved.epoch, 2);
  assert.throws(() => reg.validateCurrent(a, 400), /NOT_CURRENT/);
  assert.doesNotThrow(() => reg.validateCurrent(moved, 400));
  assert.equal(reg.recordPlayback(moved, 100, 500).playedDurationMs, 100);
  reg.release("l2", 2); assert.equal(reg.current(600), null);
  // Expired-lease transfer is denied, and re-issue after expiry may not
  // rewind the epoch (fencing survives expiry).
  const reg2 = new VoicePlaybackLeaseRegistryV1();
  reg2.issue({ leaseId: "e1", epoch: 5, holderId: "h1", issuedAtMs: 0, expiresAtMs: 1000, maxDurationMs: 10000, generatedDurationMs: 8000, transportedDurationMs: 7000 }, 100);
  assert.throws(() => reg2.transfer({ leaseId: "e2", holderId: "h2", issuedAtMs: 2000, expiresAtMs: 60000, maxDurationMs: 10000, generatedDurationMs: 8000, transportedDurationMs: 7000 }, 99999), /EXPIRED/);
  assert.throws(() => reg2.issue({ leaseId: "e3", epoch: 1, holderId: "h3", issuedAtMs: 2000, expiresAtMs: 60000, maxDurationMs: 10000, generatedDurationMs: 8000, transportedDurationMs: 7000 }, 2000), /EPOCH_REGRESSION/);
  assert.equal(reg2.issue({ leaseId: "e4", epoch: 6, holderId: "h4", issuedAtMs: 2000, expiresAtMs: 60000, maxDurationMs: 10000, generatedDurationMs: 8000, transportedDurationMs: 7000 }, 2000).epoch, 6);
});

test("AC04 feedback probes: future/expired lease windows rejected against nowMs", () => {
  // Registry.issue must not admit a not-yet-issued or already-expired lease.
  const reg = new VoicePlaybackLeaseRegistryV1();
  assert.throws(() => reg.issue({ leaseId: "future", epoch: 1, holderId: "h1", issuedAtMs: 100000, expiresAtMs: 100100, maxDurationMs: 10000, generatedDurationMs: 8000, transportedDurationMs: 7000 }, 1000), /NOT_YET_VALID/);
  assert.equal(reg.current(1000), null);
  assert.throws(() => reg.issue({ leaseId: "expired", epoch: 1, holderId: "h1", issuedAtMs: 0, expiresAtMs: 500, maxDurationMs: 10000, generatedDurationMs: 8000, transportedDurationMs: 7000 }, 1000), /EXPIRED/);
  assert.throws(() => reg.issue({ leaseId: "badnow", epoch: 1, holderId: "h1", issuedAtMs: 0, expiresAtMs: 60000, maxDurationMs: 10000, generatedDurationMs: 8000, transportedDurationMs: 7000 }, -1), /NOT_YET_VALID/);
  const ok = reg.issue({ leaseId: "ok", epoch: 1, holderId: "h1", issuedAtMs: 1000, expiresAtMs: 60000, maxDurationMs: 10000, generatedDurationMs: 8000, transportedDurationMs: 7000 }, 1000);
  assert.equal(reg.current(1000)?.leaseId, "ok");
  // validatePlaybackLeaseV1 rejects now before issuedAtMs.
  assert.throws(() => validatePlaybackLeaseV1(ok, -1, { epoch: 1, holderId: "h1" }), /NOT_YET_VALID/);
  assert.throws(() => validatePlaybackLeaseV1(ok, 999, { epoch: 1, holderId: "h1" }), /NOT_YET_VALID/);
  // Transfer onto a future-issued window is rejected, not admitted.
  assert.throws(() => transferVoicePlaybackLeaseV1(ok, { leaseId: "next", holderId: "h2", issuedAtMs: 50000, expiresAtMs: 60000, maxDurationMs: 10000, generatedDurationMs: 8000, transportedDurationMs: 7000 }, 1000), /NOT_YET_VALID/);
  assert.throws(() => reg.transfer({ leaseId: "next", holderId: "h2", issuedAtMs: 50000, expiresAtMs: 60000, maxDurationMs: 10000, generatedDurationMs: 8000, transportedDurationMs: 7000 }, 1000), /NOT_YET_VALID/);
  assert.equal(reg.current(1000)?.leaseId, "ok");
});

test("AC04 feedback regression: stale lease snapshot cannot rewind playedDurationMs", () => {
  const reg = new VoicePlaybackLeaseRegistryV1();
  const original = reg.issue({ leaseId: "l1", epoch: 1, holderId: "h1", issuedAtMs: 0, expiresAtMs: 60000, maxDurationMs: 10000, generatedDurationMs: 8000, transportedDurationMs: 7000 }, 100);
  assert.equal(reg.recordPlayback(original, 5000, 200).playedDurationMs, 5000);
  assert.throws(() => reg.recordPlayback(original, 4000, 300), /NOT_CURRENT/);
  assert.throws(() => reg.validateCurrent(original, 300), /NOT_CURRENT/);
  assert.throws(() => reg.validateCurrent({ ...reg.current(300)!, playedDurationMs: 4999 }, 300), /NOT_CURRENT/);
  assert.equal(reg.current(300)!.playedDurationMs, 5000);
  const advanced = reg.recordPlayback(reg.current(300)!, 6000, 400);
  assert.equal(advanced.playedDurationMs, 6000);
  assert.throws(() => reg.recordPlayback(advanced, 5500, 500), /PLAYBACK_REGRESSION/);
  assert.equal(reg.current(500)!.playedDurationMs, 6000);
});

test("AC03 stream-bound local stop discards the capture buffer via discard sink", () => {
  const chunks: number[] = [1, 2, 3];
  let discarded = 0;
  const stop = createVoiceLocalStopForStreamV1({ getTracks: () => [] }, undefined, () => { chunks.length = 0; discarded += 1; });
  stop.stopLocal();
  assert.equal(discarded, 1); assert.equal(chunks.length, 0);
});

test("AC03 stream-bound local stop stops real tracks and closes context", () => {
  let stopped = 0, closed = 0;
  const stream = { getTracks: () => [{ stop: () => { stopped += 1; } }, { stop: () => { stopped += 1; } }] };
  const stop = createVoiceLocalStopForStreamV1(stream, { close: async () => { closed += 1; } });
  const receipt = stop.stopLocal();
  assert.equal(stopped, 2); assert.equal(receipt.outcome, "STOPPED_LOCAL"); assert.equal(receipt.serverCancel, "NOT_ATTEMPTED");
  // A throwing first track must not leave the remaining tracks live.
  const stoppedAfter = { count: 0 };
  const flaky = { getTracks: () => [{ stop: () => { throw new Error("TRACK_BOOM"); } }, { stop: () => { stoppedAfter.count += 1; } }] };
  const flakyStop = createVoiceLocalStopForStreamV1(flaky);
  assert.equal(flakyStop.stopLocal().sinkErrors.length, 1);
  assert.equal(stoppedAfter.count, 1);
});

test("browser-safe sha256HexBrowserV1 is byte-identical to node:crypto (incl. padding boundaries and UTF-8)", () => {
  const cases = ["", "abc", "voice-audio/v1\u0000t-1\u0000Speichere bitte", "a".repeat(55), "a".repeat(56), "a".repeat(64), "a".repeat(119), "a".repeat(120), "Grüße 🎙️ ñ", "x".repeat(1000)];
  for (const input of cases) {
    assert.equal(sha256HexBrowserV1(input), createHash("sha256").update(input, "utf8").digest("hex"), JSON.stringify(input.slice(0, 20)));
  }
  assert.equal(sha256HexBrowserV1(""), "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  assert.equal(sha256HexBrowserV1("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});

test("AC06 real #549 freeze: integrity-verified, per-key units, UNKNOWN, stale revision denied", async () => {
  const binding = { origin: "https://localhost:8443", tenantId: "tenant-a", instanceId: "instance-1", generation: 1, identityDigest: "c".repeat(64) };
  const labels = { physical: "Physischer Bestand", reserved: "Reservierter Bestand", quarantined: "Gesperrter Bestand", free: "Frei verfügbarer Bestand", stockRunwayDays: "Bestandsreichweite", stockValueMinor: "Qualifizierter Bestandswert" };
  const rows = [
    { key: "physical", label: labels.physical, state: "KNOWN", value: 10, unit: "STK", reason: null, basis: "ACTUAL_NATIVE_PAN515_EVENT_STOCK_READBACK" },
    { key: "reserved", label: labels.reserved, state: "KNOWN", value: 2, unit: "STK", reason: null, basis: "ACTUAL_NATIVE_PAN515_EVENT_STOCK_READBACK" },
    { key: "quarantined", label: labels.quarantined, state: "KNOWN", value: 1, unit: "STK", reason: null, basis: "ACTUAL_NATIVE_PAN515_EVENT_STOCK_READBACK" },
    { key: "free", label: labels.free, state: "KNOWN", value: 7, unit: "STK", reason: null, basis: "ACTUAL_NATIVE_PAN515_EVENT_STOCK_READBACK" },
    { key: "stockRunwayDays", label: labels.stockRunwayDays, state: "UNAVAILABLE", value: null, unit: "DAYS", reason: "MISSING_NATIVE_CONSUMPTION_HISTORY", basis: null },
    { key: "stockValueMinor", label: labels.stockValueMinor, state: "UNAVAILABLE", value: null, unit: "EUR_MINOR", reason: "MISSING_QUALIFIED_VALUATION_PROFILE", basis: null },
  ];
  const unsigned = { schemaVersion: "pansphaira.workspace-analysis/result/v1", objectId: "analysis:common-trade-01:stock", binding,
    source: { entrypoint: "src/pan515/trade-state.mjs#readPan515TradeState", schemaVersion: "pansphaira.pan520/projection-snapshot/v1", profile: "STOCK", projectionDigest: "d".repeat(64),
      snapshot: { asOf: "2026-06-30T23:59:59+02:00", nativeRevision: 5, bindingDigest: "e".repeat(64), nativeEventSetDigest: "f".repeat(64) },
      grain: { sourceId: "SYN-COMMON", tenantId: "SYN-TENANT-01", entityId: "SYN-ENTITY-01", orderId: "SO-01", lineId: "1", articleId: "ARTICLE-A", warehouseId: "WH-01", currency: "EUR", unit: "STK" }, coverage: "SYNTHETIC" },
    rows, cohort: null, availability: "PARTIAL", proposalOnly: false, effectsProduced: false, executionAuthorityGranted: false, consentChanged: false, transportEnabled: false };
  const result = { ...unsigned, resultRevision: createHash("sha256").update(canonicalJson(unsigned), "utf8").digest("hex") };
  const frozen = await freezePan549AnnouncementV1(result, binding);
  assert.equal(frozen.values.free, 7); assert.equal(frozen.values.stockRunwayDays, "UNKNOWN"); assert.equal(frozen.units.stockValueMinor, "EUR_MINOR");
  const text = renderPan549AnnouncementV1(frozen, frozen.sourceResultRevision, ["free", "stockRunwayDays"]);
  assert.match(text, /free: 7 STK/); assert.match(text, /stockRunwayDays: unbekannt DAYS/); assert.match(text, new RegExp(frozen.announcementDigest));
  assert.throws(() => renderPan549AnnouncementV1(frozen, "0".repeat(64)), /STALE/);
  // A value without its own unit entry is invalid even with a recomputed digest.
  const missingUnitBase = { schemaVersion: frozen.schemaVersion, sourceResultRevision: frozen.sourceResultRevision, asOf: frozen.asOf, filters: frozen.filters, values: { free: 7 }, units: {} };
  const missingUnit = { ...missingUnitBase, announcementDigest: createHash("sha256").update(canonicalJson(missingUnitBase), "utf8").digest("hex") };
  assert.equal(validateFrozenPan549AnnouncementV1(missingUnit), false);
  assert.throws(() => renderPan549AnnouncementV1(missingUnit, frozen.sourceResultRevision), /PAN549_ANNOUNCEMENT_INVALID/);
  await assert.rejects(() => freezePan549AnnouncementV1({ ...result, resultRevision: "0".repeat(64) }, binding), /ANALYSIS_RESULT_CONTRACT_DENIED/);
});
