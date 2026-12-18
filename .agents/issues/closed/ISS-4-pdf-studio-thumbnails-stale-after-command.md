# ISS-4: PDF Studio thumbnails may not redraw after a chat or WebMCP command

**What:** the delegate's check screenshot (2026-12-18), taken after `rotate_pages` (page 2, 90°) and `add_text` (page 1) through WebMCP, shows page 2's thumbnail still portrait and page 1's thumbnail without the text. The exported PDF was right (2 pages, rotations `[0, 90]`).

**Expected:** thumbnails show each page as it will export, whether the edit came from the UI, the chat or WebMCP.

**Repro:** built site, `/tools/pdf-editor/`, load a multi-page PDF, run `pdf_editor_run` with `rotate_pages` from `document.modelContext` / the runner, look at the left strip. Check whether the UI rotate buttons have the same gap (they may draw the rotation with CSS only).

**Severity:** low (display only; output is correct).

**Fix idea:** key the thumbnail render on the page's rotation and an edit revision from the controller in `src/tools/pdf/pdf-editor/Editor.tsx`, and draw annotations on thumbnails, or say they are not shown.

**Fixed:** 2026-12-18 — PDF Studio thumbnails now key on each page's rotation and per-page edit revision, draw the same primitives as the export (text, shapes, highlights, ink, whiteout, redaction, images and signatures) over the pdf.js page, render lazily via IntersectionObserver, and are driven by controller revisions for UI, chat-runner and WebMCP edits. Verified in Chrome on the built site with UI rotation, WebMCP `pdf_editor_run`, text, image and signature edits, and a pdf-lib check of the exported file.
