#!/usr/bin/env python3
"""Build or install the checksum-bound, offline-startable protected Workspace.

The source payload is one actual public commit and its complete tree, never the
producer's .git directory or its history. Installation never invokes npm.
"""
import argparse
import gzip
import hashlib
import io
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile

PROFILE = 'PAN700_PROTECTED_WORKSPACE_LINUX_X64'
SCHEMA = 'pansphaira.release/protected-workspace-runtime/v1'
RUNTIME = '24.14.1'
MAX_BYTES = 256 * 1024 * 1024
MAX_FILES = 5000
OID = re.compile(r'[a-f0-9]{40}')
SHA = re.compile(r'[a-f0-9]{64}')

# Browser bundles and compiled entry imports required by the protected start.
REQUIRED_PAYLOAD = frozenset({
    'source.pack',
    'install.py',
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
})


def require(test, reason):
    if not test:
        raise ValueError(reason)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def git(root, *args, **streams):
    env = {'PATH': os.environ.get('PATH', os.defpath), 'LC_ALL': 'C',
           'GIT_CONFIG_NOSYSTEM': '1', 'GIT_CONFIG_GLOBAL': os.devnull,
           'GIT_NO_REPLACE_OBJECTS': '1', 'GIT_NO_LAZY_FETCH': '1',
           'GIT_TERMINAL_PROMPT': '0', 'GIT_OPTIONAL_LOCKS': '0'}
    return subprocess.run(['git', '-C', str(root), *args], env=env, check=True,
                          stdout=streams.pop('stdout', subprocess.PIPE), **streams).stdout


def safe_name(name):
    return isinstance(name, str) and len(name) <= 512 and '\\' not in name and all(
        part not in ('', '.', '..', '.git') and all(32 <= ord(c) < 127 for c in part)
        for part in name.split('/'))


def snapshot_objects(root, commit):
    require(OID.fullmatch(commit) and git(root, 'cat-file', '-t', commit).strip() == b'commit', 'SOURCE_COMMIT_DENIED')
    tree = git(root, 'rev-parse', f'{commit}^{{tree}}').strip().decode()
    objects = {commit, tree}
    for row in filter(None, git(root, 'ls-tree', '-rzt', commit).split(b'\0')):
        meta, name = row.split(b'\t', 1)
        mode, kind, oid = meta.decode().split()
        require((mode, kind) in [('100644', 'blob'), ('100755', 'blob'), ('040000', 'tree')]
                and safe_name(name.decode()), 'SOURCE_MEMBER_DENIED')
        objects.add(oid)
    return tree, objects


def project_runtime_sources(repo, commit, approved_paths, destination):
    """Materialize a parentless Git identity for an explicitly approved runtime subset.

    The destination must be new; the original commit is provenance, not the
    identity of the projected tree. Never fetch/copy the producer object store.
    """
    require(OID.fullmatch(commit) and git(repo, 'cat-file', '-t', commit).strip() == b'commit', 'SOURCE_COMMIT_DENIED')
    paths = tuple(sorted(approved_paths))
    require(paths and len(paths) == len(set(paths)) and all(safe_name(p) for p in paths), 'SOURCE_SELECTION_DENIED')
    destination.mkdir(mode=0o700)
    git(destination, 'init', '--quiet', '--template=', '--object-format=sha1')
    rows = {}
    for row in filter(None, git(repo, 'ls-tree', '-rz', commit).split(b'\0')):
        meta, raw_name = row.split(b'\t', 1)
        rows[raw_name.decode()] = meta.decode().split()
    for path in paths:
        entry = rows.get(path)
        if entry is None or entry[0] not in ('100644', '100755') or entry[1] != 'blob':
            raise ValueError('SOURCE_SELECTION_DENIED')
        oid = git(destination, 'hash-object', '-w', '--stdin', input=git(repo, 'cat-file', 'blob', entry[2])).strip().decode()
        require(oid == entry[2], 'SOURCE_PROJECTION_DRIFT')
        git(destination, 'update-index', '--add', '--cacheinfo', entry[0], oid, path)
    tree = git(destination, 'write-tree').strip().decode()
    identity = 'PanSphaira Runtime <runtime@invalid> 946684800 +0000'
    header = f'tree {tree}\nauthor {identity}\ncommitter {identity}\n\nApproved runtime projection of {commit}\n'.encode('ascii')
    projected = git(destination, 'hash-object', '-t', 'commit', '-w', '--stdin', input=header).strip().decode()
    git(destination, 'checkout', '--quiet', '--detach', projected)
    # update-index populated the index without writing a working tree.
    git(destination, 'checkout-index', '--all')
    git(destination, 'fsck', '--full', '--no-dangling')
    return projected, tree


def public_source_modes(root, commit):
    """Read path authority from the original source commit, not its projection."""
    manifest = git(root, 'show', f'{commit}:release/public-files.manifest').decode()
    allowed = {}
    for line in manifest.splitlines():
        if not line or line.startswith('#'):
            continue
        src, dest, mode = line.split('\t')
        if src == dest and safe_name(src) and mode in ('0644', '0755'):
            require(src not in allowed, 'DUPLICATE_PUBLIC_MEMBER')
            allowed[src] = mode
    return allowed


def require_protected_entry(selected, public):
    # Necessary, not sufficient: do not replace the projection's full membership check.
    # This profile starts the PAN562 CLI and both of its direct product imports.
    for path in ('scripts/bootstrap-browser-first-owner-v1.mjs',
                 'src/pan562/native-browser-bootstrap.mjs',
                 'src/pan527/origin-session-adapter.mjs'):
        require(path in selected, 'PROTECTED_START_NOT_SELECTED:' + path)
        require(path in public, 'PROTECTED_START_NOT_PUBLIC:' + path)


def project_public_runtime(root, commit, paths, destination):
    paths = tuple(paths)
    allowed = public_source_modes(root, commit)
    require(all(p in allowed for p in paths), 'SOURCE_TREE_OUTSIDE_PUBLIC_MANIFEST')
    return project_runtime_sources(root, commit, paths, destination)


def pack_public_projection(root, commit, selected, destination, pack):
    """Only the vetted projection is packed; source history is not an input to pack-objects."""
    projected, tree = project_public_runtime(root, commit, selected, destination)
    actual_tree, objects = snapshot_objects(destination, projected)
    require(actual_tree == tree and not git(destination, 'remote').strip(), 'SOURCE_PROJECTION_DRIFT')
    with pack.open('xb') as stream:
        git(destination, 'pack-objects', '--stdout', '--quiet', '--threads=1',
            input=('\n'.join(sorted(objects)) + '\n').encode(), stdout=stream)
    return projected, tree


def require_exportable_tree(root, commit):
    allowed = public_source_modes(root, commit)
    names = {p.decode() for p in git(root, 'ls-tree', '-rz', '--name-only', commit).split(b'\0') if p}
    require(names <= allowed.keys(), 'SOURCE_TREE_OUTSIDE_PUBLIC_MANIFEST')


def pack_snapshot(root, commit, pack):
    require_exportable_tree(root, commit)
    tree, objects = snapshot_objects(root, commit)
    with pack.open('xb') as stream:
        git(root, 'pack-objects', '--stdout', '--quiet', '--threads=1',
            input=('\n'.join(sorted(objects)) + '\n').encode(), stdout=stream)
    return tree


def restore_snapshot(root, pack, commit, tree):
    root.mkdir(mode=0o700)
    git(root, 'init', '--quiet', '--template=', '--object-format=sha1')
    (root / '.git/shallow').write_text(commit + '\n', encoding='ascii')
    with pack.open('rb') as stream:
        git(root, 'index-pack', '--stdin', stdin=stream)
    actual_tree, expected_objects = snapshot_objects(root, commit)
    actual_objects = set(git(root, 'cat-file', '--batch-all-objects', '--batch-check=%(objectname)').decode().splitlines())
    require(actual_tree == tree and actual_objects == expected_objects, 'SOURCE_OBJECT_SET_DENIED')
    git(root, 'fsck', '--full', '--no-dangling')
    git(root, 'checkout', '--quiet', '--detach', commit)
    require(git(root, 'rev-parse', 'HEAD').strip().decode() == commit
            and not git(root, 'status', '--porcelain', '--untracked-files=no'), 'SOURCE_CHECKOUT_DENIED')


def payload_name(name):
    return safe_name(name) and (name in ('source.pack', 'install.py')
        or (name.startswith(('dist/browser-workspace/', 'dist/packages/', 'dist/src/')) and name.endswith('.js'))
        or (name.startswith('node_modules/') and all(not part.startswith('.') for part in name.split('/'))))


def tar_add(archive, name, data):
    entry = tarfile.TarInfo(name)
    entry.mode, entry.size = 0o644, len(data)
    archive.addfile(entry, io.BytesIO(data))


def write_archive(payload, archive, commit, tree, projected=None):
    files = {}
    for path in sorted(payload.rglob('*')):
        require(not path.is_symlink(), 'PAYLOAD_SYMLINK_DENIED')
        if path.is_dir():
            continue
        name = path.relative_to(payload).as_posix()
        require(path.is_file() and payload_name(name), 'PAYLOAD_MEMBER_DENIED')
        data = path.read_bytes()
        files[name] = {'size': len(data), 'sha256': digest(data)}
    require(REQUIRED_PAYLOAD <= files.keys(), 'PAYLOAD_REQUIRED_MEMBER_MISSING')
    require(all(files[name]['size'] > 0 for name in REQUIRED_PAYLOAD), 'PAYLOAD_REQUIRED_MEMBER_EMPTY')
    require(len(files) <= MAX_FILES and sum(row['size'] for row in files.values()) <= MAX_BYTES, 'PAYLOAD_BOUNDS_DENIED')
    manifest = {'schemaVersion': SCHEMA, 'profile': PROFILE, 'commit': commit, 'tree': tree,
                'platform': 'linux-x64', 'node': RUNTIME, 'files': files}
    if projected is not None:
        manifest['projectedCommit'] = projected
    with archive.open('xb') as raw, gzip.GzipFile(filename='', mode='wb', fileobj=raw, mtime=0) as compressed:
        with tarfile.open(fileobj=compressed, mode='w|', format=tarfile.USTAR_FORMAT) as tar:
            tar_add(tar, 'manifest.json', (json.dumps(manifest, sort_keys=True, indent=2) + '\n').encode())
            for name, row in files.items():
                data = (payload / name).read_bytes()
                require(digest(data) == row['sha256'], 'PAYLOAD_BYTES_DRIFT')
                tar_add(tar, name, data)


def npm_install(root, npm_cache, production=False):
    args = ['npm', 'ci', '--ignore-scripts', '--no-audit', '--no-fund', '--no-update-notifier']
    if production:
        args.append('--omit=dev')
    if npm_cache:
        # Resolve a relative cache from the caller's directory, not npm's staging cwd.
        args.extend(['--offline', '--cache', str(npm_cache.absolute())])
    subprocess.run(args, cwd=root, check=True)


def build(repo, archive, commit, npm_cache, local=False):
    runtime = subprocess.check_output(['node', '-p', "[process.platform,process.arch,process.versions.node].join('-')"], text=True).strip()
    require(runtime == f'linux-x64-{RUNTIME}', 'BUILD_RUNTIME_DENIED')
    sidecar = archive.with_suffix('.gz.sha256')
    require(not os.path.lexists(archive) and not os.path.lexists(sidecar), 'OUTPUT_EXISTS')
    with tempfile.TemporaryDirectory(prefix='workspace-build-') as temp:
        root = Path(temp)
        payload = root / 'payload'
        payload.mkdir()
        # Build from a private checkout; never put this checkout's full object store in the payload.
        checkout = root / 'source'
        git(repo, 'clone', '--quiet', '--no-local', '--no-checkout', '--no-tags', str(repo.resolve()), str(checkout))
        git(checkout, 'checkout', '--quiet', '--detach', commit)
        require(subprocess.check_output(['npm', '--version'], text=True).strip() == '11.16.0', 'BUILD_NPM_VERSION_DENIED')
        if local:
            require(archive.name == f'workspace-local-{commit}-linux-x64.tar.gz', 'LOCAL_CANDIDATE_NAME_DENIED')
        else:
            designation = next((x for x in json.loads((checkout / 'release/governance.json').read_text())
                ['forwardRunnableReleases']['designations'] if x['profile'] == PROFILE), None)
            require(designation and archive.name == f"{designation['tag']}-linux-x64.tar.gz", 'BUILD_RELEASE_DESIGNATION_DENIED')
        selected = json.loads((checkout / 'release/workspace-runtime-sources.json').read_text())
        require(isinstance(selected, list) and all(isinstance(n, str) for n in selected), 'SOURCE_SELECTION_DENIED')
        require_protected_entry(selected, public_source_modes(checkout, commit))
        projected, tree = pack_public_projection(checkout, commit, selected, root / 'projection', payload / 'source.pack')
        shutil.copyfile(checkout / 'scripts/workspace-runtime-release.py', payload / 'install.py')
        npm_install(checkout, npm_cache)
        subprocess.run(['node', 'node_modules/typescript/bin/tsc', '-p', 'tsconfig.json'], cwd=checkout, check=True)
        subprocess.run(['node', 'scripts/build-pan541-browser.mjs'], cwd=checkout, check=True)
        for sub in ('browser-workspace', 'packages', 'src'):
            for src in (checkout / 'dist' / sub).rglob('*.js'):
                dst = payload / src.relative_to(checkout)
                dst.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(src, dst)
        prod = root / 'production'
        prod.mkdir()
        for name in ('package.json', 'package-lock.json'):
            shutil.copyfile(checkout / name, prod / name)
        npm_install(prod, npm_cache, production=True)
        for src in (prod / 'node_modules').rglob('*'):
            name = src.relative_to(prod).as_posix()
            if not payload_name(name):
                continue  # npm metadata and CLI symlinks are not runtime files.
            require(not src.is_symlink(), 'PAYLOAD_DEPENDENCY_SYMLINK_DENIED')
            if src.is_file():
                dst = payload / name
                dst.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(src, dst)
        write_archive(payload, archive, commit, tree, projected)
        with sidecar.open('x', encoding='ascii') as stream:
            stream.write(f'{digest(archive.read_bytes())}  {archive.name}\n')
    print(f'{archive}\n{sidecar}')


def read_manifest(tar, member, expected_commit):
    require(member is not None and member.name == 'manifest.json' and member.isreg()
            and 0 < member.size <= 2 * 1024 * 1024, 'MANIFEST_MEMBER_DENIED')
    stream = tar.extractfile(member)
    if stream is None:
        raise ValueError('MANIFEST_MEMBER_DENIED')
    with stream:
        manifest = json.load(stream)
    require(isinstance(manifest, dict) and manifest.get('schemaVersion') == SCHEMA
            and manifest.get('profile') == PROFILE and manifest.get('platform') == 'linux-x64'
            and manifest.get('node') == RUNTIME, 'MANIFEST_PROFILE_DENIED')
    require(manifest.get('commit') == expected_commit and OID.fullmatch(str(manifest.get('tree'))), 'MANIFEST_COMMIT_DENIED')
    if 'projectedCommit' in manifest:
        identity = 'PanSphaira Runtime <runtime@invalid> 946684800 +0000'
        header = f"tree {manifest['tree']}\nauthor {identity}\ncommitter {identity}\n\nApproved runtime projection of {expected_commit}\n".encode('ascii')
        require(manifest['projectedCommit'] == hashlib.sha1(f'commit {len(header)}\0'.encode() + header).hexdigest(), 'MANIFEST_PROJECTION_DENIED')
    rows = manifest.get('files')
    if not isinstance(rows, dict) or not 0 < len(rows) <= MAX_FILES or not REQUIRED_PAYLOAD <= rows.keys():
        raise ValueError('MANIFEST_MEMBERS_DENIED')
    require(all(payload_name(name) and isinstance(row, dict) and set(row) == {'size', 'sha256'}
                and type(row['size']) is int and 0 <= row['size'] <= MAX_BYTES and SHA.fullmatch(str(row['sha256']))
                for name, row in rows.items()) and sum(row['size'] for row in rows.values()) <= MAX_BYTES, 'MANIFEST_MEMBERS_DENIED')
    require(all(rows[name]['size'] > 0 for name in REQUIRED_PAYLOAD), 'MANIFEST_REQUIRED_MEMBER_EMPTY')
    return manifest


def install(archive, target, commit, expected_digest):
    require(OID.fullmatch(commit), 'EXPECTED_COMMIT_DENIED')
    require(target.is_absolute(), 'INSTALL_TARGET_NOT_ABSOLUTE: pass an absolute path to a new directory with --target.')
    if os.path.lexists(target):
        raise FileExistsError('INSTALL_TARGET_EXISTS: choose a new directory with --target; the existing path was not changed.')
    sidecar = archive.with_suffix('.gz.sha256')
    require(sidecar.stat().st_size <= 1024 and archive.stat().st_size <= MAX_BYTES, 'ARCHIVE_BOUNDS_DENIED')
    archive_bytes = archive.read_bytes()
    require(sidecar.read_text(encoding='ascii') == f'{digest(archive_bytes)}  {archive.name}\n', 'ARCHIVE_CHECKSUM_DENIED')
    require(digest(archive_bytes) == expected_digest, 'EXPECTED_ARCHIVE_CHECKSUM_DENIED')
    with tempfile.TemporaryDirectory(prefix='workspace-install-') as temp:
        payload = Path(temp)
        with tarfile.open(fileobj=io.BytesIO(archive_bytes), mode='r|gz') as tar:
            manifest = read_manifest(tar, tar.next(), commit)
            remaining = dict(manifest['files'])
            while (member := tar.next()) is not None:
                row = remaining.pop(member.name, None)
                if row is None or not member.isreg() or member.sparse or member.mode != 0o644 or member.size != row['size']:
                    raise ValueError('ARCHIVE_MEMBER_DENIED')
                dest = payload / member.name
                dest.parent.mkdir(parents=True, exist_ok=True)
                stream = tar.extractfile(member)
                if stream is None:
                    raise ValueError('ARCHIVE_MEMBER_DENIED')
                with stream:
                    data = stream.read()
                require(len(data) == row['size'] and digest(data) == row['sha256'], 'ARCHIVE_MEMBER_CHECKSUM_DENIED')
                dest.write_bytes(data)
                dest.chmod(member.mode)
            require(not remaining, 'ARCHIVE_MEMBERS_MISSING')
        # Claim the new target before changing it. Existing installs are never replaced.
        target.mkdir(mode=0o700)
        install_root = target / 'workspace'
        try:
            restore_snapshot(install_root, payload / 'source.pack', manifest.get('projectedCommit', commit), manifest['tree'])
            for row in filter(None, git(install_root, 'ls-tree', '-rz', 'HEAD').split(b'\0')):
                meta, path = row.split(b'\t', 1)
                mode = meta.split()[0]
                require(mode in (b'100644', b'100755'), 'SOURCE_MEMBER_DENIED')
                (install_root / path.decode()).chmod(int(mode[-3:], 8))
            for directory in ('dist', 'node_modules'):
                if (payload / directory).is_dir():
                    shutil.copytree(payload / directory, install_root / directory)
        except BaseException:
            shutil.rmtree(target)
            raise
    return install_root


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_subparsers(dest='mode', required=True)
    for name in ('build', 'install'):
        mode = modes.add_parser(name)
        mode.add_argument('--archive', required=True, type=Path)
        mode.add_argument('--commit', required=True)
    modes.choices['build'].add_argument('--local-candidate', action='store_true', help='Build a commit-named local candidate, not a designated release.')
    modes.choices['build'].add_argument('--repo', required=True, type=Path)
    modes.choices['build'].add_argument('--npm-cache', type=Path, help='Use the specified cache without network access.')
    modes.choices['install'].add_argument('--target', required=True, type=Path)
    modes.choices['install'].add_argument('--sha256', required=True, help='Trusted candidate archive digest, independently supplied.')
    args = parser.parse_args()
    try:
        require(re.fullmatch(r'[A-Za-z0-9._-]+\.tar\.gz', args.archive.name), 'ARCHIVE_NAME_DENIED')
        if args.mode == 'build':
            build(args.repo, args.archive, args.commit, args.npm_cache, args.local_candidate)
        else:
            print(install(args.archive, args.target, args.commit, args.sha256))
    except (OSError, ValueError, tarfile.TarError, subprocess.CalledProcessError) as error:
        print(f'HELD: {error}', file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
