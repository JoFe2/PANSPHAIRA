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
