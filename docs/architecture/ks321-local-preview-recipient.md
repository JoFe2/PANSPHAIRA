# One own synthetic preview confirmation, local recipient only

A trusted local PAN host can import `openNativeKs321PreviewV1` from `src/pan548/native-context-projection-v1.mjs`. No route, network transport, service credential, environment toggle or default startup activates this feature. With the existing native projection, its exact reader, and the one selected signed owner sequence, call:

```js
const recipient = await openNativeKs321PreviewV1({optIn:true, projection, reader, ownerSequence});
const ack = recipient.import(currentRequestHeaders); // IMPORTED or DUPLICATE, count 1
const event = recipient.read(currentRequestHeaders);
```

Only the authenticated own `synthetic:erv-reviewer`, current original tab/context, and the existing `LOCAL_SYNTHETIC_DISPOSABLE` native source qualify. The receiver takes no credentials; authentication stays with PAN. Every operation reopens and closes the KS owner in a fixed child of the native task root. The KS owner is called synchronously under the PAN owner transaction with a single-use in-process permit. Reads are existing-only and compare the committed envelope against the currently confirmed owner fact. The source event sequence is in the event ID; `seq=1` denotes only the recipient's one-slot stream, not a contiguous PAN history. Missing facts are not filled in. Loss of the original scope/source makes even an already committed confirmation unreadable. No general redelivery, multi-user view, external database or whole-history claim.

`dependencies/ks321-local-recipient-v1` retains the three exact KS modules from `JoFe2/KaleidoSphere@48b83fc1a46168cdc325e40e3369ca523f3ec91a` under `services/bi-control/src`, not a replacement store. The source installation and its package imports are trusted distribution inputs; the local pair lock is not remote attestation. Trust of the host filesystem is unchanged. An OS administrator reading SQLite files directly is not a product reader.

Focused Linux test after the normal locked `npm ci`: `npm run build && node scripts/build-pan541-browser.mjs && node --test tests/pan607/ks321-local-preview.test.mjs`. The test is also in `npm run pan607:test`. Its fixture actually executes the signed native preview; it does not replay a captured DTO or send a request to an operated KS instance.

## Opt-in v2 single-proof metrics (local successor)

A local host selecting the v2 projection module constructs its projection with the same native task, session and context owners. Open `openNativeKs321PreviewV2` on that projection with the same four arguments. The handle supports import, read and metrics with current request headers. Metrics consumes the byte-checked, decoded row from the same existing-only, one-slot inbox during the owner transaction and revalidates it before return. It yields only event ID, confirmed and unknown counts, and duration (unknown/null without a start). No history, raw bytes, rights, transport, cache or default host activation.

The frozen v1 module, hashes and default host remain unchanged. V2 has a separately pinned producer artifact and receiver. Do not mix bindings, migrate a v1 slot or relabel historical bytes. Start the optional v2 pair on its own disposable native host.

## Explicit receiver binding (local host only)

`src/pan548/ks321-receiver-owner-v1.mjs` composes the existing owners; it is not an HTTP endpoint. At host construction call `createKs321ReceiverOwnerV1(routeSessionOptions)` **instead of constructing a second H02 adapter**. Use its `sessions` for the regular H02 session lifecycle. On an authorized receiver request, `owner.prepare(headers, owner.sessions.attestReceiverSession(headers))` returns an opaque, one-use in-process claim. At the explicit source confirmation, call `await owner.bind({...previewOptions, sessions:panSessions, contextSelection, eventId}, sourceRequestHeaders, claim)` with the already imported event ID and original authenticated PAN tab. Neither request needs the other origin’s headers. The resulting handle exposes only `read(currentH02Headers)` and `metrics(currentH02Headers)`. Each call reopens and checks the exact source receipt and verifies the concrete receiver before and after the read. No public claim serialization, new login, assumption of matching subjects, forwarding headers, second import, persisted grant or default host activation. The trusted local owner keeps the minimum original tab/session proof in memory; source logout, tab retirement, privacy revoke, receiver expiry or owner restart prevent continued access. A KS network route or consumer pin is a separate integration.

The v2 distribution copies the two inbox modules, core contracts and canonical JSON directly from KaleidoSphere commit `f6c1818d85e94052a7c822b853970aa924314fb4`. The paired metrics entry imports `agent-process-inbox-v2.mjs`; core contracts still import the frozen `agent-process-inbox-v1.mjs`. Both are checked by the v2 pair lock. The legacy runnable archive does not ship this optional host.

Local paired workspace candidate: explicit pairedPreview with surfaces uses the V2 reader for an existing receipt. From the selected completed history step the original tab reads its invitation, then separately confirms that exact receipt. The source session headers remain inside the PAN owner; KS receives no PAN credential. No default activation or remote grant.
