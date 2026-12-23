# PAN590 / DUI-12 — Read-only-Preview, persönliche Digestaktivierung, LKG-Rollback

Owner: `src/pan590/widget-activation.mjs`. Tests: `tests/pan590/widget-activation.test.mjs`
(`npm run pan590:test`). Nur synthetische Daten, kein Netzwerk, kein Browser, kein Push/Release.

## Vertrag

- Geprüfte Artefakte sind deklarative Daten (`checked-artifact/v1`: Titel, bis 20 Zeilen,
  Build-/Kompatibilitäts-ID, Health-Marker). Verbotene Felder (Skripte, Handler, URLs, Cookies,
  Tokens, Secrets) werden verworfen. Der Digest wird vom Owner aus kanonischem JSON berechnet;
  Caller-Digests und kopierte Handles sind keine Autorität (WeakMap-Handles).
- `createPreview` bindet das exakte Artefakt an eine eigene Preview-Origin
  (`https://preview-<previewHex>.pansphaira.invalid/` — eindeutiger Host pro Preview,
  damit `new URL(origin).origin` je Instanz verschieden ist), Frame-, Port- und Nonce-Instanz sowie
  Principal (userId+tenantId). `deliverMessage` akzeptiert nur exakte Origin/Frame/Port/Nonce
  und unterliegt demselben THROW/HANG-Health-Gate wie `renderPreview`.
  und nur `DATA` über einmalig verwendbare Ports; zurück kommt nur eine eingefrorene,
  minimierte Momentaufnahme (Titel+Zeilen) — keine Cookies, Storage oder Egress.
  `renderPreview` ist ein reiner, HTML-escapender Renderer; es wird kein Artifact-Code
  und kein Host-JS ausgeführt.
- `activate` verlangt exakte persönliche Bestätigung (`ACTIVATE_PERSONAL_WIDGET`),
  Preview-Digest, tatsächlich gerenderten Digest und `expectedActiveRevision` (CAS).
  Erfolg schreibt revision+1, setzt das vorherige aktive Digest als LKG und markiert
  `scope: PERSONAL`, `sharedPublicationProduced: false` (kein Shared-Publisher, kein #593).
  Re-Aktivierung des bereits aktiven Digests wird mit `DUI12_ALREADY_ACTIVE` abgelehnt
  und erzeugt kein Selbst-LKG; Rollback lehnt `lkgDigest === activeDigest` ab.
- `readback` liest den Dateispeicher unabhängig neu; `confirmRendered` rendert nach
  Reload aus dem gespeicherten Artefakt neu und vergleicht den Digest.
- `rollback` ist CAS-gebunden, nur zum qualifizierten, kompatiblen LKG, bestätigt
  ausdrücklich und setzt `businessEffectsUndone: false`. Revocation, Throw- und
  Hang-Marker sowie abgelaufene Previews verändern das aktive Digest/LKG nicht;
  `repairArea` bleibt unabhängig vom Widget-Rendering verfügbar (Reparatur/Logout).

## Grenzen

- #589 (gebautes Artefakt) und #591 (Build-Admission) sind nur Teilverträge: dieses
  Modul prüft die Deklarativität, baut aber nichts. Echte Browser-/Screenshot-Nachweise,
  CI/Merge/Release und Issue-Schließung sind externe Pflichten und werden nicht behauptet.
- Persistenz ist ein lokaler, atomar umbenannter JSON-Store für synthetische Daten —
  kein produktiver Store, keine fremden Daten.
