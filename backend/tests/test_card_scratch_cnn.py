"""Software fixtures only; these tests do not measure physical card accuracy."""
import hashlib
import importlib.util
import json
import pathlib
import tempfile
import unittest

SPEC = importlib.util.spec_from_file_location("scratch_cnn", pathlib.Path(__file__).parents[1] / "scripts/train-card-scratch-cnn.py")
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


class Inputs(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.root = pathlib.Path(self.temporary.name)
        self.rows = []
        self.report = {"audit": {"geometryMismatches": 0, "duplicateAudit": []}, "annotationHashes": {}}
        for split in ("train", "valid", "test"):
            folder = self.root / split
            folder.mkdir()
            filename = split + ".jpg"
            pixels = ("SOFTWARE FIXTURE " + split).encode()
            (folder / filename).write_bytes(pixels)
            self.rows.append({"relative": split + "/" + filename, "group": split, "split": split, "labelled": True,
                              "hash": hashlib.sha256(pixels).hexdigest(), "width": 16, "height": 16})
            (folder / "_annotations.coco.json").write_text(json.dumps({"images": [{"id": 1, "file_name": filename, "width": 16, "height": 16}],
                "categories": [{"id": 1, "name": "scratch"}, {"id": 2, "name": "perfect edge"}],
                "annotations": [{"id": 1, "image_id": 1, "category_id": 1, "bbox": [0, 0, 8, 8]},
                                {"id": 2, "image_id": 1, "category_id": 2, "bbox": [8, 8, 8, 8]}]}))
            self.report["annotationHashes"][split + "/_annotations.coco.json"] = hashlib.sha256((folder / "_annotations.coco.json").read_bytes()).hexdigest()

    def tearDown(self):
        self.temporary.cleanup()

    @unittest.skipUnless(importlib.util.find_spec("torch"), "separate own-device research runtime required")
    def test_cuda_backward_supports_the_declared_deterministic_64_pixel_model(self):
        import os
        os.environ["CUBLAS_WORKSPACE_CONFIG"] = ":4096:8"
        import torch
        if not torch.cuda.is_available():
            self.skipTest("own CUDA device required")
        torch.use_deterministic_algorithms(True)
        model = MODULE.model_factory().cuda()
        loss = model(torch.ones(2, 3, 64, 64, device="cuda")).sum()
        loss.backward()
        self.assertTrue(all(torch.isfinite(p.grad).all().item() for p in model.parameters()))

    def test_preserves_audited_groups_and_excludes_ambiguous_images(self):
        samples = MODULE.samples_from_manifest(self.root, self.rows, self.report)
        self.assertEqual(len(samples), 6)
        self.assertEqual(sum(s["label"] for s in samples), 3)
        self.report["audit"]["duplicateAudit"] = [{"files": ["test/test.jpg"], "conflictingAnnotationSets": True}]
        self.assertEqual(len(MODULE.samples_from_manifest(self.root, self.rows, self.report)), 4)

    def test_rejects_group_leakage_modified_images_and_unsafe_paths(self):
        self.rows[1]["group"] = "train"
        with self.assertRaisesRegex(ValueError, "group_leakage"):
            MODULE.samples_from_manifest(self.root, self.rows, self.report)
        self.rows[1]["group"] = "valid"
        (self.root / "train/train.jpg").write_bytes(b"CHANGED SOFTWARE FIXTURE")
        with self.assertRaisesRegex(ValueError, "image_hash_mismatch"):
            MODULE.samples_from_manifest(self.root, self.rows, self.report)
        for name in ("../escape.jpg", "C:/escape.jpg", "a\\b.jpg"):
            with self.assertRaisesRegex(ValueError, "invalid_relative_path"):
                MODULE.safe_relative(name)

    def test_uses_extra_export_coco_and_never_invents_unlabelled_negatives(self):
        (self.root / "test").rename(self.root / "export")
        self.report["annotationHashes"]["export/_annotations.coco.json"] = self.report["annotationHashes"].pop("test/_annotations.coco.json")
        self.rows[2]["relative"] = "export/test.jpg"
        samples = MODULE.samples_from_manifest(self.root, self.rows, self.report)
        self.assertEqual(sum(s["split"] == "test" for s in samples), 2)
        self.rows[2]["labelled"] = False
        self.assertEqual(len(MODULE.samples_from_manifest(self.root, self.rows, self.report)), 4)

    def test_rejects_coco_label_changes_even_when_photos_and_image_manifest_match(self):
        annotation_file = self.root / "train/_annotations.coco.json"
        coco = json.loads(annotation_file.read_bytes())
        coco["categories"][0]["name"] = "dent"
        annotation_file.write_text(json.dumps(coco))
        with self.assertRaisesRegex(ValueError, "annotation_hash_mismatch"):
            MODULE.samples_from_manifest(self.root, self.rows, self.report)

    @unittest.skipUnless(importlib.util.find_spec("torch") and importlib.util.find_spec("onnx"), "separate own-device research runtime required")
    def test_actual_training_exports_bound_artifacts_without_publishing_fixture_results(self):
        from PIL import Image
        for n, row in enumerate(self.rows):
            image = Image.new("RGB", (16, 16), (20 + n * 30, 80, 120))
            image.paste((220, 10 + n * 10, 30), (0, 0, 8, 8))
            image.save(self.root / row["relative"])
            row["hash"] = hashlib.sha256((self.root / row["relative"]).read_bytes()).hexdigest()
        baseline = self.root / "baseline"
        baseline.mkdir()
        manifest = json.dumps(self.rows).encode()
        (baseline / "image-manifest.json").write_bytes(manifest)
        self.report["imageManifestSha256"] = hashlib.sha256(manifest).hexdigest()
        historical_report = {k: v for k, v in self.report.items() if k != "annotationHashes"}
        (baseline / "run.json").write_text(json.dumps(historical_report))
        (baseline / "annotation-hashes.json").write_text(json.dumps({"baselineReportSha256": hashlib.sha256((baseline / "run.json").read_bytes()).hexdigest(),
            "annotationHashes": self.report["annotationHashes"]}))
        output = self.root / "new-output"
        result = MODULE.run(self.root, baseline, output, "cpu")
        self.assertFalse(result["releaseReady"])
        self.assertIsNone(result["grade"])
        self.assertEqual(len(result["history"]), 12)
        self.assertEqual(result["test"]["crops"], 2)
        self.assertTrue(json.loads((output / "selection-before-test.json").read_bytes())["frozenBeforeTest"])
        self.assertEqual(result["sampleManifestSha256"], hashlib.sha256((output / "samples.json").read_bytes()).hexdigest())
        self.assertEqual(result["selection"]["onnxSha256"], hashlib.sha256((output / "model.onnx").read_bytes()).hexdigest())
        with self.assertRaisesRegex(ValueError, "new_private_output_required"):
            MODULE.run(self.root, baseline, output, "cpu")


if __name__ == "__main__":
    unittest.main()
