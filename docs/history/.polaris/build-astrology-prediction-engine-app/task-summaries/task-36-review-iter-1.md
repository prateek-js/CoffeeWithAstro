# Task 36 Review — Studio Chrome: Design System Modal & Export Dossier (iter 1)

**Commit:** `a36c3b4` · **Verdict:** REQUEST_CHANGES

## Verification
- Typecheck: PASS (`npx tsc --noEmit`, no output)
- Tests: PASS — 29 suites / 194 tests, including the 8 new `dossier.test.ts` tests
- Build: PASS — `/design-system` present in route output
- Lint: NOT_RUN (no lint script for frontend beyond pre-check skill; not part of this workflow's verification commands)

## Requirements Check
1. `/design-system` renders all 4 themes' tokens LIVE — **met**. `DesignSystemModal.tsx` maps over `THEME_NAMES` and reads `theme.colors[key]`, `theme.typography.*`, `theme.radii[key]`, `theme.elevation[key]` from the imported `THEMES`. Grep for hardcoded hex/rgba in the file returns nothing. The inline `style` props are legitimate: the displayed literal value IS the content; no hardcoded duplicates remain.
2. `dossier.ts` Markdown contains name/DOB/place, Sun/Moon/Ascendant, current dasha, matched rules (if any) — **met**. Tests assert real content (`# Test Kundli — Astrology Dossier`, `**Sun**: Leo 12.35°`, mahadasha/antardasha lords, sorted rule order via `indexOf` comparison) — these would fail if sections were missing; not tautologies.
3. Copy + Print/Save as PDF — **met functionally as code** (clipboard + `window.print()` exist), but see Critical F1: the print output is blank.
4. No new backend endpoint — **met**. Only `/api/kundli/[id]` and `/api/chart/[id]` are consumed; no files under `frontend/app/api/` or `backend/` touched. Not admin-gated, per scope.

## Findings

### Critical
- **frontend/components/chrome/ExportDossierModal.tsx:147 + frontend/app/globals.css:140-155 — Print / Save as PDF produces a blank page.** The modal overlay (the `fixed inset-0 ... print:hidden` div at line 147) is an ancestor of the `.print-dossier` `<pre>` (line 182). At print time, Tailwind's `print:hidden` applies `display: none` to that overlay; `display: none` on an ancestor removes all descendants from the print layout and cannot be counteracted by the `.print-dossier { visibility: visible }` rules in `globals.css` (visibility only makes the subtree visible *within* a rendered box — it does not restore a `display: none` ancestor). Simultaneously, the `@media print { body * { visibility: hidden; } }` block hides everything else. Net result: `window.print()` prints an essentially empty page. The `visibility`-toggle approach described in the CSS comment is only correct if NO ancestor of `.print-dossier` gets `display: none` — the `print:hidden` class on the overlay directly violates that. Fix direction (for implementer): drop `print:hidden` from the overlay and instead neutralize the dark backdrop (`print:bg-transparent` / `print:static` / `print:overflow-visible` on the overlay and the inner dialog box, plus strip the inner `overflow-y-auto`/`max-h` constraints at print), or restructure so `.print-dossier` is portalled outside the overlay.

### Important
- None beyond the above.

### Suggestions
- **frontend/lib/dossier.ts:107** — `now.toISOString().slice(0, 10)` uses the UTC date; the backend's `_current_dasha_lords` uses `now.date()` in its local tz. For users near UTC+5:30 (IST), a dossier generated between local midnight and 05:30 can resolve "today" to the previous day vs. the Daily Brew's dasha. Cosmetic divergence at boundaries only; consistent enough for a reference document, but worth a comment.
- **frontend/components/chrome/DesignSystemModal.tsx** — typography section shows font samples but not the literal `fontSans`/`fontSerif`/`fontMono` values (colors and radii do show literals). Adding the value text (as is done for colors) would make the reference fully self-documenting. Non-blocking; AC is satisfied by live rendering.
- **frontend/app/design-system/page.tsx** — deliberately unauthenticated is acceptable: the page renders only static token values from `design-tokens.ts`, no user data, no fetches. Verified no user data path exists. Fine as-is.
- `DesignSystemModal` uses its own hand-rolled overlay markup rather than a shared modal primitive (mirrors `TokenPurchaseModal`'s pattern, so consistent with existing code); a future shared `<Modal>` primitive would remove the duplication. Non-blocking.

## Verified claims
- Dasha port: `selectCurrentDasha` is a faithful line-for-line port of `backend/app/services/daily_brew_service.py::_current_dasha_lords` (lexical ISO date compare, half-open window `start <= now < end`, clamp-to-first/last, antardasha fallback to mahadasha lord when no children). The chart shape is handled correctly: backend returns `dashas` as `{"dashas": [...]}` (`chart_service.py:295`), `RawChartData.dashas: DashaTree` with `DashaTree.dashas: DashaNode[]`, and `dossier.ts` reads `chart.dashas?.dashas ?? []` — the wrapper is handled.
- sessionStorage: `RunRulesForm.tsx:80` writes `evaluateResultStorageKey(kundliId)` → `astro:evaluate-result:${kundliId}` (Task 16), and the modal reads the same key with a `kundliId` match guard and try/catch; graceful "no results yet" fallback matches AC's "(if any)".
- Print CSS intent exists but is defeated by F1 (see above).
- Scope: no backend files, no Task 37 fidelity/spec-inspector features, `.polaris/` state untouched in this commit.
- Tests are meaningful: sorted-order assertion (`indexOf` comparison), clamp boundary tests, absence-of-results test, missing-planet "Unavailable" path implicitly covered via fixture.

## Deviations judged
- `DesignSystemNavLink.tsx` / `ExportDossierButton.tsx`: thin client boundaries required by server-component pages; permitted and reasonable.
- Inline `style` props in the modal: justified — the token literal is the content; no Tailwind class can express an arbitrary runtime value.
- `/design-system` unauthenticated: acceptable (token values only, no user data; confirmed outside `middleware.ts` matcher `["/dashboard/:path*", "/admin/:path*"]`).

## Conclusion
Everything is in scope, well-tested, and faithful to the backend algorithm — but the print/PDF path, one of the two headline deliverables of the Export Dossier feature (AC 3's "print-optimized layout"), currently yields a blank printed page due to the `print:hidden` ancestor. One targeted fix, then re-verify by actually printing in a browser.
