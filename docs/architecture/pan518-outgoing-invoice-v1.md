# PAN518 (P04) — Ausgangsrechnung / Gutschrift (lokaler, synthetischer Umfang)

Status: lokal implementiert und getestet. Kein Versand,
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

## XRechnung 3.0 – lokale Ausführung

Für einen neuen synthetischen Handelsbestand ist KoSIT die Vorgabe. Alte
Testbestände mit explizitem synthetischem Bundle bleiben getrennt. Das
Kommando verweigert diese Bestände. Keine Migration bereits erstellter Belege.

Voraussetzungen: Node gemäß Projekt, Abhängigkeiten installiert, TypeScript
gebaut, Linux x64, `/usr/bin/unzip` und `/usr/bin/python3`. `PAN518_KOSIT_HOME`
bezeichnet ein vertrauenswürdiges lokales Werkzeugverzeichnis. Darin:

- `bundle.zip`: KoSIT XRechnung 3.0.2 vom 31.08.2026
  (SHA-256 `5f5426741a03e0b9abc7de83acd97309c09498241d132fc035f9c830be7203de`).
  Genutzt werden die separat geprüften Originalbytes des Standalone-Validators
  1.6.3 und der zugehörigen Konfiguration, nicht ein vorliegendes PASS.
- `runtime/usr/lib/jvm/java-21-openjdk-amd64`: funktionsfähige Ubuntu
  OpenJDK-Installation 21.0.13+2 mit Konfiguration. Der Code prüft die
  SHA-256-Werte von Java-Launcher, VM und Modulen. Andere Builds werden abgewiesen.

`ROOT` bezeichnet den bereits eingerichteten lokalen COMMON-TRADE-01-Bestand
mit bestätigtem Versand SH-01. `ARCHIV` ist ein eigenes beschreibbares
Verzeichnis. Die Initialisierung erfolgt einmal. Beispiel im Projektverzeichnis:

```sh
beleg=src/pan518/outgoing-invoice.mjs
node "$beleg" init "$ROOT"
node "$beleg" invoice "$ROOT" SH-01 8 2026-07-01
node "$beleg" credit "$ROOT" RE-2026-0001 1 2026-07-05 Testkorrektur
node "$beleg" list "$ROOT"
# KEY = businessKey des gewünschten Belegs aus der Ausgabe
node "$beleg" archive "$ROOT" "$KEY" "$ARCHIV"
```

KoSIT prüft die erzeugten Originalbytes vor dem Speichern. Der Bericht muss
zum SHA-256 und zum Invoice- oder CreditNote-Szenario passen. Ohne Annahme
kein neuer Beleg. Prüfstatus `VALIDATED_KOSIT` und Archivstatus sind getrennt.
UBL 381 enthält positive Beträge; intern bleibt die Gutschrift negativ.
Testadressen, Zahlungsart und Steuerdaten gelten nur für das synthetische
Beispiel. Der Versandzeitpunkt ist kein nachgewiesenes Lieferdatum.

## Archiv (AC4)

- `archivePan518Original` schreibt das validierte Original einmalig unter
  seinem SHA-256 und liest es vor der Bestätigung aus der Datei zurück.
  Ein vom Aufrufer gelieferter Lese-Callback ist für KoSIT-Belege gesperrt.
  Altbestände erlauben keine neuen Rechnungen oder Gutschriften.

## Tests

- `TMPDIR="$(mktemp -d)" npm run pan518:test`
  (10 Tests: AC1–AC4, Negativfälle fehlende Leistungsbasis,
  Überfakturierung, doppelte Gutschrift, externe XML-Ressourcen
  (schemaLocation/noNamespaceSchemaLocation, import/include, xml:base,
  Stylesheet-/XInclude-/protokollrelative/`ftp:`/`file:`-href),
  Archiv-Acknowledgement ohne abrufbaren Originalbeleg, re-digested
  Fälschungen mit falschem Steuersatz / Stückpreis / Ein-Cent-Drift,
  re-digested Bundle-Fälschungen mit fremdem Validator/Runtime-Pin.)
- Regression: `TMPDIR="$(mktemp -d)" node --test tests/pan517/*.test.mjs` (17 Tests).

Mit gesetztem `PAN518_KOSIT_HOME` führt die Testsuite zusätzlich die echte
Validierung für beide Belegarten und den lokalen Archiv-Rücklesetest aus.
Ohne diese Variable sind nur die synthetischen Regressionstests aktiv.
Ein externes Archiv und produktive Steuerkonfiguration sind nicht angebunden.
