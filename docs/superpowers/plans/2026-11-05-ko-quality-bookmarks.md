# Korean recognition, photo quality and binder bookmarks

> **For agentic workers:** Use subagent-driven-development with isolated file ownership; root owns server orchestration and release gates. Steps use checkbox syntax and require actual evidence.

**Goal:** Improve reproducible Korean/low-quality card failures and add translucent Post-it page bookmarks that survive refresh and backup.

**Architecture:** Reuse offline Tesseract/Sharp and existing language/number/visual evidence with bounded retries; never manufacture certainty for unreadable photos. Store per-binder physical-page bookmarks in the existing collection transaction and v2 backup. Existing server only; no local app/dependency setup or other-project DB access.

**Tech Stack:** Existing Vue, browser storage, Node, Sharp, Tesseract, dedicated Pocketbook reference cache and existing CI/event deployment.

- [ ] Baseline latest operating source, server resources, current cache row IDs/data hashes and other-container metadata. Reproduce Korean/low-quality cases with clean and degraded KO/JA/EN references without DB writes.
- [ ] OCR owner: backend card-ocr/photo-catalog/recognition and relevant tests. Write failing short-Hangul/quality regression cases, run on existing server, implement only measured bounded improvements; retain cancellation, language and printing-conflict protections.
- [ ] Bookmark owner: pocketbook collection model/validation/backup, PocketbookView and relevant tests, DESIGN.md Post-it tokens. RED→GREEN for legacy defaults, per-binder storage, physical-page navigation, duplicate/range validation, shrink behavior and failed-save rollback.
- [ ] Root: registration recovery/hints only where observed failures require it; no false automatic match or silent choice of a wrong language/printing.
- [ ] Sequential constrained server suites and build, independent source/data-safety review, clean/degraded recognition before/after metrics and bookmark public desktop/mobile QA.
- [ ] Exact-head PR CI, normal operating merge/push/event, actual image/receipt/health and baseline-row/other-project preservation. Verify public deployed behavior and original personal storage preservation.
- [ ] Update project guide/task/check records and main app mirror; merge only after required checks. Report actual failure limits and keep real-phone/native-camera validation deferred.

Routine design choices: one translucent yellow tab material; one short label per physical page per binder (default page number); click opens the corresponding spread and marks the target page. Existing bookmarks are retained by refresh/export/import; malformed imports cannot overwrite the collection. No new cloud account, paid API, dependency or DB schema.
