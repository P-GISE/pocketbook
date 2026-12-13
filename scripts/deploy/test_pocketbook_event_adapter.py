import copy
import hashlib
import json
from pathlib import Path
import tempfile
import time
import unittest
from unittest.mock import Mock, patch

import pocketbook_event_adapter as adapter


def application():
    return dict(HostConfig={'Memory': 1024**3, 'ReadonlyRootfs': True, 'PortBindings': {}},
                Config={'Env': ['A=one', 'B=two']}, NetworkSettings={'Networks': {'db': {}}},
                Mounts=[dict(Destination='/app/private/collection-images', Type='bind',
                             Source='/var/lib/pocketbook-collection-images', RW=True)])


class StorageTests(unittest.TestCase):
    def test_storage_is_required_and_configuration_changes_are_detected(self):
        row = application()
        original = adapter.runtime_boundary(row)
        row['Config']['Env'].reverse()
        self.assertEqual(adapter.runtime_boundary(row), original)
        row['Config']['Env'][0] = 'B=changed'
        self.assertNotEqual(adapter.runtime_boundary(row), original)
        for bad in ([], [dict(row['Mounts'][0], RW=False)], [dict(row['Mounts'][0], Source='/tmp/other')]):
            with self.assertRaises(adapter.EventError):
                adapter.runtime_boundary(dict(row, Mounts=bad))

    def test_paired_backup_must_be_recent_and_complete(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            snapshot = root / 'images-test'
            (snapshot / 'images').mkdir(parents=True)
            (snapshot / 'database').mkdir()
            dump = snapshot / 'database' / 'test.dump'
            dump.write_bytes(b'x' * 1024)
            manifest = dict(version=1, created_at=time.time(), images={}, database={
                'file': 'database/test.dump', 'bytes': 1024, 'sha256': hashlib.sha256(dump.read_bytes()).hexdigest()})
            meta = snapshot / 'manifest.json'
            meta.write_text(json.dumps(manifest))
            adapter.verify_backup(root)
            meta.write_text(json.dumps(dict(manifest, created_at=time.time() - 27 * 3600)))
            with self.assertRaises(adapter.EventError):
                adapter.verify_backup(root)
            meta.write_text(json.dumps(manifest))
            dump.write_bytes(b'y' * 1024)
            with self.assertRaises(adapter.EventError):
                adapter.verify_backup(root)

    def test_metadata_survives_success_and_drift_raises_inside_transaction(self):
        with tempfile.TemporaryDirectory() as folder:
            poll = Mock(STATE=Path(folder), APP='app')
            previous = {'sha': 'a' * 40, 'database': {'type': 'postgresql'}, 'image': 'old'}
            target = 'b' * 40
            row = application()
            poll.inspect.return_value = row
            poll.atomic_write.side_effect = lambda path, text: path.write_text(text)
            receipt = poll.STATE / 'deployed.json'
            receipt.write_text(json.dumps(dict(sha=target, image='new', run_id=9)))
            boundary = adapter.runtime_boundary(row)
            with patch.object(adapter, 'verified_state', return_value=dict(sha=target, image='new', run_id=9)):
                adapter.finish_release(poll, previous, boundary, target, 9, 'new')
                self.assertEqual(json.loads(receipt.read_text())['database'], previous['database'])
                changed = copy.deepcopy(row)
                changed['HostConfig']['Memory'] //= 2
                poll.inspect.return_value = changed
                with self.assertRaises(adapter.EventError):
                    adapter.finish_release(poll, previous, boundary, target, 9, 'new')
