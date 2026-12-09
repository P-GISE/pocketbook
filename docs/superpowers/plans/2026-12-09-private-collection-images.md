# Private collection image storage implementation plan

> Execute inline with superpowers:executing-plans. User explicitly approved photo storage architecture after repeated 100MiB inlined JSON OOMs.

Goal: 15MiB photos and 100MiB account collection capacity work in existing 1GiB app without giant photo JSON requests. Finish with production deployment and public real-photo + quota tests.

Architecture: authenticated per-image binary uploads (15MiB each), immutable owner/hash files on dedicated Pocketbook writable mount; small JSON metadata contains owner-private image URLs. PostgreSQL image registry tracks byte size, pending/active/orphaned lifecycle and account quota. Existing base64 rows remain readable; subsequent client saves upload photos individually. No other project changes.

Tasks:
- [ ] Image store + PostgreSQL/MySQL schema: immutable files, signatures/decoding, session+owner locking, dedup, 100MiB logical quota, 48h pending/orphan retention, private reads, disk reserve, account retirement. Unit + real PostgreSQL integration tests.
- [ ] Routes and collection transaction integration: binary POST before metadata parser, authenticated GET without mandatory image account header, atomic activate/orphan state with revision save, 12MiB metadata request ceiling, ownership validation. API auth/CSRF/isolation/quota/recovery tests.
- [ ] Client: upload embedded image fields serially before metadata PUT; deduplicate by content/service response, keep original draft on failure, account checks/abort; materialize private images for portable backup export. Backup/transient JSON bound 150MiB permits base64 expansion of 100MiB raw photos; server quota remains 100MiB. Regression tests.
- [ ] Sharing: resolve owner-private images to existing sanitized embedded public thumbnails in share and conversation summaries. No anonymous access to originals; grading remains compatible.
- [ ] Backups and deployment: new dedicated node-owned volume, reviewed migration+grants, existing DB dump first then immutable photo hardlink snapshot with >=48h file retention; paired metadata and actual restore proof; GC only expired pending/orphan files after snapshot. Preserve old metadata/images/backups and all other containers.
- [ ] Verify: frontend full suite; targeted backend and isolated PostgreSQL tests; image build/smoke; public signup/upload 4 actual photos/save/reload/private image isolation/15MiB boundary/100MiB account quota/+1 refusal/backup roundtrip/share thumbnail; delete synthetic accounts, record final runtime/receipt and memory/no restarts.

Constraints: source base PR115 55bd4dd, current worktree codex/upload-limits-20261209. Original user dirty checkout untouched. Local existing dependencies may run tests; build/install only existing server isolated containers. No photos in Git. No global prune, no other project DB, no automatic server memory increase. Existing source d9cdc82 is deployed, healthy but giant 100MiB JSON can OOM; replace this route with small metadata ingestion.

Evidence: parent directory verification.md, production-qa*.json, backend-final-targeted.log; server /home/ubuntu/pb-upload-limits-20261209. Earlier 100MiB monolithic tests failed; do not call them successful. Four actual photo collection (~15MiB) and >2MiB photo-check succeeded. Existing keypoint WeakRef cache proof loaded RSS489MB -> freed111MB, reload verified 57627 cards. Current tests front378 pass, targeted backend111pass4skip. Current app d9cdc82450aea635596fe1d8b322d84bd00438fb image31882ccf...; restart count2 after boundary tests. Pending synthetic test accounts need cleanup by known QA prefix+nickname.
