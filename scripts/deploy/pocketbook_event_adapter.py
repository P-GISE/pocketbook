"""Reviewed Pocketbook event adapter. Installation is separate from application CI."""
import hashlib
from pathlib import Path
import json
import os
import re
import stat
import time

REPO = 'P-GISE/pocketbook'
BRANCH = 'feature/cardbook'
SHA = re.compile(r'[0-9a-f]{40}')


class EventError(Exception):
    pass


def runtime_boundary(row):
    photos = [m for m in row['Mounts'] if m['Destination'] == '/app/private/collection-images']
    if (len(photos) != 1 or photos[0]['Type'] != 'bind' or not photos[0]['RW']
            or photos[0]['Source'] != '/var/lib/pocketbook-collection-images'):
        raise EventError('private_photo_mount_changed')
    host = row['HostConfig']
    if not host['ReadonlyRootfs'] or host['Memory'] != 1024 ** 3:
        raise EventError('app_limits_changed')
    return (sorted(json.dumps(m, sort_keys=True) for m in row['Mounts']),
            sorted(row['Config']['Env']), sorted(row['NetworkSettings']['Networks']),
            host['PortBindings'], host['Memory'], host['ReadonlyRootfs'])


def verify_backup(root=Path('/var/backups/pocketbook-collection-images')):
    snapshots = sorted(root.glob('images-*'))
    if not snapshots:
        raise EventError('missing_paired_backup')
    snapshot = snapshots[-1]
    if snapshot.is_symlink() or not (snapshot / 'images').is_dir():
        raise EventError('invalid_paired_backup')
    manifest = json.loads((snapshot / 'manifest.json').read_text())
    if (manifest.get('version') != 1 or not isinstance(manifest.get('images'), dict)
            or not 0 <= time.time() - manifest['created_at'] <= 26 * 3600):
        raise EventError('stale_paired_backup')
    db = manifest['database']
    if not re.fullmatch(r'database/[A-Za-z0-9._-]+[.]dump', db['file']):
        raise EventError('invalid_dump_name')
    dump = snapshot / db['file']
    if dump.is_symlink() or not dump.is_file() or dump.stat().st_size != db['bytes'] or db['bytes'] < 1000:
        raise EventError('invalid_paired_dump')
    with dump.open('rb') as stream:
        if hashlib.file_digest(stream, 'sha256').hexdigest() != db['sha256']:
            raise EventError('backup_checksum_changed')
    for name, photo in manifest['images'].items():
        if not re.fullmatch(r'[a-f0-9-]{36}/(?:[a-f0-9]{64}|[.]retired-at)', name):
            raise EventError('invalid_snapshot_file')
        asset = snapshot / 'images' / name
        if (asset.is_symlink() or asset.parent.is_symlink() or not asset.is_file()
                or asset.stat().st_size != photo['bytes']):
            raise EventError('incomplete_photo_snapshot')


def check_database(poll):
    poll.command(['docker', 'exec', 'pocketbook-catalog-postgres', 'pg_isready', '-q'])


def finish_release(poll, previous, boundary, sha, run_id, image):
    state = verified_state(poll, sha, run_id, exact_run=True)
    if state['image'] != image:
        raise EventError('transaction_image_mismatch')
    if runtime_boundary(poll.inspect(poll.APP)) != boundary:
        raise EventError('runtime_configuration_changed')
    check_database(poll)
    poll.command(['curl', '--silent', '--fail', '--retry', '2', '--max-time', '10',
                  'https://pocketbook.pigs0516.com/api/health'])
    # The shared deployer writes a minimal receipt. Retain the storage and backup metadata.
    merged = {**previous, **state, 'deployment_source': 'verified_github_event'}
    poll.atomic_write(poll.STATE / 'deployed.json', json.dumps(merged) + chr(10))
    return merged


def verified_state(poll, sha, run_id, *, exact_run):
    state = json.loads((poll.STATE / 'deployed.json').read_text())
    if state.get('sha') != sha:
        raise EventError('state_sha_mismatch')
    if type(state.get('run_id')) is not int or state['run_id'] <= 0:
        raise EventError('state_run_unknown')
    if exact_run and state['run_id'] != run_id:
        raise EventError('state_run_mismatch')
    app = poll.inspect(poll.APP)
    if (app.get('Image') != state.get('image')
            or (app.get('Config', {}).get('Labels') or {}).get(
                'org.opencontainers.image.revision') != sha):
        raise EventError('running_revision_mismatch')
    poll.health(state['image'])
    return state


def validate_event(event):
    run = event.get('workflow_run', {})
    if not all((event.get('action') == 'completed',
                event.get('repository', {}).get('full_name') == REPO,
                run.get('repository', {}).get('full_name') == REPO,
                run.get('head_repository', {}).get('full_name') == REPO,
                run.get('event') == 'push', run.get('head_branch') == BRANCH,
                run.get('path') == '.github/workflows/ci.yml',
                run.get('status') == 'completed', run.get('conclusion') == 'success',
                isinstance(run.get('head_sha'), str),
                SHA.fullmatch(run.get('head_sha', '')),
                type(run.get('id')) is int, run.get('id', 0) > 0)):
        raise EventError('untrusted_event')
    return run['head_sha'], run['id']


def deploy_locked(poll, sha, run_id):
    """Caller must hold the existing server-wide lock for this entire function."""
    if (poll.REPO != REPO or poll.CONFIG['branch'] != BRANCH
            or not SHA.fullmatch(sha) or type(run_id) is not int or run_id <= 0):
        raise EventError('invalid_project_or_target')
    api = poll.api
    canonical = api(f'actions/runs/{run_id}')
    if canonical.get('id') != run_id or not poll.verified_run(canonical, sha):
        raise EventError('canonical_run_mismatch')
    if api('commits/' + BRANCH)['sha'] != sha:
        raise EventError('superseded')

    def pinned_api(endpoint, **kwargs):
        if endpoint.startswith('actions/workflows/'):
            return {'workflow_runs': [canonical]}
        if endpoint.startswith('commits/'):
            result = api(endpoint, **kwargs)
            if result['sha'] != sha:
                raise EventError('superseded')
            return result
        return api(endpoint, **kwargs)

    previous = json.loads((poll.STATE / 'deployed.json').read_text())
    if (poll.STATE / 'in-progress').exists():
        raise EventError('recovery_required')
    running = poll.inspect(poll.APP)
    if (running['Image'] != previous['image'] or not running['State']['Running']
            or running['Config']['Labels'].get('org.opencontainers.image.revision') != previous['sha']):
        raise EventError('unexpected_baseline')
    boundary = runtime_boundary(running)
    check_database(poll)
    if previous['sha'] != sha:
        verify_backup()
    replace_app = poll.replace_app
    verified = None

    def verified_replace(old, new, write_environment, switch, check_health, finish):
        def verified_finish():
            nonlocal verified
            finish()
            verified = finish_release(poll, previous, boundary, sha, run_id, new)

        # Keep final verification inside the existing rollback transaction.
        return replace_app(old, new, write_environment, switch, check_health, verified_finish)

    poll.api = pinned_api
    poll.replace_app = verified_replace
    try:
        status = poll.poll()
    finally:
        poll.api = api
        poll.replace_app = replace_app
    if status not in ('deployed_' + sha, 'unchanged'):
        raise EventError('not_deployed:' + status)
    state = None
    try:
        state = verified if status != 'unchanged' else verified_state(poll, sha, run_id, exact_run=False)
        if state is None:
            raise EventError('missing_transaction_verification')
    except Exception as error:
        # A duplicate did not change the deployment, so there is no new transaction to undo.
        poll.atomic_write(poll.STATE / 'in-progress', json.dumps({
            'status': 'rollback_required', 'sha': sha, 'requested_run_id': run_id,
            'previous': previous, 'observed': state}) + '\n')
        reason = str(error) if isinstance(error, (EventError, poll.DeployError)) else type(error).__name__
        raise EventError('rollback_required:' + reason) from error
    return {'status': 'verified' if state['run_id'] == run_id else 'already_deployed',
            'sha': sha, 'requested_run_id': run_id, 'deployed_run_id': state['run_id'],
            'artifact_run_id': state['run_id'], 'image': state['image']}


def execute(poll, sha, run_id, lock_path, expected_lock_identity):
    import fcntl
    descriptor = os.open(lock_path, os.O_RDWR | os.O_NOFOLLOW)
    try:
        metadata = os.fstat(descriptor)
        if (not stat.S_ISREG(metadata.st_mode) or metadata.st_uid != 0
                or stat.S_IMODE(metadata.st_mode) != 0o600 or metadata.st_nlink != 1
                or (metadata.st_dev, metadata.st_ino) != expected_lock_identity):
            raise EventError('unsafe_lock')
        deadline = time.monotonic() + 60
        while True:
            try:
                fcntl.flock(descriptor, fcntl.LOCK_EX | fcntl.LOCK_NB)
                break
            except BlockingIOError as error:
                remaining = deadline - time.monotonic()
                if remaining <= 0:
                    raise EventError('lock_timeout') from error
                time.sleep(min(1, remaining))
        return deploy_locked(poll, sha, run_id)
    finally:
        os.close(descriptor)
