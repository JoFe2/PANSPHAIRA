PAN620 - Creative-Session-Adapter v1 (Issue #620, CS-SESSION)

Status: lokaler Adapter, nicht gemountet, kein Release, Issue nicht geschlossen.

Was gebaut wurde
- src/pan620/creative-session-adapter-v1.mjs: schmaler Adapter auf dem
  bestehenden Protected-Session-Owner (src/pan527/origin-session-adapter.mjs,
  isProtectedSessionAdapterV1). Kein neuer Session-Store, keine neue Engine,
  keine Aenderung an #548/#546 oder am bestehenden Textpfad.
- tests/pan620/creative-session-adapter-v1.test.mjs: 7 Tests mit echten
  Protected-Sessions (echte Cookies + CSRF, synthetische Subjects).

Verhalten
- Jeder Befehl (auch read) wird serverseitig an Session (aus dem Cookie abgeleitet),
  Tenant/Instance/Generation, Branch, Dokument, Writer-Epoche, Revision und
  Context-Epoche gebunden; Lebenszyklus (ACTIVE/CLOSED/REVOKED) und Ablauf
  werden geprueft, bevor Cache oder Dokument erreicht werden. Die Writer-Epoche
  wird fuer jeden Befehl gegen die aktuelle Dokument-Epoche geprueft; ein
  gefenceter alter Writer ist auch fuer read gesperrt, selbst mit aktueller
  Epoche. Erfolgreiche Reads aktualisieren das gespeicherte contextEpoch-Snapshot.
  cacheStats verlangt eine aktive, gebundene Creative-Session, nicht nur Auth.
  Cache-Zugriffe sind nur nach bestandener Bindung moeglich (Cache-Statistik als Beleg).
- Mutation nur ueber authorizeMutation (Reviewer + CSRF + Origin). Readonly
  (reader), abgelaufene und terminale Sessions mutieren nicht.
- Takeover nur mit aktueller authorizeMutation und der aktuellen
  Writer-Epoche; danach wird die Writer-Epoche hochgezogen und der alte
  Writer an der Adaptergrenze mit CS_WRITER_EPOCH_FENCED gefenced.
  Widerruf (revokeSession) ebenfalls nur ueber authorizeMutation.
- Gepinnte Operationen: Factory pan620.creative-document/v1, read/update,
  geschlossene Argumente, Text 1..4096 Zeichen, Revision/Epoche nur
  sichere Integer. Unbekannte Operation/Factory/Version, BigInt, Infinity,
  zusaetzliche Keys und leere/zu lange Texte werden ohne Aenderung abgelehnt.
- createDocument/openSession/execute/closeSession/revokeSession/cacheStats.

Grenzen (offen, nicht vorgetaeuscht)
- Kein HTTP-Routen-Mount im pan527-Ingress: der Adapter ist eine
  Code-Owner-Grenze wie andere Owner-Module, noch kein Browser-Endpunkt.
  Mounting braucht eine eigene, gegen den finalen Ingress gepruefte Aenderung.
- Creative-Session- und Dokumentzustand sind owner-in-memory; die
  Protected-Sessions selbst sind persistent. Kein Cross-Process-Readback
  des Adapters behauptet.
- #619 ist nicht vorhanden; wiederverwendet wurden die Session-/Task-
  Vertragsformen aus #527/#548. Keine Freigabe, kein Push, kein Release.

Tests
- node --test tests/pan620/creative-session-adapter-v1.test.mjs  (7/7 gruen)
- Regression: node --test tests/pan548/registration.test.mjs
  tests/pan548/context-contract.test.mjs (21/21 gruen; gesamt 28/28)
- Korrektur zum Review: read mit writerEpoch != Dokument-Epoche und gefenceter
  alter Writer (auch mit aktueller Epoche) werden vor Cachezugriff mit
  CS_WRITER_EPOCH_FENCED abgelehnt; cacheStats ohne aktive Creative-Session
  wird abgelehnt. Der AC04-Read nach Takeover uebergibt jetzt die aktuelle
  Epoche 2 statt der alten Standard-Epoche 1.
- tests/pan548/native-context.test.mjs scheitert in dieser Sandbox bereits
  in der TLS-Fixture-Erzeugung (openssl execFileSync, tests/pan527/helpers.mjs)
  vor jedem Adapter-Code; keine geaenderte Datei ist beteiligt.
