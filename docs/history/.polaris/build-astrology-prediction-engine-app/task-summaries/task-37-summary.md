# Task 37 Summary — Studio Chrome: Fidelity Mode & Spec Inspector (Admin-Gated Design QA)

**Status: DONE** — commit `cfc669c`

## What was implemented

### 1. `frontend/lib/fidelity-provider.tsx` (CREATE)
`FidelityProvider` context with three levels: `lo-fi` / `mid-fi` / `hi-fi` (default `hi-fi`).
Mirrors Task 25's `ThemeProvider` mechanism: state mirrored into a `data-fidelity`
attribute on `<html>`, persisted to `localStorage` (`coffeewithastro:fidelity`). No
server-side preference column was added — fidelity is a design-QA lens, not a user
preference (deliberate deviation from the theme's persistence model, documented in
the file docstring).

### 2. `frontend/lib/spec-catalog.ts` (CREATE)
`SPEC_CATALOG` with one entry per new screen in this chunk — `daily-brew`,
`synastry`, `barista-chat`, `prediction-engine`, `coffee-reader` — plus `ui-card`,
`ui-badge`, `ui-button` (Task 26 primitives). Each entry: `id`, `name`, `surface`,
`intent` (UX intent), `apiBinding` (real endpoints: `/api/daily-brew/[kundliId]`,
`/api/synastry`, `/api/ai/chat`, `/api/prediction`, `/api/coffee-reading`, etc.),
`propsSchema`. Analogous to the reference prototype's `WIREFRAME_SPEC_CATALOG`
(which was not present in this repo — only referenced by name in plan.md — so this
is an original analog, per the task's "analogize, don't copy" guidance).

### 3. `frontend/components/chrome/FidelityToggle.tsx` (CREATE)
Button group of the 3 levels (same aria-pressed grammar as `ThemeSwitcher`).
Early-returns `null` unless `useSession()` status is `authenticated` AND
`session.user.role === "ADMIN"` — the genuine gate, not visual hiding. Selecting a
level updates the provider; rendering treatment is pure CSS (see below).

### 4. `frontend/components/chrome/SpecInspectorOverlay.tsx` (CREATE)
Admin-gated the same way (null for non-admins — the global click-capture listener
is only mounted for admins, so the feature is genuinely inert for everyone else).
Flow: "Inspect Specs" arm toggle in the nav → banner → next click on any element
with `data-spec-id` (walked up via `closest`) opens a fixed-position panel showing
the catalog entry (UX intent, API binding, props schema) without navigating away.
The intercepted click is swallowed in the capture phase (`preventDefault` +
`stopPropagation`) so inspecting a link/button never triggers its action. Clicks
on un-annotated areas are not hijacked.

### 5. `frontend/app/dashboard/layout.tsx` (MODIFY)
`FidelityProvider` wraps the whole dashboard (inert at its `hi-fi` default, so
non-admins always see the production rendering — only the admin-gated toggle can
change it). `FidelityToggle` and `SpecInspectorOverlay` mounted in the header next
to `DesignSystemNavLink`/`ThemeSwitcher`/`SubscriptionBadge`. Both self-gate, so
the layout change stays small (no role logic in the layout itself).

### 6. Treatment CSS (`frontend/app/globals.css`, appended)
- `[data-fidelity="lo-fi"] .lofi-target, [data-fidelity="lo-fi"] [data-spec-id]`:
  1px dashed outline (the reference prototype's wireframe treatment), plus a
  mono-font spec label (`data-spec-label`) rendered via `::before` on annotated
  surfaces. `[data-spec-id]` elements get `position: relative` for the label.
- `mid-fi`: subtle warning-colored outline (review cue); label hidden.
- `hi-fi` explicitly hides any leftover annotation (belt-and-braces).
- `@media print` neutralizes the treatment (doesn't fight Task 36's print dossier).
- No component JS per surface — the treatment is one CSS block keyed off the root
  attribute.

### 7. Annotations (minimal, mechanical)
- `lofi-target` class added to the Task 26 primitives: `Card`, `Button`, `Badge`,
  `SectionHeading` (covered once, applies everywhere they're used).
- `data-spec-id` + `data-spec-label` added to the root div of the five screen
  orchestrators: `DailyBrewView`, `SynastryView`, `ChatInterface`,
  `PredictionView`, `CoffeeReaderView`.

### 8. Tests
`frontend/components/chrome/FidelityToggle.test.tsx` (9 tests, jsdom, same
`useSession` mock pattern as `ThemeSwitcher.test.tsx`):
- FidelityToggle renders NOTHING for non-admin authenticated / loading /
  unauthenticated sessions; renders all 3 levels for ADMIN; selecting Lo-Fi sets
  `data-fidelity="lo-fi"` on `<html>`.
- SpecInspectorOverlay renders nothing (no arm toggle, banner, or panel) for
  non-admin/loading; renders arm toggle for ADMIN; arming then clicking an
  annotated element shows the "Daily Brew" catalog entry with its API binding,
  in-place.

## Acceptance criteria verification

| Criterion | Evidence |
|---|---|
| Both controls render only for ADMIN; non-admin never sees them and they're inert | Early-return `null` in both components (tested for `USER`, `loading`, `unauthenticated` — no toggle UI, and the overlay's click listener never mounts). Matches the `session.user.role` typing from `types/next-auth.d.ts` and the client-side `useSession` pattern used in `dashboard/page.tsx` / `ThemeSwitcher`. |
| Lo-fi mode visibly applies dashed-border treatment to Task 26 surfaces + Tasks 29/32/33/35 screens | CSS block in `globals.css`; `.lofi-target` on the 4 primitives (Task 26's shared atoms) and `data-spec-id` on the 5 screen orchestrator roots, plus dashed outlines and spec labels. No per-screen hand-editing beyond the one attribute each. |
| Inspector shows catalog entry without navigation | Fixed-position panel in the overlay; click capture prevents default navigation; tested. |
| Catalog has ≥1 entry per new screen | `daily-brew`, `synastry`, `barista-chat`, `prediction-engine`, `coffee-reader` all present with real API bindings. |

## Verification runs

- `npx tsc --noEmit` — clean
- `npm test` — 31 suites / 205 tests, all passing (includes the 9 new tests)
- `npm run build` — succeeded

## Deviations

- **Inspector arm toggle lives inside `SpecInspectorOverlay`** (rather than a
  separate nav button): the plan didn't specify a separate arm control, and
  keeping it inside the gated component means the layout mount is one element and
  the "inspect" interaction state stays local.
- **No server-side persistence for fidelity** (unlike theme): admin-only QA
  tool; localStorage is sufficient and avoids a Prisma migration outside the
  task's file scope.
- **FidelityProvider wraps the layout unconditionally**: the plan's mount list
  says "mount both, admin-role-conditional" — the *controls* are admin-gated
  (genuinely, via early return), while the provider must be mounted for the
  toggle to function at all and is inert at `hi-fi` for anyone who can't toggle.
  This satisfies "genuinely inert for non-admins" without duplicating role logic
  in the layout.

## Out-of-scope observations (not acted on)

- The `ADMIN` role check is client-side only (per the task's instruction to mirror
  the client pattern); fidelity/inspector state lives in the browser only, so
  there is no server surface to protect — noted in case Task 41's private-ops
  admin UI later wants a server-enforced boundary.
- Task 41's planned ops-admin surface and this task's role-gated chrome are two
  different gating models (per the plan's own notes); nothing needed reconciling
  here.

## Fix Iteration 2
- **Commit**: `929067b` (fix for the single Important finding from `task-37-review-iter-1.md`)
- **Change**: In `frontend/lib/spec-catalog.ts`, replaced the three invented `GET /api/ai/quota` bindings (barista-chat, prediction-engine, coffee-reader entries) with accurate descriptions of the real data flow: quota state (`free_questions_remaining`, `token_balance`) is returned in each response body of the corresponding `POST /api/ai/chat`, `POST /api/prediction`, and `POST /api/coffee-reading` calls, with a note that no separate quota endpoint exists.
- **Verification**: Confirmed all five referenced proxy routes exist (`app/api/daily-brew/[id]/route.ts`, `app/api/synastry/route.ts`, `app/api/ai/chat/route.ts`, `app/api/prediction/route.ts`, `app/api/coffee-reading/route.ts`) and that the hooks (`useBaristaChat`, `usePrediction`, `useCoffeeReading`) populate quota from those response bodies; grep confirms no `ai/quota` reference remains in source. `npx tsc --noEmit`, `npm test` (31 suites / 205 tests), and `npm run build` all pass.
- **Scope**: Only `frontend/lib/spec-catalog.ts` touched. No test changes needed (catalog is data; existing suite stayed green).
