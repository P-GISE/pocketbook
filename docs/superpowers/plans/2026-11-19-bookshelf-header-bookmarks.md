# Bookshelf Header and Colored Bookmarks Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the slogan and wide binder cards with a compact vertical-spine header shelf, fit the desktop workspace into one viewport, and add five persistent opaque bookmark colors.

**Architecture:** Keep the existing Vue view, storage version 2, three-panel workspace, and binder behavior. Move the existing binder selector into the header and restyle its current buttons as compact spines; extend only the bookmark record with a validated color key and use CSS variables to render the chosen palette.

**Tech Stack:** Vue 3 SFC, CSS, Node test runner, Vite

**Spec:** `docs/superpowers/specs/2026-11-19-bookshelf-header-bookmarks-design.md`

## Global Constraints

- Preserve the `#fcfdfb` page background, white surfaces, 1px `#e8e8e8` inner lines, and 1px `#d8d8d8` top-level panel lines.
- Preserve storage/backup version 2 and accept legacy bookmark records with exactly `page` and `label`.
- The only bookmark color keys are `rose`, `sage`, `sky`, `lavender`, and `yellow`; legacy and new defaults use `rose`.
- Do not hide document overflow to claim that the page fits.
- Preserve existing mobile book-stage horizontal scrolling and all card/binder data.

## Review Focus

- A long binder name must truncate inside one spine while its accessible name remains complete.
- Many binders must scroll inside the header shelf without increasing the desktop header height.
- A legacy backup without bookmark colors must open and normalize without data loss.
- Invalid colors and bookmark records with extra fields must be rejected before storage is overwritten.
- At desktop 100% zoom, the document must fit the viewport while side-panel overflow remains internal.

---

### Task 1: Add validated five-color bookmarks

**Files:**
- Modify: `front/src/lib/pocketbook.js`
- Modify: `front/src/views/PocketbookView.vue`
- Modify: `front/tests/binder-bookmarks.test.mjs`

**Interfaces:**
- Produces: `BOOKMARK_COLORS` keyed by `rose|sage|sky|lavender|yellow`; normalized bookmark records `{page:number,label:string,color:string}`.
- Consumes: Existing `readCollection`, `parseCollectionBackup`, `openBookmark`, `saveBookmark`, and bookmark dialog/tab interfaces.

- [x] **Step 1: Write failing behavior tests**

Add tests proving legacy `{page,label}` records normalize to `color:'rose'`, all five valid colors round-trip through storage and backup parsing, invalid/extra colors are rejected, and saving/editing preserves the selected color for only the current page and binder.

- [x] **Step 2: Run the bookmark tests and verify RED**

Run: `node --test front/tests/binder-bookmarks.test.mjs`

Expected: FAIL because three-field bookmarks and the `bookmarkForm.color` contract do not exist.

- [x] **Step 3: Implement the bookmark color contract**

Export the fixed palette from `pocketbook.js`, normalize legacy marks to `rose`, strictly validate the five keys, add the accessible radio color group to the dialog, and render tabs using palette-backed CSS variables.

- [x] **Step 4: Run the bookmark tests and verify GREEN**

Run: `node --test front/tests/binder-bookmarks.test.mjs`

Expected: all bookmark tests pass.

- [x] **Step 5: Commit Task 1**

Commit message: `feat: add colored page bookmarks`

### Task 2: Move binders into a compact header shelf and fit the viewport

**Files:**
- Modify: `front/src/views/PocketbookView.vue`
- Modify: `front/src/assets/pocketbook/binders.css`
- Modify: `front/src/assets/pocketbook/style.css`
- Modify: `front/tests/binder-design.test.mjs`
- Modify: `DESIGN.md`
- Create: `docs/bookshelf-header-validation-20261119.md`

**Interfaces:**
- Consumes: Existing `binders`, `activeBinderId`, `switchBinder`, `coverStyle`, card counts, and Task 1 bookmark palette rendering.
- Produces: Header `.binder-shelf` with vertical `.binder-tab` spines and a desktop viewport-sized `.workspace`; no JavaScript state interface changes.

- [x] **Step 1: Write the failing layout regression test**

Add assertions for the binder selector being inside `header`, absence of `.header-intro`, vertical spine writing mode and bounded shelf overflow, compact header/actions/backup sizes, `100dvh` workspace sizing, and unchanged three-panel boundaries.

- [x] **Step 2: Run the design test and verify RED**

Run: `node --test front/tests/binder-design.test.mjs`

Expected: FAIL because the slogan still occupies the header, the shelf is below it, and binder tabs are wide horizontal cards.

- [x] **Step 3: Implement the approved header and workspace layout**

Move the current binder buttons into the header center, present each as a vertical titled spine with an accessible full label, keep backup tools in a compact row, bound the shelf with internal horizontal scrolling, reduce only top chrome, and size desktop workspace height from `100dvh` without hiding page overflow.

- [x] **Step 4: Run the design test and verify GREEN**

Run: `node --test front/tests/binder-design.test.mjs`

Expected: all design tests pass.

- [x] **Step 5: Verify the complete application**

Run: `node --test --test-reporter=dot front/tests/*.test.mjs`

Expected: exit 0 with all front tests passing.

Run: `npm run build --prefix front`

Expected: exit 0 and a production Vite bundle.

- [x] **Step 6: Inspect the real page at desktop and mobile widths**

At 1920×1080 verify document height does not exceed 1080px, the opened book fills the center panel, and many binder spines stay inside the shelf. At 390×844 verify all binder and toolbar actions remain reachable and the document has no horizontal overflow.

- [x] **Step 7: Document and commit Task 2**

Record measured dimensions and verification results without claiming production deployment.

Commit message: `feat: add compact binder bookshelf layout`
