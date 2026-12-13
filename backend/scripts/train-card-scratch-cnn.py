#!/usr/bin/env python3
"""Own-device, from-scratch research on supplied crops; never a physical-card grader."""
import argparse
import hashlib
import json
import math
import os
import pathlib
import random
import time

LABELS = {"Delamination", "corner-wear", "crease", "delamination_corner", "dent", "edge-wear", "ink-loss", "perfect corner", "perfect edge", "scratch", "thread"}
CONFIG = {"seed": 1337, "epochs": 12, "batch": 64, "size": 64, "threshold": 0.5, "learningRate": 0.001, "weightDecay": 0.0001,
          "architecture": "conv3-16-relu-pool2-conv16-32-relu-pool2-conv32-64-relu-avgpool4-linear1",
          "preprocessing": "stored RGB, floor/ceil provided bbox, stretch Pillow LANCZOS64, byte/255; no augmentation", "pretrainedWeights": False}


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def encoded(value):
    return (json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False) + "\n").encode("utf-8")


def write_new(filename, value):
    with pathlib.Path(filename).open("xb") as handle:
        handle.write(encoded(value))


def safe_relative(value):
    require(isinstance(value, str) and 0 < len(value) <= 500 and not any(c in value for c in "\\:\0")
            and all(p and p not in (".", "..") for p in value.split("/")), "invalid_relative_path")
    return value


def read_bounded(filename, limit):
    filename = pathlib.Path(filename)
    require(all(not p.is_symlink() for p in [filename, *filename.parents]), "symlink_not_allowed")
    info = filename.stat()
    require(filename.is_file() and info.st_nlink == 1 and 0 < info.st_size <= limit, "invalid_input_file")
    data = filename.read_bytes()
    require(len(data) == info.st_size, "file_changed")
    return data


def samples_from_manifest(root, rows, report):
    require(isinstance(rows, list) and 0 < len(rows) <= 5000 and report["audit"]["geometryMismatches"] == 0, "audited_identity_geometry_required")
    expected_annotations = report.get("annotationHashes")
    require(isinstance(expected_annotations, dict) and 0 < len(expected_annotations) <= 4, "annotation_hashes_required")
    root = pathlib.Path(root)
    groups, images, relative_names = {}, {}, set()
    for row in rows:
        require(row["split"] in ("train", "valid", "test"), "invalid_split")
        require(row["group"] not in groups or groups[row["group"]] == row["split"], "group_leakage")
        groups[row["group"]] = row["split"]
        name = safe_relative(row["relative"])
        require(name not in relative_names, "duplicate_manifest_path")
        relative_names.add(name)
    excluded = set()
    for entry in report["audit"]["duplicateAudit"]:
        excluded.update(entry["files"] if entry["conflictingAnnotationSets"] else entry["files"][1:])
    coco_by_partition = {}
    samples = []
    for row in rows:
        if not row["labelled"]:
            continue
        relative = row["relative"]
        require(digest(read_bounded(root / relative, 25 * 1024 * 1024)) == row["hash"], "image_hash_mismatch")
        require(row["hash"] not in images or images[row["hash"]] == row["split"], "image_split_leakage")
        images[row["hash"]] = row["split"]
        if relative in excluded:
            continue
        partition, filename = relative.split("/", 1)
        require("/" not in filename, "invalid_relative_path")
        if partition not in coco_by_partition:
            annotation_name = partition + "/_annotations.coco.json"
            annotation_bytes = read_bounded(root / annotation_name, 16 * 1024 * 1024)
            require(digest(annotation_bytes) == expected_annotations.get(annotation_name), "annotation_hash_mismatch")
            coco = json.loads(annotation_bytes)
            require(len(coco["images"]) <= 5000 and len(coco["annotations"]) <= 40000, "coco_limit")
            categories = {c["id"]: c["name"] for c in coco["categories"]}
            image_map = {i["id"]: i for i in coco["images"]}
            require(len(categories) == len(coco["categories"]) and len(image_map) == len(coco["images"]), "duplicate_coco_ids")
            annotations, ids = {}, set()
            for annotation in coco["annotations"]:
                require(annotation["id"] not in ids and annotation["image_id"] in image_map and annotation["category_id"] in categories, "invalid_annotation_reference")
                ids.add(annotation["id"])
                annotations.setdefault(annotation["image_id"], []).append(annotation)
            coco_by_partition[partition] = (categories, {i["file_name"]: i for i in coco["images"]}, annotations)
        categories, image_map, annotations = coco_by_partition[partition]
        require(filename in image_map, "missing_coco_image")
        image = image_map[filename]
        require(image["width"] == row["width"] and image["height"] == row["height"] and 0 < row["width"] * row["height"] <= 20000000, "image_dimensions_mismatch")
        boxes = set()
        for annotation in annotations.get(image["id"], []):
            label, box = categories[annotation["category_id"]], annotation["bbox"]
            require(label in LABELS and annotation.get("iscrowd", 0) == 0, "invalid_category_or_crowd")
            require(len(box) == 4 and all(isinstance(v, (int, float)) and math.isfinite(v) for v in box), "invalid_bbox")
            x, y, w, h = box
            require(x >= 0 and y >= 0 and w > 0 and h > 0 and x + w <= row["width"] and y + h <= row["height"], "invalid_bbox")
            key = tuple(box)
            require(key not in boxes, "duplicate_or_conflicting_box")
            boxes.add(key)
            samples.append({"relative": relative, "box": [math.floor(x), math.floor(y), math.ceil(x + w), math.ceil(y + h)],
                            "sourceLabel": label, "label": int(label == "scratch"), "split": row["split"], "group": row["group"]})
            require(len(samples) <= 40000, "crop_limit")
    return samples


def model_factory():
    from torch import nn
    # Fixed64px inputs give16px feature maps; pool4 equals adaptive4x4 and supports deterministic CUDA backward.
    return nn.Sequential(nn.Conv2d(3, 16, 3, padding=1), nn.ReLU(), nn.MaxPool2d(2), nn.Conv2d(16, 32, 3, padding=1),
                         nn.ReLU(), nn.MaxPool2d(2), nn.Conv2d(32, 64, 3, padding=1), nn.ReLU(), nn.AvgPool2d(4), nn.Flatten(), nn.Linear(1024, 1))


def metrics(labels, logits):
    counts = {"tp": 0, "fn": 0, "fp": 0, "tn": 0}
    for truth, score in zip(labels, logits):
        counts[("tp" if score >= 0 else "fn") if truth else ("fp" if score >= 0 else "tn")] += 1
    tp, fn, fp, tn = (counts[k] for k in ("tp", "fn", "fp", "tn"))
    precision = tp / (tp + fp) if tp + fp else 0
    recall = tp / (tp + fn) if tp + fn else 0
    return {"crops": len(labels), "confusion": counts, "precision": precision, "recall": recall,
            "f1": 2 * precision * recall / (precision + recall) if precision + recall else 0,
            "accuracy": (tp + tn) / len(labels) if len(labels) else None, "threshold": 0.5}


def run(root, baseline, output, device):
    started = time.monotonic()
    os.environ["CUBLAS_WORKSPACE_CONFIG"] = ":4096:8"
    import numpy as np
    import torch
    from PIL import Image
    require(device in ("cpu", "cuda") and (device != "cuda" or torch.cuda.is_available()), "requested_device_unavailable")
    torch.set_num_threads(2)
    torch.manual_seed(CONFIG["seed"])
    random.seed(CONFIG["seed"])
    np.random.seed(CONFIG["seed"])
    torch.use_deterministic_algorithms(True)
    torch.backends.cudnn.benchmark = False
    torch.backends.cudnn.deterministic = True
    if device == "cuda":
        torch.cuda.set_per_process_memory_fraction(2 * 1024 ** 3 / torch.cuda.get_device_properties(0).total_memory)
        torch.backends.cuda.matmul.allow_tf32 = False
        torch.backends.cudnn.allow_tf32 = False
    root, baseline, output = map(pathlib.Path, (root, baseline, output))
    require(not output.exists() and output.parent.is_dir() and all(not p.is_symlink() for p in [output.parent, *output.parents]), "new_private_output_required")
    report_bytes = read_bounded(baseline / "run.json", 16 * 1024 * 1024)
    manifest_bytes = read_bounded(baseline / "image-manifest.json", 16 * 1024 * 1024)
    baseline_report = json.loads(report_bytes)
    require(digest(manifest_bytes) == baseline_report["imageManifestSha256"], "manifest_hash_mismatch")
    annotation_evidence_sha256 = None
    if "annotationHashes" not in baseline_report:
        # Historical baselines need a separate ZIP-audited supplement; never rewrite their reports.
        evidence_bytes = read_bounded(baseline / "annotation-hashes.json", 64 * 1024)
        evidence = json.loads(evidence_bytes)
        require(evidence.get("baselineReportSha256") == digest(report_bytes), "annotation_evidence_binding_mismatch")
        baseline_report["annotationHashes"] = evidence["annotationHashes"]
        annotation_evidence_sha256 = digest(evidence_bytes)
    samples = samples_from_manifest(root, json.loads(manifest_bytes), baseline_report)
    splits = {s: [i for i, row in enumerate(samples) if row["split"] == s] for s in ("train", "valid", "test")}
    for indices in splits.values():
        require({samples[i]["label"] for i in indices} == {0, 1}, "both_classes_required_per_split")
    output.mkdir(mode=0o700)
    write_new(output / "predeclared-config.json", CONFIG)
    write_new(output / "samples.json", samples)
    cache = np.lib.format.open_memmap(output / "crops.npy", mode="w+", dtype=np.uint8, shape=(len(samples), 64, 64, 3))
    current, image = None, None
    for i, row in enumerate(samples):
        require(time.monotonic() - started < 1800, "experiment_time_limit")
        if row["relative"] != current:
            if image is not None:
                image.close()
            with Image.open(root / row["relative"]) as original:
                require(original.width * original.height <= 20000000, "image_pixel_limit")
                image = original.convert("RGB")
            current = row["relative"]
        cache[i] = np.asarray(image.crop(row["box"]).resize((64, 64), Image.Resampling.LANCZOS))
    if image is not None:
        image.close()
    cache.flush()
    labels = np.array([row["label"] for row in samples], dtype=np.float32)
    model = model_factory().to(device)
    optimizer = torch.optim.AdamW(model.parameters(), lr=CONFIG["learningRate"], weight_decay=CONFIG["weightDecay"])
    positive = sum(labels[splits["train"]])
    loss_fn = torch.nn.BCEWithLogitsLoss(pos_weight=torch.tensor((len(splits["train"]) - positive) / positive, device=device))

    def batch(indices):
        return torch.from_numpy(np.array(cache[indices], copy=True)).permute(0, 3, 1, 2).to(device=device, dtype=torch.float32) / 255

    def infer(indices):
        model.eval()
        values = []
        with torch.inference_mode():
            for offset in range(0, len(indices), 64):
                values.extend(model(batch(indices[offset:offset + 64])).flatten().cpu().tolist())
        return values

    history, best = [], -1
    rng = np.random.default_rng(CONFIG["seed"])
    for epoch in range(1, 13):
        require(time.monotonic() - started < 1800, "experiment_time_limit")
        model.train()
        order = rng.permutation(splits["train"])
        total_loss = 0
        for offset in range(0, len(order), 64):
            require(time.monotonic() - started < 1800, "experiment_time_limit")
            indices = order[offset:offset + 64]
            optimizer.zero_grad(set_to_none=True)
            prediction = model(batch(indices)).flatten()
            loss = loss_fn(prediction, torch.from_numpy(labels[indices]).to(device))
            require(torch.isfinite(loss).item(), "nonfinite_training_loss")
            loss.backward()
            optimizer.step()
            total_loss += loss.item() * len(indices)
        validation = metrics(labels[splits["valid"]].tolist(), infer(splits["valid"]))
        history.append({"epoch": epoch, "trainLoss": total_loss / len(order), "validation": validation})
        if validation["f1"] > best:
            best = validation["f1"]
            torch.save(model.state_dict(), output / "best.pt")
            selected_epoch = epoch
        print(json.dumps(history[-1]), flush=True)
    model.load_state_dict(torch.load(output / "best.pt", map_location=device, weights_only=True))
    model.eval()
    torch.onnx.export(model.cpu(), torch.zeros(1, 3, 64, 64), output / "model.onnx", dynamo=False, opset_version=17,
                      input_names=["images"], output_names=["logits"], dynamic_axes={"images": {0: "batch"}, "logits": {0: "batch"}})
    model.to(device)
    selection = {"criterion": "best validation F1, earliest tied epoch; threshold fixed0.5", "selectedEpoch": selected_epoch,
                 "modelSha256": digest((output / "best.pt").read_bytes()), "onnxSha256": digest((output / "model.onnx").read_bytes()), "frozenBeforeTest": True}
    write_new(output / "selection-before-test.json", selection)
    logits = infer(splits["test"])
    test_labels = labels[splits["test"]].tolist()
    # Preserve exact RGB inputs for an independent own-server ONNX CPU recheck.
    np.save(output / "test-inputs.npy", np.array(cache[splits["test"]], copy=True), allow_pickle=False)
    write_new(output / "test-predictions.json", {"labels": test_labels, "logits": logits, "samples": [samples[i] for i in splits["test"]]})
    result = {"schemaVersion": 1, "task": "provided-crop-scratch-vs-other-annotated-region", "modelTrained": True, "releaseReady": False,
              "inferenceReady": False, "physicalAccuracyValidated": False, "grade": None, "pricing": None, "oracleCrops": True,
              "config": CONFIG, "device": device, "torch": torch.__version__, "baselineReportSha256": digest(report_bytes), "manifestSha256": digest(manifest_bytes),
              "sampleManifestSha256": digest(encoded(samples)),
              "annotationHashes": baseline_report["annotationHashes"], "annotationEvidenceSha256": annotation_evidence_sha256,
              "scriptSha256": digest(pathlib.Path(__file__).read_bytes()), "selection": selection, "history": history,
              "splitCrops": {s: len(v) for s, v in splits.items()}, "test": metrics(test_labels, logits),
              "negativeClassFalsePositiveRates": {label: {"crops": sum(samples[i]["sourceLabel"] == label for i in splits["test"]),
                    "falsePositives": sum(samples[i]["sourceLabel"] == label and score >= 0 for i, score in zip(splits["test"], logits))} for label in sorted(LABELS - {"scratch"})},
              "testGroups": len({samples[i]["group"] for i in splits["test"]}), "testImages": len({samples[i]["relative"] for i in splits["test"]}),
              "gpuPeakAllocatedBytes": torch.cuda.max_memory_allocated() if device == "cuda" else None,
              "gpuPeakReservedBytes": torch.cuda.max_memory_reserved() if device == "cuda" else None, "elapsedSeconds": time.monotonic() - started}
    write_new(output / "run.json", result)
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("raw_root")
    parser.add_argument("baseline_directory")
    parser.add_argument("new_output")
    parser.add_argument("--device", choices=("cuda", "cpu"), default="cuda")
    args = parser.parse_args()
    try:
        result = run(args.raw_root, args.baseline_directory, args.new_output, args.device)
        print(json.dumps({"modelTrained": True, "releaseReady": False, "test": result["test"]}), flush=True)
    except Exception as error:
        print(json.dumps({"releaseReady": False, "errorType": type(error).__name__}), flush=True)
        raise
