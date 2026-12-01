import hashlib
import importlib.util
import io
import json
from pathlib import Path
import subprocess
import tarfile
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / 'scripts/workspace-runtime-release.py'
SPEC = importlib.util.spec_from_file_location('runtime', SCRIPT)
assert SPEC is not None and SPEC.loader is not None
runtime = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(runtime)

START_ASSETS = (
    'dist/browser-workspace/app.js',
    'dist/browser-workspace/configuration-draft.js',
    'dist/browser-workspace/workspace-administration.js',
    'dist/browser-workspace/workspace-appearance.js',
    'dist/browser-workspace/workspace-bootstrap.js',
    'dist/browser-workspace/workspace-model-connection.js',
    'dist/browser-workspace/workspace-surfaces.js',
    'dist/packages/contracts/src/pan441-employee-profile.js',
    'dist/packages/contracts/src/agent-configuration-draft-v1.js',
    'dist/packages/contracts/src/agent-configuration-transfer-v1.js',
    'dist/packages/contracts/src/browser-erv-read-v1.js',
    'dist/packages/contracts/src/browser-profile-v1.js',
    'dist/packages/contracts/src/canonical-json.js',
    'dist/packages/contracts/src/ccp-event-envelope.js',
    'dist/packages/contracts/src/configuration-application-v1.js',
    'dist/packages/contracts/src/index.js',
    'dist/packages/contracts/src/workspace-analysis-v1.js',
    'dist/packages/contracts/src/workspace-bootstrap-v1.js',
    'dist/packages/contracts/src/workspace-invoice-navigation-v1.js',
    'dist/packages/contracts/src/workspace-model-connection-v1.js',
    'dist/packages/contracts/src/workspace-notifications-v1.js',
    'dist/packages/setup-coordinator/src/index.js',
)


class RequiredStartAssetsTest(unittest.TestCase):
    def test_protected_start_cannot_be_trimmed_into_a_different_profile(self):
        entry = 'scripts/bootstrap-browser-first-owner-v1.mjs'
        bootstrap = 'src/pan562/native-browser-bootstrap.mjs'
        ingress = 'src/pan527/origin-session-adapter.mjs'
        required = {entry, bootstrap, ingress}
        for path in (entry, bootstrap, ingress):
            with self.subTest(path=path):
                with self.assertRaises(ValueError) as held:
                    runtime.require_protected_entry(required, required - {path})
                self.assertEqual(str(held.exception), 'PROTECTED_START_NOT_PUBLIC:' + path)
                with self.assertRaises(ValueError) as missing:
                    runtime.require_protected_entry(required - {path}, required)
                self.assertEqual(str(missing.exception), 'PROTECTED_START_NOT_SELECTED:' + path)
        runtime.require_protected_entry(required, required)

    def test_manifest_requires_each_protected_start_asset(self):
        class ManifestReader:
            def extractfile(self, member):
                return io.BytesIO(encoded)

        commit = '1' * 40
        rows = {path: {'size': 10, 'sha256': '2' * 64}
                for path in ('source.pack', 'install.py', *START_ASSETS)}
        cases = [(None, None)] + [(path, problem) for path in rows for problem in ('missing', 'empty')]
        for path, problem in cases:
            with self.subTest(path=path, problem=problem):
                files = dict(rows)
                if problem == 'missing':
                    del files[path]
                elif problem == 'empty':
                    files[path] = {'size': 0, 'sha256': hashlib.sha256(b'').hexdigest()}
                encoded = json.dumps({'schemaVersion': runtime.SCHEMA, 'profile': runtime.PROFILE,
                                      'commit': commit, 'tree': '3' * 40, 'platform': 'linux-x64',
                                      'node': runtime.RUNTIME, 'files': files}).encode()
                member = tarfile.TarInfo('manifest.json')
                member.size = len(encoded)
                if problem is None:
                    self.assertEqual(runtime.read_manifest(ManifestReader(), member, commit)['files'], rows)
                else:
                    reason = 'MANIFEST_MEMBERS_DENIED' if problem == 'missing' else 'MANIFEST_REQUIRED_MEMBER_EMPTY'
                    with self.assertRaisesRegex(ValueError, f'^{reason}$'):
                        runtime.read_manifest(ManifestReader(), member, commit)

    def test_writer_requires_each_protected_start_asset_before_archive_open(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            payload = root / 'payload'
            for path in ('source.pack', 'install.py', *START_ASSETS):
                asset = payload / path
                asset.parent.mkdir(parents=True, exist_ok=True)
                asset.write_bytes(b'inert')
            occupied = root / 'occupied.tar.gz'
            occupied.write_bytes(b'not an archive')
            with self.assertRaises(FileExistsError):
                runtime.write_archive(payload, occupied, '1' * 40, '2' * 40)
            for path in ('source.pack', 'install.py', *START_ASSETS):
                with self.subTest(path=path):
                    asset = payload / path
                    asset.unlink()
                    try:
                        with self.assertRaisesRegex(ValueError, '^PAYLOAD_REQUIRED_MEMBER_MISSING$'):
                            runtime.write_archive(payload, occupied, '1' * 40, '2' * 40)
                        asset.write_bytes(b'')
                        with self.assertRaisesRegex(ValueError, '^PAYLOAD_REQUIRED_MEMBER_EMPTY$'):
                            runtime.write_archive(payload, occupied, '1' * 40, '2' * 40)
                    finally:
                        asset.write_bytes(b'inert')
            self.assertEqual(occupied.read_bytes(), b'not an archive')


class RuntimeArchiveTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.repo = self.root / 'producer'
        self.repo.mkdir()
        self.git('init', '-q', '--template=')
        (self.repo / 'public.txt').write_text('tracked release source\n')
        (self.repo / 'release').mkdir()
        (self.repo / 'release/public-files.manifest').write_text(
            'public.txt\tpublic.txt\t0644\nrelease/public-files.manifest\trelease/public-files.manifest\t0644\n')
        self.git('add', 'public.txt', 'release/public-files.manifest')
        self.git('commit', '-qm', 'first public commit')
        self.parent = self.git('rev-parse', 'HEAD')
        (self.repo / 'public.txt').write_text('published source\n')
        self.git('commit', '-qam', 'released commit')
        self.commit = self.git('rev-parse', 'HEAD')
        self.tree = self.git('rev-parse', 'HEAD^{tree}')
        (self.repo / 'private-not-for-package').write_text('not tracked')
        self.payload = self.root / 'payload'
        self.payload.mkdir()
        runtime.pack_snapshot(self.repo, self.commit, self.payload / 'source.pack')
        (self.payload / 'install.py').write_bytes(SCRIPT.read_bytes())
        for path in START_ASSETS:
            asset = self.payload / path
            asset.parent.mkdir(parents=True, exist_ok=True)
            asset.write_text('export {};\n')
        self.archive = self.root / 'fixture.tar.gz'
        runtime.write_archive(self.payload, self.archive, self.commit, self.tree)
        self.sidecar()
        self.digest = hashlib.sha256(self.archive.read_bytes()).hexdigest()

    def git(self, *args):
        r = subprocess.run(['git', '-C', self.repo, '-c', 'user.email=unit@example.invalid', '-c',
                            'user.name=Unit Fixture', *args], check=True, capture_output=True, text=True)
        return r.stdout.strip()

    def sidecar(self):
        self.archive.with_suffix('.gz.sha256').write_text(hashlib.sha256(self.archive.read_bytes()).hexdigest() + '  ' + self.archive.name + '\n')

    def test_exact_snapshot_no_parent_no_untracked(self):
        destination = self.root / 'install'
        target = runtime.install(self.archive, destination, self.commit, self.digest)
        self.assertEqual(runtime.git(target, 'rev-parse', 'HEAD').strip().decode(), self.commit)
        self.assertEqual(runtime.git(target, 'rev-parse', 'HEAD^{tree}').strip().decode(), self.tree)
        self.assertTrue((target / '.git/shallow').is_file())
        self.assertFalse((target / '.git/objects/info/alternates').exists())
        with self.assertRaises(subprocess.CalledProcessError):
            runtime.git(target, 'cat-file', '-e', self.parent)
        self.assertFalse((target / 'private-not-for-package').exists())
        self.assertEqual((target / 'dist/browser-workspace/app.js').read_text(), 'export {};\n')
        with self.assertRaises(FileExistsError):
            runtime.install(self.archive, destination, self.commit, self.digest)

    def test_unlisted_tracked_file_blocks_export_without_creating_pack(self):
        (self.repo / 'staff-note.txt').write_text('synthetic non-release content')
        self.git('add', 'staff-note.txt')
        self.git('commit', '-qm', 'unlisted tracked file')
        revised = self.git('rev-parse', 'HEAD')
        output = self.root / 'must-not-exist.pack'
        with self.assertRaisesRegex(ValueError, '^SOURCE_TREE_OUTSIDE_PUBLIC_MANIFEST$'):
            runtime.pack_snapshot(self.repo, revised, output)
        self.assertFalse(output.exists())
        destination = self.root / 'projection'
        with self.assertRaisesRegex(ValueError, '^SOURCE_TREE_OUTSIDE_PUBLIC_MANIFEST$'):
            runtime.project_public_runtime(self.repo, revised, ['staff-note.txt'], destination)
        self.assertFalse(destination.exists())
        runtime.project_public_runtime(self.repo, revised, ['public.txt'], destination)
        self.assertEqual((destination / 'public.txt').read_bytes(), (self.repo / 'public.txt').read_bytes())
        self.assertFalse((destination / 'staff-note.txt').exists())

    def test_installed_file_modes_are_independent_of_caller_umask(self):
        import os
        import stat
        for mask in (0o002, 0o022, 0o077):
            dest = self.root / f'install-{mask:o}'
            previous = os.umask(mask)
            try:
                installed = runtime.install(self.archive, dest, self.commit, self.digest)
            finally:
                os.umask(previous)
            self.assertEqual(stat.S_IMODE(dest.stat().st_mode), 0o700)
            for name in ('public.txt', *START_ASSETS):
                self.assertEqual(stat.S_IMODE((installed / name).stat().st_mode), 0o644, (mask, name))

    def test_wrong_hash_and_target_leave_nothing(self):
        target = self.root / 'install'
        with self.assertRaisesRegex(ValueError, 'COMMIT'):
            runtime.install(self.archive, target, self.parent, self.digest)
        self.assertFalse(target.exists())
        with self.assertRaisesRegex(ValueError, 'EXPECTED_ARCHIVE_CHECKSUM_DENIED'):
            runtime.install(self.archive, target, self.commit, '0' * 64)
        self.assertFalse(target.exists())
        with self.archive.open('ab') as stream:
            stream.write(b'tamper')
        with self.assertRaisesRegex(ValueError, 'CHECKSUM'):
            runtime.install(self.archive, target, self.commit, self.digest)
        self.assertFalse(target.exists())

if __name__ == '__main__':
    unittest.main()
