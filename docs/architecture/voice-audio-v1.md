# PAN #598 Voice audio: consent, playback lease, local stop, frozen announcement

Local, provider-neutral increment on #157 (`voice-local-ptt`) and #548
(`voice-draft-v1` / `native-voice-ptt`). No external provider is a base
dependency; no network, no persistence, no business effect, no approval.

## Delivered (locally verified)

- `packages/contracts/src/voice-audio-v1.ts`
  - VoiceTransport/Turn contract: `TEXT` and `PTT` share the same turn
    shape; unknown modes are rejected. No provider is named.
  - `gateVoiceAudioStartV1`: single entry that validates transport,
    profile/target/purpose binding, current time window, bounded budget,
    `EPHEMERAL` retention, diagnostics separation and fresh consent after
    reload/reconnect before any microphone/media/context start.
  - `VoicePlaybackLeaseRegistryV1`: enforces exactly one active lease
    (second issue denied while unexpired); transfer raises the epoch,
    expiry rejected, cross-field durations validated as
    played <= transported <= generated <= max. Issue/transfer/validation
    reject a lease window that is not yet issued (`nowMs < issuedAtMs`)
    or already expired at `nowMs` (`NOT_YET_VALID`/`EXPIRED`); `current()`
    likewise only returns a lease inside its window. Receipts carry
    `humanHearingProven: false`. `validateCurrent` requires exact equality
    with the authoritative current state (all fields, incl.
    `playedDurationMs`); `recordPlayback` anchors monotonicity to
    `current()`, so a stale snapshot cannot rewind played duration.
  - Final-transcript gate: PARTIAL/CORRECTED and final negations produce
    no proposal; a final intent needs a separate digest-bound
    confirmation plus a real #546 read accepted by
    `validateWorkspaceAgentReadV1` for the current context/fields, bound
    to the current view digest and revision. Invented before/after
    digests alone are denied. The negation gate is conservative and runs
    first: indefinite/temporal forms (kein/keine/keinen/keiner/keinem/
    keines, keinesfalls, niemals/nie, ohne) and English not/without/never
    block as `VOICE_TRANSCRIPT_NEGATED` before the #546 check, so a
    negated final intent cannot become a proposal even with a valid
    binding. It yields only an authority-free,
    effect-free proposal; the native #546 owner still decides any effect
    through its own preview+confirm path.
  - Frozen announcements: generic frozen snapshot (revision, unit,
    period, filters, UNKNOWN, digest in output) and
    `freezePan549AnnouncementV1`, which freezes only after the real #549
    `verifyWorkspaceAnalysisResultIntegrityV1` passes and renders with
    per-key units (every value key must have a unit entry, else invalid),
    grain filters and revision revalidation before output.
- `packages/browser-workspace/src/voice-playback-v1.ts` +
  `voice-audio-gate-v1.ts` + `voice-draft-v1.ts` (wired into
  `workspace-agent-panel-v1.ts`)
  - `VoiceLocalStopV1.stopLocal()` increments the epoch, discards the
    buffer and stops player/tracks. `createVoiceLocalStopForStreamV1`
    binds it to a real MediaStream (`getTracks().stop()`, every track
    attempted even if one throws) and AudioContext; `mountVoiceDraftV1`
    uses it for stop and release. It depends on nothing external, so it
    works offline, with unknown output or a full worker. Server cancel
    and business compensation are reported as `NOT_ATTEMPTED`, never as
    done.
  - `mountVoiceDraftV1` runs `gateVoiceAudioStartV1` (explicit checkbox
    consent, current context binding from `c.binding` /
    `c.primaryObject`, EPHEMERAL, 9s budget) before `begin` and before
    `getUserMedia`, passing `mountedAtMs` as `restartedAtMs` so a consent
    granted at/before mount (reload/reconnect) is stale; without a real
    voice binding no start is admitted. The stop button sets a local
    `userStopped` flag that invalidates `live()` before the async flow
    resumes, calls `stopper.stopLocal()` (epoch bump + track/AudioContext
    stop + capture-buffer discard via the `discardBuffer` sink, guarded
    so normal timer completion keeps its buffer), and fences
    `onaudioprocess` on the capture epoch — a stopped recording is
    therefore never rendered or transcribed, online or offline.
  - `voice-playback-controller-v1.ts` is the product playback path:
    `VoicePlaybackControllerV1` gates every frame and every #549
    announcement on the single `VoicePlaybackLeaseRegistryV1` lease
    (stale/expired/fenced leases throw before any output) and on the
    local `VoiceLocalStopV1` epoch; `stopLocal()` bumps the epoch,
    discards the buffer and stops local sinks offline/unknown-output,
    reporting server cancel and compensation as `NOT_ATTEMPTED`.
    `announce()` revalidates the frozen #549 digest and the current
    source revision via `renderPan549AnnouncementV1` before the
    injected output sink is called, so a source correction never
    reaches the sink; `invalidateForSourceCorrection()` stops locally.
  - `voice-draft-v1.ts` runs `assessVoiceTranscriptV1` (phase FINAL,
    the native STT result is a single ready transcript) on every
    transcript before touching the input: negated/invalid/non-final
    results never reach the draft. A non-negated FINAL only fills the
    authority-free, editable draft (no storage, no business effect);
    promoting a transcript to an intent still requires
    `assessVoiceTranscriptV1` with a digest-bound confirmation and a
    real #546 binding, which this draft path never does.

## Not delivered / external

- Browser bundling: `voice-audio-v1.ts` previously imported `node:crypto`,
  which broke `scripts/build-pan541-browser.mjs` (browser platform) and
  therefore `pan548:test`/`pan549:test` at the build step. It now uses the
  pure-TypeScript, browser-safe `sha256HexBrowserV1`
  (`packages/contracts/src/sha256-hex-v1.ts`, UTF-8, FIPS 180-4), verified
  byte-identical to `node:crypto` for empty/short/padding-boundary (55/56/
  64/119/120-byte) and multi-byte inputs. The browser build passes again;
  the remaining browser-suite failures in this sandbox are all the missing
  external `certutil` prerequisite (`spawnSync certutil ENOENT`), not the
  bundle.

- No real browser microphone/speaker proof in this increment (no
  hardware/browser run here). The existing #548 browser PTT path is now
  gated and locally stoppable as above; a real-device capture/playback
  proof after consent is still external and not claimed here.
- No TTS synthesis, no model call, no live #549 read in the browser,
  no release or issue closure. The playback controller accepts an
  injected output sink only; no UI mount, speech sink or live #549
  source is wired yet, and speech-profile integration still needs
  its own real-device evidence.

## Tests

    npm run pan598:test          # build + dist/tests/voice-audio-v1.test.js + tests/pan598-voice-audio.test.mjs
    node --test tests/pan598-voice-audio.test.mjs   # standalone .mjs regression (after build)
    node --test dist/tests/voice-local-ptt.test.js   # #157 regression
