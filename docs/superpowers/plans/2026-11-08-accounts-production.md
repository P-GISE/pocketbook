# PR72 account storage production plan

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
- [ ] Resolve required defects, refresh exact-head CI and mark PR72 ready only after DB readiness. Merge and deploy the verified exact image through existing protected review.
- [ ] Verify two synthetic users, separate sessions/devices, photos/bookmarks/revision conflict/logout; clean up only synthetic accounts and check original data/other containers.
- [ ] Update operating guide and main source parity with final SHA/image/CI/evidence/remaining limitations.
