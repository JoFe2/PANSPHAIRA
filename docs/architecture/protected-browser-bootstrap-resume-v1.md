# Protected browser first possession and resume — original ONB-01 / #562

A1-AC01 through A1-AC05: one existing Linux x86_64 Node24.14.1/npm11.16.0 selfhost process exposes the existing527 TLS/session ingress,541 shell,550 administration and563 persisted configuration. It asks no agent, model, credential or business parameters in the terminal. Existing526 runtime identity remains a binding shape, NOT a Docker image observation, portable-runtime READY or a new execution grant. Browser requests, native process, backend effect and persisted target are qualified separately.

SOURCE_EVIDENCE_ONLY: source must be built with the locked dependencies/compiler. This is not a built runnable/offline asset claim. NOT_DELIVERED until exact original review/CI/merge/release/anonymous practical readback and closure. No new identity provider, credential/key store, global controller, arbitrary plugin/endpoint or provider.

## Qualified owner-local entry

Use the same repository installer/operator ownership and an existing validated portable-runtime identity metadata file. Its instance/tenant/source commit/tree, Linux x86_64 and observed Node version must match the actual source/process. TLS key/certificate and identity metadata are existing owner-private 0600 files inside 0700 real owner directories; no symlinks. Choose only an explicitly permitted HTTPS origin. The actual optional527 server remains 127.0.0.1-only; explicit hosted/reverse-proxy origin identity is checked, not wildcarded. No production/account/source rights are inferred.

Build with Node24.14.1/npm11.16.0: npm ci --ignore-scripts --no-audit --no-fund; npm run build; node scripts/build-pan541-browser.mjs. Keep compiler flags, CSP and131072 per-asset maximum unchanged.

Run the small owner process: `node scripts/bootstrap-browser-first-owner-v1.mjs --opt-in-existing-owner --root <owned0700-instance-root> --origin <explicit-https-origin> --identity-file <existing-private-runtime-identity-json> --tls-key <existing-private-tls-key> --tls-cert <existing-private-certificate>`.

stdout emits only a browserAddress, actual supported runtime observation and state. It never emits a raw possession/session/CSRF proof. A private owner launcher may supply `--proof-fd <already-open-owner-FIFO-or-socket-fd>=3..999`, or the actual Node parent IPC channel; regular files/stdout/stderr are rejected proof channels. No new persistent credential file is created. The parent receives one PRIVATE_OWNER_GRANT only over that private channel. Explicit private ISSUE_FIRST/ISSUE_RESUME operations are code-owner-only, not HTTP routes. A restart does not silently grant/reconnect: --resume-grant is an explicit operator request for a separate short-lived same-owner resume grant. Session/firstclaim proof TTL technical bounds may be reduced, never above native60000ms proof or1800000ms session.

The existing operator issueOwnerSession fallback remains available and permanently initializes the same authenticated envelope. Legacy actual authenticated logout migrates that initialized marker before removing the final session. Actual persisted existing setup progress also blocks fresh first possession. Logout, expiry pruning and restart cannot reopen first-user-wins. No browser role/subject field exists.

## Demorechnung im zweiten Browserprofil (#605, Quellcheckout)

Standardmäßig ist keine Rechnungsquelle angeschlossen. Weder eine vorhandene
Datenbank noch eine Bestandsfreigabe berechtigt zum Rechnungsabruf. Nur der
Betreiber einer lokalen `SAFE_GUIDED`-Demoinstanz mit `demo.status.read` kann
vor dem Start die vorhandene **synthetische**, bestätigte PAN516-Quelle unter
`pan472-owned-v1` im privaten Instanzverzeichnis zum Lesen zuordnen.

Für eine **neue, leere Testinstanz** kann der Betreiber die Beispieldaten mit
den vorhandenen Befehlen erzeugen. `ROOT` ist der absolute 0700-Instanzpfad.
Nicht für fremde, bereits befüllte oder produktive Bestände ausführen:

```sh
node scripts/run-pan515-trade-state.mjs prepare --root "$ROOT/pan472-owned-v1" --owner LOCAL_SYNTHETIC_OWNER --case COMMON-TRADE-01 &&
node scripts/run-pan521-connected-trade.mjs run-local --root "$ROOT/pan472-owned-v1" --attempt attempt-display --as-of 2026-07-31T23:59:59Z --through FULL_NATIVE
```

Für die ausgewählte Demoquelle den Bindungswert im gebauten Checkout lesen
(`TENANT` ist der Mandant der Laufzeitidentität):

```sh
node --input-type=module -e 'import {createNativeErvReadAdapterV1,ks321SyntheticBinding} from "./src/pan541/native-erv-read-adapter.mjs"; console.log(ks321SyntheticBinding(createNativeErvReadAdapterV1({tenantId:process.argv[1],root:process.argv[2]})))' "$TENANT" "$ROOT/pan472-owned-v1"
```

Nur nach ausdrücklicher Zuordnung die eigene reguläre Datei
`workspace-erv-owner-v1.json` (0600, keine Verknüpfungen) im Instanzverzeichnis
anlegen. Mandant, Instanz und numerische Generation exakt aus der Laufzeitidentität
übernehmen, `bindingDigest` mit dem ermittelten Wert belegen. Beispielstruktur:

```json
{"schemaVersion":"pansphaira.workspace-erv/local-synthetic-read/v1","tenantId":"<tenantId>","instanceId":"<instanceId>","generation":1,"subjectId":"owner:local-demo","bindingDigest":"<64 lowercase hex characters>"}
```

1. Wie oben starten. Über den einmaligen Besitznachweis anmelden und **Fortsetzen** öffnen. Im zweiten Browserprofil die Arbeitsplatz-Adresse aufrufen und mit eigenem Wiederanmeldenachweis anmelden. Beide Sitzungen gehören zum selben lokalen Demo-Owner (`reviewer`). Keine Cookies übertragen.
2. **Eingangsrechnungsprüfung — nur lesen** → **Aktuellen ERV-Vorgang wählen** → **Kopplungscode für Dokument erzeugen**. Im zweiten Profil den Code eingeben, im ersten Empfänger und Referenz bestätigen. Die Kopplung allein zeigt noch keine Daten an.
3. Die begrenzte Präsentation freigeben und im zweiten Profil bestätigen. Sichtbar sind nur Rechnungs-ID, Revision, Währung, Betrag in kleinster Währungseinheit und Status in der eingeschränkten Präsentation. **Dokumentpräsentation widerrufen** leert sie und sperrt den bisherigen Anzeigezugriff; dies meldet das zweite Profil nicht ab.

Die optionale Quelle wird beim Start gebunden. Zum Trennen den Prozess beenden,
die Zuordnungsdatei entfernen und neu starten. Abweichende Zuordnungen verhindern
den Start. Keine Zahlung, Buchung, Modellinferenz oder Abnahme physischer Geräte.

## Lokaler synthetischer Angebotsentwurf (#704, nur Quellcheckout)

Nur für eine bestehende `SAFE_GUIDED`-Instanz des Tenants `panskys-zoo-demo` mit bereits gebundenem `demo.governed.effect`. Im **0700-Instanzroot** legt der Betreiber ausdrücklich `workspace-offer-owner-v1.json` als eigene reguläre **0600**-Datei an. Inhalt: `{"schemaVersion":"pansphaira.workspace-offer/local-synthetic-v1","tenantId":"panskys-zoo-demo","instanceId":"…","generation":1}`. `instanceId` und numerische `generation` exakt aus der vorhandenen Identität übernehmen; keine Identität oder Rechte für diesen Einstieg umschreiben. Ohne Datei kein Anschluss. Die Datei enthält weder Zugangsdaten noch die Zustimmung zum Speichern.

Für einen Quellenentzug kann derselbe Betreiber die geschützte Instanzdatei atomar durch eine gleich gebundene 0600-Datei mit `"revokedSourceRefs":["SYN-CATALOG-01/v1#SYN-CLIP"]` ersetzen (alternativ die konkrete Anfragezeile). Das Feld kann nur die beiden bestehenden synthetischen Fundstellen verweigern, keine Quelle oder Berechtigung hinzufügen. Ein vorbereiteter Vorschlag mit einer entzogenen Quelle darf nicht gespeichert werden.

Quellcheckout wie oben bauen und denselben Ownerprozess mit der bestehenden privaten Nachweisausgabe starten. Besitznachweis im Browser einlösen → **Fortsetzen** → **Administration — geschützt** → **Lokalen Angebotsentwurf prüfen**. Artikel, Menge, Preis und beide Quellstände prüfen. Nur bei Zustimmung die sichtbare Einzelfreigabe ankreuzen und **Genau diese Entwurfsposition speichern** wählen. Nach Reload **Gespeicherte Entwurfsposition lesen**. Ziel ist eine einzige lokale synthetische Position unter `existing-product/local-offer/pan453-owned-v2`, kein ERP-Auftrag. Dieser Anschluss gibt den Order-Pfad nicht frei. Kein erneutes Speichern bei unklarer Antwort.

Vor der Entscheidung lässt sich der vorbereitete Vorschlag mit **Vor dem Speichern pausieren** anhalten. Erst nach bestätigter Pause zeigt **Aufgezeichnete Vorschlagsquellen lesen** die im gespeicherten Vorschlag gebundenen Fundstellen und Digests. Das ist der historische Vorschlag, kein neuer Abruf eines Originaldokuments. **Zum aktuellen Vorschlag** liest denselben Vorschlag erneut; das ist weder Resume noch Zustimmung. Nach **Neue Aktionen ausdrücklich fortsetzen** die aktuelle Position erneut prüfen und ausdrücklich freigeben. Ein veralteter Speicherversuch aus einem anderen Tab darf nicht schreiben.

Das separat gebaute öffentliche Manifestpaket enthält den Standard-Gate, aber weder diesen Bootstrap noch den optionalen Angebotsadapter. Es ist kein Installationsweg für den Angebotsentwurf.

## Zweites Browserprofil: eigene Anmeldung (#605)

Im Abschnitt **Browserprofile beidseitig koppeln** die **Arbeitsplatz-Adresse für ein separat angemeldetes Profil** kopieren und im anderen Profil öffnen. Die Adresse enthält weder Code noch Sitzungsdaten. Ein gewöhnlicher Klick öffnet nur einen Tab im aktuellen Profil. Im bisher unangemeldeten zweiten Profil führt die Adresse zum geschützten Einstieg: Den separaten, privat vom bestehenden Owner ausgegebenen Wiederanmeldenachweis verwenden. Beide Sitzungen gehören demselben Owner, sind aber unabhängig; Abmelden des zweiten Profils beendet die erste Sitzung nicht. Weder Anmeldung noch manuelle Fensterplatzierung geben ein Dokument frei.

Der öffentliche PAN515-Befehl `prepare` mit `COMMON-TRADE-01` und die PAN516-Operationen `native init` / `native apply` können in einem ausdrücklich lokalen synthetischen Store die Bestellbasis, Bestätigung und Wareneingänge für eine native Rechnungsreferenz liefern. PAN541 kann diese lesen. Das ist **kein** Browsergrant: Sein Reader übernimmt `tenantId` und `root` vom Code-Owner. Erst PAN542 prüft die persistierte Store-/Sitzungsbindung und die Fachrolle anhand der authentisierten Subject-ID. Seine einmalige Initialisierung registriert feste synthetische Rollen; sie authentisiert niemanden. Es fehlt eine öffentliche Betreiberoperation, die die bereits berechtigte Fachidentität am regulären Besitz-/Wiederanmeldeweg authentisiert und ihren konkret gebundenen Store nur lesend einhängt. Ein Root-Pfad, eine auswählbare Rolle oder ein umbenanntes `owner:local-demo` wäre dafür kein Nachweis. Ohne diesen Anschluss sind Codeangebot, beidseitige Kopplung, Feldanzeige und deren Widerruf an diesem Einstieg offen.

## Modellfreier Anzeigeauftrag im regulären Arbeitsplatz

**Rechnung im zweiten Fenster anzeigen:** Mit der oben beschriebenen, ausdrücklich gebundenen synthetischen Rechnung **Fortsetzen** und **Eingangsrechnungsprüfung — nur lesen** öffnen. Unter **Verbundene Browserflächen** die zweite Browserfläche im selben Profil öffnen. Im ersten Fenster **Flächen und Quellen aktualisieren** → **Aktuellen ERV-Vorgang wählen** → **Zielfläche** selbst wählen. Im Auftragsfeld `Zeige das ausgewählte Dokument rechts` eingeben und Enter drücken. „Rechts“ bezeichnet das gewählte Fenster, keine automatische Platzierung. Rechnungs-ID, Quellenrevision und Zielverbindung prüfen. Erst **Auf Zielfläche anzeigen** sendet. Nach Änderungen neu wählen und vorbereiten. Für die manuelle Anzeige das Feld leeren und die Quelle neu wählen. Das Wiederlesen funktioniert wie beim Monitor.

Nach Besitznachweis **Fortsetzen** wählen. Unter **Verbundene Browserflächen** die zweite Browserfläche öffnen und im ersten Fenster **Flächen und Quellen aktualisieren**. Zielfläche auswählen, `Einrichtungsstatus anzeigen` eingeben und **Monitorauftrag vorbereiten**. Der Vorschlag bindet die angezeigte Zielverbindung und die Quellenrevision. Lädt das Zielfenster vor der Bestätigung neu, wird nichts gesendet: den Monitorauftrag für die neue Verbindung erneut vorbereiten und separat bestätigen. Die Vorbereitung wählt nur die vorhandene Monitorreferenz; erst **Auf Zielfläche anzeigen** sendet den Auftrag. Der Zielbrowser liest und rendert den nativen Setupstand. Nach Reload **im ursprünglichen Tab** unter **Gesendeten Auftrag auswählen** eine der letzten acht Original-IDs wählen und mit **Ursprünglichen Befehl wiederlesen** den Taskstatus samt Task- und Quellenrevision beim Owner abfragen. Dabei wird kein Annahmeversuch wiederholt. `COMPLETED` wird nur zusammen mit dem passenden Renderbeleg angezeigt: Das gespeicherte Taskresultat muss mit dem Beleg übereinstimmen, einschließlich Objekt, Revision, Ergebnisdigest und Zielverbindung. Bei Widerspruch bleibt der Status unbestätigt. Ohne passenden Tabmarker oder native Bestätigung ist kein Erfolg nachgewiesen.

**Rechnungskarte im ersten Fenster verkleinern:** **Arbeitsfläche anpassen** öffnen. Unter **Schnellauftrag — modellfrei** bei **Native Karte für Auftrag** `invoice-value` wählen, `Mach die Karte kleiner` eingeben und **Finalen Auftrag prüfen**. Unter **Arbeitsfläche anpassen** steht die Vorschau. Sie ändert noch kein Profil. **Vorschau lokal verwerfen** bricht ab. Die Karte nutzt nur Betrag, Währung und Fachstatus der bereits lesbaren Rechnung; Dokumentaufträge sind in diesem Feld gesperrt.

**Optional beide Wirkungen lokal prüfen:** Vor dem Speichern **Main-Vertragssnapshot fixieren** → **Fixierte Requestbytes lokal prüfen** → **Resultat unabhängig prüfen**. CONTEXT prüft die Belege für Anzeige und Vorschau ohne Wiederholung, Modelllauf oder externen Versand. Die direkte PAN597-Anzeige hat keinen übergeordneten Invocation-Auftrag mit Sitzungs- und Tabbindung. Sie ist daher kein RULES-Paar.

**Speichern und rückgängig machen:** Vorher/Nachher vergleichen und **Genau diese persönliche View bestätigen und speichern**. Nach dem separaten nativen Wiederlesen kann man mit **Neu lesen — Entwurf behalten** nochmals prüfen. **Letzten gespeicherten Viewstand zurückholen** zeigt erst eine Vorschau; dieselbe Bestätigung speichert die Rücknahme als neue Profilrevision.

Ohne explizite Bindung bleibt der ERV-Reader beim kalten Start unkonfiguriert (HTTP 503). Keine Buchung oder Zahlung, kein PAN548-Viewagent. `owner:local-demo` hat keine PAN542-Fachrolle; die Sessionrolle `reviewer` ersetzt sie nicht. Die getrennte Rechnungssicht `pansphaira.workspace-data-catalog/invoice-v1` enthält weder Human-Status noch Bestellreferenzen und dient nicht als Ausweichpfad bei verweigertem Human-Zugriff.

## Browser path and state

Open the emitted `/t/<bound-tenant>/bootstrap` address. Enter the short-lived once-only owner-delivered proof in the masked field, not the URL. No localStorage/sessionStorage, Referrer, logs or public read carries it. Same-origin POST, closed versioned schema, instance/identity binding, current server-owned subject, single authenticated-envelope atomic initialization+session and existing writer lock are mandatory. Cookie is Secure/HttpOnly/SameSite=Strict. Concurrent processes admit exactly one first owner. No public grant issuer, query proof, arbitrary redirect, caller role or foreign instance is accepted.

After current session is independently read, choose existing hash routes: Einrichten and Demo → /workspace/administration; Fortsetzen → /workspace/configuration. Administration shows existing real before/after and requires its own separate synthetic confirmation. A configuration draft grants no activation/model access. Cold bootstrap has no invoice source; existing reader owner returns explicit ERV_NATIVE_SOURCE_NOT_CONFIGURED rather than fictional business results. Existing setup/configuration do not require invoices.

Close browser; persist confirmed draft; restart same private root; explicit separate resume grant; log in and freshly read the same native draft revision. Initial initialized marker never resets. Expired proof/session, unavailable service and actual lost native200 response show denial/UNKNOWN/recovery rather than success. No blind firstclaim/effect retry. Read status explicitly; if the actual cookie was lost, request a new owner-bound resume proof rather than another first possession. Unknown response keeps original effects/state.

## Original proof mapping and bounded visuals

A1-AC01 actual fresh supported Node bootstrap process/observed readiness address, no agent/business terminal input; operator fallback retained.
A1-AC02 private brand, bounded instance proof, atomic existing session envelope,4 genuinely simultaneous independent native processes,1winner; replay/foreigninstance/schema/origin/tamper/busy negatives; proof not URL/log/browser persistence.
A1-AC03 actual certificate-validating browser login, native same-origin/CSRF denials, fixed namespace303 sessionexpiry redirect; origin/host/TLS/header boundary unchanged.
A1-AC04 actual existing native administration demo selection/confirmed setup7, persisted readback, no duplicate after actual logout/restart; initialized legacy cannot reclaim.
A1-AC05 real browser save563 draft, reload, browserclose, native restart, explicit resume and independent target revision; actual expiry/unavailable and lostreply UNKNOWN/no retry.

Original Notebook reference anchors light header/sidebar/cards, spacing, readable neutral status hierarchy. The small prerequisite proof card deliberately omits fictional projects, assistant/model capabilities or an unnecessary global panel; after login the unchanged common shell owns the work. Whole Desktop/390px, CSS200, long German labels, keyboard/focus, denied/expired/unavailable/UNKNOWN snapshots and positive DOM/control bounds are source-bound and actually sighted before release. Vertical scrolling is normal; no crop/downscale substitutes for a readable viewport. Functional pass is not design approval; no optional full-portfolio/human study gate.

## Canonical test and privacy boundary

npm run pan562:test is the complete closed fixed entry; trusted Node/npm parent and owned TMPDIR/RUNNER_TEMP are required. Caller selection, Node test markers/startup injection and skip/shard arguments deny before build/test. Real Chromium/TLS/certutil is mandatory, no skip/fake API browser PASS. Existing original scanners/validators/fixture/1792 legacy runnable manifest remain unchanged. Additive exact input registration belongs to existing527/541 owners; no new pipeline.

No model, costs, audio, private external source, production credentials/business mutations, worker credentials as consent, KS writes/held-owner restart or wholeportfolio completion. Already delivered547/v4 and550/v5 are reused providers, not rebuilt/reclosed as new delivery. Remaining real565575548 route/cost/usage/capped-consent remains NOT_RUN, not a global hold.

### Optional local synthetic stock (PAN549, source evidence only)

The regular launcher takes no additional terminal or browser parameters. With no
`workspace-stock-owner-v1.json` in its existing owner-private instance root,
there is no analysis attachment, even if a database is present. To opt in for
one existing `COMMON-TRADE-01` source, the operator places a regular, single-link
0600 file in that 0700 root before starting (or restarting) the workspace:

```json
{"schemaVersion":"pansphaira.workspace-stock/local-common-trade-read/v1","tenantId":"<workspace tenant>","instanceId":"<workspace instance>","generation":1,"bindingDigest":"<64 lowercase hex characters>"}
```

Use the exact tenant, instance and numeric generation of the protected runtime
identity. The only possible source is the already provisioned owner-private
`pan472-owned-v1` directory immediately below the same instance root. Take the
binding digest from the intended native source: SHA-256 of the UTF-8 bytes of
the stored canonical `pan515_binding.binding` for row `id=1` in its `target.sqlite`
(no appended newline). Do not use the digest of the database file. The adapter
checks that binding against its native STOCK projection before attaching and
checks for binding drift on reads. A malformed, unsafe or mismatching manifest
fails startup before listen; it is not interpreted as an absent source. Remove
the manifest and restart to detach. Bootstrap never provisions or populates stock.

Sign in, enter the workspace, choose **Gebundene Bestandsanalyse — nur lesen**.
The existing view shows ARTICLE-A / WH-01 at its explicit historical cutoff
(2026-06-30T23:59:59+02:00), not necessarily the latest event. This grants no
writer, KS, usage-insights, or secondary-surface source attachment. Runtime
read authentication and native projection validation are unchanged.

### Optional public synthetic knowledge example (PAN547, read-only)

Before normal start, the instance owner may place a single-link regular file
`workspace-knowledge-owner-v1.json` (0600) directly in the owner-private instance
root (0700). Omit it for an empty knowledge view; remove it and restart to detach.
A previous edition, foreign identity, different selector or extra field fails
startup before the listener. There is no file-path, URL, grant or import option.

```json
{"schemaVersion":"pansphaira.workspace-knowledge/local-curated-read/v1","tenantId":"<exact tenant>","instanceId":"<exact instance>","generation":1,"editionId":"edition:margin-knowledge-2026-09-21","readScope":"knowledge:margin-worked-example"}
```

Match the exact runtime generation. Only `methods/margin-worked-example.md` from
the published knowledge-solution edition is exposed: a CC0 synthetic example
with `CURATED_READ`, not the complete library. The adapter checks both profile
and raw file digests. The original verified HMI generation is used for effect-free
preflight; its fixture entries are not returned as knowledge sources on this path.
Sign in, resume the workspace, open **Wissen und Capability — nur lesen**,
select the example, inspect source, edition and digest, then run the preflight.
`PROPOSED` means preparation only: no submission, publication, activation or rights.
