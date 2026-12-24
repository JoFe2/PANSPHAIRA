// PAN #598 browser binding for VoiceLocalStopV1: real MediaStream tracks
// and AudioContext are the sinks. No network, no server cancel, no task
// API. stopLocal() therefore works offline / with unknown output.
import { VoiceLocalStopV1 } from "./voice-playback-v1.js";

export { VoiceLocalStopV1 };
export type { VoicePlaybackSinksV1, VoiceLocalStopReceiptV1 } from "./voice-playback-v1.js";

export interface VoiceStreamLikeV1 { getTracks: () => readonly { stop: () => void }[] }
export interface VoiceAudioContextLikeV1 { close: () => Promise<void> | void }

export function createVoiceLocalStopForStreamV1(stream: VoiceStreamLikeV1, audioContext?: VoiceAudioContextLikeV1, onDiscardBuffer?: () => void): VoiceLocalStopV1 {
  return new VoiceLocalStopV1({
    ...(onDiscardBuffer ? { discardBuffer: onDiscardBuffer } : {}),
    // Every track is attempted even if an earlier one throws: one bad track
    // must never leave the remaining microphone tracks live. Failures are
    // reported once, after all tracks have been tried.
    stopTracks: () => {
      const failures: string[] = [];
      let tracks: readonly { stop: () => void }[];
      try { tracks = stream.getTracks(); } catch (error) { failures.push(error instanceof Error ? error.message : "TRACKS_UNAVAILABLE"); tracks = []; }
      for (const track of tracks) {
        try { track.stop(); } catch (error) { failures.push(error instanceof Error ? error.message : "TRACK_STOP_FAILED"); }
      }
      if (failures.length) throw new Error(failures.join(";"));
    },
    ...(audioContext ? { stopPlayer: () => { const p = audioContext.close(); if (p && typeof (p as Promise<void>).catch === "function") void (p as Promise<void>).catch(() => {}); } } : {}),
  });
}
