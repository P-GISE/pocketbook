# PR72 account storage production plan

## 2026-11-08 reviewed server-image execution update

A later explicit user request authorized building and deploying on the existing server. The previous artifact-only ruling below is historical and superseded for this manual one-off execution, not for the normal automatic deployment policy. Exact source0f12809b was built without source changes, scanned and reviewed as imagea8f8a8ba; receipt at10:56:57UTC records reviewed-server-image and run_id:null. Failed CI42467590424 is only a reference, never image provenance. Nine pinned operator files and ten evidence bindings were explicitly reviewed; the old build controller was retired after its lifecycle flaw was found and its completed run reconciled. No new automation was introduced.

Real public A/B UI/API account storage and isolation passed; final owned-account cleanup/data audit and guide completion are recorded in [the final report](../../accounts-server-build-20261108.md). Physical phone capture, real-card accuracy and profile/password/withdrawal UI are outside this completed public-storage scenario. Local app setup and other project DB access remain forbidden.


> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Verify and prepare only Pocketbook's existing server DB, then deploy PR72 and verify isolated account collections.

**Architecture:** Keep the dedicated MySQL container/network/volume and existing image deployment contract. Back up and restore to a temporary Pocketbook-only schema before applying SQL003/004; grant DML on the three new tables without granting DDL to the app. Preserve existing catalog/browser data and verify new sessions/collections with synthetic accounts.

**Tech Stack:** Existing MySQL8.4, Node24/Express, Vue/Vite, GitHub verified image pipeline.

**Spec:** `docs/accounts-production.md`, PR72 exact reviewed head.

## Constraints and review focus

- No local app/dependency setup or execution. App tests/builds run on the existing server or existing CI; local Git/docs/SSH orchestration only.
- Never read/change other project databases. Compare existing Pocketbook tables and other container metadata before/after; no data resets.
- Protect DB credentials, password hashes, session tokens and synthetic passwords from logs/Git. Retain new production tables on application rollback.
- Verify auth ownership, HTTPS/Secure/origin protection, stale revisions, saved photos/bookmarks and cross-account/session transitions.
- SQL/Compose/CI protected-path review must remain enforced; use the existing authorized reviewed-image promotion procedure if required.

## Tasks

- [x] Confirm admin versus app grants and current deployment/resources/data baseline.
- [x] Run a fresh Pocketbook backup; restore its data/DDL into an owned temporary schema and compare hashes.
- [x] Apply and verify SQL003/004 in isolation, then only the three production tables and their DML grants; preserve original eight tables.
- [x] Verify candidate source and full tests/build/account integration on the existing server under bounded resources; obtain independent review.
- [x] Confirm DB readiness, merge PR72 and deploy the exact reviewed image. The later user-authorized server-build route completed despite CI artifact upload failure; failed CI was not used as image provenance.
- [x] Verify two synthetic users and independent browser sessions, photos/bookmarks/revision conflict/logout; clean up only synthetic accounts and verify original data/other containers. Physical devices were not tested.
- [x] Update operating guide with final SHA/image/CI/evidence/remaining limitations. This documentation PR carries the result; source was unchanged and matched216 Git blobs/modes.

## 2026-11-08 execution checkpoint

PR72 merged as0f12809b, identical to the reviewed candidate tree. Production DB readiness, pre/post-schema restore checks and candidate account isolation passed. All25 old image archives were verified on the existing server before user-approved GitHub-copy deletion; the current operating artifact remains. Push42467590424 attempts1/2 passed validation but upload failed on external storage quota, so promotion and new public-site QA remain unexecuted. Actual operating16db8e8 and original data/containers were rechecked intact; no recovery/one-shot marker exists. Main source/docs are reconciled in PR73, without copying its separate CI contract.

Ruling: pin the explicitly reviewed successful run_attempt instead of requiring attempt1 — retries are necessary after upload failure; missing/noninteger/mismatched attempts and failed CI remain rejected. The existing server passed5 rollback,12 preservation and23 actual run-binding fixtures; independent source review approved. No installed normal deployment policy or root entry pin was changed.

Ruling: retain the reviewed artifact deployment path rather than introduce an unverified server-image trust path — no image bytes were uploaded from the failed CI. Resume only after quota permits a successful immutable artifact; then revalidate runtime/source, approve the exact manifest, deploy and perform public account QA. No automatic retry schedule or spending change was created.
