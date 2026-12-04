"""Real CPU ONNX parity and artifact boundary regression tests; no torch dependency."""
import base64
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

try:
    import numpy as np
except ModuleNotFoundError:
    np = None

SCRIPT = Path(__file__).resolve().parents[1] / 'scripts' / 'verify-card-scratch-onnx.py'
MODEL = base64.b64decode('CAo6iAIKIwoGaW1hZ2VzEgZwb29sZWQiEUdsb2JhbEF2ZXJhZ2VQb29sCiQKBnBvb2xlZBIEZmxhdCIHRmxhdHRlbioLCgRheGlzGAGgAQIKNgoEZmxhdBIEbWVhbiIKUmVkdWNlTWVhbioLCgRheGVzQAGgAQcqDwoIa2VlcGRpbXMYAaABAgoZCgRtZWFuCgRiaWFzEgZsb2dpdHMiA1N1YhIQc29mdHdhcmUtZml4dHVyZSoQCAEQASIEAAAAP0IEYmlhc1olCgZpbWFnZXMSGwoZCAESFQoHEgViYXRjaAoCCAMKAghACgIIQGIdCgZsb2dpdHMSEwoRCAESDQoHEgViYXRjaAoCCAFCBAoAEBE=')


def write_json(path, value):
    path.write_text(json.dumps(value), encoding='utf-8')


def manifest(root):
    entries = []
    for file in sorted(root.iterdir()):
        if file.name != 'transfer-manifest.json' and file.is_file():
            data = file.read_bytes()
            entries.append({'file': file.name, 'sha256': hashlib.sha256(data).hexdigest(), 'bytes': len(data)})
    write_json(root / 'transfer-manifest.json', {'schemaVersion': 1, 'files': entries})


@unittest.skipUnless(np is not None and importlib.util.find_spec('onnxruntime') is not None, 'real CPU parity tests require numpy and onnxruntime')
class OnnxParityTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not SCRIPT.is_file():
            raise AssertionError('CPU ONNX artifact verifier is not implemented')
        spec = importlib.util.spec_from_file_location('card_scratch_onnx_verifier', SCRIPT)
        cls.verifier = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.verifier)

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name) / 'artifacts'
        self.root.mkdir()
        self.output = Path(self.temp.name) / 'report.json'
        (self.root / 'model.onnx').write_bytes(MODEL)
        # 70 rows exercise the final partial batch after the first 64.
        self.labels = [0, 1] * 35
        pixels = np.array([0, 255] * 35, dtype=np.uint8)
        np.save(self.root / 'test-inputs.npy', np.broadcast_to(pixels[:, None, None, None], (70, 64, 64, 3)), allow_pickle=False)
        self.predictions = {'labels': self.labels, 'logits': [-0.5, 0.5] * 35}
        self.run = {'schemaVersion': 1, 'selection': {'onnxSha256': hashlib.sha256(MODEL).hexdigest()},
                    'test': {'crops': 70, 'confusion': {'tp': 35, 'fn': 0, 'fp': 0, 'tn': 35}}}
        self.save()

    def save(self):
        write_json(self.root / 'run.json', self.run)
        write_json(self.root / 'test-predictions.json', self.predictions)
        manifest(self.root)

    def verify(self):
        return self.verifier.verify(self.root, self.output)

    def rejected(self, reason):
        with self.assertRaisesRegex(ValueError, reason):
            self.verify()
        self.assertFalse(self.output.exists())

    def test_real_cpu_batches_preserve_confusion_and_never_enable_release(self):
        report = self.verify()
        self.assertTrue(report['parityPassed'])
        self.assertEqual(report['cpu']['confusion'], {'tp': 35, 'fn': 0, 'fp': 0, 'tn': 35})
        self.assertEqual(report['decisionMismatches'], 0)
        self.assertLess(report['maxAbsLogitDifference'], 1e-6)
        self.assertEqual(report['cpu']['batches'], 2)
        self.assertEqual(report['environment']['providersUsed'], ['CPUExecutionProvider'])
        self.assertEqual(report['environment']['intraOpThreads'], 1)
        self.assertFalse(report['releaseReady'])
        self.assertFalse(report['physicalAccuracyValidated'])
        self.assertIsNone(report['grade'])
        self.assertIsNone(report['pricing'])
        self.assertEqual(json.loads(self.output.read_text())['inputHashes']['model.onnx'], hashlib.sha256(MODEL).hexdigest())

    def test_decision_drift_is_reported_as_failed_parity(self):
        self.predictions['logits'][0] = 0.5
        self.run['test']['confusion'] = {'tp': 35, 'fn': 0, 'fp': 1, 'tn': 34}
        self.save()
        report = self.verify()
        self.assertFalse(report['parityPassed'])
        self.assertEqual(report['decisionMismatches'], 1)
        self.assertEqual(report['maxAbsLogitDifference'], 1.0)

    def test_hash_mismatch_rejects_modified_model(self):
        with (self.root / 'model.onnx').open('ab') as handle:
            handle.write(b'tampered')
        self.rejected('artifact_integrity_mismatch')

    def test_all_manifest_files_are_verified_not_only_required_inputs(self):
        extra = self.root / 'extra.txt'
        extra.write_text('original')
        manifest(self.root)
        extra.write_text('modified')
        self.rejected('artifact_integrity_mismatch')

    def test_missing_duplicate_and_traversal_manifest_entries_are_rejected(self):
        original = json.loads((self.root / 'transfer-manifest.json').read_text())
        mutations = [
            ({'schemaVersion': 1, 'files': original['files'][1:]}, 'required_artifacts_missing'),
            ({'schemaVersion': 1, 'files': original['files'] + [original['files'][0]]}, 'duplicate_manifest_file'),
            ({'schemaVersion': 1, 'files': [{'file': '../outside', 'sha256': '0' * 64, 'bytes': 1}]}, 'invalid_manifest_entry'),
            ({'schemaVersion': 1, 'files': [{'file': '/outside', 'sha256': '0' * 64, 'bytes': 1}]}, 'invalid_manifest_entry'),
        ]
        for value, reason in mutations:
            with self.subTest(reason=reason, value=value):
                write_json(self.root / 'transfer-manifest.json', value)
                self.rejected(reason)

    def test_run_selection_hash_must_match_actual_onnx(self):
        self.run['selection']['onnxSha256'] = '0' * 64
        self.save()
        self.rejected('selected_model_hash_mismatch')

    def test_npy_rejects_object_dtype_wrong_geometry_and_empty_inputs(self):
        for array in [np.zeros((70, 64, 64, 3), dtype=np.float32), np.zeros((70, 32, 64, 3), dtype=np.uint8),
                      np.empty((0, 64, 64, 3), dtype=np.uint8), np.array([{'unsafe': True}], dtype=object)]:
            with self.subTest(shape=array.shape, dtype=str(array.dtype)):
                np.save(self.root / 'test-inputs.npy', array)
                manifest(self.root)
                self.rejected('invalid_test_inputs')

    def test_npy_rejects_forged_huge_header_before_allocating(self):
        header = repr({'descr': '|u1', 'fortran_order': False, 'shape': (10**10, 64, 64, 3)}).encode() + b'\n'
        (self.root / 'test-inputs.npy').write_bytes(b'\x93NUMPY\x01\x00' + len(header).to_bytes(2, 'little') + header)
        manifest(self.root)
        self.rejected('invalid_test_inputs')

    def test_nonfinite_logits_invalid_labels_and_length_mismatch_are_rejected(self):
        for key, value in [('logits', [float('nan')] * 70), ('logits', [float('inf')] * 70),
                           ('labels', [2] * 70), ('labels', [True] * 70), ('labels', [0])]:
            with self.subTest(key=key, value=str(value[0])):
                self.predictions = {'labels': self.labels, 'logits': [-0.5, 0.5] * 35}
                self.predictions[key] = value
                self.save()
                self.rejected('invalid_predictions')

    def test_original_confusion_must_match_supplied_gpu_predictions(self):
        self.run['test']['confusion']['tp'] = 34
        self.save()
        self.rejected('reference_metrics_mismatch')

    def test_existing_report_is_not_overwritten(self):
        self.output.write_text('keep')
        with self.assertRaisesRegex(ValueError, 'new_output_required'):
            self.verify()
        self.assertEqual(self.output.read_text(), 'keep')

    def test_hard_linked_artifact_is_rejected(self):
        original = self.root / 'model.onnx'
        copy = Path(self.temp.name) / 'linked.onnx'
        try:
            os.link(original, copy)
        except OSError as error:
            self.skipTest(str(error))
        self.rejected('invalid_input_file')

    def test_symlinked_artifact_is_rejected(self):
        original = self.root / 'model.onnx'
        moved = Path(self.temp.name) / 'outside.onnx'
        original.replace(moved)
        try:
            original.symlink_to(moved)
        except OSError as error:
            self.skipTest(str(error))
        self.rejected('symlink_not_allowed')

    def test_nonfinite_cpu_output_is_rejected(self):
        # Replace the fixture model's finite 0.5 initializer with a NaN bias.
        model = MODEL.replace(b'\x22\x04\x00\x00\x00\x3f', b'\x22\x04\x00\x00\xc0\x7f')
        self.assertNotEqual(model, MODEL)
        (self.root / 'model.onnx').write_bytes(model)
        self.run['selection']['onnxSha256'] = hashlib.sha256(model).hexdigest()
        self.save()
        self.rejected('invalid_cpu_logits')

    def test_manifest_rejects_declared_oversize_without_allocating(self):
        value = json.loads((self.root / 'transfer-manifest.json').read_text())
        value['files'][0]['bytes'] = 10**12
        write_json(self.root / 'transfer-manifest.json', value)
        self.rejected('invalid_manifest_entry')

    def test_directory_artifact_is_rejected_without_opening(self):
        original = self.root / 'model.onnx'
        original.unlink()
        original.mkdir()
        self.rejected('invalid_input_file')

    def test_fifo_artifact_is_rejected_without_blocking(self):
        if not hasattr(os, 'mkfifo'):
            self.skipTest('FIFO test requires POSIX')
        original = self.root / 'model.onnx'
        original.unlink()
        os.mkfifo(original)
        self.rejected('invalid_input_file')

    def test_cli_invalid_input_exits_without_creating_report(self):
        (self.root / 'model.onnx').write_bytes(b'invalid')
        result = subprocess.run([sys.executable, str(SCRIPT), str(self.root), str(self.output)], capture_output=True, text=True)
        self.assertEqual(result.returncode, 1)
        self.assertFalse(self.output.exists())
        self.assertNotIn(str(self.root), result.stderr)
        self.assertIn('artifact_integrity_mismatch', result.stderr)


class CoreArtifactTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        spec = importlib.util.spec_from_file_location('card_scratch_onnx_core', SCRIPT)
        cls.verifier = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.verifier)

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        for filename, data in [('model.onnx', MODEL), ('run.json', b'{}'), ('test-inputs.npy', b'not-loaded'), ('test-predictions.json', b'{}')]:
            (self.root / filename).write_bytes(data)
        manifest(self.root)

    def test_manifest_checks_bytes_and_hashes_before_native_dependencies(self):
        blobs, hashes = self.verifier.checked_artifacts(self.root)
        self.assertEqual(blobs['model.onnx'], MODEL)
        self.assertEqual(set(hashes), {'model.onnx', 'run.json', 'test-inputs.npy', 'test-predictions.json', 'transfer-manifest.json'})
        (self.root / 'model.onnx').write_bytes(b'tampered')
        with self.assertRaisesRegex(ValueError, 'artifact_integrity_mismatch'):
            self.verifier.checked_artifacts(self.root)

    def test_path_escape_and_duplicate_entries_fail_before_native_dependencies(self):
        value = json.loads((self.root / 'transfer-manifest.json').read_text())
        write_json(self.root / 'transfer-manifest.json', {'schemaVersion': 1, 'files': value['files'] + [value['files'][0]]})
        with self.assertRaisesRegex(ValueError, 'duplicate_manifest_file'):
            self.verifier.checked_artifacts(self.root)
        value['files'][0]['file'] = '../secret'
        write_json(self.root / 'transfer-manifest.json', value)
        with self.assertRaisesRegex(ValueError, 'invalid_manifest_entry'):
            self.verifier.checked_artifacts(self.root)

    def test_reader_rejects_oversized_regular_file_before_loading(self):
        filename = self.root / 'bounded.txt'
        filename.write_bytes(b'12345')
        with self.assertRaisesRegex(ValueError, 'invalid_input_file'):
            self.verifier.read_bounded(filename, 4)
        self.assertEqual(self.verifier.read_bounded(filename, 5), b'12345')

    def test_existing_output_is_preserved_before_native_dependencies(self):
        output = self.root / 'keep.json'
        output.write_text('keep')
        with self.assertRaisesRegex(ValueError, 'new_output_required'):
            self.verifier.verify(self.root, output)
        self.assertEqual(output.read_text(), 'keep')

if __name__ == '__main__':
    unittest.main()



