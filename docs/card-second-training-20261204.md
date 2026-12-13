# Second licensed dataset: audit and scratch-crop CPU experiment

Work began 2026-12-04 KST; the long-running experiment continued into 2026-12-05 KST. This is private research on provided annotation boxes, not a deployed card detector, physical-condition grader, PB grade model, or PB price calibration.

## Source and correction of the earlier shallow audit

[Pokemon Card Defect Detection v5](https://universe.roboflow.com/hansraj-kumar/pokemon-card-defect-detection/dataset/5), distributed by a Roboflow user under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Attribute the dataset provider Hansraj Kumar / Pokemon Card Defect Detection, Roboflow Universe, version 5, the source and license links, and these research changes. The ZIP README and all four COCO documents declare CC BY 4.0; individual photographers' ownership chains have not been independently verified. No public redistribution of photos or weights was performed.

Pinned original ZIP: 176,350,297 bytes; SHA256 `af15c69e41d38fea1544fc8b5f86492abee4ee218d447e02d82fa5de6c2eb79b`. The server independently recomputed this hash before extraction. Safe extraction rejected unsafe paths, symlinks, duplicate paths, encrypted entries, unexpected extensions and oversized/decompression-bomb entries.

The earlier three-split audit missed `export/_annotations.coco.json`. Its 1,680 images are **labelled**, not unlabelled or healthy negatives. This experiment checks all four source partitions before making new research splits:

| Original partition | Images | Annotations |
| --- | ---: | ---: |
| train | 2,252 | 28,106 |
| valid | 93 | 873 |
| test | 50 | 415 |
| export | 1,680 | 8,965 |
| Total | 4,075 | 38,359 |

The 12 category declarations contain one unused parent and 11 actual classes: scratch, corner/edge wear, crease, dent, ink loss, delamination, delaminated corner, thread, perfect corner and perfect edge. The project parent name `grade-1-pokemon-card-dataset` is not a PB grade label. Perfect corner/edge annotations do not establish a healthy surface or a healthy whole card.

All 4,075 images were fully decoded with sharp/libvips. All declared dimensions matched decoded pixels, so **no coordinate transform was applied**. The raw COCO audit found zero invalid reference/bounding-box structures, 1,302 original filename groups, 58 filename groups crossing original partitions, and 346 exact byte duplicate groups. Original partitions are unsuitable as independent holdouts.

## Leakage controls and exclusions

Before assigning a split, union source names, encoded and decoded pixel hashes, and 64-bit dHash distance at most two into connected components. Canonical source names remove image-extension spelling and matching front/rear/back suffixes so two views of a candidate card identifier cannot cross splits. This is a candidate identity check; filename IDs and perceptual resemblance do not prove the identity of a physical card. Rotations, crops, renamed copies, and same-card photos can still evade it; similar artwork may overmerge independent cards.

Sorted filenames and SHA256 `PB-SECOND-GROUP-V1:` determine a nominal 70/15/15 assignment. Final union produced **91 components**, with 2,954 train / 1,081 validation / 40 test images before duplicate exclusions. Large components make the realized proportions very uneven. The split was not changed to improve a result. The test set is small and its crops are correlated; crop-level metrics are not independent physical-card accuracy estimates.

346 decoded-pixel duplicate groups were audited. Identical pixel images with identical annotation sets retain one representative. If annotation sets differ for identical pixels, all ambiguous copies are excluded rather than picking a preferred label set. In total 578 images are excluded. Immutable original files remain available for audit. The final image manifest records source partition, assigned partition, source names/groups, encoded/pixel hashes and dHash; the run records its SHA256 and the duplicate decisions.

## Predeclared CPU experiment

Task: binary **scratch versus other supplied annotated regions**, including perfect corners/edges. No unannotated area is silently labelled healthy. From-scratch logistic SGD, seed 1337, 20 epochs, threshold fixed at 0.5. Three candidates are selected only by validation scratch F1: 8x8 RGB without class balancing, 8x8 RGB with train-only class balancing, and 8x8 grayscale plus local horizontal/vertical difference features with class balancing. This deliberately small baseline can lose thin scratches at resize and can learn artwork, crop geometry, or source artifacts.

Selected configuration and selected/baseline weight hashes are written with exclusive creation to `selection-before-test.json` before test evaluation. A single final evaluation stage reports the selected candidate, the predeclared RGB baseline, and a train-only shape/position diagnostic baseline. Report confusion counts, precision/recall/F1, false-positive rates by negative label, and metrics by test component. Do not choose further configurations from those test results. These binary metrics cannot be compared as a percentage improvement over the first dataset's three-class scratch recall.

Own QA CPU container uses the existing pinned app image, no network, no external AI, no downloaded pretrained model, a read-only filesystem, read-only raw input, dropped capabilities, no-new-privileges, 0.75 CPU and 768 MiB memory. Result files are the only writable host mount. The original application containers and persistent model are outside this experiment.

## Failed attempts preserved

- Run 001: failed before training because the deployed image did not include the offline shared pilot helper. Mounted that checked-in helper read-only explicitly.
- Run 002: failed before training/test when the unexpected fourth COCO document was found. This exposed and corrected the earlier shallow audit error.
- Run 003: completed image audit, then was intentionally stopped while `selection-before-test.json` did not exist. Front/rear candidate-ID grouping was strengthened before any test result was exposed.
- Run 004: final execution; source hash `bee038ff690196dec0c38bd14c6b9dd6c5eb41f1c9d9bf5e6399ce152b6039f3` recorded before execution. Final results are appended after completion.

Software checks include the observed missing-feature failure, a separable synthetic signal, source/hash/perceptual grouping, front/rear pairing red-to-green regression, actual CLI JSON round trips, exclusive output refusal, unlabelled-export exclusion and labelled-export inclusion. These are software checks, not real-image accuracy evidence.

## Final CPU result (run 004)

Run 004 completed on 2026-12-05 KST (started `2026-12-04T14:59:50.862Z`), exit 0, 270.636 seconds including wrapper overhead. Peak cgroup memory was 241,098,752 bytes under the 805,306,368-byte limit. No external network or pretrained weights were used. Samples: train 24,649 crops / 7,602 scratch; validation 8,422 / 2,614; test 252 / 95, across only 11 test components and 31 test images after exclusions (train 2,598 / validation 868 images).

| Validation candidate | Scratch precision | Recall | F1 |
| --- | ---: | ---: | ---: |
| RGB, unbalanced (selected) | 54.15% | 77.62% | 63.80% |
| Grayscale + differences, balanced | 41.41% | 93.53% | 57.40% |
| RGB, balanced | 42.73% | 86.07% | 57.11% |

Balancing increased validation recall but substantially increased false positives. The fixed F1 criterion therefore selected the original RGB baseline; **these experiments did not improve the selected model**.

| Frozen final-test diagnostic | Precision | Recall | F1 | TP / FN / FP / TN |
| --- | ---: | ---: | ---: | --- |
| Selected RGB (same as predeclared baseline) | 55.56% | 15.79% | 24.59% | 15 / 80 / 12 / 145 |
| Shape/position only | 51.46% | 55.79% | 53.54% | 53 / 42 / 50 / 107 |

Selected accuracy was 63.49%, barely above the 62.30% all-negative baseline. The large validation-to-test drop and the stronger shape-only result show that the pixel model has not demonstrated robust scratch recognition. Do not activate it or present the validation recall as an accuracy claim. This negative result is retained rather than retuning on the exposed test set.

Negative-label false positives on this small test: corner wear 1/60, edge wear 5/40, crease 3/11, dent 1/3, perfect corner 0/23, perfect edge 2/20. Delamination, delaminated corner, ink loss and thread have no test support, so their false-positive rates are unknown.

Private evidence lives in `.omo/operations/card-second-training-20261204/evidence/run-004/` and the matching own QA result folder. `selection-before-test.json` persists the selected and baseline configurations and weight hashes before test. SHA256s independently recomputed after download:

- Research model: `2a80aa4fda0420c310f96bdcd54f93083f86340fdcdfcf3b1e03bdf4ddccb4ff`.
- Image manifest: `572db6da95cb7231b58df15d6adc260ccb408b853839829f8205b228bd64de85`.
- Executed script: `bee038ff690196dec0c38bd14c6b9dd6c5eb41f1c9d9bf5e6399ce152b6039f3`.

All release/inference/physical-validation flags remain false; grade and pricing remain null. Further model work needs stronger image features and independent validation, plus verified normal surfaces, physical-card identity and severity/grade ground truth. These box labels cannot supply PB severity labels or settled PB transactions.

## Post-test diagnostics, with no model or threshold changes

A separate own-server diagnostic decoded all 1,504 first-dataset images and compared them with the 4,075 second-dataset images: zero identical encoded-image pairs, zero identical decoded-pixel pairs, but 2,209 pairs within dHash distance two. Near pairs can reflect common card artwork/back designs rather than identical physical cards. They do not prove independence or ownership. The datasets were not mixed for this CPU experiment; future joint training must resolve cross-dataset groups before splitting.

The first four false negatives and first four false positives in deterministic test order were saved as private original-resolution crops with source filenames, annotation IDs, scores and bounding boxes in `error-examples.json`; contact sheets are diagnostic, not relabelled ground truth. Several false negatives are only 14x7 to 32x12 pixels of artwork on the same Ancient Mew front. False positives include 16x390-pixel edge strips and a 96x459 crease region. Visual inspection shows how small source crops and square resizing can lose detail or confound geometry; it does not independently establish whether the original damage labels are correct.

Post-test size/shape breakdown (fixed selected model): minimum crop side below eight pixels gives TP4/FN43/FP4/TN27; larger crops TP11/FN37/FP8/TN118. Aspect ratio at least four gives TP1/FN15/FP10/TN53; other crops TP14/FN65/FP2/TN92. These are descriptive error diagnostics from the same exposed test, not a new evaluation set or tuning permission.

Final service preservation check: the nine original QA application/database container IDs, images, start times and restart counts match the pre-existing baseline. The persistent own-server AI model ID/start time also match the prior snapshot, with zero restarts and health OK. Both research/diagnostic containers exited and were removed. Evidence: private `evidence/services-verification.json`. The final local focused suite passed 4/4; the parent integration task owns the broader Linux suite and any later CNN experiment.

## Subsequent CLI validation hardening (no retraining)

After the recorded CPU run, focused review reproduced an offline CLI path bug: the regular expression rejected colon/NUL but not a literal backslash on Linux. A platform-independent `safeRelative` helper now explicitly rejects backslashes. The regression creates a real Linux filename containing a backslash and supplies it through COCO; the CLI must reject it before reading the image and must not create output. Its observed failure-to-pass run is preserved separately; Windows also checks the helper, while the literal-backslash-file case is Linux-only.

Future CPU runs additionally record SHA256 of each COCO document's exact bytes in `annotationHashes`, including the fourth export COCO when present. Software tests compare these hashes against actual fixture bytes. The historical run-004 report, manifest, selection and weights are unchanged: it was executed with the original `bee038...` source, not this hardened future CLI. A private copy of that executed source is retained with the exact original SHA256. The historical annotation binding is supplied as separately verified supplemental evidence; it does not rewrite the old report or imply a second training run.
