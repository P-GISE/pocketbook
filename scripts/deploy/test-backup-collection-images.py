"""Verify paired backups remain independently restorable after live file deletion."""
import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import time
import unittest

spec = importlib.util.spec_from_file_location('backup_images', Path(__file__).with_name('backup-collection-images.py'))
backup = importlib.util.module_from_spec(spec)
spec.loader.exec_module(backup)


class SnapshotTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.base = Path(self.temp.name)
        self.root = self.base / 'live'
        self.root.mkdir()
        self.owner = self.root / '01234567-89ab-cdef-0123-456789abcdef'
        self.owner.mkdir()
        self.content = b'original immutable photo'
        self.photo = self.owner / hashlib.sha256(self.content).hexdigest()
        self.photo.write_bytes(self.content)
        self.dump = self.base / 'catalog-postgres-test.dump'
        self.dump.write_bytes(b'PGDMP' + b'backup' * 300)
        self.destination = self.base / 'backups'

    def create(self):
        return Path(backup.snapshot(self.root, self.dump, self.destination)['snapshot'])

    def test_database_and_photos_survive_original_deletion(self):
        (self.owner / '.upload-pending').write_bytes(b'incomplete')
        final = self.create()
        manifest = json.loads((final / 'manifest.json').read_text())
        self.assertEqual(len(manifest['images']), 1)
        stored = final / 'images' / self.owner.name / self.photo.name
        self.assertEqual(stored.stat().st_ino, self.photo.stat().st_ino)
        self.photo.unlink()
        self.dump.unlink()
        self.assertEqual(stored.read_bytes(), self.content)
        restored_dump = final / manifest['database']['file']
        self.assertEqual(backup.digest(restored_dump), manifest['database']['sha256'])

    def test_corrupt_photo_fails_without_publishing_partial_backup(self):
        self.photo.write_bytes(b'corrupt')
        with self.assertRaisesRegex(ValueError, 'image_checksum_mismatch'):
            self.create()
        self.assertEqual(list(self.destination.iterdir()), [])

    def test_symlink_photo_and_root_are_rejected(self):
        self.photo.unlink()
        self.photo.symlink_to(self.dump)
        with self.assertRaisesRegex(ValueError, 'unsafe_image_file'):
            self.create()
        alias = self.base / 'alias'
        alias.symlink_to(self.root, target_is_directory=True)
        with self.assertRaisesRegex(ValueError, 'unsafe_snapshot_path'):
            backup.snapshot(alias, self.dump, self.destination)

    def test_overlapping_destination_is_rejected(self):
        with self.assertRaisesRegex(ValueError, 'overlaps'):
            backup.snapshot(self.root, self.dump, self.root / 'snapshots')

    def test_retention_removes_only_old_completed_snapshots(self):
        old = self.create()
        manifest = json.loads((old / 'manifest.json').read_text())
        manifest['created_at'] = time.time() - 4 * 86400
        (old / 'manifest.json').write_text(json.dumps(manifest))
        pending = self.destination / '.pending-unfinished'
        pending.mkdir()
        final = self.create()
        self.assertFalse(old.exists())
        self.assertTrue(pending.exists())
        self.assertTrue(final.exists())
        self.assertEqual(self.photo.read_bytes(), self.content)


if __name__ == '__main__':
    unittest.main(verbosity=2)
