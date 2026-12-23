// PAN #598 product playback path: the ONLY browser-workspace entry that
// plays audio or speaks a #549 announcement. Every output is gated, in
// order, by (1) the single active VoicePlaybackLeaseRegistryV1 lease
// (fencing/epoch/holder/expiry, exactly one at a time), (2) the local
// VoiceLocalStopV1 epoch (old frames after a stop are fenced), and
// (3) for announcements, revalidation of the frozen #549 digest and
// current source revision immediately before the output sink is called.
// No provider, no network, no server cancel, no business effect: the
// output sink is injected by the caller (e.g. a local player); when no
// sink is supplied, announce() still validates and returns the text.
// stopLocal() works offline / with unknown output / expired lease /
// full worker because it only bumps the local epoch, discards the
// buffer and stops local sinks; server cancel and compensation are
// never attempted and are reported as NOT_ATTEMPTED.
import {
  renderPan549AnnouncementV1,
  voicePlaybackReceiptV1,
  VoicePlaybackLeaseRegistryV1,
  type FrozenPan549AnnouncementV1,
  type VoicePlaybackLeaseV1,
  type VoicePlaybackReceiptV1,
} from "../../contracts/src/voice-audio-v1.js";
import { VoiceLocalStopV1, type VoiceLocalStopReceiptV1, type VoicePlaybackSinksV1 } from "./voice-playback-v1.js";

export interface VoicePlaybackLeaseInputV1 {
  leaseId: string; epoch: number; holderId: string; issuedAtMs: number; expiresAtMs: number;
  maxDurationMs: number; generatedDurationMs: number; transportedDurationMs: number;
}

export interface VoicePlaybackStopResultV1 {
  stop: VoiceLocalStopReceiptV1;
  playback?: VoicePlaybackReceiptV1;
}

export class VoicePlaybackControllerV1 {
  private readonly registry: VoicePlaybackLeaseRegistryV1 = new VoicePlaybackLeaseRegistryV1();
  private lease: VoicePlaybackLeaseV1 | null = null;
  private stopper: VoiceLocalStopV1 | null = null;
  constructor(private readonly speak?: (text: string) => void) {}

  get currentLease(): VoicePlaybackLeaseV1 | null { return this.lease; }

  begin(input: VoicePlaybackLeaseInputV1, nowMs: number, sinks: VoicePlaybackSinksV1 = {}): VoicePlaybackLeaseV1 {
    // Registry denies a second active lease and epoch regressions, and
    // rejects not-yet-valid / expired windows before any output exists.
    const lease = this.registry.issue(input, nowMs);
    this.lease = lease;
    this.stopper = new VoiceLocalStopV1(sinks);
    return lease;
  }

  private assertPlayable(lease: unknown, nowMs: number): void {
    if (!this.stopper) throw new Error("VOICE_AUDIO_PLAYBACK_NOT_STARTED");
    // Throws NOT_CURRENT / EXPIRED / FENCED for stale, expired or
    // superseded leases. No frame or announcement is emitted before this.
    this.registry.validateCurrent(lease, nowMs);
  }

  playFrame(lease: VoicePlaybackLeaseV1, frameEpoch: number, nowMs: number): boolean {
    this.assertPlayable(lease, nowMs);
    if (!this.stopper!.acceptFrame(frameEpoch)) throw new Error("VOICE_AUDIO_FRAME_FENCED");
    return this.stopper!.enqueueFrame(frameEpoch);
  }

  recordPlayed(lease: VoicePlaybackLeaseV1, playedDurationMs: number, nowMs: number): VoicePlaybackLeaseV1 {
    this.assertPlayable(lease, nowMs);
    this.lease = this.registry.recordPlayback(lease, playedDurationMs, nowMs);
    return this.lease;
  }

  // Renders only from the frozen #549 snapshot and only after the
  // lease gate; renderPan549AnnouncementV1 revalidates the digest and
  // the current source revision, so a source correction during output
  // makes this throw before speak() is ever called. Returns the text
  // that was handed to the sink (or, without a sink, the validated text).
  announce(frozen: unknown, currentResultRevision: string, keys: readonly string[] | undefined, nowMs: number): string {
    this.assertPlayable(this.lease, nowMs);
    if (!this.stopper!.acceptFrame(this.stopper!.epoch)) throw new Error("VOICE_AUDIO_FRAME_FENCED");
    const text = renderPan549AnnouncementV1(frozen as FrozenPan549AnnouncementV1, currentResultRevision, keys);
    this.speak?.(text);
    return text;
  }

  finish(playedDurationMs: number, nowMs: number): VoicePlaybackReceiptV1 {
    const lease = this.assertLease(nowMs);
    this.lease = this.registry.recordPlayback(lease, playedDurationMs, nowMs);
    const receipt = voicePlaybackReceiptV1(this.lease, "PLAYED");
    this.registry.release(this.lease.leaseId, this.lease.epoch);
    this.lease = null; this.stopper = null;
    return receipt;
  }

  private assertLease(nowMs: number): VoicePlaybackLeaseV1 {
    if (!this.lease) throw new Error("VOICE_AUDIO_PLAYBACK_NOT_STARTED");
    this.assertPlayable(this.lease, nowMs);
    return this.lease;
  }

  // Local stop first and unconditionally: bumps the epoch (old frames
  // fenced), discards the buffer, stops local player/tracks. The lease
  // release is best-effort bookkeeping only; failure to release never
  // blocks the local stop. Server cancel / compensation: NOT_ATTEMPTED.
  stopLocal(): VoicePlaybackStopResultV1 {
    const stop = this.stopper?.stopLocal() ?? new VoiceLocalStopV1().stopLocal();
    const playback = this.lease ? voicePlaybackReceiptV1(this.lease, "STOPPED_LOCAL") : undefined;
    if (this.lease) { try { this.registry.release(this.lease.leaseId, this.lease.epoch); } catch { /* local stop already done */ } }
    this.lease = null; this.stopper = null;
    return playback ? { stop, playback } : { stop };
  }

  // A source correction invalidates the frozen announcement: stop the
  // current output locally so no late frame from the old epoch can play.
  invalidateForSourceCorrection(): VoicePlaybackStopResultV1 { return this.stopLocal(); }
}

export function createVoicePlaybackControllerV1(speak?: (text: string) => void): VoicePlaybackControllerV1 {
  return new VoicePlaybackControllerV1(speak);
}
