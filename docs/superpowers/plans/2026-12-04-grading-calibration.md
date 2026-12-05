# Grading and price calibration implementation plan

> **For agentic workers:** Use superpowers:executing-plans task by task. No external AI inference.

**Goal:** Obtain permitted real condition/sale evidence and measure a reproducible own-server calibration before any reliable grade or own price is activated.

**Architecture:** Keep the deployed experimental observer unchanged. Add an offline, dependency-free calibration command: isotonic regression maps raw severity scores to independently labelled PB conditions; per-condition sale medians are evaluated against later transactions and a condition-agnostic baseline. A report never authorizes release or verifies supplied attestations.

**Tech stack:** Existing Node.js, node:test, JSON; existing self-hosted Qwen remains isolated.

**Spec:** User request in this conversation: finish real damage data acquisition, own-server training/evaluation and price calibration, without external AI. Prior approved experimental deployment is d4faf2e. Runtime data audit returned zero assessments, zero training-consented submissions and zero sale evidence. Data access/rights are an actual dependency, not a software placeholder to fill with synthetic truth.

## Decisions and limits

- Public licensed real labels are preferred; do not bypass Roboflow login, treat a code license as a photo licence, or use AI labels as independent ground truth.
- Fully learned condition/price publication is blocked until actual data and domain evaluation exist. Calibration is not image-model training.
- PB-A..D are our ordinal labels, never automatic PSA/BGS/CGC equivalence.
- Plans/tools are independent of the observation app; no schema/runtime deployment is needed for offline preparation.

## Tasks

- [x] Recheck existing candidate rights, new public alternatives and aggregate counts on production without exporting private data.
- [x] Add failing tests for ordinal fitting, tied scores, held-out error, missing classes, physical-card/image leakage, verified-sale filtering, chronological leakage and baseline comparison. Software fixtures must remain explicitly synthetic.
- [x] Implement backend/lib/grading-calibration.js and backend/scripts/calibrate-card-grading.cjs with bounded input and new-only output. Report counts, confusion matrix/MAE/accuracy interval, training cohorts, temporal holdout errors and provenance hashes; publicationReady remains false.
- [x] Run relevant tests and a bounded command on own QA server; record it as software verification, not real data training.
- [x] Record candidate evidence and required real-data contract in docs/grading-calibration-20261204.md.
- [ ] Once permitted inputs arrive, audit images/labels and group splits before training; independently evaluate image model then fit/calibrate prices. Do not substitute fixtures for missing real inputs.

## Execution evidence

New logic and CLI missing-module tests were observed failing before implementation; the equal-score PAVA counterexample also failed and was corrected by grouping ties before pooling. Local calibration11/11 and existing AI11/11 pass. QA ran the two calibration test files in the exact existing a886 app image, network none/read-only/nonroot/capdrop/256MiB/CPU0.5:11pass,0fail,0skip,1.496seconds. This run fits only explicitly marked numeric software fixtures and validates CLI behavior; it is not physical image training/evaluation. Production app/model were not modified. Dataset download currently displays Login or create a free account; user selected creating that free account personally.

## Review focus

Actual follow-up: authenticated Roboflow download and extra agreement explicitly approved; received licensed actual1504image ZIP and audit. Found61 source-filename split overlaps and systematic width mismatch; preserved originals, created assumption-labelled research geometry copy, trained scratch/corner/edge crop baseline on own server with held-out filename groups. Test cropaccuracy70.47%,scratchrecall37.38%; physical-card validation still unavailable. Added28/28Linux checks.102external-price aggregate rows and an additional normal/defect candidate acquired, neither is independent PBseverity/settled PBtransaction truth. Full reliable grade/price objective remains incomplete; see docs/card-damage-real-training-20261204.md. Never mark the combined remaining task complete from this benchmark.

Wrong underlying rights, expected rather than official labels, slab/certification-label leakage, repeated physical cards across splits, mixed currencies/printings/grades, asking prices treated as settled transactions, refunded/bundled sales, future transaction leakage, and artificial data reported as physical accuracy.

## Second dataset and scratch follow-up (user authorized)
Continue the existing own-server experiment design; no new hosted inference or automatic product release. Ownership is split between second-dataset audit/training and licensed grade/sale acquisition. Root verifies outputs and integrates.
- [x] Fully decode second archive and all four COCO partitions; audit image references, labels, geometry, exact/near duplicate and source groups. Corrected the earlier export1,680-image unlabelled claim.
- [x] Partition source groups before training. Compare bounded from-scratch scratch classifiers on validation only; freeze selection before held-out test. Report precision/recall and failure cases, not just accuracy.
- [x] Investigate permitted independent condition/transaction data and document actual fields/rights. Eight primary candidates checked;12 price observations acquired, but zero usable independent PB labels or verified settlements. No invented grade mappings.
- [x] Run relevant tests and isolated Linux checks; verify existing services unchanged and review research changes. Physical grading and pricing remain withheld without independent evidence.

## Own GPU follow-up (2026-12-05 KST)
Own Windows machine has RTX5060 Laptop8GiB with ~7.7GiB free; no external inference. Prepare a separate local venv from official PyTorch packages, without changing existing tools or importing remote model weights. Keep QA CPU services unchanged.
Predeclared crop experiment before CPU holdout result: same audited second-dataset source groups/exclusions,64x64 RGB tiny CNN (conv16/32/64,adaptive4x4pool,one logit),from-scratch seed1337,weighted BCE,AdamW0.001,12epochs,batch64. Train only train crops, choose checkpoint on validation F1 with threshold0.5, persist selection before one test stage. GPU memory capped3GiB; inputs remain licensed local public research data. This still classifies provided crops, not whole-card grading.
- [x] Tests for split/exclusion/COCO joins and actual tiny model training; real own-GPU experiment completed with no external weights/API. CUDA deterministic compatibility regression fixed with equivalent fixed pooling.
- [x] Recompute exact selected model predictions on own QA CPU; record device/weights/data hashes and transfer limits. Decision differences0/maxlogit1.1444e-5. Product grading/pricing remain inactive.

Follow-up evidence: docs/card-second-training-20261204.md, docs/card-scratch-cnn-20261205.md, docs/card-grade-price-data-20261204.md. Same252croptest linear scratch recall15.79%/F1.2459 versus CNN58.95%/F1.6747,31images/11candidate groups only. Final review resolved COCO pinning and backslash validation findings; historical weights/reports unchanged, source ZIP and all33,323joined samples independently matched. Full own-Linux suite853pass/1existing8sectimeout/42skip; isolated retry plus relevant updates35/35pass, later path/hash regressions6/6Linux. Native CNN6/6 and ONNX22/22 passed; package-free CI8pass/20explicitnative-skips. These are research/software checks, not a physical-grade or price-calibration release.
