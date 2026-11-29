# Landing page: Live Sky section and consolidated "Get started" band

Date: 2026-11-29. Status: approach approved by Prateek in conversation ("go with defaults"). Accuracy handling decided the same day: hard gate first. Smaller gaps raised by the design review are settled below and marked "my call". **Approved by Prateek 2026-11-29.** Implementation plan: `docs/superpowers/plans/2026-11-29-landing-live-sky.md`. Ledger: TASK-059.

## Intent
The public home page (`frontend/app/page.tsx`) feels like three different pages. The bottom half is the Consultations block (package list plus contact card), which `/contact-us` repeats with the same packages, and the nav sends visitors out to `/pricing` and `/contact-us`. Visitors see little that is alive or specific to today. Prateek wants the home page to be more intuitive and interactive, and to show the sky as it is right now: where the Moon is (rashi, nakshatra, illumination) and where the other grahas are, in a moving solar-system style view.

## Goals
- A **Live Sky** section on the home page, between the hero and Philosophy.
  - **Moon card:** illumination %, phase name, tithi and paksha, current rashi, nakshatra and pada, and the time of its next sign change.
  - **Graha list:** Sun, Mars, Mercury, Jupiter, Venus, Saturn, Rahu, Ketu. Each row shows rashi, nakshatra, pada, and a retrograde badge when it applies.
  - **Orrery:** a moving, interactive solar-system style view of the same data (see Design).
- The lower half of the home page becomes one **Get started** band with Plans and 1-on-1 Consults tabs plus a short contact strip, instead of a full copy of `/contact-us`.
- Header nav moves to on-page anchors (Live Sky, Philosophy, Get started) so the page reads as one flow.
- Works signed out, with no API call and no login.

## Non-goals
- No change to the Daily Cosmic Brew Bar (`CosmicHeroBrew`). It stays exactly as is.
- No mobile (Expo) changes.
- No backend changes in the base plan.
- `/pricing` and `/contact-us` are not removed or redesigned. They stay as the deep pages.
- No per-user or per-location sky. Rashi and nakshatra are the same for every viewer (sidereal, geocentric).

## Anti-goals
- A planet drawn in one sign while the list says another. The picture and the data must never disagree.
- Existing links must keep working: `/contact-us?plan=<id>` and the WhatsApp/mailto inquiry links.
- No hydration warnings from time-dependent values rendered on the server.
- The page must stay usable with WebGL off, with reduced motion on, and on a small phone.
- Do not claim "Swiss Ephemeris Precision" next to numbers that come from a different engine unless they are verified to agree (see Accuracy).

## Constraints
- **Data source:** `frontend/lib/moon-transit-engine.ts`. `calculateTransitingPlanets(date)` returns the 9 grahas plus Moon details (illumination, phase, tithi, paksha). `calculateMoonIngressSchedule` gives the next Moon sign change. Both run in the browser. The backend `/daily-brew/moon-cycle` needs login, so it is not used here.
- **Stack:** Next.js 15 App Router, React 19, `three` + `@react-three/fiber` + `@react-three/drei` already installed. `MoonGraphic` (`components/dashboard/MoonGraphic.tsx`) already draws a moon at a given illumination.
- **Theming:** use existing design tokens and Tailwind classes only. The page must look right in both `cosmic-dark` and `latte-light`.
- **Feature flags:** `pricing_page` defaults to `HIDDEN` and drives the Pricing links today. The new band must respect it. Flags are UI-only gating (accepted); no server-side enforcement.
- **Repo rules:** no inline styles without approval, no `any`, no new `console.log`, fonts only in `index.scss`, and run `/pre-check` before pushing.
- **Where the work happens:** `Coding/Self/CoffeeWithAstro` (personal git identity). The Claude session started in `Coding/Work/CoffeeWithAstro`, which holds only a stale `.next` folder.

## Approaches considered
**Orrery model**
1. Heliocentric (Sun at centre, true orbits). It looks authentic, but rashi and nakshatra are geocentric, so the drawn position would not match the label. Rejected.
2. **Geocentric zodiac wheel (chosen):** Earth at the centre, an outer ring of 12 rashis with 27 nakshatra ticks, and the grahas as orbs at their real sidereal longitudes on concentric orbits. Always consistent with the data, and still reads as a solar-system view.

**Page consolidation**
1. **Keep the routes, slim the home page (chosen):** one Get started band with tabs. No broken links, tests and `?plan=` links keep working.
2. Fold everything into one long page and redirect `/pricing` and `/contact-us`. Cleaner, but riskier for inbound links and SEO. Rejected.

## Design

### Live Sky (client)
- `components/home/LiveSky.tsx` (client component) owns one `now` value. It sets it on mount and refreshes every 60 s. Before mount it renders a skeleton, so server and client markup match.
- Positions come from `calculateTransitingPlanets(now)` and `calculateMoonIngressSchedule`. A small pure helper in `lib/` maps the engine output to the view model (rows, orrery coordinates) so it can be unit tested without React.
- **Moon card:** `MoonGraphic` (waxing/waning derived from paksha), illumination %, phase, tithi and paksha, rashi, nakshatra and pada, and "moves into <rashi> at <local time>".
- **Graha list:** 8 rows (Sun, Mars, Mercury, Jupiter, Venus, Saturn, Rahu, Ketu) using the glyphs from the engine, rashi, nakshatra, pada, and a ℞ badge. The Moon is shown in its own card, not repeated in the list.
- **Rahu and Ketu always show ℞ (my call).** The engine hardcodes `isRetrograde: false` for both, but the mean node always moves backward, so the view-model helper sets the flag itself and a test covers it. The Sun and Moon never show it.
- Times display in the visitor's local timezone, with an "as of <time>" stamp.

### Orrery
- `components/home/SkyOrrery.tsx` loaded through `next/dynamic` with `ssr: false`, and only mounted once the section scrolls into view.
- Geocentric zodiac wheel as described above. Each graha orb is placed at its sidereal longitude, with a label of its glyph. Hover or tap shows rashi, nakshatra and pada, matching the list.
- Interaction: orbit-style drag/zoom limited to a gentle tilt, plus a **time scrubber**.
- **Scrubber (my call):** a continuous slider with marked stops for Today, +1 month and +1 year, and a "Back to today" button. While scrubbing, the 60 s live refresh is paused; "Back to today" resumes it. The scrubber reuses the same engine with a different date.
- **Motion (my call):** orbs move only when the data changes (the live refresh or the scrubber), with a smooth transition between positions. There is no decorative spin, because it would break "picture and data never disagree". Only the background stars may drift.
- Fallbacks: a static SVG wheel with the same placements when WebGL is unavailable or the visitor prefers reduced motion. On small phones the orbit count and effects are reduced. The fallback shows the same positions, just without transitions.
- The list and the Moon card always show the time-scrubbed date's data too, so picture and text never differ. The "as of" stamp changes to the scrubbed date while scrubbing, and "moves into <rashi> at <time>" is computed from the scrubbed date.

### Get started band
- Replaces the current Consultations block. Two tabs: **Plans** and **1-on-1 Consults**.
- **1-on-1 Consults:** a compact list of the admin-managed packages (`loadConsultationPackages`), each linking to `/contact-us?plan=<id>`, as the rows do today. A short contact strip (email, phone, WhatsApp button) sits underneath.
- **Plans:** a short static teaser with a link to `/pricing` (my call: plain copy, no tier names or prices pulled in, so it needs no new data source). The full pricing cards stay on `/pricing`.
- When `pricing_page` is `HIDDEN`, the Plans tab and the tab bar are not rendered; only the consults list shows. This matches how the Pricing nav link behaves.
- The nav link and footer for Pricing keep their current flag logic.

### Nav
- Desktop and mobile nav: Daily Brew (kept, my call: the brew bar stays on the page, so it keeps its anchor), Live Sky, Philosophy, Get started (anchors), plus the existing Pricing (flag-gated) and Contact Us links. The mobile header's separate Contact Us button stays. The existing home page test assertions on the nav are updated to match.

## Accuracy: hard gate before any UI work (decided by Prateek)
The engine uses Meeus/VSOP87-style approximations and the mean lunar node for Rahu. The backend uses Swiss Ephemeris. The footer says "Swiss Ephemeris Precision" (`app/page.tsx`, also on the sign-in page), so the numbers shown must agree with it.

**Order of work: this gate is the first task. No Live Sky UI is built until it passes.**
1. **Reference values.** Generate them locally from the backend's Swiss Ephemeris code (`backend/app/astro/`, which does not need a login), not from the login-gated API. Store them as a fixture in the repo. Cover at least 10 dates, including dates within a day of a rashi or nakshatra change for the Moon, Sun and Mars, a Rahu node case, and a retrograde station for a slow planet.
2. **Comparison test.** For every date and graha, compare the engine's rashi, nakshatra and pada with the fixture, and report the largest longitude gap per graha.
3. **Pass rule (my proposal, Prateek can change it):** rashi and nakshatra must match on every date, except where the true longitude is within 0.1 degree of a boundary, where either side is accepted. Pada must match outside the same tolerance.
4. **If it passes:** Live Sky is built on the browser engine, and the footer wording stays, because the numbers agree with Swiss Ephemeris within the stated tolerance. The fixture and test stay in the repo as a regression guard.
5. **If it fails:** stop. The next step is a new, short design for a small public, cached backend endpoint that returns current positions from Swiss Ephemeris, and Live Sky reads from it. The result of the gate, with the largest gaps, goes to Prateek before that design starts.
6. **Rahu and Ketu** use the mean node on both sides, so they should agree. If the gate shows the backend uses the true node, the display wording ("mean node") is made explicit instead.

## Testing and verification
- Accuracy gate (above): fixture comparison test, run before and kept after the UI is built.
- Unit tests: the view-model helper (rashi and nakshatra labels, retrograde flag, Rahu/Ketu opposition, boundary dates), `LiveSky` with fake timers (skeleton before mount, refresh after 60 s, scrubber changes the displayed date), the Get started band with `pricing_page` HIDDEN and non-HIDDEN, and the fallback SVG when WebGL is unavailable.
- Browser check at 1360 px and 390 px, in both themes, with reduced motion on, and with WebGL disabled.
- Run the full frontend jest suite. The 6 failures in the `plans` and `credit-packs` route tests are already known; no new failures are acceptable.
- Run `/pre-check` and `tsc`.

## Left to the builder
- Exact orrery visuals (orb sizes, orbit spacing, label placement, colours from tokens).
- Tab styling and the Plans teaser copy.
- Whether the 60 s refresh is paused when the tab is hidden (recommended).
- Splitting `page.tsx` into smaller section components.
- Whether to add a feature flag for the Live Sky section (not required).
- Check, before editing, whether the GENERAL/ASTROLOGER profile framework (TASK-055) affects the landing page.
