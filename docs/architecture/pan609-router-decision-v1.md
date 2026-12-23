# PAN #609 — Optionaler Decision-Provider über bestehende Brokerzulassung

Status: lokaler, default-off Adapter. Kein Release, keine Issue-Schließung,
keine echte Provider-Aktivierung, keine QUALIFY-Freigabe eines realen
Profils. Die Positive Probe in den Tests ist ein gedeckelter synthetischer
lokaler Provider-Callback; sie beweist Transport-, Mapping- und
Antwortbindung, nicht Modell- oder Effektakzeptanz.

## Was gebaut wurde

`src/pan609/decision-transport.mjs` — separater, versionierter
Decisiontransport neben den generativen #565/#575-Protokollen:

- `pansphaira.router-decision/request/v1` / `.../response/v1` /
  `.../profile/v1` / `.../qualification/v1` / `.../consent/v1`.
  Die Entscheidung wird **nicht** über `optionalFields` versteckt; der
  Broker-`optionalFields`-Wert des Zulassungs-Requests ist explizit `{}`.
- Zulassung über die **bestehende** Broker-Policy-Guard
  `guardModelRequestV1` (Route/Tenant/Zweck/Budget). Secret-Custody,
  Egress-Pinning und persistentes Kosten-Ledger bleiben bei #565/#529;
  dieses Modul öffnet keine Sockets, liest keine Credentials, versucht
  keinen Retry und hat keinen Fallback-Provider.
- Consent wird **zweimal** zweckgebunden geprüft: vor dem Sampling und
  unmittelbar vor dem externen Dispatch (optionaler `recheckConsent`).
  Herkunft ist nur die Fixture-Owner-Bindung (`fixtureOwnerId` +
  `dataDigest`); ein Caller-Label `SYNTHETIC` wird nie als Beweis gelesen.
  Fehlender/widerrufener/falscher Consent ⇒ null Provideraufrufe.
  Retention ist exakt an die Transport-Erwartung gebunden (Config
  `retention`, Default `retention:session-only`) — eine nur
  formatgültige andere Retention (z. B. `permanent`) wird abgelehnt;
  `purposes` muss exakt `[purpose:router-decision]` sein, Zusatz-Zwecke
  (z. B. Training) sind kein `includes`-Erfolg.
- Mapper konsumiert ownergebundene Audience-Bytes (nur Digest geht weiter),
  per-Kandidat Constraint-Bytes (`constraintDigest`), `candidateSetId`
  und Inputbudget. Oversize wird vor Dispatch abgelehnt.
- Profilidentität ist exakt gepinnt: Provider, Modell, Gewichts-,
  Runtime-, Parser- und Adapter-Digests plus `calibrationRef`.
  Floating-Aliase (`latest`, `float`, …) sind nicht qualifizierbar — auch
  als nackter Alias ohne Trennzeichen (`model:latest`, `model:main`) und
  als Präfix-/Token-Variante (`latest2`, `auto1`, `stable2`, `mainline`,
  `foo-latest`, `foo-latest2`): jedes Trennzeichen-Token, das mit einem
  Floating-Wort beginnt, sperrt das Profil; Versionsnamen ohne solches
  Token bleiben qualifizierbar. Die exakte Profilform (Schlüsselmenge,
  ID-/Hex-Formate, Protokoll-Allowlist, `calibrationRef`-Format,
  Floating-Prüfung) wird an **jedem** Einstiegspunkt wieder erzwungen —
  `qualifyDecisionProfileV1`, `createDecisionTransportV1` und
  `validateDecisionResponseV1` — nicht nur in
  `createDecisionProfileV1`: ein selbstgebautes Profil mit selbstberechnetem
  `profileDigest` (Digest allein beweist keine Form) wird abgelehnt.
  `qualifyDecisionProfileV1` bindet nur ein host-beobachtetes Probe-Ergebnis
  an genau diese Identitäts-Digest und übernimmt die `calibrationRef` des
  Profils in die Qualifikation (eine Caller-Behauptung kann sie nicht
  ersetzen); es erteilt keine Anbieter- oder Ausführungsfreigabe.
  Die Qualifikation wird bei jeder Verwendung neu geprüft — Konstruktion,
  Dispatch und Antwortvalidierung: exakte Form, `qualificationDigest` aus
  allen gebundenen Feldern neu berechnet, `identityDigest` == Profil-Digest
  und `expiresAtMs` noch gültig. Eine nachträgliche Mutation des
  übergebenen Objekts durch den Caller verlängert sie nicht (Snapshot bei
  Konstruktion); abgelaufen ⇒ `DECISION_QUALIFICATION_DENIED`, null
  Provideraufrufe.
- Untrusted-Antworten müssen Request/Kandidatenmenge/Epoch, exakte
  Qualifikationsidentität (inkl. `calibrationRef`) und genau eines von
  Probability/Confidence (jeweils 0–1). Das inaktive Feld muss strikt
  `null` sein — ein nicht-`null` Nicht-Number-Wert (String, Boolean, …)
  ist ein Formatverstoß und wird abgelehnt, nicht still auf `null`
  normalisiert. Hohe Confidence erzeugt
  keine Ausführung: jedes Readback hat `executionAuthorized:false` und
  `rulesAdmissionRequired:true` — RULES-Admission bleibt maßgeblich.
- Begrenzte FIFO-Queue (max. 16), Deadline, max. 1 Call pro Request,
  Candidate-/Token-/Cost-Budgets über den Broker-Guard. 422/429/Timeout/
  UNKNOWN werden ohne Schleife und ohne stillen Cloud-Fallback zurückgegeben;
  späte Antworten sind wirkungslos; Einzel-Cancel entfernt nur das eigene
  Queue-Eintrag.
- Default `OFF` (auch wenn `mode` — und für OFF auch `qualification` —
  weggelassen wird; unbekannte Config-Schlüssel bleiben verboten);
  `SHADOW` liefert Entscheidungen ohne Ausführungsrecht;
  `ACTIVE` erfordert eine gültige, nicht abgelaufene Qualifikation mit
  passender `calibrationRef`.

## Nicht in diesem Inkrement

- Keine Anbindung an einen realen #565-Transport (Secret/Egress/Ledger),
  kein echtes QUALIFY, keine UI, keine #607/#608-Integration.
- Keine Änderung an `verification/verification-dag-v2.json`, `SHA256SUMS`
  oder `pretest` — die Registrierung des Moduls in der Verifikations-DAG
  bleibt ein separater Controller-Schritt; ein falscher DAG-Eintrag wäre
  schlimmer als keiner.
- Keine externen Pflichten behauptet: realer lokaler/externer Provider,
  Budget- und Retention-Freigabe, RULES-Admission und Release bleiben offen.

## Testbefehl

    node --test tests/pan609/decision-transport.test.mjs
    npm run pan609:test

Beide laufen lokal, ohne Netzwerk, nur mit synthetischen Fixtures.
