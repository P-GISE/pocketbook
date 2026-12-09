"""Pair an immutable image snapshot with a completed PostgreSQL dump."""
import argparse
import datetime
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import stat
import time
import uuid

OWNER = re.compile(r'[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}')
HASH = re.compile(r'[a-f0-9]{64}')


def digest(path):
    result = hashlib.sha256()
    with path.open('rb') as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b''):
            result.update(block)
    return result.hexdigest()


def snapshot(root, dump, destination, retention_days=3):
    if any(Path(p).is_symlink() for p in (root, dump, destination)):
        raise ValueError('unsafe_snapshot_path')
    root, dump, destination = (Path(p).resolve() for p in (root, dump, destination))
    if root == destination or root in destination.parents or destination in root.parents:
        raise ValueError('snapshot_directory_overlaps_image_directory')
    if not root.is_dir() or not dump.is_file() or dump.stat().st_size < 1000:
        raise ValueError('image_root_or_dump_missing')
    destination.mkdir(mode=0o700, parents=True, exist_ok=True)
    stamp = datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%S')
    suffix = stamp + '-' + uuid.uuid4().hex
    temporary = destination / ('.pending-' + suffix)
    final = destination / ('images-' + suffix)
    temporary.mkdir(mode=0o700)
    manifest = {'version': 1, 'created_at': time.time(), 'database': {}, 'images': {}}
    try:
        database = temporary / 'database'
        database.mkdir(mode=0o700)
        os.link(dump, database / dump.name)
        manifest['database'] = {'file': 'database/' + dump.name, 'bytes': dump.stat().st_size, 'sha256': digest(dump)}
        images = temporary / 'images'
        images.mkdir(mode=0o700)
        for owner in root.iterdir():
            if owner.is_symlink() or not OWNER.fullmatch(owner.name) or not owner.is_dir():
                raise ValueError('unsafe_image_owner_directory')
            target = images / owner.name
            target.mkdir(mode=0o700)
            for photo in owner.iterdir():
                if photo.name.startswith(('.upload-', '.retire-')):
                    continue
                info = photo.lstat()
                if not stat.S_ISREG(info.st_mode) or not (HASH.fullmatch(photo.name) or photo.name == '.retired-at'):
                    raise ValueError('unsafe_image_file')
                os.link(photo, target / photo.name)
                relative = owner.name + '/' + photo.name
                checksum = digest(target / photo.name)
                if HASH.fullmatch(photo.name) and checksum != photo.name:
                    raise ValueError('image_checksum_mismatch')
                manifest['images'][relative] = {'bytes': info.st_size, 'sha256': checksum}
        (temporary / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
        os.replace(temporary, final)
        for previous in destination.glob('images-*'):
            if previous == final or previous.is_symlink() or previous.parent.resolve() != destination:
                continue
            metadata = previous / 'manifest.json'
            if metadata.is_file() and json.loads(metadata.read_text()).get('created_at', time.time()) < time.time() - retention_days * 86400:
                shutil.rmtree(previous)
        return {'snapshot': str(final), 'images': len(manifest['images']), 'database_sha256': manifest['database']['sha256']}
    except BaseException:
        if temporary.exists() and temporary.resolve().parent == destination:
            shutil.rmtree(temporary)
        raise


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--root', default='/var/lib/pocketbook-collection-images')
    parser.add_argument('--database-dump')
    parser.add_argument('--dump-directory', default='/var/backups/pocketbook-catalog')
    parser.add_argument('--destination', default='/var/backups/pocketbook-collection-images')
    args = parser.parse_args()
    dump = Path(args.database_dump) if args.database_dump else max(Path(args.dump_directory).glob('catalog-postgres-*.dump'), key=lambda p: p.stat().st_mtime)
    print(json.dumps(snapshot(args.root, dump, args.destination)))


if __name__ == '__main__':
    main()
