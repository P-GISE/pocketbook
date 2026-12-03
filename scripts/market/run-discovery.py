"""Run reviewed public-source discovery on QA; never publish prices or deploy code."""
import argparse
import contextlib
import datetime
import fcntl
import hashlib
import json
import os
import pathlib
import signal
import subprocess
import sys
import tempfile
import time


SCRIPT_ROOT = pathlib.Path(__file__).resolve().parent
SCRIPTS = {'foilcity': 'discover-foilcity.py'}
HELD_SOURCES = {'fullcomp': 'bulk_permission_unconfirmed', 'clutch': 'merchant_crawling_restricted'}
MAX_LOG_BYTES = 1024 * 1024


def utc_now():
    return datetime.datetime.now(datetime.timezone.utc)


def atomic_json(path, value):
    fd, temporary = tempfile.mkstemp(prefix='.' + path.name, dir=path.parent)
    try:
        with os.fdopen(fd, 'w', encoding='utf-8') as stream:
            json.dump(value, stream, ensure_ascii=False, indent=2)
            stream.write('\n')
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary, path)
    finally:
        pathlib.Path(temporary).unlink(missing_ok=True)


@contextlib.contextmanager
def acquire_lock(path):
    with path.open('a') as stream:
        fcntl.flock(stream, fcntl.LOCK_EX | fcntl.LOCK_NB)
        yield


def check_report(path, source, attempt_started):
    if path.is_symlink() or not path.is_file() or path.stat().st_size > 16 * 1024 * 1024:
        raise ValueError('Invalid report file')
    if path.stat().st_mtime < attempt_started.timestamp() - 1:
        raise ValueError('Report was not written by this run')
    raw = path.read_bytes()
    report = json.loads(raw)
    if not isinstance(report, dict) or not isinstance(report.get('observedAt'), str):
        raise ValueError('Source report and observation must be typed')
    observed = datetime.datetime.fromisoformat(report['observedAt'].replace('Z', '+00:00'))
    if observed.tzinfo is None:
        raise ValueError('Observation timezone required')
    age = (utc_now() - observed).total_seconds()
    if (report['source'] != source or report['status'] != 'complete' or
            type(report['candidateCount']) is not int or report['candidateCount'] < 0 or
            not -300 <= age <= 48 * 3600):
        raise ValueError('Incomplete or stale source report')
    return report, hashlib.sha256(raw).hexdigest()


def run_one(source, workspace, coverage, pocket, timeout=1800):
    if source not in SCRIPTS and source not in HELD_SOURCES:
        raise ValueError('Unreviewed discovery source')
    directory = workspace / source
    if directory.is_symlink():
        raise ValueError('Source workspace cannot be a symlink')
    directory.mkdir(exist_ok=True)
    if directory.resolve().parent != workspace.resolve():
        raise ValueError('Source workspace escaped root')
    if source in HELD_SOURCES:
        result = {'source': source, 'status': 'held', 'reason': HELD_SOURCES[source],
                  'finishedAt': utc_now().isoformat()}
        atomic_json(directory / 'last-attempt.json', result)
        return result
    report_path = directory / 'report.json'
    if report_path.is_symlink():
        raise ValueError('Report cannot be a symlink')
    report_path.unlink(missing_ok=True)
    started = utc_now()
    result = {'source': source, 'startedAt': started.isoformat(), 'status': 'source_failed'}
    argv = [sys.executable, str(SCRIPT_ROOT / SCRIPTS[source]),
            '--work-dir', str(directory), '--coverage', str(coverage),
            '--pocket-exclusion', str(pocket), '--report', str(report_path)]
    primary = workspace / 'input' / 'english-primary-index.json'
    if not primary.is_file() or not primary.resolve().is_relative_to(workspace.resolve()):
        raise ValueError('Reviewed English primary index required')
    argv.extend(['--primary-index', str(primary)])
    approved = workspace / 'input' / 'foilcity-approved-map.json'
    if approved.exists():
        if approved.is_symlink() or not approved.is_file() or not approved.resolve().is_relative_to(workspace.resolve()):
            raise ValueError('Approved map must be a regular workspace input')
        argv.extend(['--approved-map', str(approved)])
    process = None
    try:
        with (directory / 'last-attempt.log').open('wb') as log:
            process = subprocess.Popen(argv, stdin=subprocess.DEVNULL, stdout=log,
                                       stderr=subprocess.STDOUT, start_new_session=True)
            deadline = time.monotonic() + timeout
            while process.poll() is None:
                if time.monotonic() >= deadline:
                    result['status'] = 'timed_out'
                    break
                if log.tell() > MAX_LOG_BYTES:
                    result['status'] = 'output_limit'
                    break
                time.sleep(0.1)
            if process.poll() is None:
                os.killpg(process.pid, signal.SIGKILL)
            code = process.wait()
            if log.tell() > MAX_LOG_BYTES:
                result['status'] = 'output_limit'
            elif code == 0:
                report, digest = check_report(report_path, source, started)
                atomic_json(directory / 'last-success.json', report)
                result.update(status='complete', candidateCount=report['candidateCount'],
                              observedAt=report['observedAt'], reportSha256=digest)
            result['exitCode'] = code
    except (OSError, ValueError, KeyError, TypeError):
        result['status'] = 'invalid_report' if process is not None else 'spawn_failed'
    finally:
        if process is not None and process.poll() is None:
            os.killpg(process.pid, signal.SIGKILL)
            process.wait()
    result['finishedAt'] = utc_now().isoformat()
    atomic_json(directory / 'last-attempt.json', result)
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--workspace', type=pathlib.Path, required=True)
    parser.add_argument('--coverage', type=pathlib.Path, required=True)
    parser.add_argument('--pocket-exclusion', type=pathlib.Path, required=True)
    parser.add_argument('--sources', nargs='+', choices=[*SCRIPTS, *HELD_SOURCES], default=list(SCRIPTS))
    args = parser.parse_args()
    root = args.workspace.resolve()
    root.mkdir(parents=True, exist_ok=True)
    for path in [args.coverage, args.pocket_exclusion]:
        if not path.is_file() or not path.resolve().is_relative_to(root):
            parser.error('Input files must exist inside the QA workspace')
    try:
        with acquire_lock(root / 'discovery.lock'):
            results = []
            for source in dict.fromkeys(args.sources):
                results.append(run_one(source, root, args.coverage.resolve(), args.pocket_exclusion.resolve()))
                atomic_json(root / 'state.json', {'updatedAt': utc_now().isoformat(),
                            'purpose': 'discovery_only_not_production_prices', 'results': results})
            print(json.dumps({'results': results}))
            return 0 if all(r['status'] == 'complete' for r in results) else 1
    except BlockingIOError:
        print(json.dumps({'status': 'already_running'}))
        return 0


if __name__ == '__main__':
    raise SystemExit(main())
