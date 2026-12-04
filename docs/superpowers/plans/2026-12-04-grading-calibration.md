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
