# PAN518 (P04) — Ausgangsrechnung / Gutschrift (lokaler, synthetischer Umfang)

Status: lokal implementiert und getestet. Keine Freigabe, kein Release,
keine Rechts-/XRechnung-Konformitätsaussage, keine produktive Buchung.

## Produktpfad

- `src/pan518/outgoing-invoice.mjs` — additive, immutable Tabellen
  `pan518_binding` / `pan518_documents` / `pan518_archive` im bestehenden
  PAN472-Ziel-SQLite (analog PAN519). Die Leistungsbasis ist ausschließlich
  die bestätigte PAN517-Auslieferung (`deliveryNotes` aus
  `readPan515TradeState`); ohne sie wird keine Rechnung erzeugt.
- Beträge: dezimale Minor Units (BigInt), `HALF_UP` auf dem Netto-Gesamtbetrag,
  Steuerkategorie aus dem gebundenen Steuerprofil. `verifyPan518Document`
  rechnet jeden Beleg unabhängig aus Menge × gepinntem Vertrags-Stückpreis
  (`sales_order.unit_net_minor`) und dem gepinnten Bundle-Steuersatz nach —
  nicht aus den Werten des Belegs selbst; `vatRateBps` und
  `line.unitNetMinor` eines Belegs werden gegen Bundle bzw. Vertrag erzwungen.
  Eine Ein-Cent-Abweichung, Währungsmischung oder falsche Steuerkonfiguration
  wird abgelehnt, auch wenn Beträge, XML und Digests selbstkonsistent
  neu berechnet wurden.
- Belegnummern sind sequenziell (`RE-<Jahr>-<0001>`), Teilrechnungen
  fakturieren nur den noch nicht fakturierten Rest einer Auslieferung;
  identische Wiederholung (gleicher Business-Key) wird als
  `RECONCILED_NO_DUPLICATE` zurückgegeben statt doppelt gebucht.
  Gutschriften sind negativ, tragen `correctionOf=[Rechnungsnummer,
  Positions-ID, Rechnungs-Digest]` und dürfen die Originalmenge nicht
  überschreiten.

## XRechnung-Bundle (AC3, offen extern)

- Das Bundle pinnt exakt `XRECHNUNG-3.0` sowie Validator-ID/Version/Digest
  (`PAN518_PINNED_VALIDATOR`) und Laufzeit-Digest
  (`PAN518_PINNED_RUNTIME_DIGEST`) — exakte Gleichheit, nicht nur
  Feldform und Selbstkonsistenz. Ein selbst-digested Bundle mit fremdem
  Validator (`attacker:fake`/`9.9.9`/fremder Digest) oder fremder Runtime
  wird mit `PAN518_VALIDATOR_PIN_MISMATCH_DENIED` bzw.
  `PAN518_RUNTIME_PIN_MISMATCH_DENIED` abgelehnt, auch in der
  Initialisierung. Steuerkonfiguration (mit eigenem Digest) und
  Bundle-Digest werden weiterhin neu berechnet; ein anderes Profil
  (z. B. 2.0) wird abgelehnt. Diese Pins sind lokale synthetische
  Test-Pins, keine offizielle XRechnung-Freigabe.
- Die aktuelle offizielle Freigabe konnte nicht gegen die
  Herausgeberquelle geprüft werden: Netzwerk ist in dieser Umgebung
  untersagt und kein XRechnung-Validator ist lokal installiert.
  `recordPan518ValidatorConfirmation` akzeptiert daher nur eine an das
  Bundle gebundene externe PASS-Bestätigung; sie wird jetzt in der
  immutable Tabelle `pan518_validator` (Lease + Transaktion, wie das
  Archiv) persistiert und über `readPan518Outgoing` mit
  `validatorStatus=VALIDATED_LOCAL_EVIDENCE` und
  `validatorConfirmations` zurückgelesen. Gleiche Wiederholung wird
  `RECONCILED_NO_DUPLICATE` zurückgegeben, eine abweichende zweite
  Bestätigung für denselben Beleg abgelehnt. Die Rückgabe behauptet
  `externalValidatorConfirmed:false` (nur `localEvidenceConfirmed:true`).
  Das ersetzt keine Validator-Ausführung und keine Freigabe.
- Das generierte UBL-XML trägt jetzt `AccountingSupplierParty` /
  `AccountingCustomerParty` (nur Identifikatoren aus dem gepinnten
  Common-Trade-Vertrag, keine erfundenen Namen/Adressen/Steuernummern),
  `TaxTotal`/`TaxSubtotal`, `PaymentMeans`, `Delivery` und für
  Gutschriften `CreditNoteLine`/`CreditedQuantity`. Die strukturelle
  Prüfung vergleicht bei vorhandener Dokumentvorlage zusätzlich die
  Beträge und den Steuersatz im XML mit den nachgerechneten Werten.
  Das ist eine strukturelle Vorprüfung, keine
  Konformitätsbescheinigung. Externe Ressourcenauflösung wird darüber
  hinaus abgelehnt: `schemaLocation` / `noNamespaceSchemaLocation`
  (Attribut oder Element, jedes Präfix), `import`/`include`-Elemente,
  `xml:base` und jedes `href`, das kein reiner Fragment-Bezug ist
  (inkl. Stylesheet-PIs, XInclude, protokollrelativen und `ftp:`/`file:`-
  URIs) — auch nach Neu-Digestung. `xmlns`-URIs sind bloße Bezeichner
  und bleiben erlaubt; ein Fragment-`href="#…"` wird nicht als extern
  gewertet.

## Archiv (AC4)

- Ein Archiv-Acknowledgement allein genügt nicht. `confirmPan518Archive`
  liest die Originalbytes über die übergebene `retrieve`-Funktion
  zurück und vergleicht sie mit Acknowledgement-Hash und
  Beleg-XML-Hash, bevor die Bestätigung persistiert wird.

## Tests

- `TMPDIR="$(mktemp -d)" npm run pan518:test`
  (9 Tests: AC1–AC4, Negativfälle fehlende Leistungsbasis,
  Überfakturierung, doppelte Gutschrift, externe XML-Ressourcen
  (schemaLocation/noNamespaceSchemaLocation, import/include, xml:base,
  Stylesheet-/XInclude-/protokollrelative/`ftp:`/`file:`-href),
  Archiv-Acknowledgement ohne abrufbaren Originalbeleg, re-digested
  Fälschungen mit falschem Steuersatz / Stückpreis / Ein-Cent-Drift,
  re-digested Bundle-Fälschungen mit fremdem Validator/Runtime-Pin.)
- Regression: `TMPDIR="$(mktemp -d)" node --test tests/pan517/*.test.mjs` (17 Tests).

## Offene externe Pflichten (separat, nicht vorgetäuscht)

1. Offizielle XRechnung-3.0-Freigabe gegen die Herausgeberquelle prüfen
   und einen realen, gepinnten Validator ausführen.
2. Echtes Archivziel und steuerliche Fallkonfiguration bestätigen.
3. Unabhängiger Review, CI, Merge, Release und anonymer Readback des
   exakten Commits — außerhalb dieser lokalen Arbeit.
