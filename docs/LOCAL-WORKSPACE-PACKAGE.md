# Geschützten Arbeitsplatz lokal installieren (Linux x86_64)

**Bau gesperrt:** Die derzeitige Laufzeitauswahl benötigt Repository-only-Dateien. Der Export muss vor der Archivierung abbrechen. Schon der Launcher `scripts/bootstrap-browser-first-owner-v1.mjs` und sein erster Produktimport `src/pan562/native-browser-bootstrap.mjs` sind nicht im öffentlichen Manifest. Der Import liefert die Funktion, die HTTPS-Eingang, Workspace und einmaligen Owner-Nachweis zusammenführt. Die öffentliche Docker-Demo startet stattdessen `demo/runtime/server.mjs` (HTTP/PoC-Dashboard), nicht diese Owner-Strecke. Ein reduziertes Archiv ohne den Launcher erfüllt dieses Profil nicht. Die folgenden Befehle dokumentieren den vorgesehenen Ablauf, keine verfügbare Installation.

Dies ist ein lokaler Kandidat für den vorhandenen Browser-Arbeitsplatz, kein veröffentlichter Installer, Docker-Image oder neuer Hosting-Modus. Er ersetzt weder `demo/install.sh` noch den Offline-Updater. Node 24.14.1, Git und Python 3 werden separat benötigt; nur der Build benötigt außerdem das passende npm und den Lockfile-Cache.

```sh
COMMIT=$(git rev-parse HEAD)
ARCHIVE="$PWD/workspace-local-$COMMIT-linux-x64.tar.gz"
python3 scripts/workspace-runtime-release.py build --local-candidate \
  --repo "$PWD" --commit "$COMMIT" --archive "$ARCHIVE" --npm-cache "$CACHE"
```

Zum Installieren nur das Archiv, die gleichnamige `.sha256`-Datei und den vertrauenswürdig bezogenen Installer des exakten Commits übertragen. `COMMIT` und `DIGEST` unabhängig vom Download aus der vertrauenswürdigen Übergabe beziehen. `TARGET` muss ein neuer absoluter Pfad in einem eigenen privaten Verzeichnis sein. Am Ziel sind weder npm noch Build, Quell-Checkout oder Internet nötig.

```sh
python3 "$INSTALLER" install --archive "$ARCHIVE" --commit "$COMMIT" \
  --sha256 "$DIGEST" --target "$TARGET"
node "$TARGET/workspace/scripts/bootstrap-browser-first-owner-v1.mjs" \
  --opt-in-existing-owner --root "$STATE_ROOT" --origin "$HTTPS_ORIGIN" \
  --identity-file "$OWNER_IDENTITY" --tls-key "$TLS_KEY" --tls-cert "$TLS_CERT" \
  --proof-fd "$OWNER_PROOF_FD"
```

Identität, TLS-Dateien, privater Zustandsordner und geerbter privater Owner-Kanal sind **vorhandene Voraussetzungen**: siehe [geschützter Erststart](architecture/protected-browser-bootstrap-resume-v1.md). `COMMIT` bezeichnet den ursprünglichen Quellcommit des Archivs. Der installierte Arbeitsplatz enthält nur die ausgewählten Laufzeitquellen und hat deshalb einen **anderen**, elternlosen Git-Commit. Für die vorhandene Owner-Identität gelten `sourceCommit` = Ausgabe von `git -C "$TARGET/workspace" rev-parse HEAD` und `sourceTree` = Ausgabe von `git -C "$TARGET/workspace" rev-parse 'HEAD^{tree}'`. Die Werte entsprechen `projectedCommit` und `tree` im prüfsummengebundenen Archivmanifest; die Prüfung ersetzt weder Anmeldung noch Freigabe. `browserAddress` im Browser öffnen und den einmaligen Nachweis aus dem privaten Kanal eingeben. Keine TLS-Ausnahme, keine Nachweise in URLs oder Logs. Bei `HELD:` nicht manuell entpacken oder eine vorhandene Installation überschreiben. Ein lokaler Start ist kein Nachweis für #530 oder die Freigabe des gesamten Epics.
