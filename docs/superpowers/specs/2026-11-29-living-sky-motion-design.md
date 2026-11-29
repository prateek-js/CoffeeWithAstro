# Living Sky: a motion layer for the whole app

Date: 2026-11-29. Status: **Approved by Prateek 2026-11-29**, with permission to upgrade versions and add libraries where needed (see Constraints). Implementation plan: `docs/superpowers/plans/2026-11-29-living-sky-motion.md`. Ledger entry: TASK-060 in `docs/tasks.md`. Related: TASK-059 (landing Live Sky section), which shares the real-sky data.

## Intent
CoffeeWithAstro looks and behaves like a regular website: conventional pages with some decoration behind them. Prateek wants it to feel like a moving, designed web app. Of the three directions offered (Living Sky, Observatory, Illustrated Café), Prateek chose **Living Sky** as the foundation: the whole app sits on the real sky, which reacts to the visitor, to scrolling, and to the actual time and Moon.

This is a **motion layer over the two existing colour themes** (Midnight Roast and Stardust Latte), not a third colour theme.

## Goals
- A visitor-controlled **motion level**: Full, Calm or Off, with sensible automatic defaults.
- A background that is alive but cheap: it pauses when the tab is hidden, honours the operating system's reduced-motion setting, and degrades on weak devices.
- **The real sky in the background:** the real Moon phase, and a gentle tint that follows the visitor's local time of day.
- Glass cards that feel physical: a soft moving highlight that follows the cursor, and a slow aurora edge on the featured cards.
- **Scroll-driven reveals** for the public pages, so sections arrive as you scroll instead of all being there at once.
- Both themes get a treatment that suits them (night sky for Midnight Roast, a daylight dust-and-light variant for Stardust Latte).

## Non-goals
- No new colour theme and no changes to the token palette.
- No page-transition system and no 3D card tilt in this task. They are the "Observatory" touches, kept for a separate task after a feasibility check (see Open decisions).
- No new animation library in the first version; CSS first.
- No real planet positions in the background in this task (see Open decisions).
- No mobile (Expo) app changes.
- No motion on data-heavy surfaces (chart views, tables, rule builder). They get the background only.

## Anti-goals
- **Content must never depend on motion.** If scroll-driven animation is unsupported, or JavaScript fails, every section is simply visible. No element starts hidden unless the browser has confirmed it can animate it in.
- **No two competing skies on one page.** A decorative planet in the background must never contradict a real-position display on the same page (the landing Live Sky orrery). Where real positions are shown, the background hides its planets.
- **Reading comes first.** Motion never reduces text contrast or distracts from a chart, a table or a form.
- **No battery drain.** Nothing runs in a hidden tab, and "Off" means no animation loop at all.
- No flashing or fast strobing anywhere.

## Constraints
- Next.js 15 App Router, React 19, Tailwind v4 tokens. Colours come from theme tokens only; no new hardcoded colours in new code.
- `prefers-reduced-motion: reduce` means motion is **Off** by default (the visitor can still choose Calm explicitly).
- The admin "lo-fi" fidelity mode (`data-fidelity="lo-fi"`) forces motion Off, so studio review of layout is not disturbed.
- Animate only `transform` and `opacity`; no animation of layout properties.
- Repo rules: no inline styles without approval, no `any`, no new `console.log`, fonts only in `index.scss`, run `/pre-check` before pushing.
- **Libraries (decided by Prateek 2026-11-29):** upgrading versions and adding `three.js`, `motion` (Motion for React) and React Three Fiber is allowed where needed. Checked the same day: `three` 0.186, `@react-three/fiber` 9.7 and `@react-three/drei` 10.7 are already installed and current, so no upgrade is needed, and `motion` is not installed. This task does not need any of them (2D canvas, CSS and small hooks), so it adds no dependency. They are available to the follow-up Observatory touches (3D card tilt, page transitions) and to any step that proves CSS cannot do the job, in which case the addition is noted in the ledger.

## What exists today (relevant facts)
- `components/ui/CosmicCanvasBackground.tsx` (630 lines) is mounted once in `app/layout.tsx`. It already draws stars, constellations, meteors and labelled planets on a canvas with cursor parallax. Its planets move at decorative speeds, not real positions.
- That canvas runs a continuous animation loop on every page. It does not pause when the tab is hidden, and it ignores `prefers-reduced-motion` (the CSS rule for reduced motion cannot reach a canvas).
- `components/ui/AnimatedCelestialBackground.tsx` (CSS nebulae and twinkling stars) appears to be unused now; it can be removed or reused for the Calm level.
- `globals.css` already has keyframes for drift, twinkle, steam, orbit and float, and a reduced-motion block for those CSS classes.
- `GlassCard` has a static glare and glow. Themes switch through `data-theme` and CSS variables; `FidelityProvider` sets `data-fidelity`.
- `lib/moon-transit-engine.ts` can give the Moon's illumination and phase for any moment in the browser (used by the landing Live Sky plan).
- No animation library is installed. There are no scroll-driven animations or view transitions in the code today.

## Approaches considered

**Where the motion setting is stored**
1. **In the browser (localStorage), applied as a `data-motion` attribute on the page (chosen).** Motion capability depends on the device (a phone and a desktop differ), so a per-device choice is right. No database change, no migration, and nothing to flash because the animation only starts after the page loads.
2. A column on the user like `themePreference`. Follows the user across devices, but needs a migration and an API, and the wrong level on a weak phone is worse than a lost preference.

**How to build the sky**
1. **Extend the existing canvas with a motion controller (chosen).** Keep what Prateek already has, fix its three gaps (pausing, reduced motion, cost), then add the real Moon and the time-of-day tint.
2. Replace it with a new WebGL scene. Richer, but a large new surface for bugs and battery use before the basics are fixed.

**Scroll reveals**
1. **CSS scroll-driven animation (`animation-timeline: view()`) with a plain fallback (chosen).** No library, no JavaScript per element, and where it is unsupported the content simply shows.
2. A JavaScript animation library for every reveal. More control, more weight, and more ways for content to be stuck invisible.

## Design

### 1. Motion level and controller
- **Levels:** Full, Calm, Off.
  - **Full:** everything below.
  - **Calm:** fewer stars, no meteors, no cursor parallax, no card highlight, canvas capped at 30 frames per second, reveals shown as simple fades.
  - **Off:** a single static frame of the sky, no loop, no reveals, no highlights.
- **Defaults:** Full on desktop-class devices; Calm on touch-first devices; Off when the operating system asks for reduced motion; Off in lo-fi fidelity. The visitor's explicit choice wins over the default, except lo-fi, which always wins.
- **Provider:** a `MotionProvider` exposes `{ level, setLevel, reducedMotion }`, sets `data-motion="full|calm|off"` on `<html>`, and stores the choice in the browser. CSS reads the attribute; the canvas reads the context.
- **Control:** a small Motion control (three choices) placed next to the theme toggle on the public header and in the dashboard navigation. It is available to every visitor, not admin-only.
- **Auto-downgrade:** if the canvas averages slower than about 24 ms per frame for two seconds, it drops to Calm for the rest of the session and does not overwrite the saved choice.

### 2. Canvas fixes (foundation)
- Pause the loop when the tab is hidden, and resume when it is visible again.
- Off draws one static frame and starts no loop; Calm caps the frame rate and thins the stars; Full is today's behaviour.
- Nothing about the canvas may run during server rendering; it starts after mount, as today.

### 3. The real sky
- **Moon:** the canvas draws a luminous Moon whose phase (illumination and waxing or waning) comes from the same engine data the landing Live Sky section uses. The phase is computed once a minute, not per frame. The drawing logic is a pure helper so it can be tested.
- **Time of day:** a pure function turns the visitor's local hour into a sky tint (deep night, pre-dawn, day, dusk) published as CSS variables derived from existing theme tokens. The change is slow and subtle. It uses the local clock only, so no location permission is ever asked.
- **Planets:** the background's decorative planets stay decorative and are **hidden on pages that show real positions** (the landing Live Sky section). A later task may drive them from real longitudes (Open decisions).
- **Themes:** Midnight Roast keeps the night sky with stars, constellations and the Moon. Stardust Latte gets a daylight variant: drifting light motes and a faint, pale Moon, with no dark sky.

### 4. Glass and light
- **Cursor highlight (Full, fine pointer only):** one shared pointer listener updates two CSS variables on the card under the cursor; the card draws a soft radial highlight from them. No per-card listeners.
- **Aurora edge:** featured cards (`glow`) get a slow, low-contrast moving gradient on their border using tokens. Off in Calm and Off.
- Implemented as additions to `GlassCard`, behind the motion attribute, so existing pages need no change.

### 5. Scroll reveals
- A small set of CSS utility classes (rise, fade, stagger) using `animation-timeline: view()`, wrapped in `@supports` so unsupported browsers show everything immediately.
- **Opt-in per section** on the public pages first: the landing page, pricing, contact. The dashboard's chart, table and form areas do not opt in.

### 6. Where it ships first
- Landing page and public pages, then the dashboard shell (background and card highlight only). Chart, rules and other data-heavy pages get the background at most.

## Risks
- **Battery and CPU:** the existing canvas always runs. The pause, frame cap, Off state and auto-downgrade address this, and a performance check on a low-end phone is part of done.
- **Browser support:** scroll-driven animation is not available everywhere. The fallback must be verified in a browser without it.
- **Legibility over motion:** moving light behind text can hurt contrast. Cards keep their glass backing, and contrast is checked in both themes.
- **Two skies on the landing page:** the background and the orrery. Handled by hiding background planets where real positions are shown, and by testing it.
- **Scope creep toward Observatory:** page transitions and 3D tilt are tempting. They are explicitly a separate task.

## Testing and verification (outline)
- Motion provider: defaults per condition (fine pointer, touch, reduced motion, lo-fi), an explicit choice overrides the default except under lo-fi, the attribute is set, and the choice persists.
- Canvas controller: no animation loop when Off (a single frame is drawn), the loop stops on a hidden tab and resumes, Calm caps the frame rate, and an auto-downgrade does not change the saved choice.
- Pure helpers: Moon drawing geometry for new, quarter, gibbous and full phases; the time-of-day tint for each hour band.
- `GlassCard`: highlight and aurora classes only appear when the motion level allows; existing snapshot and class tests still pass.
- Browser checks, in both themes: reduced-motion emulation, a browser without scroll-driven animation (content visible), Off and Calm and Full visually, contrast over cards, a throttled-CPU run to confirm the auto-downgrade, and the landing page with the orrery present.
- Run `/pre-check`, `tsc`, and the full frontend jest suite (6 known pre-existing failures only).

## Open decisions
1. **Real planets in the background.** Default: no in this task. The Moon is real, the planets stay decorative and hidden where real positions are shown. A later task could drive them from the same engine once the landing accuracy gate (TASK-059, task 1) has passed.
2. **Observatory touches (3D card tilt, page transitions).** Default: not in this task. Page transitions in particular depend on what Next.js 15.5 and React 19.1 support for client-side navigation, and need a short feasibility check first.
3. **Where the Motion control lives.** Default: next to the theme toggle in the public header and the dashboard navigation.
4. **Default on phones.** Default: Calm.

## Left to the builder
- Star counts and frame budgets for each level.
- Exact highlight and aurora styling, within the token palette.
- Whether `AnimatedCelestialBackground` is deleted or reused for Calm.
- The exact class names for the reveal utilities.
