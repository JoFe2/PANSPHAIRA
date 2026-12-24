// PAN #598 local playback stop authority. Pure epoch bookkeeping plus
// injected local sinks (player/tracks/buffer). No network, no server
// cancel, no task API: stopLocal() always succeeds locally even offline,
// with unknown output, expired lease or a full worker, because it depends
// on nothing external. Server cancel and business compensation are
// separate effects and are never reported here.
export interface VoicePlaybackSinksV1 {
  stopPlayer?: () => void;
  stopTracks?: () => void;
  discardBuffer?: () => void;
}

export interface VoiceLocalStopReceiptV1 {
  epoch: number;
  outcome: "STOPPED_LOCAL";
  serverCancel: "NOT_ATTEMPTED";
  compensation: "NOT_ATTEMPTED";
  sinkErrors: readonly string[];
}

export class VoiceLocalStopV1 {
  private epochValue = 0;
  private bufferedCount = 0;
  constructor(private readonly sinks: VoicePlaybackSinksV1 = {}) {}

  get epoch(): number { return this.epochValue; }
  get bufferedFrames(): number { return this.bufferedCount; }

  // Frames from an older epoch (or after a stop) are rejected.
  acceptFrame(frameEpoch: number): boolean { return frameEpoch === this.epochValue; }
  enqueueFrame(frameEpoch: number): boolean {
    if (!this.acceptFrame(frameEpoch)) return false;
    this.bufferedCount += 1;
    return true;
  }

  stopLocal(): VoiceLocalStopReceiptV1 {
    this.epochValue += 1; // Fence first: old frames can no longer be accepted.
    this.bufferedCount = 0; // Buffer discarded locally, no external call.
    const sinkErrors: string[] = [];
    for (const [name, sink] of [["stopPlayer", this.sinks.stopPlayer], ["stopTracks", this.sinks.stopTracks], ["discardBuffer", this.sinks.discardBuffer]] as const) {
      if (typeof sink !== "function") continue; // Unknown output: still stopped.
      try { sink(); } catch (error) { sinkErrors.push(`${name}:${error instanceof Error ? error.message : "UNKNOWN"}`); }
    }
    return Object.freeze({ epoch: this.epochValue, outcome: "STOPPED_LOCAL" as const, serverCancel: "NOT_ATTEMPTED" as const, compensation: "NOT_ATTEMPTED" as const, sinkErrors: Object.freeze(sinkErrors) });
  }
}
