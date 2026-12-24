# REC-SIM M1 (#717) — lokaler Beleg

Umsetzung: `src/rec-sim/simulation-v1.mjs` (neu), Tests:
`tests/rec-sim/simulation.test.mjs`, Script `npm run pan717:test`.

Szenario: `rec-sim:module-view-draft/v1`, Modus konstant `SIMULATION`,
eigener In-Memory-Zustand, Ersatzadapter ohne Credentials. Der Handler ist
der echte, bereits vorhandene Draft-Reduce-Pfad
(`reduceWorkspaceModuleViewV1` aus `packages/contracts`, wie ihn
`module-view-editor-v1.apply()` nutzt). Der Editor hat ausdrücklich
kein Autosave — daher wird kein Autosave behauptet, sondern der
lokale Draft-Handler ausgeführt. Live-Adapter wird nur als gezählter,
verbotener Handle mitgeführt und nie aufgerufen; direkter Zugriff wirft
`REC_SIM_LIVE_ACCESS_DENIED`. Übernahme erzeugt nur einen neuen
`LIVE_PROPOSAL` gegen frische Live-Revision und Rolle (`reader`/`reviewer`);
Receipt/Proposal erteilen keine Authority und können nichts anwenden.
Aufgenommene Operationen werden nach erfolgreichem Reduce als tiefe,
eingefrorene Deskriptor-Kopie gespeichert (keine Getter-Ausführung, keine
Aliasbildung auf das Aufrufer-Objekt); der Vorschlag und sein Digest werden
über frische tiefe Kopien dieser Snapshots berechnet. Eine nachträgliche
Mutation des Aufrufer-Objekts (z. B. `binding.fieldIds`/`binding.unit`)
ändert daher weder Vorschlag noch Digest. Der Felderkatalog wird
dagegen beim Erzeugen des Szenarios ebenfalls tief kopiert und
eingefroren (Ausnahme: die bereits tief eingefrorene, geteilte
`invoiceOnlyViewFieldsV1`-Konstante, deren Identität der Contract
für die Invoice-only-Ansicht nutzt); nachträgliche Mutation des
Aufrufer-Katalogs (Unit, fieldId, Push/Splice) verändert oder bricht
das Szenario daher nicht mehr (Regressionstest, RETURN-Befund
Kandidat 5f3338c).

Grenzen (offen): kein Browser-/UI-Szenario, keine weiteren
Formularpfade, keine Angebots-/Dreiprofile-Vorführung, kein Live-Write,
keine Release-/Issue-Schließung. Die Frische der Live-Version wird nicht
selbst geprüft: `createLiveProposal` validiert nur die Form des
aufrufergelieferten Readbacks (Revision/Rolle/Ansicht) — ein echter
Live-Readback ist lokal nicht verfügbar und wird nicht behauptet.
Externe Pflichten (CI auf Kandidat, unabhängiger Review) sind lokal
nicht erfüllbar und werden nicht behauptet.

Testbefehl (lokal ausgeführt; inkl. Regressions-Test gegen nachträgliche
Mutation einer BIND-Operation und gegen nachträgliche Mutation des
Felderkatalogs):

    npm run pan717:test
