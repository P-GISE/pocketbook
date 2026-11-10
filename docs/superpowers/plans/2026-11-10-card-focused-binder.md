# Card-Focused Binder Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Compress non-card controls so the opened collection binder fills the central panel and collectible cards become the visual focus.

**Architecture:** Keep the existing Vue template, state, storage, and responsive grid. Add regression assertions for the approved density values, then change only the binder workspace CSS in its existing layout, binder-control, motion, and scoped style files.

**Tech Stack:** Vue 3 SFC, CSS, Node test runner, Vite

**Spec:** `docs/superpowers/specs/2026-11-10-card-focused-binder-design.md`

## Global Constraints

- Preserve `#fcfdfb` page background and 1px `#e8e8e8` inner boundaries.
- Preserve the existing card count, collection data, storage behavior, bookmark behavior, and three-panel desktop alignment.
- Do not cover cards with overlay controls.
- Preserve the 520px minimum opened-book width and internal horizontal scrolling below 701px.

## Review Focus

- A 3×3 spread with cards must gain pocket area rather than shrinking the card image.
- An empty 3×3 spread must keep all 18 add targets visible and distinct.
- Long binder names must still truncate in the compact toolbar without pushing actions out.
- Page bookmarks must remain usable with touch and keyboard focus despite their smaller visual box.
- At 390px the page itself must not gain horizontal overflow; only the existing book stage may scroll.

---

### Task 1: Compact the binder chrome and expand card space

**Files:**
- Modify: `front/tests/binder-design.test.mjs`
- Modify: `front/src/assets/pocketbook/style.css`
- Modify: `front/src/assets/pocketbook/binders.css`
- Modify: `front/src/assets/pocketbook/book-motion.css`
- Modify: `front/src/views/PocketbookView.vue`

**Interfaces:**
- Consumes: Existing `.binderarea`, `.toolbar`, `.toolbar-actions`, `.book-stage`, `.book`, `.page`, `.pagetop`, `.pockets`, `.page-bookmark-add`, `.bookfooter`, and `.center` classes.
- Produces: The same classes and DOM behavior with approved compact dimensions; no new JavaScript interface.

- [x] **Step 1: Write the failing density regression test**

Add a `binder-design.test.mjs` case named `opened binder prioritizes card space over surrounding controls` asserting the approved compact panel padding, toolbar/select/button heights, page padding, page-header/bookmark sizes, pocket gap, book-stage padding, and footer spacing.

- [x] **Step 2: Run the targeted test and verify RED**

Run: `node --test front/tests/binder-design.test.mjs`

Expected: FAIL because the current toolbar is 44px, page bookmark is 44px, panel padding is 14px, and the current stage/footer spacing is larger.

- [x] **Step 3: Implement the approved CSS density values**

Set the central panel padding to 10px; toolbar spacing to 8px or less; desktop tool controls to 34px with 14px icons and 10–11px type; page padding near `12px 10px 8px`; page title to 11px; page bookmark control to 28px with 9–10px type; pocket gap to 10px or less; book-stage padding to 6px plus the paper depth; footer top margin to 6px or less; supporting hint to 9px. Keep accessible names, focus styles, and mobile horizontal scrolling unchanged.

- [x] **Step 4: Run the targeted test and verify GREEN**

Run: `node --test front/tests/binder-design.test.mjs`

Expected: all binder design tests pass.

- [x] **Step 5: Commit the test and implementation together**

Commit message: `feat: prioritize cards in opened binder`

### Task 2: Verify responsive rendering and document the result

**Files:**
- Modify: `DESIGN.md`
- Create: `docs/card-focused-binder-validation-20261110.md`

**Interfaces:**
- Consumes: Task 1 CSS and the existing Pocketbook test API fixture.
- Produces: Reproducible desktop/mobile validation evidence and updated design guidance.

- [x] **Step 1: Run the full automated verification**

Run: `node --test --test-reporter=dot front/tests/*.test.mjs`

Expected: exit 0 with all front tests passing.

Run: `npm run build --prefix front`

Expected: exit 0 and a production Vite bundle.

- [x] **Step 2: Inspect the real page at desktop and mobile widths**

Verify at 1920×1080 that the book is larger than the pre-change ~891×705px rendering, the toolbar controls are no taller than 34px, and all three panels remain aligned. Verify at 390×844 that document width equals viewport width, the existing book stage scrolls internally, and all toolbar/page actions remain visible.

- [x] **Step 3: Update design and validation documentation**

Record the compact control sizes, measured opened-book size, test/build results, and responsive checks without claiming production deployment.

- [x] **Step 4: Commit verification documentation**

Commit message: `docs: record card-focused binder validation`
