# Task 36 Review — Design System Modal & Export Dossier (iter 2)

**Commit:** `b759cd6` (fix on top of `a36c3b4`) · **Verdict:** APPROVE

## Verification
- Typecheck: PASS (`npx tsc --noEmit`, no output)
- Tests: PASS — 30 suites / 196 tests, including the 2 new `ExportDossierModal.test.tsx` regression tests
- Build: PASS — all routes present including `/design-system`
- Lint: NOT_RUN (no lint script beyond pre-check skill; not part of this workflow's verification commands)

## Critical F1 (iter 1) — independently confirmed fixed

The iter-1 Critical was: overlay carried `print:hidden` (`display: none` at print) and was an ancestor of `.print-dossier`, blanking the printout.

Commit `b759cd6` is the correct fix, verified by reasoning through the actual cascade:

1. **`print:hidden` removed from the overlay.** The overlay now reads
   `print:static print:block print:overflow-visible print:bg-transparent print:p-0`.
   These compile to `@media print { position: static; display: block; overflow: visible; background: transparent; padding: 0 }` — standard Tailwind print-variant output, all individually overridable properties, none of which remove the element from the print layout. The element stays rendered.
2. **No remaining `display:none`/`hidden` ancestor at print.** Verified the full ancestor chain at the point of use: `app/dashboard/kundlis/[id]/page.tsx` mounts `ExportDossierButton` → modal overlay → dialog card → scroll container → `.print-dossier` `<pre>`. No React portal (confirmed by reading the component). Page containers are plain flex divs (`flex min-h-screen flex-col`, `flex flex-col gap-6 p-8`) — no `hidden`, no `overflow-hidden`, no conditional rendering that could hide the subtree at print. The modal is conditionally rendered only by `isOpen`, and `window.print()` is only invokable while the modal is open, so the subtree is in the DOM at print time.
3. **No print-time clipping that would truncate content.** All three potential clippers are neutralized at print:
   - Dialog card: `print:max-h-none print:w-auto print:max-w-none print:border-0 print:bg-transparent print:p-0 print:shadow-none` — the `max-h-[85vh]` clip is removed.
   - Scroll container: `print:overflow-visible` — the `overflow-y-auto` clip is removed.
   - Overlay: `print:overflow-visible`, `print:static`.
   With all ancestors positioned `static` at print, the `.print-dossier { position: absolute; inset: 0 }` rule in `globals.css` resolves against the page box, so the dossier is repositioned cleanly for the printed page — exactly the pattern's design.
4. **globals.css print block unchanged in behavior** — only the doc-comment was extended with the invariant ("no ancestor of `.print-dossier` may be `display: none` at print time"), which is good defensive documentation.
5. **Backdrop neutralization is cosmetic, not structural** — `bg-black/50 → print:bg-transparent` is invisible under the existing `body * { visibility: hidden }` + dossier-repositioning rules; correct.

## Regression test quality — confirmed meaningful

`ExportDossierModal.test.tsx` pins the contract in two tests:
- Ready state renders the dossier inside a `.print-dossier` element (asserts `toHaveClass("print-dossier")` on real fetched content, not a stub).
- The overlay test asserts `className` does **not** contain `print:hidden`, **does** contain `print:static` and `print:overflow-visible`, and that the `.print-dossier` content is a DOM descendant of the overlay.

Would it fail on regression? Yes — if someone re-added `print:hidden` to the overlay, the `not.toContain("print:hidden")` assertion fails; if someone removed the neutralizing variants, the `toContain` assertions fail. If someone restructured to a portal, the `overlay.contains(dossier)` assertion fails. This is a className-contract test rather than a true print-media simulation (jsdom cannot exercise `@media print`), but for this codebase it is the strongest possible regression pin and directly encodes the invariant from iter 1. Acceptable.

## Scope check

`git diff a36c3b4..b759cd6 --stat`: exactly 3 files — `frontend/app/globals.css` (+7 comment lines), `frontend/components/chrome/ExportDossierModal.tsx` (+13/-3 className/comment changes), `frontend/components/chrome/ExportDossierModal.test.tsx` (new, 103 lines). No changes to `dossier.ts`, `DesignSystemModal`, `design-tokens.ts`, backend, API routes, or `.polaris/` state. Confirmed.

## Iter-1 non-blocking findings — untouched, as expected

- `dossier.ts:107` UTC-vs-local "today" nuance — unchanged (correct per scope).
- `DesignSystemModal` typography literals — unchanged.
- Hand-rolled overlay duplication, unauthenticated `/design-system` — unchanged.

## Requirements Check (unchanged from iter 1)
1. `/design-system` renders all 4 themes' tokens LIVE — met (unchanged).
2. Dossier Markdown sections — met (unchanged).
3. Copy + Print/Save as PDF — now met end-to-end: the print path renders the dossier instead of a blank page.
4. No new backend endpoint — met (unchanged).

## Findings

### Critical
- None.

### Important
- None.

### Suggestions
- **frontend/components/chrome/ExportDossierModal.test.tsx:95-99** — the overlay test relies on `container.firstElementChild` being the overlay; if the component ever gains a wrapping fragment sibling or an ErrorBoundary wrapper above the overlay, the assertion would silently target the wrong node. A `container.querySelector('[role="dialog"]')?.parentElement` anchor would be more robust. Non-blocking.
- **frontend/app/globals.css:151-160** — the visibility-toggle approach depends on Tailwind's `print:` variant emitting `@media print` (which it does by default). If the project ever moves to a print stylesheet strategy where `print:` variants are disabled, both the CSS block and the modal's classes would need review. The new code comment covers this adequately; no action needed.

## Conclusion
The fix is minimal, correct, in-place, and well-documented; the cascade was independently traced end-to-end and no remaining ancestor can blank or clip the printout. All 30 suites / 196 tests, typecheck, and build pass. Task 36 is done.
