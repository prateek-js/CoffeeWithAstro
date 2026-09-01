# Task 36 Summary — Studio Chrome: Design System Modal & Export Dossier

**Status:** DONE

## What was implemented

Two independent, always-available product features — neither admin-gated, neither requiring a new backend endpoint.

### 1. Design System reference (view + modal)

- `frontend/components/chrome/DesignSystemModal.tsx` — exports `DesignSystemReference()` (the raw content) and `DesignSystemModal({isOpen, onClose})` (the same content wrapped in the app's standard modal chrome, matching `TokenPurchaseModal`'s dialog pattern). Renders, LIVE, for every entry in `lib/design-tokens.ts`'s `THEME_NAMES`/`THEMES`:
  - Color swatches for all 11 `ThemeColors` roles (background, foreground, surface, surfaceMuted, border, primary, primaryForeground, accent, success, warning, danger), each showing the swatch plus its literal hex value.
  - Typography samples for `fontSans`/`fontSerif`/`fontMono`.
  - Radii samples (`sm`/`md`/`lg`/`xl`) rendered as boxes with the actual `border-radius` applied.
  - Elevation samples (`sm`/`md`/`lg`) rendered as boxes with the actual `box-shadow` applied.
  - No hardcoded color/radius/shadow values anywhere in this file — every visual value is read from `THEMES[name]` at render time, so a future edit to `design-tokens.ts` shows up here with zero code changes.
- `frontend/app/design-system/page.tsx` — standalone server-component page at `/design-system` rendering `DesignSystemReference`. Deliberately outside `/dashboard` and `/admin`, so `middleware.ts`'s route matcher (`["/dashboard/:path*", "/admin/:path*"]`) does not require a session — confirmed by reading `middleware.ts`; this is a static reference of theme tokens, not user data.
- `frontend/components/chrome/DesignSystemNavLink.tsx` — minimal client component (button + local `isOpen` state) mounted in the dashboard nav, opening `DesignSystemModal`. Added to `frontend/app/dashboard/layout.tsx`'s header action-icons row.

### 2. Export Dossier

- `frontend/lib/dossier.ts` — pure Markdown-generation module, no I/O:
  - `selectCurrentDasha(mahadashas, now)` — mirrors the backend's `daily_brew_service.py::_current_dasha_lords` date-window/clamp algorithm exactly (lexical ISO date-string comparison, clamp to first/last chapter at both Mahadasha and Antardasha level).
  - `buildDossierMarkdown({kundli, chart, evaluateResult, now})` — assembles a Markdown document with sections: title + generated-at timestamp, Birth Details (name/DOB/time/place), Chart Summary (Sun/Moon/Ascendant sign + degree + retrograde flag), Current Dasha (Mahadasha/Antardasha lord), and Matched Rules (grouped by category, sorted by strength descending, from the most recent client-side evaluate result — or an explicit "no results yet" note when none exists).
- `frontend/lib/dossier.test.ts` — Jest unit tests covering `selectCurrentDasha` (in-range selection, clamp-to-first, clamp-to-last) and `buildDossierMarkdown` (birth details, Sun/Moon/Ascendant formatting, current dasha section, matched-rules section present and sorted, matched-rules section absent). 8 tests, all passing.
- `frontend/components/chrome/ExportDossierModal.tsx` — client modal. On open, fetches `/api/kundli/${kundliId}` and `/api/chart/${kundliId}` (existing routes, reused read-only) in parallel, maps non-OK statuses to friendly messages, reads the most recent evaluate result from `sessionStorage` (Task 16's `evaluateResultStorageKey`, guarded by try/catch and a `kundliId` match check), builds the Markdown via `buildDossierMarkdown`, and renders it in a `<pre className="print-dossier ...">` inside a scrollable preview. Provides two actions: "Copy to clipboard" (`navigator.clipboard.writeText`, label resets after 2s) and "Print / Save as PDF" (`window.print()`).
- `frontend/components/kundli/ExportDossierButton.tsx` — thin client wrapper (mirrors `DeleteKundliButton`'s reason for existing: the kundli detail page is a server component and needs a client boundary to hold modal-open state) rendering the trigger button + `ExportDossierModal`. Wired into `frontend/app/dashboard/kundlis/[id]/page.tsx`'s action-buttons row.
- `frontend/app/globals.css` — added a `@media print` block: hides everything on the page except `.print-dossier` (visibility-toggle, not `display:none`, so nested layout inside `.print-dossier` isn't collapsed), giving the dossier plain black-on-white print styling. This is the entire "export to PDF" mechanism per NFR #7 Amendment 3 — the browser's own print-to-PDF flow does the rendering, no new dependency added.

## Acceptance criteria verification

- **`/design-system` (and modal) renders all 4 themes' token values LIVE, no hardcoded duplicate values** — verified by code inspection: `DesignSystemReference` maps over `THEME_NAMES` and reads every displayed value (`theme.colors[key]`, `theme.typography.*`, `theme.radii[key]`, `theme.elevation[key]`) directly from the imported `THEMES` object; `npm run build` output confirms `/design-system` is a built route.
- **`dossier.ts` produces Markdown containing kundli name/DOB/place, Sun/Moon/Ascendant, current dasha, and most recent matched-rules result (if any)** — verified by the 8 passing unit tests in `dossier.test.ts`, which assert on the presence of each of these sections/values in the generated Markdown for both the "with results" and "without results" cases.
- **`ExportDossierModal` offers copy-to-clipboard and print/Save-as-PDF** — verified by code inspection: two `Button`s calling `navigator.clipboard.writeText` and `window.print()` respectively.
- **Neither feature requires a new backend endpoint** — verified: `ExportDossierModal` only calls the pre-existing `/api/kundli/[id]` and `/api/chart/[id]` proxy routes; the Design System view reads only local token config. No files under `frontend/app/api/` or the FastAPI backend were touched.

## Verification

- `cd frontend && npx tsc --noEmit` — pass (no output)
- `npm test` — 29 suites / 194 tests pass (including the new 8 in `dossier.test.ts`)
- `npm run build` — succeeds; `/design-system` present in the route output alongside all existing routes

## Deviations

- Added two files beyond Task 36's explicit CREATE/MODIFY list: `frontend/components/chrome/DesignSystemNavLink.tsx` and `frontend/components/kundli/ExportDossierButton.tsx`. Both are thin client-component boundaries required to mount the two new modals from existing server components (`dashboard/layout.tsx` and the kundli detail page) — permitted by the task's own instructions ("May add minimal nav entry points ... using judgment").
- `DesignSystemModal.tsx` uses inline `style` props (`backgroundColor`, `fontFamily`, `borderRadius`, `boxShadow`) driven directly from `THEMES` values rather than Tailwind utility classes, because the literal token value being displayed IS the content being demonstrated, not decoration — the same rationale already used by `GunaBreakdown.tsx`'s data-driven `style={{width: ...}}` bars elsewhere in the codebase. No general-purpose Tailwind utility class can represent an arbitrary runtime color/radius/shadow string.
- `/design-system` is intentionally left outside `middleware.ts`'s auth-guarded route matchers (`/dashboard/:path*`, `/admin/:path*`) — confirmed deliberate, not an oversight, since the page shows only static theme-token values, no user-specific data.

## Issues / follow-ups (not fixed, with rationale)

- `ExportDossierModal`'s matched-rules section depends on `sessionStorage` populated by Task 16's `RunRulesForm`; if a user has never run rule evaluation for a kundli in the current browser session (or cleared storage), the dossier correctly falls back to the "no rule evaluation results are available yet" note rather than fabricating data — this is expected behavior per the client-side-only persistence design established in Task 16, not a gap in this task.
- The color placeholders in `design-tokens.ts` remain unchanged (per that file's own docstring, they're pending final Figma mockups) — the Design System view intentionally surfaces those placeholder values as-is rather than proposing new ones, consistent with the "don't over-polish" guidance for this task.

## Fix Iteration 2

**Commit:** `b759cd6` — fixes review iter 1 Critical F1 (blank print output).

### What changed
- `frontend/components/chrome/ExportDossierModal.tsx` — removed `print:hidden` from the modal overlay (it was an ancestor of `.print-dossier`; `display: none` at print time stripped all descendants from the print layout, making "Print / Save as PDF" print a blank page). Replaced with print variants that neutralize the modal chrome instead:
  - Overlay: `print:static print:block print:overflow-visible print:bg-transparent print:p-0`.
  - Dialog card: `print:max-h-none print:w-auto print:max-w-none print:border-0 print:bg-transparent print:p-0 print:shadow-none`.
  - Scroll-clipping container: `print:overflow-visible print:rounded-none print:border-0 print:bg-transparent print:p-0`.
  Added a code comment documenting why the overlay must not carry `print:hidden` (ancestor `display: none` cannot be counteracted by the visibility-toggle).
- `frontend/app/globals.css` — no rule changes; extended the print-block docstring to state the invariant the pattern depends on (no ancestor of `.print-dossier` may be `display: none` at print time) so a future editor doesn't reintroduce the bug. The `.print-dossier { position: absolute; inset: 0; ... }` rule repositions the content for the printed page as before.
- `frontend/components/chrome/ExportDossierModal.test.tsx` (new) — regression test pinning the print-layout contract: (1) the ready state renders the dossier inside a `.print-dossier` element, (2) the overlay's className contains no `print:hidden`, contains the neutralizing `print:static`/`print:overflow-visible` variants, and contains the `.print-dossier` content as a DOM descendant.

### Why this approach
The reviewer offered two directions (neutralize at print vs. portal). Neutralizing in place is the smallest change — no portal restructuring, no change to the modal's interaction code, and it keeps the existing `@media print` visibility-toggle pattern in globals.css working as designed. Verification was done against the actual DOM: the overlay and dialog are plain siblings/ancestors of `.print-dossier` (no React portal), so print-variant neutralization is sufficient.

### Verification
- `npx tsc --noEmit` — PASS
- `npm test` — PASS: 30 suites / 196 tests (up from 29/194; +1 new suite, +2 new tests), all green
- `npm run build` — PASS
- No changes to dossier.ts, DesignSystemModal, design tokens, backend, or `.polaris/` state. Non-blocking reviewer suggestions (UTC dasha nuance, typography literals) intentionally not addressed per scope.
