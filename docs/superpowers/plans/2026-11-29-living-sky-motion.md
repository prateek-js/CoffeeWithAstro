# Living Sky motion layer, Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a Full / Calm / Off motion layer over both existing themes: a background that pauses, honours reduced motion and shows the real Moon and local time of day; glass cards with a cursor highlight and aurora edge; and CSS scroll reveals that are visible by default.

**Architecture:** A `MotionProvider` resolves one effective motion level and publishes it as `data-motion` on `<html>` (for CSS) and through context (for the canvas). The existing canvas is refactored around a small testable frame loop. Pure helpers produce the Moon geometry and the time-of-day phase. Cursor highlight uses one delegated listener. Reveals are CSS only.

**Tech Stack:** Next.js 15, React 19, Tailwind v4 tokens, a 2D canvas, jest + Testing Library. No new dependency (see Global Constraints).

**Spec:** `docs/superpowers/specs/2026-11-29-living-sky-motion-design.md`. Ledger: TASK-060 in `docs/tasks.md`.

**Branch:** implement on a new branch from `main` (suggest `feat/living-sky-motion`), not on `docs/feature-designs`.

## Global Constraints

- Work in `Coding/Self/CoffeeWithAstro` (personal git identity). Never touch global git config.
- **Levels and defaults:** `full`, `calm`, `off`. Default is `full` on a fine pointer, `calm` on a coarse pointer, `off` when `prefers-reduced-motion: reduce`. An explicit stored choice overrides the default, except that `data-fidelity="lo-fi"` always forces `off`. Storage key `cwa-motion` in `localStorage`; any other stored value is ignored.
- **Calm:** fewer stars, no meteors, no cursor parallax, no card highlight, canvas at most 30 frames per second, reveals are plain fades. **Off:** one static frame, no animation loop, no reveals, no highlights.
- Nothing animates in a hidden tab at any level. A canvas averaging over 24 ms per frame for 2 seconds drops to `calm` for the session only and never overwrites the stored choice.
- Content is visible by default: no reveal class may set `opacity: 0` (or move content) outside an `@supports (animation-timeline: view())` block.
- Animate only `transform` and `opacity`. No flashing. New code uses theme tokens only, with no hardcoded colours, no inline styles, no `any`, no new `console.log`.
- Background planets are hidden on any page that shows real planet positions (the landing Live Sky section).
- Time-of-day uses the visitor's local clock only; no location permission. Bands: `predawn` 04:00-06:59, `day` 07:00-16:59, `dusk` 17:00-19:59, `night` 20:00-03:59.
- **Libraries:** no new dependency in this plan. `three`, `@react-three/fiber` and `@react-three/drei` are already installed and current; `motion` is allowed (Prateek, 2026-11-29) only if a step proves CSS cannot do the job, and then the addition is noted in the ledger.
- Run `/pre-check` and `tsc` before pushing. Frontend jest has 6 known pre-existing failures; no new ones.

## Review Focus

- A tab hidden for hours and shown again: the loop resumes with a normal frame, with no burst of catch-up frames and no huge time step in the animation.
- The operating system's reduced-motion setting changes while the page is open: the level updates live, without a reload.
- `localStorage` throws (blocked storage, private mode) or holds garbage such as `"ultra"`: the app falls back to the default and never crashes.
- A browser without `animation-timeline`: every public section is visible and readable.
- The Moon at exactly 0% and 100% illumination and the hours exactly on a band boundary (07:00, 17:00, 20:00, 04:00): correct phase, no flicker between two phases.

---

### Task 1: Motion level resolution and provider

**Files:**
- Create: `frontend/lib/motion.ts`, `frontend/lib/motion-provider.tsx`
- Modify: `frontend/app/layout.tsx` (mount inside `ThemeProvider`)
- Test: `frontend/lib/motion.test.ts`, `frontend/lib/motion-provider.test.tsx`

**Interfaces:**
- Produces:
```ts
export type MotionLevel = "full" | "calm" | "off";
export const MOTION_STORAGE_KEY = "cwa-motion";
export function parseStoredMotion(value: unknown): MotionLevel | null
export function resolveMotionLevel(input: { stored: MotionLevel | null; reducedMotion: boolean; coarsePointer: boolean; loFi: boolean }): MotionLevel
export interface MotionContextValue { level: MotionLevel; effectiveLevel: MotionLevel; reducedMotion: boolean; setLevel(level: MotionLevel): void; downgrade(): void }
export function MotionProvider(props: { children: ReactNode }): JSX.Element
export function useMotion(): MotionContextValue
```
  `level` is the visitor's resolved choice; `effectiveLevel` also reflects the session auto-downgrade and lo-fi. The provider writes `data-motion=<effectiveLevel>` on `<html>`.

- [ ] **Step 1: Write failing `motion.test.ts`:** `parseStoredMotion("calm")` is `"calm"`, `"ultra"`/`null`/`42` give null; the resolution table: no stored value gives full (fine pointer), calm (coarse pointer), off (reduced motion); a stored `"calm"` beats the fine-pointer default; a stored `"full"` beats reduced motion; `loFi: true` gives `"off"` regardless of stored.
- [ ] **Step 2: Run to confirm failure.** `cd frontend && npx jest lib/motion.test.ts`; expected FAIL.
- [ ] **Step 3: Implement `lib/motion.ts`.**
- [ ] **Step 4: Write failing `motion-provider.test.tsx`:** the provider sets `document.documentElement.dataset.motion`; `setLevel("off")` updates the attribute and stores `cwa-motion`; a mocked `matchMedia('(prefers-reduced-motion: reduce)')` change event updates the level live; a `localStorage.getItem` that throws falls back to the default without error; `downgrade()` moves `effectiveLevel` to `calm` but leaves the stored value unchanged; setting `data-fidelity="lo-fi"` on `<html>` (observed with `MutationObserver`) forces `effectiveLevel` `off`.
- [ ] **Step 5: Implement the provider** (`useEffect` for media queries and storage, `MutationObserver` for `data-fidelity`), then run both test files; expected PASS.
- [ ] **Step 6: Commit.** `git add frontend/lib frontend/app/layout.tsx && git commit -m "feat(motion): motion level resolution and provider"`

### Task 2: Motion control

**Files:**
- Create: `frontend/components/chrome/MotionControl.tsx`
- Modify: `frontend/app/page.tsx` (header, beside `ThemeToggle`), `frontend/components/chrome/DashboardNav.tsx` (beside the theme control)
- Test: `frontend/components/chrome/MotionControl.test.tsx`; update `frontend/app/page.test.tsx` and `DashboardNav.test.tsx` mocks if they break

**Interfaces:**
- Consumes: `useMotion`, `MotionLevel`.
- Produces: `export function MotionControl(): JSX.Element` (a three-button group, same `aria-pressed` grammar as `ThemeSwitcher`; labels "Full", "Calm", "Off"; group label "Motion"). Available to every visitor.

- [ ] **Step 1: Write failing tests:** renders three buttons with the current `level` pressed; clicking Calm calls `setLevel("calm")`; under lo-fi the buttons are disabled with a title explaining why; keyboard operable.
- [ ] **Step 2: Run to confirm failure; implement; run to confirm pass.**
- [ ] **Step 3: Place it** in the public header and the dashboard nav; run the two page/nav test files.
- [ ] **Step 4: Commit.** `git add frontend && git commit -m "feat(motion): motion control in the header and dashboard nav"`

### Task 3: Frame loop for the canvas

**Files:**
- Create: `frontend/lib/sky-loop.ts`
- Test: `frontend/lib/sky-loop.test.ts`

**Interfaces:**
- Produces:
```ts
export interface SkyLoopOptions {
  getLevel(): MotionLevel;
  isHidden(): boolean;
  draw(now: number, dt: number): void;
  onSlow(): void;
  raf?: (cb: FrameRequestCallback) => number;
  caf?: (id: number) => void;
}
export function createSkyLoop(options: SkyLoopOptions): { start(): void; stop(): void; refresh(): void }
```
  Rules: `off` draws exactly one frame and schedules nothing; `calm` skips frames closer than 33 ms; `full` draws every frame; a hidden document stops scheduling and resumes with a first frame whose `dt` is clamped to at most 50 ms; if the average frame time exceeds 24 ms over 2 s of drawn frames, `onSlow` is called once; `refresh()` re-evaluates the level (call it when the level changes).

- [ ] **Step 1: Write failing tests with a fake `raf`/`caf` and fake clock:** off draws once and never schedules; calm over 100 ms of 16 ms ticks draws at most 3 frames; full draws every tick; hidden stops scheduling and the next visible frame has `dt <= 50`; slow frames (30 ms for 2 s) call `onSlow` exactly once; `stop()` cancels the pending frame; `refresh()` after the level changes from off to full starts scheduling.
- [ ] **Step 2: Run to confirm failure.** `cd frontend && npx jest lib/sky-loop.test.ts`; expected FAIL.
- [ ] **Step 3: Implement `createSkyLoop`.**
- [ ] **Step 4: Run to confirm pass; commit.** `git add frontend/lib && git commit -m "feat(motion): testable frame loop with level, visibility and slow-frame handling"`

### Task 4: Real Moon and time-of-day helpers

**Files:**
- Create: `frontend/lib/sky-visuals.ts`, `frontend/hooks/useSkyPhase.ts`
- Test: `frontend/lib/sky-visuals.test.ts`, `frontend/hooks/useSkyPhase.test.ts`

**Interfaces:**
- Consumes: `calculateTransitingPlanets` (`lib/moon-transit-engine.ts`) for `moon.illuminationPct` and `moon.paksha`.
- Produces:
```ts
export type SkyPhase = "predawn" | "day" | "dusk" | "night";
export function skyPhaseForHour(hour: number): SkyPhase
export interface MoonGeometry { litFraction: number; waxing: boolean; terminatorOffset: number }   // terminatorOffset in [-1, 1] of the disc radius
export function moonGeometry(illuminationPct: number, waxing: boolean): MoonGeometry
export function currentMoon(date: Date): { illuminationPct: number; waxing: boolean }
export function useSkyPhase(): SkyPhase   // sets data-sky on <html>, rechecks every 5 minutes, pauses when hidden
```

- [ ] **Step 1: Write failing tests:** `skyPhaseForHour` for 3 (night), 4 (predawn), 6 (predawn), 7 (day), 16 (day), 17 (dusk), 19 (dusk), 20 (night), 23 (night), and 0 (night); `moonGeometry(0, true)` has `litFraction` 0, `moonGeometry(100, false)` has `litFraction` 1, `moonGeometry(50, true).terminatorOffset` is 0 and the sign flips for waning; out-of-range input is clamped to 0-100; `currentMoon` returns `waxing` true during Shukla paksha for a known date; `useSkyPhase` sets `data-sky` and updates when fake timers advance across a band boundary.
- [ ] **Step 2: Run to confirm failure; implement; run to confirm pass.**
- [ ] **Step 3: Commit.** `git add frontend/lib frontend/hooks && git commit -m "feat(motion): Moon geometry and time-of-day phase helpers"`

### Task 5: Wire the canvas (levels, real Moon, daylight variant, planet suppression)

**Files:**
- Modify: `frontend/components/ui/CosmicCanvasBackground.tsx`, `frontend/lib/motion-provider.tsx`
- Create: `frontend/hooks/useSuppressSkyPlanets.ts`
- Test: `frontend/components/ui/CosmicCanvasBackground.test.tsx`, `frontend/hooks/useSuppressSkyPlanets.test.tsx`

**Interfaces:**
- Consumes: `createSkyLoop`, `useMotion`, `currentMoon`, `moonGeometry`, `useTheme`.
- Produces: `export function useSuppressSkyPlanets(): void` (while the calling component is mounted, background planets are hidden; reference counted so several callers work); the context gains `planetsSuppressed: boolean`.

- [ ] **Step 1: Write failing tests** (mock `HTMLCanvasElement.getContext` with a recording context and inject a fake loop): at `off` the component draws one frame and registers no `requestAnimationFrame`; at `calm` the star count is smaller than at `full` and no meteors or parallax listener are registered; at `full` the existing behaviour is kept; the visibility listener is removed on unmount; the Moon is drawn using `moonGeometry` for a mocked date; with `planetsSuppressed` true no planet draw calls are made but stars still are; the light theme draws the pale Moon and drifting motes branch and no constellation lines; `onSlow` triggers `downgrade()` from the motion context.
- [ ] **Step 2: Run to confirm failure.** `cd frontend && npx jest components/ui/CosmicCanvasBackground.test.tsx hooks/useSuppressSkyPlanets.test.tsx`; expected FAIL.
- [ ] **Step 3: Refactor `CosmicCanvasBackground`** to drive its drawing through `createSkyLoop`, keep its current drawing code as the `full` path, add the level-dependent star density, meteors and parallax switches, recompute the Moon once a minute (not per frame), and add the daylight variant keyed off the existing light/dark branching. Do not change planet drawing code except to skip it when suppressed.
- [ ] **Step 4: Implement the suppression hook and context field;** run the tests; expected PASS.
- [ ] **Step 5: Commit.** `git add frontend && git commit -m "feat(motion): levels, real Moon and daylight variant in the sky canvas"`

### Task 6: Sky tint, glass highlight and aurora edge

**Files:**
- Create: `frontend/lib/card-glow.ts`
- Modify: `frontend/components/ui/GlassCard.tsx`, `frontend/app/globals.css`, `frontend/lib/motion-provider.tsx` (install the tracker at `full`)
- Test: `frontend/lib/card-glow.test.ts`, `frontend/components/ui/GlassCard.test.tsx`, `frontend/lib/motion-css.test.ts`

**Interfaces:**
- Produces:
```ts
export function installCardGlow(root: Document): () => void
```
  A single delegated `pointermove` listener: for the nearest ancestor `[data-glow-card]` it sets `--mx` and `--my` (pixels from the card's top-left); it ignores pen/touch (`pointerType !== "mouse"`); the returned function removes the listener. `GlassCard` always renders `data-glow-card`.
  CSS: `html[data-sky="..."]` sets a faint overlay built with `color-mix` of existing tokens; the highlight and the aurora edge exist only under `html[data-motion="full"]` and `@media (pointer: fine)`.

- [ ] **Step 1: Write failing tests:** `installCardGlow` sets `--mx`/`--my` for a mouse `pointermove` over a card and nothing for a touch event or outside any card; the cleanup removes the listener; `GlassCard` renders `data-glow-card` and keeps its existing classes and `glow`/`interactive` behaviour; `motion-css.test.ts` reads `globals.css` and asserts the highlight and aurora rules are scoped under `[data-motion="full"]`, no `[data-sky]` rule hardcodes a hex colour, and the reduced-motion block plus a new `[data-motion="off"]` block disable the existing keyframe classes (`.celestial-nebula`, `.celestial-star`, `.animate-steam`, `.animate-float`, `.animate-spin-slow`, the solar orbit and brew classes).
- [ ] **Step 2: Run to confirm failure; implement;** the provider installs the tracker only while `effectiveLevel === "full"`.
- [ ] **Step 3: Run to confirm pass; run `GlassCard` consumers' tests (`npx jest components`) to catch snapshot or class regressions.**
- [ ] **Step 4: Commit.** `git add frontend && git commit -m "feat(motion): sky tint, cursor glow and aurora edge on glass cards"`

### Task 7: Scroll reveals on the public pages

**Files:**
- Modify: `frontend/app/globals.css`, `frontend/app/page.tsx`, `frontend/app/pricing/page.tsx`, `frontend/app/contact-us/page.tsx`
- Test: extend `frontend/lib/motion-css.test.ts`; update the three page tests only if class assertions break

**Interfaces:**
- Produces CSS utilities (names fixed here): `.reveal-rise`, `.reveal-fade`, `.reveal-stagger` (children animate one after another). All use `animation-timeline: view()` inside `@supports (animation-timeline: view())`; under `data-motion="calm"` the rise becomes a plain fade; under `off` they do nothing.

- [ ] **Step 1: Extend the CSS test:** every `.reveal-*` rule that sets `opacity` or `transform` appears inside an `@supports (animation-timeline: view())` block; no `.reveal-*` rule outside such a block hides content; `[data-motion="off"] .reveal-*` sets `animation: none`.
- [ ] **Step 2: Run to confirm failure; implement the utilities.**
- [ ] **Step 3: Apply the classes** to the section wrappers and card grids on the landing, pricing and contact pages only (not to the dashboard, chart, table or form areas, and not to `CosmicHeroBrew`).
- [ ] **Step 4: Run the CSS test and the three page tests; expected PASS.**
- [ ] **Step 5: Commit.** `git add frontend && git commit -m "feat(motion): CSS scroll reveals on public pages"`

### Task 8: Cleanup, cross-plan hook, verification, ledger

**Files:**
- Delete or repurpose: `frontend/components/ui/AnimatedCelestialBackground.tsx` (confirm with a repository-wide search that nothing imports it; delete if unused)
- Modify: `docs/superpowers/plans/2026-11-29-landing-live-sky.md` (note), `docs/tasks.md`, `docs/ui-features-web.md`

- [ ] **Step 1: Remove the unused background** (or reuse it for the Calm level if the search finds a use) and keep its CSS classes only if still referenced.
- [ ] **Step 2: Cross-plan hook.** If `LiveSky` (landing plan, task 3) already exists, make it call `useSuppressSkyPlanets()` and add a test that mounting `LiveSky` sets `planetsSuppressed`. If it does not exist yet, add one line to that plan's task 3 stating it must call the hook.
- [ ] **Step 3: Browser check** at 1360 px and 390 px, both themes, at Full, Calm and Off: reduced-motion emulation; a browser without scroll-driven animation (content visible); a hidden tab (no frames, check with the performance panel); a 6x CPU throttle triggering the downgrade to Calm without changing the stored choice; contrast of text over cards; the landing page with the orrery (no background planets); the Moon matching the phase shown by the Live Sky Moon card.
- [ ] **Step 4: Quality gates.** `/pre-check`, `cd frontend && npx tsc --noEmit && npx jest` (only the 6 known failures).
- [ ] **Step 5: Ledger and docs.** Update TASK-060 (what shipped; whether any library was added) and add the Motion control and the data attributes (`data-motion`, `data-sky`, `data-glow-card`) to `docs/ui-features-web.md`.
- [ ] **Step 6: Commit and push the branch.**
```bash
git add frontend docs/tasks.md docs/ui-features-web.md docs/superpowers/plans/2026-11-29-landing-live-sky.md
git commit -m "feat(motion): finish Living Sky, remove unused background, docs"
git push -u origin HEAD
```
