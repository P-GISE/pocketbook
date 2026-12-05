#!/usr/bin/env python3
"""Verify transferred scratch research artifacts and compare GPU logits with own-server ONNX CPU execution."""
import argparse
import ast
import hashlib
import io
import json
import math
import os
from pathlib import Path
import platform
import re
import stat
import sys
import time

REQUIRED = {'run.json', 'model.onnx', 'test-inputs.npy', 'test-predictions.json'}
LIMITS = {'run.json': 16 << 20, 'model.onnx': 32 << 20, 'test-inputs.npy': 500 << 20,
          'test-predictions.json': 32 << 20, 'transfer-manifest.json': 1 << 20}
PARITY_TOLERANCE = 1e-4


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def no_links(path):
    for part in (path, *path.parents):
        require(not part.is_symlink() and not (hasattr(part, 'is_junction') and part.is_junction()), 'symlink_not_allowed')


def read_bounded(path, limit):
    no_links(path)
    before = path.stat()
    require(stat.S_ISREG(before.st_mode) and before.st_nlink == 1 and 0 < before.st_size <= limit, 'invalid_input_file')
    descriptor = os.open(path, os.O_RDONLY | getattr(os, 'O_NOFOLLOW', 0) | getattr(os, 'O_NONBLOCK', 0) | getattr(os, 'O_BINARY', 0))
    with os.fdopen(descriptor, 'rb') as handle:
        opened = os.fstat(handle.fileno())
        require((opened.st_dev, opened.st_ino, opened.st_size, opened.st_mtime_ns) ==
                (before.st_dev, before.st_ino, before.st_size, before.st_mtime_ns) and stat.S_ISREG(opened.st_mode) and opened.st_nlink == 1, 'input_changed')
        data = handle.read(before.st_size + 1)
        after = os.fstat(handle.fileno())
        named = path.lstat()
        require(len(data) == before.st_size and after.st_nlink == 1 and
                (after.st_dev, after.st_ino, after.st_size, after.st_mtime_ns) ==
                (named.st_dev, named.st_ino, named.st_size, named.st_mtime_ns) ==
                (before.st_dev, before.st_ino, before.st_size, before.st_mtime_ns), 'input_changed')
    return data


def parse_json(data, reason):
    def unique_pairs(pairs):
        result = {}
        for key, value in pairs:
            require(key not in result, reason)
            result[key] = value
        return result
    def invalid_constant(_):
        raise ValueError(reason)
    try:
        return json.loads(data, object_pairs_hook=unique_pairs, parse_constant=invalid_constant)
    except (UnicodeError, json.JSONDecodeError):
        raise ValueError(reason) from None


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def checked_artifacts(root):
    raw_manifest = read_bounded(root / 'transfer-manifest.json', LIMITS['transfer-manifest.json'])
    manifest = parse_json(raw_manifest, 'invalid_transfer_manifest')
    require(isinstance(manifest, dict) and manifest.get('schemaVersion') == 1 and isinstance(manifest.get('files'), list)
            and 0 < len(manifest['files']) <= 32, 'invalid_transfer_manifest')
    names, total = set(), 0
    for entry in manifest['files']:
        require(isinstance(entry, dict) and isinstance(entry.get('file'), str) and
                re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9._-]{0,199}', entry['file']) is not None and
                entry['file'] != 'transfer-manifest.json' and isinstance(entry.get('sha256'), str) and
                re.fullmatch(r'[a-f0-9]{64}', entry['sha256']) is not None and type(entry.get('bytes')) is int and
                0 < entry['bytes'] <= LIMITS.get(entry['file'], 8 << 20), 'invalid_manifest_entry')
        require(entry['file'] not in names, 'duplicate_manifest_file')
        names.add(entry['file'])
        total += entry['bytes']
    require(REQUIRED <= names, 'required_artifacts_missing')
    require(total <= 512 << 20, 'artifact_total_limit')
    blobs, hashes = {}, {'transfer-manifest.json': sha256(raw_manifest)}
    for entry in manifest['files']:
        data = read_bounded(root / entry['file'], LIMITS.get(entry['file'], 8 << 20))
        value = sha256(data)
        require(len(data) == entry['bytes'] and value == entry['sha256'], 'artifact_integrity_mismatch')
        hashes[entry['file']] = value
        if entry['file'] in REQUIRED:
            blobs[entry['file']] = data
    return blobs, hashes


def checked_inputs(data):
    import numpy as np
    require(data[:6] == b'\x93NUMPY' and data[6:8] in (b'\x01\x00', b'\x02\x00'), 'invalid_test_inputs')
    width = 2 if data[6] == 1 else 4
    header_length = int.from_bytes(data[8:8 + width], 'little')
    offset = 8 + width + header_length
    require(0 < header_length <= 10000 and offset <= len(data), 'invalid_test_inputs')
    try:
        header = ast.literal_eval(data[8 + width:offset].decode('latin1'))
    except (SyntaxError, ValueError, UnicodeError):
        raise ValueError('invalid_test_inputs') from None
    require(isinstance(header, dict) and header.get('descr') == '|u1' and header.get('fortran_order') is False, 'invalid_test_inputs')
    shape = header.get('shape')
    require(isinstance(shape, tuple) and len(shape) == 4 and all(type(n) is int for n in shape) and
            0 < shape[0] <= 40000 and shape[1:] == (64, 64, 3) and len(data) - offset == math.prod(shape), 'invalid_test_inputs')
    # Validate allocation size and dtype before invoking the NPY loader; never allow pickle.
    array = np.load(io.BytesIO(data), allow_pickle=False)
    require(array.dtype == np.uint8 and array.shape == shape, 'invalid_test_inputs')
    return array


def confusion(labels, logits):
    counts = {'tp': 0, 'fn': 0, 'fp': 0, 'tn': 0}
    for truth, score in zip(labels, logits):
        counts[('tp' if score >= 0 else 'fn') if truth else ('fp' if score >= 0 else 'tn')] += 1
    return counts


def verify(artifact_directory, new_report):
    started = time.monotonic()
    root, output = (Path(os.path.abspath(p)) for p in (artifact_directory, new_report))
    no_links(root)
    require(root.is_dir(), 'artifact_directory_required')
    no_links(output.parent)
    require(output.parent.is_dir() and not os.path.lexists(output), 'new_output_required')
    blobs, hashes = checked_artifacts(root)
    run = parse_json(blobs['run.json'], 'invalid_run_report')
    require(isinstance(run, dict) and run.get('schemaVersion') == 1 and isinstance(run.get('selection'), dict), 'invalid_run_report')
    require(run['selection'].get('onnxSha256') == hashes['model.onnx'], 'selected_model_hash_mismatch')
    inputs = checked_inputs(blobs['test-inputs.npy'])
    predictions = parse_json(blobs['test-predictions.json'], 'invalid_predictions')
    require(isinstance(predictions, dict) and isinstance(predictions.get('labels'), list) and isinstance(predictions.get('logits'), list), 'invalid_predictions')
    labels, reference = predictions['labels'], predictions['logits']
    require(len(labels) == len(reference) == len(inputs) and
            all(type(value) in (int, float) and value in (0, 1) for value in labels) and
            all(type(value) in (int, float) and math.isfinite(value) for value in reference), 'invalid_predictions')
    reference_confusion = confusion(labels, reference)
    original = run.get('test')
    require(isinstance(original, dict) and original.get('crops') == len(inputs) and original.get('confusion') == reference_confusion, 'reference_metrics_mismatch')

    import numpy as np
    import onnxruntime as ort
    options = ort.SessionOptions()
    options.intra_op_num_threads = 1
    options.inter_op_num_threads = 1
    session = ort.InferenceSession(blobs['model.onnx'], sess_options=options, providers=['CPUExecutionProvider'])
    require(session.get_providers() == ['CPUExecutionProvider'], 'cpu_provider_required')
    metadata = session.get_inputs()
    require(len(metadata) == 1 and metadata[0].name == 'images' and metadata[0].type == 'tensor(float)' and
            metadata[0].shape[1:] == [3, 64, 64] and len(session.get_outputs()) == 1 and session.get_outputs()[0].name == 'logits', 'invalid_model_interface')
    inferred, batches = [], 0
    infer_started = time.monotonic()
    for start in range(0, len(inputs), 64):
        require(time.monotonic() - started < 300, 'verification_time_limit')
        batch = np.ascontiguousarray(inputs[start:start + 64].transpose(0, 3, 1, 2), dtype=np.float32) / np.float32(255)
        result = session.run(['logits'], {'images': batch})[0]
        require(isinstance(result, np.ndarray) and result.shape in ((len(batch),), (len(batch), 1)) and
                np.issubdtype(result.dtype, np.floating) and np.isfinite(result).all(), 'invalid_cpu_logits')
        inferred.extend(result.reshape(-1).tolist())
        batches += 1
    inference_seconds = time.monotonic() - infer_started
    cpu_confusion = confusion(labels, inferred)
    differences = [abs(a - b) for a, b in zip(reference, inferred)]
    mismatches = sum((a >= 0) != (b >= 0) for a, b in zip(reference, inferred))
    maximum = max(differences)
    report = {'schemaVersion': 1, 'task': 'own-server-onnx-cpu-parity-on-provided-crops', 'releaseReady': False,
              'physicalAccuracyValidated': False, 'grade': None, 'pricing': None, 'oracleCrops': True,
              'parityPassed': mismatches == 0 and maximum <= PARITY_TOLERANCE and cpu_confusion == reference_confusion,
              'decisionMismatches': mismatches, 'maxAbsLogitDifference': maximum, 'logitAbsoluteTolerance': PARITY_TOLERANCE,
              'decisionRule': 'logit >= 0; probability threshold 0.5', 'reference': {'confusion': reference_confusion},
              'cpu': {'crops': len(inputs), 'batches': batches, 'confusion': cpu_confusion, 'inferenceSeconds': inference_seconds},
              'inputHashes': hashes, 'environment': {'python': sys.version, 'platform': platform.platform(),
              'numpy': np.__version__, 'onnxruntime': ort.__version__, 'providersUsed': session.get_providers(),
              'intraOpThreads': options.intra_op_num_threads, 'interOpThreads': options.inter_op_num_threads},
              'elapsedSeconds': time.monotonic() - started, 'createdAt': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())}
    data = (json.dumps(report, allow_nan=False, indent=2) + '\n').encode('utf-8')
    try:
        descriptor = os.open(output, os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, 'O_BINARY', 0), 0o600)
    except FileExistsError:
        raise ValueError('new_output_required') from None
    with os.fdopen(descriptor, 'wb') as handle:
        handle.write(data)
        handle.flush()
        os.fsync(handle.fileno())
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('artifact_directory')
    parser.add_argument('new_report')
    arguments = parser.parse_args()
    try:
        report = verify(arguments.artifact_directory, arguments.new_report)
        print(json.dumps({'written': True, 'parityPassed': report['parityPassed'], 'releaseReady': False}))
        return 0 if report['parityPassed'] else 2
    except Exception as error:
        reason = str(error) if isinstance(error, ValueError) and re.fullmatch(r'[a-z][a-z0-9_]{0,79}', str(error)) else 'verification_failed'
        print(json.dumps({'written': False, 'releaseReady': False, 'error': reason}), file=sys.stderr)
        return 1


if __name__ == '__main__':
    sys.exit(main())
