import { sha256HexBrowserV1 } from "./sha256-hex-v1.js";
import { verifyWorkspaceAnalysisResultIntegrityV1, type WorkspaceAnalysisBindingV1, type WorkspaceAnalysisStockResultV1 } from "./workspace-analysis-v1.js";
import { validateWorkspaceAgentReadV1, type WorkspaceAgentReadV1 } from "./workspace-agent-run-v1.js";
import type { WorkspaceContextReadbackV1 } from "./workspace-context-selection-v1.js";
import { type WorkspaceViewFieldV1 } from "./workspace-module-view-v1.js";

// PAN #598: provider-neutral VoiceTransport/Turn contract, explicit consent,
// single playback lease with fencing, local stop epoch, final-transcript
// gate and frozen-result number announcement. Pure validation/state only:
// no provider, no network, no persistence, no business effect, no approval.
// Builds on #157 (VOICE_LOCAL_PTT) and #548 (PTT draft); text and PTT
// remain distinct modes returning the same authority-free turn shape.

export const VOICE_AUDIO_SCHEMA_V1 = "chimpmaera.voice-audio/v1" as const;
export const VOICE_AUDIO_CONSENT_SCHEMA_V1 = "chimpmaera.voice-audio/consent/v1" as const;
export const VOICE_AUDIO_LEASE_SCHEMA_V1 = "chimpmaera.voice-audio/playback-lease/v1" as const;
export const VOICE_AUDIO_TRANSPORT_SCHEMA_V1 = "chimpmaera.voice-audio/transport/v1" as const;
export const VOICE_AUDIO_FROZEN_RESULT_SCHEMA_V1 = "chimpmaera.voice-audio/frozen-result/v1" as const;

export type VoiceAudioPurposeV1 = "MICROPHONE" | "PLAYBACK" | "CONTEXT";
export type VoiceTransportModeV1 = "TEXT" | "PTT";

export interface VoiceAudioConsentV1 {
  schemaVersion: typeof VOICE_AUDIO_CONSENT_SCHEMA_V1;
  profileId: string;
  targetId: string;
  purpose: VoiceAudioPurposeV1;
  retention: "EPHEMERAL";
  diagnostics: boolean;
  budgetMs: number;
  grantedAtMs: number;
  expiresAtMs: number;
}

export interface VoicePlaybackLeaseV1 {
  schemaVersion: typeof VOICE_AUDIO_LEASE_SCHEMA_V1;
  leaseId: string;
  epoch: number;
  holderId: string;
  issuedAtMs: number;
  expiresAtMs: number;
  maxDurationMs: number;
  generatedDurationMs: number;
  transportedDurationMs: number;
  playedDurationMs: number;
}

export interface VoiceTransportRequestV1 {
  schemaVersion: typeof VOICE_AUDIO_TRANSPORT_SCHEMA_V1;
  mode: VoiceTransportModeV1;
  sessionId: string;
  turnId: string;
  purpose: VoiceAudioPurposeV1;
}

export interface FrozenResultSnapshotV1 {
  schemaVersion: typeof VOICE_AUDIO_FROZEN_RESULT_SCHEMA_V1;
  revision: string;
  unit: string;
  periodFrom: string;
  periodTo: string;
  filters: Record<string, string>;
  values: Record<string, number | "UNKNOWN">;
  resultDigest: string;
}

const DIGEST = /^[a-f0-9]{64}$/;
const IDENTIFIER = /^[A-Za-z0-9:_-]{1,128}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    && Object.getPrototypeOf(value) === Object.prototype;
}
function exactKeys(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  return isRecord(value) && Object.keys(value).length === keys.length
    && Object.keys(value).every((key) => keys.includes(key));
}
function sha256(text: string): string { return sha256HexBrowserV1(text); }
function digestValid(value: unknown): value is string { return typeof value === "string" && DIGEST.test(value); }
function safeInt(value: unknown): value is number { return Number.isSafeInteger(value); }
function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (isRecord(value)) return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${stable(value[k])}`).join(",")}}`;
  return JSON.stringify(value);
}

export function validateVoiceAudioConsentV1(value: unknown): value is VoiceAudioConsentV1 {
  const keys = ["schemaVersion", "profileId", "targetId", "purpose", "retention", "diagnostics", "budgetMs", "grantedAtMs", "expiresAtMs"];
  return exactKeys(value, keys) && value.schemaVersion === VOICE_AUDIO_CONSENT_SCHEMA_V1
    && typeof value.profileId === "string" && IDENTIFIER.test(value.profileId)
    && typeof value.targetId === "string" && IDENTIFIER.test(value.targetId)
    && ["MICROPHONE", "PLAYBACK", "CONTEXT"].includes(String(value.purpose))
    && value.retention === "EPHEMERAL" && typeof value.diagnostics === "boolean"
    && safeInt(value.budgetMs) && Number(value.budgetMs) > 0
    && safeInt(value.grantedAtMs) && Number(value.grantedAtMs) >= 0
    && safeInt(value.expiresAtMs) && Number(value.expiresAtMs) > Number(value.grantedAtMs)
    && Number(value.budgetMs) <= Number(value.expiresAtMs) - Number(value.grantedAtMs);
}

export function requireVoiceAudioConsentV1(
  consent: unknown, nowMs: number, expected: Readonly<{ profileId: string; targetId: string; purpose: VoiceAudioPurposeV1; budgetMs: number }>,
): asserts consent is VoiceAudioConsentV1 {
  if (!validateVoiceAudioConsentV1(consent)) throw new Error("VOICE_AUDIO_CONSENT_INVALID");
  if (consent.profileId !== expected.profileId || consent.targetId !== expected.targetId || consent.purpose !== expected.purpose)
    throw new Error("VOICE_AUDIO_CONSENT_BINDING_MISMATCH");
  if (!safeInt(nowMs) || nowMs < consent.grantedAtMs || nowMs >= consent.expiresAtMs)
    throw new Error("VOICE_AUDIO_CONSENT_NOT_CURRENT");
  if (expected.budgetMs > consent.budgetMs) throw new Error("VOICE_AUDIO_BUDGET_EXCEEDED");
  // Raw audio stays ephemeral; diagnostics never piggyback on audio consent.
  if (consent.diagnostics) throw new Error("VOICE_AUDIO_DIAGNOSTICS_SEPARATE");
}

// Reload/reconnect must not silently restart: a fresh start always needs a
// consent whose grantedAtMs is after the restart marker, never a reused one.
export function requireFreshConsentAfterRestartV1(consent: unknown, restartedAtMs: number): asserts consent is VoiceAudioConsentV1 {
  if (!validateVoiceAudioConsentV1(consent)) throw new Error("VOICE_AUDIO_CONSENT_INVALID");
  if (consent.grantedAtMs <= restartedAtMs) throw new Error("VOICE_AUDIO_CONSENT_STALE_AFTER_RESTART");
}

export function validateVoiceTransportRequestV1(value: unknown): value is VoiceTransportRequestV1 {
  const keys = ["schemaVersion", "mode", "sessionId", "turnId", "purpose"];
  return exactKeys(value, keys) && value.schemaVersion === VOICE_AUDIO_TRANSPORT_SCHEMA_V1
    && (value.mode === "TEXT" || value.mode === "PTT") && IDENTIFIER.test(String(value.sessionId))
    && IDENTIFIER.test(String(value.turnId)) && ["MICROPHONE", "PLAYBACK", "CONTEXT"].includes(String(value.purpose));
}

export function gateVoiceAudioStartV1(input: Readonly<{
  request: unknown;
  consent: unknown;
  nowMs: number;
  expected: Readonly<{ profileId: string; targetId: string; purpose: VoiceAudioPurposeV1; budgetMs: number }>;
  restartedAtMs?: number;
}>): Readonly<{ request: VoiceTransportRequestV1; consent: VoiceAudioConsentV1; gate: "ADMITTED_LOCAL" }> {
  if (!validateVoiceTransportRequestV1(input.request)) throw new Error("VOICE_AUDIO_TRANSPORT_INVALID");
  if (input.request.purpose !== input.expected.purpose) throw new Error("VOICE_AUDIO_PURPOSE_MISMATCH");
  if (typeof input.restartedAtMs === "number") requireFreshConsentAfterRestartV1(input.consent, input.restartedAtMs);
  requireVoiceAudioConsentV1(input.consent, input.nowMs, input.expected);
  return Object.freeze({ request: input.request, consent: input.consent, gate: "ADMITTED_LOCAL" as const });
}

// Exactly-one-active playback lease registry: issuing while another lease
// is active (unexpired at nowMs) is denied; only transfer/release frees it.
export class VoicePlaybackLeaseRegistryV1 {
  private active: VoicePlaybackLeaseV1 | null = null;
  private lastEpoch = 0;
  issue(input: Readonly<{ leaseId: string; epoch: number; holderId: string; issuedAtMs: number; expiresAtMs: number; maxDurationMs: number; generatedDurationMs: number; transportedDurationMs: number }>, nowMs: number): VoicePlaybackLeaseV1 {
    if (this.active && nowMs < this.active.expiresAtMs) throw new Error("VOICE_AUDIO_LEASE_ALREADY_ACTIVE");
    // Fencing survives expiry: a re-issue must never reuse or lower the epoch,
    // otherwise a stale holder could be admitted again after the lease lapses.
    if (input.epoch <= this.lastEpoch) throw new Error("VOICE_AUDIO_LEASE_EPOCH_REGRESSION");
    if (!safeInt(nowMs) || nowMs < input.issuedAtMs) throw new Error("VOICE_AUDIO_LEASE_NOT_YET_VALID");
    if (nowMs >= input.expiresAtMs) throw new Error("VOICE_AUDIO_LEASE_EXPIRED");
    const lease = issueVoicePlaybackLeaseV1(input);
    this.active = lease; this.lastEpoch = lease.epoch; return lease;
  }
  transfer(next: Readonly<{ leaseId: string; holderId: string; issuedAtMs: number; expiresAtMs: number; maxDurationMs: number; generatedDurationMs: number; transportedDurationMs: number }>, nowMs: number): VoicePlaybackLeaseV1 {
    if (!this.active) throw new Error("VOICE_AUDIO_LEASE_NONE_ACTIVE");
    if (nowMs >= this.active.expiresAtMs) throw new Error("VOICE_AUDIO_LEASE_EXPIRED");
    const moved = transferVoicePlaybackLeaseV1(this.active, next, nowMs);
    this.active = moved; this.lastEpoch = moved.epoch; return moved;
  }
  current(nowMs: number): VoicePlaybackLeaseV1 | null {
    if (!this.active) return null;
    if (!safeInt(nowMs) || nowMs >= this.active.expiresAtMs) { this.active = null; return null; }
    if (nowMs < this.active.issuedAtMs) return null; // not yet issued: not current, but not expired
    return this.active;
  }
  release(leaseId: string, epoch: number): void {
    if (!this.active || this.active.leaseId !== leaseId || this.active.epoch !== epoch) throw new Error("VOICE_AUDIO_LEASE_RELEASE_DENIED");
    this.active = null;
  }
  validateCurrent(lease: unknown, nowMs: number): asserts lease is VoicePlaybackLeaseV1 {
    const cur = this.current(nowMs);
    // Fencing must cover the whole authoritative state, not just identity:
    // a stale snapshot with the same leaseId/epoch/holderId but an older
    // playedDurationMs (or any other field) is NOT current and must be
    // rejected, otherwise playback could be rewound via an old object.
    if (!cur || !validateVoicePlaybackLeaseV1(lease)
      || lease.schemaVersion !== cur.schemaVersion || lease.leaseId !== cur.leaseId
      || lease.epoch !== cur.epoch || lease.holderId !== cur.holderId
      || lease.issuedAtMs !== cur.issuedAtMs || lease.expiresAtMs !== cur.expiresAtMs
      || lease.maxDurationMs !== cur.maxDurationMs || lease.generatedDurationMs !== cur.generatedDurationMs
      || lease.transportedDurationMs !== cur.transportedDurationMs || lease.playedDurationMs !== cur.playedDurationMs)
      throw new Error("VOICE_AUDIO_LEASE_NOT_CURRENT");
    validatePlaybackLeaseV1(lease, nowMs, { epoch: cur.epoch, holderId: cur.holderId });
  }
  recordPlayback(lease: VoicePlaybackLeaseV1, playedDurationMs: number, nowMs: number): VoicePlaybackLeaseV1 {
    this.validateCurrent(lease, nowMs);
    // Anchor monotonicity to the registry's authoritative state, never to
    // the caller-supplied snapshot: recordPlaybackV1 then rejects any
    // playedDurationMs below the current recorded value.
    const cur = this.current(nowMs);
    if (!cur) throw new Error("VOICE_AUDIO_LEASE_NOT_CURRENT");
    const next = recordPlaybackV1(cur, playedDurationMs);
    this.active = next; return next;
  }
}

export function validateVoicePlaybackLeaseV1(value: unknown): value is VoicePlaybackLeaseV1 {
  const keys = ["schemaVersion", "leaseId", "epoch", "holderId", "issuedAtMs", "expiresAtMs", "maxDurationMs", "generatedDurationMs", "transportedDurationMs", "playedDurationMs"];
  if (!exactKeys(value, keys) || value.schemaVersion !== VOICE_AUDIO_LEASE_SCHEMA_V1
    || typeof value.leaseId !== "string" || !IDENTIFIER.test(value.leaseId)
    || typeof value.holderId !== "string" || !IDENTIFIER.test(value.holderId)
    || !safeInt(value.epoch) || Number(value.epoch) < 1
    || !safeInt(value.issuedAtMs) || !safeInt(value.expiresAtMs) || Number(value.expiresAtMs) <= Number(value.issuedAtMs)
    || !safeInt(value.maxDurationMs) || !safeInt(value.generatedDurationMs)
    || !safeInt(value.transportedDurationMs) || !safeInt(value.playedDurationMs)) return false;
  // Cross-field durations: played <= transported <= generated <= max.
  return 0 <= Number(value.playedDurationMs) && Number(value.playedDurationMs) <= Number(value.transportedDurationMs)
    && Number(value.transportedDurationMs) <= Number(value.generatedDurationMs)
    && Number(value.generatedDurationMs) <= Number(value.maxDurationMs) && Number(value.maxDurationMs) > 0;
}

export function issueVoicePlaybackLeaseV1(input: Readonly<{
  leaseId: string; epoch: number; holderId: string; issuedAtMs: number; expiresAtMs: number;
  maxDurationMs: number; generatedDurationMs: number; transportedDurationMs: number;
}>): VoicePlaybackLeaseV1 {
  const lease: VoicePlaybackLeaseV1 = { schemaVersion: VOICE_AUDIO_LEASE_SCHEMA_V1, playedDurationMs: 0, ...input };
  if (!validateVoicePlaybackLeaseV1(lease)) throw new Error("VOICE_AUDIO_LEASE_INVALID");
  return Object.freeze(lease);
}

export function validatePlaybackLeaseV1(
  lease: unknown, nowMs: number, expected: Readonly<{ epoch: number; holderId: string }>,
): asserts lease is VoicePlaybackLeaseV1 {
  if (!validateVoicePlaybackLeaseV1(lease)) throw new Error("VOICE_AUDIO_LEASE_INVALID");
  if (!safeInt(nowMs) || nowMs < lease.issuedAtMs) throw new Error("VOICE_AUDIO_LEASE_NOT_YET_VALID");
  if (nowMs >= lease.expiresAtMs) throw new Error("VOICE_AUDIO_LEASE_EXPIRED");
  if (lease.epoch !== expected.epoch) throw new Error("VOICE_AUDIO_LEASE_FENCED");
  if (lease.holderId !== expected.holderId) throw new Error("VOICE_AUDIO_LEASE_HOLDER_MISMATCH");
}

// Exactly one active lease: transferring issues a strictly higher epoch and
// fences the previous holder. Recording playback never exceeds transported.
export function recordPlaybackV1(lease: VoicePlaybackLeaseV1, playedDurationMs: number): VoicePlaybackLeaseV1 {
  if (!validateVoicePlaybackLeaseV1(lease) || !safeInt(playedDurationMs) || playedDurationMs < lease.playedDurationMs)
    throw new Error("VOICE_AUDIO_PLAYBACK_REGRESSION");
  const next: VoicePlaybackLeaseV1 = { ...lease, playedDurationMs };
  if (!validateVoicePlaybackLeaseV1(next)) throw new Error("VOICE_AUDIO_PLAYBACK_EXCEEDS_TRANSPORTED");
  return Object.freeze(next);
}

export function transferVoicePlaybackLeaseV1(
  current: VoicePlaybackLeaseV1, next: Readonly<{ leaseId: string; holderId: string; issuedAtMs: number; expiresAtMs: number; maxDurationMs: number; generatedDurationMs: number; transportedDurationMs: number }>, nowMs: number,
): VoicePlaybackLeaseV1 {
  if (!validateVoicePlaybackLeaseV1(current)) throw new Error("VOICE_AUDIO_LEASE_INVALID");
  if (!safeInt(nowMs) || nowMs < current.issuedAtMs || nowMs < next.issuedAtMs) throw new Error("VOICE_AUDIO_LEASE_NOT_YET_VALID");
  if (nowMs >= current.expiresAtMs) throw new Error("VOICE_AUDIO_LEASE_EXPIRED");
  if (nowMs >= next.expiresAtMs || next.issuedAtMs < current.issuedAtMs) throw new Error("VOICE_AUDIO_LEASE_TRANSFER_STALE");
  return issueVoicePlaybackLeaseV1({ ...next, epoch: current.epoch + 1 });
}

export interface VoicePlaybackReceiptV1 {
  schemaVersion: typeof VOICE_AUDIO_LEASE_SCHEMA_V1;
  leaseId: string;
  epoch: number;
  playedDurationMs: number;
  outcome: "PLAYED" | "STOPPED_LOCAL";
  humanHearingProven: false;
}

// A playback receipt proves transport/playing only, never human hearing.
export function voicePlaybackReceiptV1(lease: VoicePlaybackLeaseV1, outcome: "PLAYED" | "STOPPED_LOCAL"): VoicePlaybackReceiptV1 {
  if (!validateVoicePlaybackLeaseV1(lease)) throw new Error("VOICE_AUDIO_LEASE_INVALID");
  return Object.freeze({ schemaVersion: VOICE_AUDIO_LEASE_SCHEMA_V1, leaseId: lease.leaseId, epoch: lease.epoch, playedDurationMs: lease.playedDurationMs, outcome, humanHearingProven: false as const });
}

// --- Final-transcript gate -------------------------------------------------
// Partial/corrected transcripts and final negations produce no storage and
// no business effect. A final intent only becomes an authority-free proposal
// with a separate digest-bound confirmation, mirroring the #546
// preview/confirm discipline; the #546 owner still decides any effect.
export type VoiceTranscriptPhaseV1 = "PARTIAL" | "CORRECTED" | "FINAL";

// Conservative final-negation gate: ANY negation/refusal token blocks the
// transcript, regardless of position or wording. This deliberately covers
// the German indefinite-negation forms (kein/keine/keinen/keiner/keinem/
// keines, keinesfalls, keineswegs), niemals/nie, ohne, and English
// not/without/never — otherwise e.g. "Keine Speicherung bitte" or
// "niemals speichern" would fall through to the #546 check and, with a
// valid binding, become a proposal. False positives only ever deny a
// proposal (no storage, no effect), never admit one.
const NEGATION = /\b(nein|nicht|niemals|nie|ohne|kein|keine|keinen|keiner|keinem|keines|keinesfalls|keineswegs|abbrechen|abbruch|stopp|stop|cancel|cancelled|cancle|abwenden|verwerfen|vergiss|no|nope|not|without|do\s+not|does\s+not|don't|dont|doesn't|doesnt|won't|wont|never|reject|discard|refuse|decline)\b/i;

export function transcriptIntentDigestV1(turnId: string, text: string): string {
  return sha256(`voice-audio/v1\0${turnId}\0${text}`);
}

// #546 binding: a voice final intent is only a proposal when the caller
// supplies the SAME native #546 read that validateWorkspaceAgentReadV1
// accepts for the current context/fields, and that read's proposal is bound
// to the CURRENT authoritative view (beforeDigest == current view digest,
// expectedRevision == current view revision) — the same freshness operands
// the panel's proposalFreshness fence uses. Invented before/after digests
// alone are not a preview. This gate never grants an effect; the #546 owner
// still decides any effect through its own preview+confirm path.
export interface VoiceIntent546BindingV1 {
  agentRead: unknown;
  context: WorkspaceContextReadbackV1;
  fields: readonly WorkspaceViewFieldV1[];
  currentViewDigest: string;
  currentRevision: number;
}
export function assessVoiceTranscriptV1(
  event: Readonly<{ turnId: string; phase: VoiceTranscriptPhaseV1; text: string }>,
  confirmation: Readonly<{ confirmationId: string; transcriptDigest: string }> | null,
  binding?: VoiceIntent546BindingV1,
): { allowed: false; reason: string } | { allowed: true; proposal: { authority: "NONE"; effect: "NONE"; turnId: string; text: string; transcriptDigest: string; beforeDigest: string; afterDigest: string; expectedRevision: number } } {
  if (!event || typeof event.turnId !== "string" || !IDENTIFIER.test(event.turnId) || typeof event.text !== "string" || !event.text.trim())
    return { allowed: false, reason: "VOICE_TRANSCRIPT_INVALID" };
  if (event.phase !== "FINAL") return { allowed: false, reason: "VOICE_TRANSCRIPT_NOT_FINAL" };
  if (NEGATION.test(event.text)) return { allowed: false, reason: "VOICE_TRANSCRIPT_NEGATED" };
  if (!confirmation || typeof confirmation.confirmationId !== "string" || !IDENTIFIER.test(confirmation.confirmationId)
    || !digestValid(confirmation.transcriptDigest))
    return { allowed: false, reason: "VOICE_CONFIRMATION_MISSING" };
  const digest = transcriptIntentDigestV1(event.turnId, event.text);
  if (confirmation.transcriptDigest !== digest) return { allowed: false, reason: "VOICE_CONFIRMATION_DIGEST_MISMATCH" };
  if (!binding || typeof binding.currentViewDigest !== "string" || !digestValid(binding.currentViewDigest)
    || !safeInt(binding.currentRevision) || Number(binding.currentRevision) < 0 || !Array.isArray(binding.fields))
    return { allowed: false, reason: "VOICE_546_PREVIEW_MISSING" };
  let validated: WorkspaceAgentReadV1;
  try { validated = validateWorkspaceAgentReadV1(binding.agentRead, binding.context, binding.fields); }
  catch { return { allowed: false, reason: "VOICE_546_PREVIEW_INVALID" }; }
  if (validated.phase !== "RESULT_READY" || !validated.proposal) return { allowed: false, reason: "VOICE_546_PREVIEW_MISSING" };
  if (validated.proposal.beforeDigest !== binding.currentViewDigest) return { allowed: false, reason: "VOICE_546_VIEW_CONTENT_CHANGED" };
  if (validated.proposal.expectedRevision !== binding.currentRevision) return { allowed: false, reason: "VOICE_546_REVISION_MOVED" };
  if (validated.proposal.beforeDigest === validated.proposal.afterDigest) return { allowed: false, reason: "VOICE_546_PREVIEW_NO_CHANGE" };
  return { allowed: true, proposal: Object.freeze({ authority: "NONE" as const, effect: "NONE" as const, turnId: event.turnId, text: event.text, transcriptDigest: digest, beforeDigest: validated.proposal.beforeDigest, afterDigest: validated.proposal.afterDigest, expectedRevision: validated.proposal.expectedRevision }) };
}

// --- Frozen #549 result announcement ---------------------------------------
// Render only stored values of a frozen, digest-bound snapshot. Never
// recompute from model output. Revalidate before playback; a source
// correction (different digest) invalidates the old announcement.
export function frozenResultDigestV1(snapshot: Readonly<Omit<FrozenResultSnapshotV1, "resultDigest">>): string {
  return sha256(stable({ schemaVersion: snapshot.schemaVersion, revision: snapshot.revision, unit: snapshot.unit, periodFrom: snapshot.periodFrom, periodTo: snapshot.periodTo, filters: snapshot.filters, values: snapshot.values }));
}

export function validateFrozenResultSnapshotV1(value: unknown): value is FrozenResultSnapshotV1 {
  if (!exactKeys(value, ["schemaVersion", "revision", "unit", "periodFrom", "periodTo", "filters", "values", "resultDigest"])
    || value.schemaVersion !== VOICE_AUDIO_FROZEN_RESULT_SCHEMA_V1 || typeof value.revision !== "string" || !value.revision
    || typeof value.unit !== "string" || !value.unit || typeof value.periodFrom !== "string" || !value.periodFrom
    || typeof value.periodTo !== "string" || !value.periodTo || value.periodTo < value.periodFrom
    || !isRecord(value.filters) || !Object.values(value.filters).every((v) => typeof v === "string")
    || !isRecord(value.values) || !Object.values(value.values).every((v) => v === "UNKNOWN" || (typeof v === "number" && Number.isFinite(v)))
    || !digestValid(value.resultDigest)) return false;
  const typed = value as unknown as FrozenResultSnapshotV1;
  return frozenResultDigestV1(typed) === typed.resultDigest;
}

export function revalidateFrozenResultV1(snapshot: unknown, currentDigest: string): boolean {
  return validateFrozenResultSnapshotV1(snapshot) && digestValid(currentDigest) && snapshot.resultDigest === currentDigest;
}

export function renderNumberAnnouncementV1(snapshot: unknown, keys: readonly string[]): string {
  if (!validateFrozenResultSnapshotV1(snapshot)) throw new Error("VOICE_FROZEN_RESULT_INVALID");
  if (!Array.isArray(keys) || keys.length === 0 || keys.some((k) => typeof k !== "string" || !(k in snapshot.values)))
    throw new Error("VOICE_ANNOUNCEMENT_KEY_UNKNOWN");
  const parts = keys.map((key) => {
    const v = snapshot.values[key];
    return `${key}: ${v === "UNKNOWN" ? "unbekannt" : String(v)} ${snapshot.unit}`;
  });
  const filterText = Object.keys(snapshot.filters).sort().map((k) => `${k}=${snapshot.filters[k]}`).join(", ");
  return `Ergebnis ${snapshot.revision}, Zeitraum ${snapshot.periodFrom} bis ${snapshot.periodTo}${filterText ? `, Filter ${filterText}` : ""}. ${parts.join("; ")}. Beleg: ${snapshot.resultDigest}.`;
}

// --- Real #549 (workspace-analysis) frozen announcement ------------------
// Freeze only after the #549 owner's integrity check passes. The frozen
// form carries revision, asOf, grain filters, per-key units and UNKNOWN for
// UNAVAILABLE rows; rendering revalidates digest + current revision.
export interface FrozenPan549AnnouncementV1 {
  schemaVersion: "chimpmaera.voice-audio/pan549-announcement/v1";
  sourceResultRevision: string; asOf: string | null;
  filters: Record<string, string>;
  values: Record<string, number | "UNKNOWN">;
  units: Record<string, string>;
  announcementDigest: string;
}
export async function freezePan549AnnouncementV1(result: unknown, expectedBinding: WorkspaceAnalysisBindingV1): Promise<FrozenPan549AnnouncementV1> {
  const verified: WorkspaceAnalysisStockResultV1 = await verifyWorkspaceAnalysisResultIntegrityV1(result, expectedBinding);
  const values: Record<string, number | "UNKNOWN"> = {};
  const units: Record<string, string> = {};
  for (const row of verified.rows) { values[row.key] = row.state === "KNOWN" ? row.value : "UNKNOWN"; units[row.key] = row.unit; }
  const base = { schemaVersion: "chimpmaera.voice-audio/pan549-announcement/v1" as const, sourceResultRevision: verified.resultRevision, asOf: verified.source.snapshot.asOf,
    filters: { warehouseId: verified.source.grain.warehouseId, articleId: verified.source.grain.articleId, tenantId: verified.source.grain.tenantId, currency: verified.source.grain.currency },
    values, units };
  return Object.freeze({ ...base, announcementDigest: sha256(stable(base)) });
}
export function validateFrozenPan549AnnouncementV1(value: unknown): value is FrozenPan549AnnouncementV1 {
  if (!exactKeys(value, ["schemaVersion", "sourceResultRevision", "asOf", "filters", "values", "units", "announcementDigest"])
    || value.schemaVersion !== "chimpmaera.voice-audio/pan549-announcement/v1" || !digestValid(value.sourceResultRevision)
    || !(value.asOf === null || typeof value.asOf === "string") || !isRecord(value.filters)
    || !Object.values(value.filters).every((v) => typeof v === "string") || !isRecord(value.values)
    || !Object.values(value.values).every((v) => v === "UNKNOWN" || (typeof v === "number" && Number.isFinite(v)))
    || !isRecord(value.units) || !Object.values(value.units).every((v) => typeof v === "string" && v.length > 0)) return false;
  // Every rendered key needs its own unit: a value without a unit entry must
  // never render as "undefined" and a unit without a value is equally stray.
  const valueKeys = Object.keys(value.values).sort(), unitKeys = Object.keys(value.units).sort();
  if (valueKeys.length === 0 || valueKeys.length !== unitKeys.length || valueKeys.some((k, i) => k !== unitKeys[i]) || !digestValid(value.announcementDigest)) return false;
  return sha256(stable({ schemaVersion: value.schemaVersion, sourceResultRevision: value.sourceResultRevision, asOf: value.asOf, filters: value.filters, values: value.values, units: value.units })) === value.announcementDigest;
}
export function renderPan549AnnouncementV1(frozen: unknown, currentResultRevision: string, keys?: readonly string[]): string {
  if (!validateFrozenPan549AnnouncementV1(frozen)) throw new Error("VOICE_PAN549_ANNOUNCEMENT_INVALID");
  if (frozen.sourceResultRevision !== currentResultRevision) throw new Error("VOICE_PAN549_ANNOUNCEMENT_STALE");
  const selected = keys ?? Object.keys(frozen.values);
  if (selected.length === 0 || selected.some((k) => !(k in frozen.values) || !(k in frozen.units))) throw new Error("VOICE_ANNOUNCEMENT_KEY_UNKNOWN");
  const parts = selected.map((k) => `${k}: ${frozen.values[k] === "UNKNOWN" ? "unbekannt" : String(frozen.values[k])} ${frozen.units[k]}`);
  const filterText = Object.keys(frozen.filters).sort().map((k) => `${k}=${frozen.filters[k]}`).join(", ");
  return `Ergebnis ${frozen.sourceResultRevision}, Stand ${frozen.asOf ?? "unbekannt"}, Filter ${filterText}. ${parts.join("; ")}. Beleg: ${frozen.announcementDigest}.`;
}
