---
title: PAN 715 M1 permission-request bootstrap
description: Data-free, owner-stored permission request for one code-owned example type. No Fachread, no grant, no self-approval.
---

# PAN 715 M1 — Nullrechte-Anfrage

`src/pan715/permission-request-bootstrap.mjs` is the smallest usable slice:

- Authenticated principals (existing protected session adapter, `pan527`)
  file a request for exactly one code-owned example type
  (`erv.invoice.read`, workload `pan.erv.view`, one tenant from the session
  binding). The owner receives no native reader, context selection or Fach
  source, so no Kunden-/Invoice-/other Fachread can be triggered.
- `eligibility` shows operation, scope, workload and state. Default-deny
  (no grant, no explicit denial) is requestable; an explicit denial naming
  the example type, its operation, its workload or any of its scope
  identifiers (module, view or resource kind) locks the request. A denial
  naming something else does not lock it.
- Requests are persisted in a private `0600` file under a `0700` state root
  and are readable only by their requester. Re-filing is idempotent. The
  store load rejects symlinks and non-`0600`/foreign-owned files as
  `BOOTSTRAP_STORE_UNKNOWN` instead of following them.
- The owner grants nothing: there is no decide/approve/grant method and the
  status can only be `PENDING`. Erteilung stays with the existing
  legitimated owner.

No new catalog, profile compiler or question generator. HTTP mounting,
three product profiles, sensitive reads and general grants are later
slices and are not claimed here.

## Verify

```bash
# Run from the repository root.
node --test tests/pan715/permission-request-bootstrap.test.mjs
node --test tests/pan527/native-https-ingress.test.mjs
```

The shared `pan527` fixtures mint a real self-signed test certificate with
`OPENSSL_CONF=/dev/null`, so they do not depend on a system OpenSSL
config being present. No environment workaround is needed.
