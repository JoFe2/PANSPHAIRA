# PAN #694 — Agentenarbeit zeitlich prüfen, konkrete Aktionen freigeben (lokaler Teil)

Lokal, synthetisch, ohne Netzwerk, ohne Release- oder Issue-Schließungsanspruch.
Basis: vorhandenes PAN548-Owner-Journal (`native-context-journal-v1.mjs`,
HMAC-verifizierter `stream()`), vorhandener PAN704 lokaler Offer-Pfad
(`offerAction`/`checkOffer`/`localOfferProvider`). Kein zweiter Gateway,
keine zweite Taskwahrheit, keine DOM-Klickauthority.

## Was in diesem HEAD neu ist

- `src/pan694/timeline-v1.mjs` — seiteneffektfreier historischer Reader
  (REC-01): `projectTimeline` / `timelineAt` über bereits verifizierte
  Journal-Ereignisse. Prüft Kettenarithmetik (Sequenz, `previousDigest`,
  `eventKey`, Principal, Privacy-Epoche) **und** den externen Kopf-Anker
  `journal.stream().head` ({seq, digest}) — ohne Anker wird abgelehnt,
  weil eine selbstkonsistente Kette einen manipulierten Kopf nicht
  erkennen kann. Gibt nur eine Whitelist (seq/kind/taskId/capability/
  Digests) zurück und deklariert ausdrücklich `effectProduced: false`,
  `executionAuthorityGranted: false`.
  Scrubbing ist eine reine Präfixprojektion nach vorheriger Ankerprüfung
  der Vollkette — `timelineAt` prüft die Vollkette genau einmal mit
  Pflicht-Anker und leitet den Präfixkopf aus dem bereits geprüften
  Präfix her (kein zweiter, ankerloser Durchlauf). Ohne Anker wird jeder
  Einstiegspunkt (`projectTimeline`, `timelineAt`, `validateEventChain`)
  abgelehnt — auch bei gültiger, untamperter Kette.
  HMAC-Prüfung bleibt beim Journal; der Reader behauptet keine
  Signaturprüfung.
- `src/pan694/once-approval-v1.mjs` — einmalige, digest-gebundene
  Freigabe (ACT-02/REC-05): `createOnceApproval` + `OnceApprovalRegistry`.
  Die Freigabe trägt keinen eigenen Payload, nur
  (actor, tenant, actionDigest, Lebensdauer, Nonce). `consume()` prüft live
  Actor/Tenant/Lebensdauer und den Digest der *tatsächlich* übergebenen
  Aktion und verbraucht die Freigabe synchron, bevor der Aufrufer
  dispatcht — UNKNOWN/LostReply führt daher nie zu einer stillen
  Wiederholung. `authorizeOfferOnce` lässt zuerst den PAN704-Typ-Check
  (`checkOffer`) laufen und konsumiert dann; mutiert selbst nichts.
  Erzwungen wird die Tokenbindung erst im Dispatch:
  `gatedLocalOfferProvider(root, registry).mutate(action, token)`
  löst das Token einmalig über `redeemForDispatch` (Registry-Mintung +
  Aktions-Digest + nicht schon eingelöst) ein und delegiert dann an den
  PAN704-Provider; ohne/falsches/wiederverwendetes Token wird vor jeder
  Schreiboperation abgelehnt. Erfolg bleibt der reale Readback
  (`checkLine`). Der ungesteuerte `localOfferProvider.mutate` ist eine
  nur über bestehende Owner-Gates erreichbare Primitive — kein
  PAN694-Dispatchpfad.

## Akzeptanzkriterien — lokaler Beleg

- Getypter Aktionspfad + Ergebnisreadback + Rechte gebunden:
  `tests/pan694/once-approval.test.mjs` — positiver Pfad durch
  `authorizeOfferOnce` → `gatedLocalOfferProvider.mutate(action, token)`
  → `readback` → `checkLine`; geänderte Aktion, fremder Tenant/Actor, Ablauf,
  Nicht-Gültigkeit, unbekannte Freigabe, nicht-kanonische Aktion werden
  abgewiesen; Mutation ohne/falsches/wiederverwendetes Token schreibt
  nichts (Datei-Abwesenheit geprüft). Produktpfad:
  `tests/pan694/product-path.test.mjs` — die Aktion kommt aus der echten
  owned Operation (`createOwnedSyntheticBusinessOperation` →
  `offerProposal`, AdminAiPoc) und der Readback läuft über deren
  `readOffer`; ohne Token wird im Produktverzeichnis nichts geschrieben.
  Freigeber-Prüfung ist case-/whitespace-insensitiv (`Owner:`,
  `MODEL:`, `browser-profile`, nacktes `owner` werden abgelehnt) und
  lehnt jede Actor-ID mit unsichtbaren Format-/Steuerzeichen
  (U+200B/U+200C/U+200D/U+2060/U+FEFF, Soft-Hyphen U+00AD, Bidi-Steuerung)
  ab. Reihenfolge: Combining Marks werden **vor** NFKC entfernt und die
  Segmentierung erfolgt erst **nach** NFKC — sonst entgehen ein
  Vollbreiten-Doppelpunkt U+FF1A und komponierte Formen wie
  `browser\u0301-profile` der Sperre (Review-Befund, jetzt Regressionstests
  in `once-approval.test.mjs`, inkl. handgebauter `Registry.issue()`-Freigabe).
  Zusätzlich fail-closed gegen Homoglyphen: nach Mark-Entfernung/NFKC wird
  jede nicht-ASCII Actor-ID abgelehnt (z. B. kyrillisches о U+043E in
  `m\u043Edel:gpt`, griechisches δ U+03B4 / ο U+03BF) — sonst kollabierte
  das gesperrte Wort im alnum-Kollaps zu einem harmlosen Fragment
  (Feedback-Befund, jetzt Regressionstests). `consume()` verbraucht auch
  den Aktions-Digest einmalig, sodass eine zweite Freigabe für dieselbe
  Aktion mit frischem Replay-Key kein zweites Token münzt.
  Nonces sind innerhalb einer Registry einmalig (CP7).
- Timeline/Pause/Freigabe behaupten nur implementierte Wirkungen:
  `tests/pan694/timeline.test.mjs` — Projektion ohne Effekte/Authority,
  Scrubbing ohne Zustandsänderung, fremder Principal, alte Epoche,
  Lücke, manipulierte Payload, falscher Event-Key, manipulierter oder
  fehlender Kopf-Anker abgewiesen.
- Angebotsdurchstich trennt Liveausführung, historischen Reader und
  einmalige Zustimmung: Reader ist rein (kein DB-/Provider-Zugriff) und
  braucht den `stream().head`-Anker, Freigabe ist einmalig, Mutation
  nur über den token-erzwungenen Gated-Provider. Der Reader ist in
  `tests/pan694/journal-integration.test.mjs` gegen das echte
  `createNativeUiContextJournalV1` (`node:sqlite`, HMAC) gefahren:
  `accepted`/`record` erzeugen die Ereignisse, `journal.stream()` liefert
  Ereignisse + Anker, `projectTimeline`/`timelineAt` prüfen sie; eine
  Byte-Manipulation ohne Neu-Signatur wird bereits in `stream()` abgelehnt.
  Der ungesteuerte `localOfferProvider` wird im Produkt nur über den
  PAN442-`guardedProvider` (DemoMutationGate + Workbench-Entscheidung)
  erreicht — der PAN694-Gated-Provider ist der zusätzliche
  Einmal-Token-Pfad, kein Ersatz für diese Gates.
- Negativ: keine Fachmutation aus Darstellung/Replay oder Modelltext
  (Modell-/Browserprofil-/Owner-Identitäten sind keine Freigeber);
  keine Pause versandter Operationen (keine Pause-API in diesem Teil —
  Pause bleibt PAN548 `pause`/`resume`); keine Mehrfachwirkung bei
  Retry (Verbrauch vor Dispatch, Replay-Key-Einmaligkeit, einmalige
  Token-Einlösung).

## Offene / externe Grenzen (nicht behauptet)

- Keine Browser-UI für Timeline/Freigabe in diesem Teil; kein
  Produktions-, Multi-Host- oder allgemeiner Grant-Claim; keine
  Freigabe aus UI-Kontext. `pan550:test` (Browserpfad) wurde nicht
  geändert und hier nicht als Beleg verwendet. Der Reader verifiziert die
  HMAC-Signaturen weiterhin nicht selbst — die erfolgt im Journal.
- #703 (scopegebundene, widerrufbare Regel) existiert in diesem HEAD
  nicht; auf anderen lokalen Branches liegen Kandidaten vor — Merge und
  Abnahme liegen beim Controller, nicht hier. Diese Lieferung ersetzt
  keine Regel und konvertiert keine Einmalfreigabe in eine Regel.

## Testbefehle

    npm run build          # einmalig in frischem Klon: journal-integration
                          # importiert dist/packages/contracts/src/canonical-json.js
                          # (dist/ ist gitignored); ohne Build schlägt genau dieser
                          # Test mit fehlender Datei fehl, die übrigen laufen.
    npm run pan694:test
    # = node --test tests/pan694/timeline.test.mjs tests/pan694/once-approval.test.mjs tests/pan694/journal-integration.test.mjs tests/pan694/product-path.test.mjs
    npm run pan442:test   # Regression: owned operation seam unchanged
