import assert from "node:assert/strict";
import { test } from "node:test";
import {
  VOICE_AUDIO_CONSENT_SCHEMA_V1,
  VOICE_AUDIO_FROZEN_RESULT_SCHEMA_V1,
  VOICE_AUDIO_TRANSPORT_SCHEMA_V1,
  assessVoiceTranscriptV1,
  frozenResultDigestV1,
  issueVoicePlaybackLeaseV1,
  recordPlaybackV1,
  renderNumberAnnouncementV1,
  requireFreshConsentAfterRestartV1,
  requireVoiceAudioConsentV1,
  revalidateFrozenResultV1,
  transferVoicePlaybackLeaseV1,
  transcriptIntentDigestV1,
  validateFrozenResultSnapshotV1,
  validatePlaybackLeaseV1,
  validateVoiceAudioConsentV1,
  validateVoicePlaybackLeaseV1,
  validateVoiceTransportRequestV1,
  VoicePlaybackLeaseRegistryV1,
  voicePlaybackReceiptV1,
} from "../dist/packages/contracts/src/voice-audio-v1.js";
import { VoiceLocalStopV1 } from "../dist/packages/browser-workspace/src/voice-playback-v1.js";
import { VoicePlaybackControllerV1 } from "../dist/packages/browser-workspace/src/voice-playback-controller-v1.js";
import { sha256HexBrowserV1 } from "../dist/packages/contracts/src/sha256-hex-v1.js";

// PAN #598: executable regression at the product path (compiled dist/),
// not a test-only substitute. Covers AC01-AC06 and the negative probes
// named in the issue. No network, no provider, no real audio hardware.

const consent = {
  schemaVersion: VOICE_AUDIO_CONSENT_SCHEMA_V1,
  profileId: "profile-1",
  targetId: "target-1",
  purpose: "MICROPHONE",
  retention: "EPHEMERAL",
  diagnostics: false,
  budgetMs: 5000,
  grantedAtMs: 1000,
  expiresAtMs: 20000,
};
const expected = { profileId: "profile-1", targetId: "target-1", purpose: "MICROPHONE", budgetMs: 1000 };

test("AC01 provider-neutral TEXT/PTT transport, no provider mode", () => {
  for (const mode of ["TEXT", "PTT"]) {
    assert.equal(
      validateVoiceTransportRequestV1({ schemaVersion: VOICE_AUDIO_TRANSPORT_SCHEMA_V1, mode, sessionId: "s-1", turnId: "t-1", purpose: "MICROPHONE" }),
      true,
    );
  }
  for (const mode of ["REMOTE_PROVIDER", "WHISPER", ""]) {
    assert.equal(
      validateVoiceTransportRequestV1({ schemaVersion: VOICE_AUDIO_TRANSPORT_SCHEMA_V1, mode, sessionId: "s-1", turnId: "t-1", purpose: "MICROPHONE" }),
      false,
    );
  }
});

test("AC02 consent binding, budget, expiry, diagnostics, restart", () => {
  assert.equal(validateVoiceAudioConsentV1(consent), true);
  assert.throws(() => requireVoiceAudioConsentV1({ ...consent, profileId: "other" }, 5000, expected), /BINDING_MISMATCH/);
  assert.throws(() => requireVoiceAudioConsentV1(consent, 5000, { ...expected, budgetMs: 5001 }), /BUDGET_EXCEEDED/);
  assert.throws(() => requireVoiceAudioConsentV1(consent, 20000, expected), /NOT_CURRENT/);
  assert.throws(() => requireVoiceAudioConsentV1({ ...consent, diagnostics: true }, 5000, expected), /DIAGNOSTICS_SEPARATE/);
  assert.throws(() => requireVoiceAudioConsentV1({ ...consent, retention: "PERSISTENT" }, 5000, expected), /CONSENT_INVALID/);
  // Reload/reconnect: consent granted before (or at) the restart marker is stale.
  assert.throws(() => requireFreshConsentAfterRestartV1(consent, 1000), /STALE_AFTER_RESTART/);
  assert.throws(() => requireFreshConsentAfterRestartV1(consent, 9999), /STALE_AFTER_RESTART/);
});

test("AC03 local stop fences old frames offline, unknown output, throwing sink", () => {
  let stopped = 0;
  const stop = new VoiceLocalStopV1({
    stopPlayer: () => { stopped += 1; },
    stopTracks: () => { throw new Error("WORKER_FULL"); },
  });
  assert.equal(stop.enqueueFrame(0), true);
  const receipt = stop.stopLocal();
  assert.equal(stopped, 1);
  assert.equal(stop.bufferedFrames, 0);
  assert.equal(stop.acceptFrame(0), false, "old epoch frame must be rejected");
  assert.equal(stop.enqueueFrame(0), false);
  assert.equal(stop.enqueueFrame(1), true, "new epoch accepts frames");
  assert.deepEqual({ ...receipt }, {
    epoch: 1, outcome: "STOPPED_LOCAL", serverCancel: "NOT_ATTEMPTED",
    compensation: "NOT_ATTEMPTED", sinkErrors: ["stopTracks:WORKER_FULL"],
  });
  // No sinks at all (unknown output / offline) still stops locally.
  assert.equal(new VoiceLocalStopV1().stopLocal().outcome, "STOPPED_LOCAL");
});

test("AC04 exactly one lease, fencing, transfer, cross-field durations, no hearing proof", () => {
  const lease = issueVoicePlaybackLeaseV1({
    leaseId: "lease-1", epoch: 1, holderId: "holder-1", issuedAtMs: 1000,
    expiresAtMs: 60000, maxDurationMs: 10000, generatedDurationMs: 8000, transportedDurationMs: 7000,
  });
  assert.equal(validateVoicePlaybackLeaseV1(lease), true);
  assert.throws(() => validatePlaybackLeaseV1(lease, 60000, { epoch: 1, holderId: "holder-1" }), /EXPIRED/);
  assert.throws(() => validatePlaybackLeaseV1(lease, 2000, { epoch: 2, holderId: "holder-1" }), /FENCED/);
  assert.throws(() => validatePlaybackLeaseV1(lease, 2000, { epoch: 1, holderId: "other" }), /HOLDER/);
  // Playback over transported / over generated must fail at issue and record time.
  assert.throws(() => issueVoicePlaybackLeaseV1({
    leaseId: "x", epoch: 1, holderId: "h", issuedAtMs: 0, expiresAtMs: 10,
    maxDurationMs: 100, generatedDurationMs: 50, transportedDurationMs: 60,
  }), /LEASE_INVALID/);
  assert.throws(() => recordPlaybackV1(lease, 7001), /EXCEEDS_TRANSPORTED/);
  assert.throws(() => recordPlaybackV1(lease, 8001), /EXCEEDS_TRANSPORTED/);
  assert.equal(recordPlaybackV1(lease, 7000).playedDurationMs, 7000);
  const moved = transferVoicePlaybackLeaseV1(lease, {
    leaseId: "lease-2", holderId: "holder-2", issuedAtMs: 2000, expiresAtMs: 60000,
    maxDurationMs: 10000, generatedDurationMs: 8000, transportedDurationMs: 7000,
  }, 2000);
  assert.equal(moved.epoch, 2);
  assert.throws(() => transferVoicePlaybackLeaseV1(lease, {
    leaseId: "lease-3", holderId: "holder-3", issuedAtMs: 2000, expiresAtMs: 60000,
    maxDurationMs: 10000, generatedDurationMs: 8000, transportedDurationMs: 7000,
  }, 60000), /EXPIRED/);
  assert.throws(() => validatePlaybackLeaseV1(lease, 3000, { epoch: moved.epoch, holderId: "holder-1" }), /FENCED/);
  assert.equal(voicePlaybackReceiptV1(recordPlaybackV1(lease, 100), "PLAYED").humanHearingProven, false);
});

test("AC05 partial/corrected/negated transcripts have no effect; without a validated #546 binding even a confirmed final is denied", () => {
  assert.equal(assessVoiceTranscriptV1({ turnId: "t-1", phase: "PARTIAL", text: "Speichere" }, null).allowed, false);
  assert.equal(assessVoiceTranscriptV1({ turnId: "t-1", phase: "CORRECTED", text: "Speichere bitte" }, null).allowed, false);
  assert.equal(assessVoiceTranscriptV1({ turnId: "t-1", phase: "FINAL", text: "Nein, nicht speichern" }, {
    confirmationId: "c-1", transcriptDigest: transcriptIntentDigestV1("t-1", "Nein, nicht speichern"),
  }).allowed, false);
  // Feedback probe: indefinite/temporal negations must be caught by the
  // negation gate itself, not only by the later #546 check.
  for (const negated of ["Keine Speicherung bitte", "Kein Speichern", "niemals speichern", "ohne Speicherung", "Not save please", "Without saving"]) {
    const result = assessVoiceTranscriptV1({ turnId: "t-1", phase: "FINAL", text: negated }, {
      confirmationId: "c-1", transcriptDigest: transcriptIntentDigestV1("t-1", negated),
    });
    assert.equal(result.allowed, false, negated);
    assert.equal(result.reason, "VOICE_TRANSCRIPT_NEGATED", negated);
  }
  assert.equal(assessVoiceTranscriptV1({ turnId: "t-1", phase: "FINAL", text: "Speichere bitte" }, null).allowed, false);
  assert.equal(assessVoiceTranscriptV1({ turnId: "t-1", phase: "FINAL", text: "Speichere bitte" }, {
    confirmationId: "c-1", transcriptDigest: "0".repeat(64),
  }).allowed, false);
  // Invented before/after digests are not a #546 preview; the full real-read
  // binding is exercised in dist/tests/voice-audio-v1.test.js.
  assert.equal(assessVoiceTranscriptV1({ turnId: "t-1", phase: "FINAL", text: "Speichere bitte" }, {
    confirmationId: "c-1", transcriptDigest: transcriptIntentDigestV1("t-1", "Speichere bitte"),
  }, { beforeDigest: "a".repeat(64), afterDigest: "b".repeat(64), expectedRevision: 999 }).allowed, false);
});

test("AC06 frozen announcement renders stored values only, UNKNOWN, digest revalidation", () => {
  const base = {
    schemaVersion: VOICE_AUDIO_FROZEN_RESULT_SCHEMA_V1, revision: "rev-7", unit: "STK",
    periodFrom: "2026-12-01", periodTo: "2026-12-31", filters: { warehouse: "WH-01" },
    values: { free: 42, runway: "UNKNOWN" },
  };
  const snapshot = { ...base, resultDigest: frozenResultDigestV1(base) };
  assert.equal(validateFrozenResultSnapshotV1(snapshot), true);
  assert.equal(
    renderNumberAnnouncementV1(snapshot, ["free", "runway"]),
    `Ergebnis rev-7, Zeitraum 2026-12-01 bis 2026-12-31, Filter warehouse=WH-01. free: 42 STK; runway: unbekannt STK. Beleg: ${snapshot.resultDigest}.`,
  );
  assert.throws(() => renderNumberAnnouncementV1(snapshot, ["missing"]), /KEY_UNKNOWN/);
  // Source correction during playback invalidates the old announcement.
  assert.throws(
    () => renderNumberAnnouncementV1({ ...snapshot, values: { free: 43, runway: "UNKNOWN" } }, ["free"]),
    /FROZEN_RESULT_INVALID/,
  );
  assert.equal(revalidateFrozenResultV1(snapshot, snapshot.resultDigest), true);
  assert.equal(revalidateFrozenResultV1(snapshot, "0".repeat(64)), false);
});

test("AC04 registry: second active lease denied, transfer fences old", () => {
  const reg = new VoicePlaybackLeaseRegistryV1();
  const a = reg.issue({ leaseId: "l1", epoch: 1, holderId: "h1", issuedAtMs: 0, expiresAtMs: 60000, maxDurationMs: 10000, generatedDurationMs: 8000, transportedDurationMs: 7000 }, 100);
  assert.throws(() => reg.issue({ leaseId: "l2", epoch: 1, holderId: "h2", issuedAtMs: 0, expiresAtMs: 60000, maxDurationMs: 10000, generatedDurationMs: 8000, transportedDurationMs: 7000 }, 200), /ALREADY_ACTIVE/);
  const moved = reg.transfer({ leaseId: "l2", holderId: "h2", issuedAtMs: 300, expiresAtMs: 60000, maxDurationMs: 10000, generatedDurationMs: 8000, transportedDurationMs: 7000 }, 300);
  assert.equal(moved.epoch, 2);
  assert.throws(() => reg.validateCurrent(a, 400), /NOT_CURRENT/);
  assert.doesNotThrow(() => reg.validateCurrent(moved, 400));
  reg.release("l2", 2); assert.equal(reg.current(500), null);
});

test("AC04 feedback regression: stale lease snapshot cannot rewind playedDurationMs", () => {
  const reg = new VoicePlaybackLeaseRegistryV1();
  const original = reg.issue({ leaseId: "l1", epoch: 1, holderId: "h1", issuedAtMs: 0, expiresAtMs: 60000, maxDurationMs: 10000, generatedDurationMs: 8000, transportedDurationMs: 7000 }, 100);
  assert.equal(reg.recordPlayback(original, 5000, 200).playedDurationMs, 5000);
  // Pre-record snapshot (played=0, same id/epoch/holder) must be fenced,
  // not rewind current() from 5000 to 4000.
  assert.throws(() => reg.recordPlayback(original, 4000, 300), /NOT_CURRENT/);
  assert.throws(() => reg.validateCurrent(original, 300), /NOT_CURRENT/);
  assert.equal(reg.current(300).playedDurationMs, 5000);
  const advanced = reg.recordPlayback(reg.current(300), 6000, 400);
  assert.equal(advanced.playedDurationMs, 6000);
  assert.throws(() => reg.recordPlayback(advanced, 5500, 500), /PLAYBACK_REGRESSION/);
  assert.equal(reg.current(500).playedDurationMs, 6000);
});

function stable(v){if(Array.isArray(v))return `[${v.map(stable).join(",")}]`;if(v&&typeof v==="object")return `{${Object.keys(v).sort().map(k=>`${JSON.stringify(k)}:${stable(v[k])}`).join(",")}}`;return JSON.stringify(v);}
function frozen549(){const base={schemaVersion:"chimpmaera.voice-audio/pan549-announcement/v1",sourceResultRevision:"a".repeat(64),asOf:"2026-06-30T23:59:59+02:00",filters:{warehouseId:"WH-01",articleId:"ARTICLE-A",tenantId:"T",currency:"EUR"},values:{free:7,stockRunwayDays:"UNKNOWN"},units:{free:"STK",stockRunwayDays:"DAYS"}};return {...base,announcementDigest:sha256HexBrowserV1(stable(base))};}
const leaseInput={leaseId:"l1",epoch:1,holderId:"h1",issuedAtMs:0,expiresAtMs:60000,maxDurationMs:10000,generatedDurationMs:8000,transportedDurationMs:7000};

test("AC04/AC03 product controller: lease gate before frames, local stop fences, receipt proves no hearing", () => {
  let playedSink=0; const c=new VoicePlaybackControllerV1();
  assert.throws(()=>c.playFrame(leaseInput,0,100),/NOT_STARTED/);
  const lease=c.begin(leaseInput,100,{stopPlayer:()=>{playedSink+=1;}});
  assert.equal(c.playFrame(lease,0,200),true);
  assert.throws(()=>c.playFrame({...lease,playedDurationMs:999},0,200),/NOT_CURRENT/);
  assert.throws(()=>c.begin({...leaseInput,leaseId:"l2",epoch:2},200),/ALREADY_ACTIVE/);
  const current=c.recordPlayed(lease,500,300); assert.equal(current.playedDurationMs,500);
  assert.throws(()=>c.recordPlayed(current,8000,400),/EXCEEDS_TRANSPORTED/);
  const stopped=c.stopLocal();
  assert.equal(playedSink,1); assert.equal(stopped.stop.outcome,"STOPPED_LOCAL");
  assert.equal(stopped.stop.serverCancel,"NOT_ATTEMPTED"); assert.equal(stopped.stop.compensation,"NOT_ATTEMPTED");
  assert.equal(stopped.playback.humanHearingProven,false); assert.equal(stopped.playback.outcome,"STOPPED_LOCAL");
  assert.throws(()=>c.playFrame(lease,0,500),/NOT_STARTED/);
  assert.equal(c.currentLease,null);
});

test("AC04/AC03 product controller: expired lease blocks frames; finish issues PLAYED receipt", () => {
  const c=new VoicePlaybackControllerV1(); const lease=c.begin({...leaseInput,expiresAtMs:1000},100);
  assert.throws(()=>c.playFrame(lease,0,1000),/EXPIRED|NOT_CURRENT/);
  const c2=new VoicePlaybackControllerV1(); const l2=c2.begin(leaseInput,100);
  assert.equal(c2.playFrame(l2,0,200),true);
  const receipt=c2.finish(7000,300);
  assert.equal(receipt.outcome,"PLAYED"); assert.equal(receipt.humanHearingProven,false); assert.equal(receipt.playedDurationMs,7000);
});

test("AC06 product controller: announcement only after lease gate + revision revalidation; stale revision never reaches sink", () => {
  const spoken=[]; const c=new VoicePlaybackControllerV1(t=>spoken.push(t));
  const frozen=frozen549();
  assert.throws(()=>c.announce(frozen,frozen.sourceResultRevision,["free"],100),/NOT_STARTED/);
  const lease=c.begin(leaseInput,100);
  const text=c.announce(frozen,frozen.sourceResultRevision,["free","stockRunwayDays"],200);
  assert.match(text,/free: 7 STK/); assert.match(text,/stockRunwayDays: unbekannt DAYS/);
  assert.deepEqual(spoken,[text]);
  // Source correction: different current revision -> render throws, sink untouched.
  assert.throws(()=>c.announce(frozen,"0".repeat(64),["free"],300),/STALE/);
  assert.equal(spoken.length,1);
  // Tampered frozen snapshot (digest no longer matches) -> invalid, sink untouched.
  assert.throws(()=>c.announce({...frozen,values:{free:8,stockRunwayDays:"UNKNOWN"}},frozen.sourceResultRevision,["free"],300),/INVALID/);
  assert.equal(spoken.length,1);
  // Local stop fences the announcement path; a fresh begin is required.
  c.stopLocal();
  assert.throws(()=>c.announce(frozen,frozen.sourceResultRevision,["free"],400),/NOT_STARTED/);
  assert.equal(spoken.length,1);
});
