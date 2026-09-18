# CoffeeWithAstro — Feature & Task Ledger

> **Purpose:** a portable, self-contained log of feature tasks. Any agent (or
> human) on any computer should be able to pick up an item here and implement
> it without prior session context. Bugs go to `docs/bugs.md`, not here.
>
> **How to use this file:**
> - Pick an item from [Open](#open), follow its Scope / Acceptance criteria /
>   Done-when.
> - When done, move the item to [Completed](#completed) with the date, commit,
>   and a one-line note. Never delete entries.
> - When adding an item, fill every field — Acceptance Criteria and Done-when
>   are mandatory. Include real file paths. If a task needs a product decision
>   the requester must make, say so explicitly under **Decisions needed**.
> - IDs are `TASK-###`, assigned sequentially; never reuse an ID, even for a
>   reworked task — supersede the old one instead.
>
> Last updated: 2026-09-09 (TASK-008 drishti completed — Bhava inspector
> now lists planetary aspects; client-side sign-count math, web + mobile)

---

## Project facts you'll need (no prior context required)

- **Repo:** `github.com/prateek-js/CoffeeWithAstro` — monorepo: `frontend/`
  (Next.js 15.5 App Router, Auth.js v5, Prisma → PostgreSQL, deployed on
  Vercel as `coffee-with-astro`), `backend/` (FastAPI + Swiss Ephemeris via
  kerykeion, deployed on Railway), `mobile/` (Expo React Native), `docs/`.
- **Design system (post-reskin, 2026-09-07):** theme tokens are CSS custom
  properties (`--background`, `--foreground`, `--surface`, `--surface-muted`,
  `--border`, `--primary`, `--primary-foreground`, `--accent`, `--success`,
  `--warning`, `--danger`) mapped to Tailwind v4 utilities in
  `frontend/app/globals.css`'s `@theme inline` block (e.g. `bg-surface`,
  `text-danger`, `border-border`). Four themes: `cosmic-dark`,
  `roasted-mocha` ("Midnight Roast"), `paper-blueprint`, `starlight-light`
  ("Stardust Latte"). NEVER hardcode colors — map into tokens. Source of
  truth: `frontend/lib/design-tokens.ts`, mirrored in `globals.css`.
- **UI primitives** (`frontend/components/ui/`): `Button` (variants incl.
  `primary`/`ghost`; hover lift), `Card` (`rounded-xl`), `Input`
  (label/error/helperText), `SectionHeading` (Lora serif), `Badge`. All
  carry the `lofi-target` class for the lo-fi fidelity treatment — new
  primitives should too.
- **Layout mounting point:** `frontend/app/layout.tsx` renders
  `<Providers>` (currently ONLY `SessionProvider` —
  `frontend/app/providers.tsx`) wrapping `ThemeProvider` and the
  `AnimatedCelestialBackground` (fixed, `z-0`, `pointer-events-none`).
  Toast/notification UI that must overlay everything should mount at
  `z-50`+ and must not intercept background clicks.
- **Chart data shape:** `frontend/types/chart.ts` — `RawChartData` includes
  `transit_planets?: RawChartPlanet[] | null` (present only when
  `transit_date` was passed). Backend mirror: `backend/app/schemas/chart.py`
  (`ChartResponse.transit_planets`). Planet objects carry at minimum
  longitude/sign info — see `RawChartPlanet` in `types/chart.ts`.
- **Hooks pattern:** `frontend/hooks/useChart.ts` (fetch + error + loading),
  `useDailyBrew.ts`, etc. New hooks follow the same shape.
- **Tests:** `cd frontend && npx jest` (321 tests; jsdom + testing-library —
  see `components/ui/Input.test.tsx` for the pattern). Typecheck:
  `cd frontend && npx tsc --noEmit`. Backend: `cd backend && .venv/bin/pytest`.
- **Deploy:** push to `main` → Vercel auto-deploys production.
- **Companion ledger:** bugs live in `docs/bugs.md` — if implementing a task
  here reveals a bug, record it there, not here.

---

## Open

> **Source:** TASK-002 through TASK-007 below are a gap analysis of
> `ui-design.md` (the original product spec) against the current codebase,
> done 2026-09-07. Each task covers **one spec module**, split into web
> (`frontend/`) and mobile (`mobile/`) scope. Where a module's functionality
> already ships, that's called out explicitly so the task only covers the
> **delta** — do not re-implement what's listed as already shipped.
>
> Verified already-shipped and OUT of scope for all tasks below: North/South
> Indian chart renderers + Vimshottari Dasha timeline + KP table (`frontend/
> components/chart/`, `mobile/components/chart/`), daily brew roast pairing
> (`backend/app/services/daily_brew_service.py`), coffee cup symbol
> detection + AI summary (`frontend/components/coffee/CoffeeReadingResult.tsx`,
> `backend/app/routers/coffee_reading.py`), the real ephemeris-driven ingress
> timeline (`frontend/components/predictions/TransitTimeline.tsx`, backend
> `find_upcoming_ingresses`), the full 8-factor Ashta Koota 36-point synastry
> engine (`backend/app/astro/synastry.py::compute_ashta_koota`), AI chat with
> chart-aware multi-turn memory and instant/thinking modes
> (`backend/app/routers/ai_chat.py`), and dossier export to Markdown
> (`frontend/lib/dossier.ts`, `frontend/components/chrome/ExportDossierModal.tsx`,
> `mobile/components/chrome/ExportDossierModalNative.tsx`).
>
> **Figma:** the request that produced these tasks also asked to "convert
> the UI from a Figma preview link," but no Figma link was ever shared in
> that conversation — if there's a Figma file to work from, share the link
> and it'll be folded into the relevant task(s) below as visual reference.

### TASK-002 — Panchang & Planetary Hora clock + energy barometers + brew ritual FX

**Added:** 2026-09-07 · **Priority:** medium · **Scope:** web + mobile ·
**Status:** **Completed 2026-09-09** (see Completed section at bottom of file).

**What to build:**

`ui-design.md` Module 1 (`/daily-brew`) specifies three pieces that don't
exist yet; the roast-pairing half of the module (backend + UI) already
ships in `backend/app/services/daily_brew_service.py` and
`frontend/components/daily-brew/` / `mobile/components/daily-brew/
RoastProfileCardNative.tsx` — don't touch that.

1. **Panchang & Hora backend** — new module, e.g.
   `backend/app/astro/panchang.py`, computing Tithi, Nakshatra, Yoga, and
   the current Hora (Sun/Moon/Mars/.../Saturn, 12 per day, ruling-planet
   sequence keyed off sunrise) for a given date + location. Sunrise/sunset
   needs latitude/longitude — reuse whatever the kundli's birth location
   fields already carry (`backend/app/schemas/kundli.py`) or the swiss
   ephemeris rise/set call already available via `pyswisseph` (already a
   dependency — see `backend/app/astro/ephemeris.py`). Expose via
   `GET /daily-brew/panchang?kundli_id=...&date=...` (new route in
   `backend/app/routers/daily_brew.py`).
2. **Energy barometers** — Focus / Creativity / Serenity / Vitality gauges
   driven by current transit aspects to natal points. Define the mapping
   (which aspects/planets feed which gauge) as a small deterministic rule
   table alongside the panchang module or in `daily_brew_service.py`, return
   0–100 scores in the same response.
3. **Web UI** — `frontend/components/daily-brew/PanchangCard.tsx` (Tithi /
   Nakshatra / Yoga / current Hora, token-styled `Card`) and
   `frontend/components/daily-brew/EnergyBarometers.tsx` (4 gauges — inline
   SVG arcs or simple bar gauges, no new chart dependency), both mounted on
   `frontend/app/dashboard/kundlis/[id]/daily-brew/page.tsx`.
4. **Mobile UI** — equivalents in `mobile/components/daily-brew/
   PanchangCardNative.tsx` + `EnergyBarometersNative.tsx`, mounted in
   `mobile/app/(tabs)/kundlis/[id]/daily-brew.tsx`.
5. **Brew ritual FX** — the existing brew timer/guide (find the current
   "Brew Ritual" state component under `frontend/components/daily-brew/` /
   `mobile/components/daily-brew/`) gets a celebratory effect on completion
   — CSS-only confetti/steam animation on web (respect
   `prefers-reduced-motion`, matching the convention in `globals.css`),
   `react-native-reanimated` (already a mobile dependency — verify in
   `mobile/package.json`) for the native equivalent. No new npm/pip deps.

**Acceptance Criteria:**
- [ ] Panchang endpoint returns correct Tithi/Nakshatra/Yoga/Hora for a
      known reference date+location (unit-test against a hand-verified
      example, similar to how `backend/app/astro/ephemeris.py` is tested).
- [ ] Energy barometers render 4 gauges with values that change when the
      transit date changes (verify via the same
      `?transit_date=` proxy path TASK-001 wired up in
      `frontend/app/api/chart/[id]/route.ts`).
- [ ] Both cards render correctly in `cosmic-dark`, `roasted-mocha`,
      `paper-blueprint`, `starlight-light` themes — token utilities only.
- [ ] Brew-ritual completion FX plays once per brew, respects
      reduced-motion / doesn't block interaction.
- [ ] `cd frontend && npx jest && npx tsc --noEmit`; backend:
      `cd backend && .venv/bin/pytest`. No new dependencies.

**Done when:** opening a kundli's Daily Brew page shows live Panchang +
Hora, four energy gauges that respond to today's transits, and completing
the brew timer plays the ritual FX — on both web and the Expo app.

**Decisions needed:**
- Exact aspect→gauge mapping is not specified anywhere — needs a product
  call (v1 suggestion: each gauge driven by its natural significator
  planet's transit strength: Sun/Mars→Vitality, Mercury/Moon→Creativity,
  Moon/Venus→Serenity, Sun/Saturn→Focus).
- Whether Hora uses sunrise-to-sunrise (traditional) or midnight-to-midnight
  day boundaries for the ruling sequence.

---

### TASK-003 — Planetary dignity status + interactive Bhava (house) inspector

**Added:** 2026-09-07 · **Priority:** medium · **Scope:** web + mobile ·
**Status:** **Completed 2026-09-09** (see Completed section at bottom of file).

**What to build:**

`ui-design.md` Module 2 (`/kundli-chart`). Chart rendering, dasha timeline,
and KP table already ship — this task is the two missing pieces:

1. **Dignity status (backend)** — add exaltation/debilitation/own-sign/
   moolatrikona degree-range tables (classical fixed data, one small
   constants module, e.g. `backend/app/astro/dignity.py`) and a
   `compute_dignity(planet_name, sign_index, degree_in_sign) -> Literal[
   "exalted", "debilitated", "own", "moolatrikona", "neutral"]` function.
   Wire it into `ChartResponse.planets` (add a `dignity` field to
   `backend/app/schemas/chart.py` and populate in
   `backend/app/services/chart_service.py`) so it's available for both the
   ephemeris table and any future feature (e.g. dasha strength) without a
   second round trip.
2. **Bhava (house) inspector (frontend)** — the backend already computes
   per-house occupancy via `chalit[].natal_house` (see the note in
   `frontend/types/chart.ts` on `ChartPlanet.house_number` /
   `attachHouseNumbers`) — houses aren't tappable in the UI yet. Add
   click/tap hotspots on `frontend/components/chart/NorthIndianChart.tsx`
   and `SouthIndianChart.tsx` (mobile: `NorthIndianChartNative.tsx`,
   `SouthIndianChartNative.tsx`) that open a panel/sheet showing: house
   number, occupying planets (with dignity badge from #1), and Karakas
   (significations) — Karaka-per-house is classical fixed data too (e.g.
   `backend/app/astro/karakas.py` or a frontend constants file if purely
   presentational text, no calculation needed). "Aspect rays" (drishti onto
   the house) can reuse the aspect logic in
   `backend/app/services/conditions/planet_in_house.py` if it already
   computes aspects, otherwise add a minimal aspect calculator — check that
   file first before writing a new one.

**Acceptance Criteria:**
- [ ] `PlanetTable.tsx` / ephemeris table shows a dignity column/badge per
      planet (Exalted / Own / Moolatrikona / Debilitated / neutral —
      neutral renders as no badge, not a "Neutral" chip).
- [ ] Tapping/clicking any of the 12 houses on both North and South Indian
      charts (web + mobile) opens an inspector showing occupying planets +
      dignity + Karakas; tapping again or an explicit close dismisses it.
- [ ] Dignity values verified against known reference charts (e.g. Sun
      exalted in Aries 0–10°, debilitated in Libra) with backend unit tests.
- [ ] `cd frontend && npx jest && npx tsc --noEmit`; backend:
      `cd backend && .venv/bin/pytest`. No new dependencies.

**Done when:** on any kundli's chart page (web + mobile), the ephemeris
table shows dignity per planet, and clicking/tapping a house shows its
occupants, their dignity, and its Karakas.

**Decisions needed:**
- Whether "aspect rays" ships in v1 or is deferred — it's the most open-
  ended piece (full Vedic drishti rules vary by planet); check
  `planet_in_house.py` first, and if no aspect logic exists yet, propose
  deferring aspect rays to a follow-up task rather than blocking this one.

---

### TASK-004 — Tasseography: Rim/Body/Base zone mapping + oracle transit synthesis

**Added:** 2026-09-07 · **Priority:** low · **Scope:** web + mobile.

**Status:** **Completed 2026-09-09** (see Completed section at bottom of file).

**What to build:**

`ui-design.md` Module 3 (`/cup-reader`). Symbol detection and the AI
summary already ship (`backend/app/routers/coffee_reading.py`,
`frontend/components/coffee/CoffeeReadingResult.tsx`,
`mobile/components/coffee/ImageCaptureNative.tsx` for camera capture) —
missing pieces are the spec's zone timeframe model and the explicit
transit-linked synthesis framing:

1. **Backend** — `backend/app/schemas/coffee_reading.py`'s `SymbolReading`
   has no zone field; add `zone: Literal["rim", "body", "base"]` (Rim =
   24–48h, Body = weeks, Base = deep/subconscious per the spec) alongside
   the existing symbol/meaning, and have whatever currently classifies
   symbols (check `backend/app/routers/coffee_reading.py` for where symbols
   are produced/mocked) assign a zone. Explicitly cross-reference the
   day's transits in the generated summary text (the router already has
   `_summarize_chart` pulling chart context — verify it's actually
   referencing current transit positions, not just natal placements, and
   extend it if not).
2. **Web/mobile UI** — group `CoffeeReadingResult.tsx`'s symbol list under
   three labeled sections (Rim/Body/Base) instead of one flat list; same
   for the mobile equivalent.

**Acceptance Criteria:**
- [ ] Every returned symbol carries a `zone`; UI groups symbols into three
      visibly labeled sections in reading order (Rim, Body, Base).
- [ ] Reading summary text references at least one current transiting
      planet/aspect, not only natal placements (assert via a backend test
      on the summary-generation function directly, not string-matching the
      AI's freeform text).
- [ ] `cd frontend && npx jest && npx tsc --noEmit`; backend:
      `cd backend && .venv/bin/pytest`. No new dependencies.

**Done when:** a coffee cup reading (web + mobile) displays symbols
grouped by Rim/Body/Base, and the summary explicitly ties back to today's
transits.

**Decisions needed:** none — this is a data-shape + presentation change on
top of existing detection logic.

---

### TASK-005 — Transit category filter tabs + Sade Sati / Dhaiya analysis

**Added:** 2026-09-07 · **Priority:** medium · **Scope:** web + mobile.
**Status:** **Completed 2026-09-09** (see Completed section at bottom of file).

**What to build:**

`ui-design.md` Module 4 (`/transits`). The real ingress timeline already
ships (`frontend/components/predictions/TransitTimeline.tsx`, backend
`find_upcoming_ingresses`) — missing: the category tabs and the dedicated
Saturn Sade Sati / Dhaiya feature (there is no `Sade`/`Dhaiya` match
anywhere in the backend today — this is net-new astrological logic, not a
UI-only task).

1. **Backend — Sade Sati / Dhaiya detection** — new function, e.g.
   `backend/app/astro/sade_sati.py`: given the natal Moon sign and current/
   upcoming Saturn transit positions (reuse whatever ephemeris scan
   `find_upcoming_ingresses` already does for Saturn), determine whether
   the person is in Sade Sati (Saturn transiting the 12th, 1st, or 2nd
   house counted from natal Moon sign) and which phase (1: rising, 2: peak,
   3: setting), or in the lesser Dhaiya (Saturn transiting 4th or 8th from
   Moon sign). Return phase, start/end dates, and severity.
2. **Backend — category tagging** — tag each transit/ingress event with
   one of `all | career | relationships | health` (a fixed per-planet/
   house mapping is enough for v1 — e.g. Saturn/10th-house-related →
   career, Venus/7th-house-related → relationships, 6th/8th-house-related →
   health — define the table explicitly since the spec doesn't).
3. **Coffee remedies** — for Sade Sati / challenging transits specifically,
   attach a remedy recommendation (brew method + bean origin + mineral
   note) — this can reuse/extend the daily-brew roast-pairing tables in
   `backend/app/services/daily_brew_service.py` rather than duplicating
   them.
4. **Web/mobile UI** — filter tabs (`All Transits`, `Career & Dharma`,
   `Relationships & Kama`, `Health & Vitality`) above
   `TransitTimeline.tsx` (web) / `TransitTimelineNative.tsx` (mobile); a
   dedicated Sade Sati/Dhaiya card showing current phase + dates + remedy
   when applicable.

**Acceptance Criteria:**
- [ ] Sade Sati/Dhaiya detection verified against a hand-computed reference
      chart (unit test with known natal Moon sign + Saturn position).
- [ ] Every transit event returned by the API carries a `category`; the 4
      UI tabs filter the visible list client-side (no extra round trip).
- [ ] Sade Sati card shows only when applicable, with correct phase and a
      remedy suggestion.
- [ ] `cd frontend && npx jest && npx tsc --noEmit`; backend:
      `cd backend && .venv/bin/pytest`. No new dependencies.

**Done when:** the transit page (web + mobile) has working category tabs
and, for a chart currently in Sade Sati or Dhaiya, shows the dedicated
card with phase and remedy.

**Decisions needed:**
- The category→planet/house mapping (v1 suggestion above) needs a product
  sign-off since the spec names categories but not the mapping rule.
- Whether Dhaiya (lesser, less commonly tracked than Sade Sati) ships in
  v1 or is deferred.

---

### TASK-007 — Barista Astro: persona modes + voice narration — COMPLETED 2026-09-09

**Added:** 2026-09-07 · **Priority:** low · **Completed:** 2026-09-09.

**Resolution:** shipped — **mobile-only, per Amendment 7** (commit
`7d66cee` removed the web chat surface on 2026-09-02; this task's web UI +
web SpeechSynthesis items 2/3 predate that amendment and are **withdrawn
as stale**, not skipped). 1. Backend — `persona:
Literal["holistic","vedic_kundli","coffee_alchemy"] = "holistic"` on
ChatRequest/ChatResponse (`schemas/ai_chat.py`); the three framings live in
`chat_service.py::PERSONA_FRAMINGS` (holistic = WHOLE-PICTURE synthesis,
vedic_kundli = CHART MECHANICS with signs/nakshatras/dasha, coffee_alchemy
= COFFEE RITUAL roast/brew translation), each fragment additive to the
Barista persona; `build_system_prompt(…, persona)` selects via
`.get(persona, …["holistic"])` so an unknown value can never blank the
prompt; persona is orthogonal to mode (both apply, incl. Thinking's
rules-context) and echoed in ChatResponse. 2. Mobile — persona picker in
`ai-chat.tsx`'s mode bar (testIDs `ai-chat-persona-*`, session-persisted
state like mode, passed to `postAiChat`); `ChatInterface.tsx` gained per-
assistant-message Copy (`expo-clipboard`, ToastAndroid on Android) and
Play/Stop narration (`expo-speech`, en-IN, speakingId-tracked so starting
one stops another, accent border while speaking). 3. Tests — 5 prompt-
fragment tests asserting the uppercase anchor of each framing in the
system prompt (not AI output), persona-independence in Thinking mode,
unknown-persona fallback; endpoint tests for persona echo + 422 on an
invalid persona. **Suites: 628 backend / 358 frontend, tsc clean (web +
mobile).** Copy/TTS not device-verified (no simulator run — same caveat as
TASK-005/006/010).

### TASK-008 — Vedic drishti (aspect rays) on the Bhava inspector

**Added:** 2026-09-09 · **Priority:** low · **Scope:** web + mobile ·
**Source:** split out of TASK-003 (deferred per that task's own guidance).
**Status:** **Completed 2026-09-09** (see Completed section at bottom of file).

**What to build:** aspect rays drawn onto the inspected house in the Bhava
inspector (which planets aspect house N). The backend has **no** Vedic
aspect engine today — `planet_in_house.py` checked first per TASK-003's
instruction contains only house-membership logic. Needs a classical
drishti calculator (Graha Drishti: 7th for all planets, 4th/8th for Mars,
5th/9th for Jupiter, 3rd/10th for Saturn, Rahu/Ketu conventions vary) as a
new small module, e.g. `backend/app/astro/drishti.py`, exposed per-house in
the chart response or computed client-side from `planets[].sign_index` +
Ascendant sign (pure sign-count math — no ephemeris needed, could be a
shared constants function on each platform instead of an API change).
Display: badge per aspecting planet in the inspector panel (web
ChartTabs.tsx + mobile chart.tsx inspector).

**Decisions needed:**
- Client-side derivation (no backend change, sign math only) vs backend
  module + API field — client-side is sufficient for the inspector UI
  since it only needs sign separations; recommend client-side v1.

---

### TASK-010 — AI Dream Interpreter (Swapna Prasna)

**Added:** 2026-09-09 · **Priority:** medium · **Scope:** web + mobile ·
**Reference:** https://vedastro.org/AIDreamInterpreter.html (VedAstro's
implementation — inspiration only, not integrable; its astro engine and
backend are third-party).

**What to build:**

A dream interpreter that combines the dream's **timing** with Vedic
astrology + AI. Note the key insight from the reference: it does **not**
use birth charts at all — it casts a Prasna-style chart for the *dream
moment* (date/time/location) and layers classical Swapna Prasna rules
(Prasna Marga ch. 31) on top. Our app is built around kundlis, so ours can
add the natal Moon / current dasha as optional enrichment — but the
Prasna chart for the dream moment is the core mechanic.

1. **Backend** — new `backend/app/astro/yama.py` (or fold into panchang):
   for a dream date/time + location, compute the **Yama of Night**
   (the night divided into 8 equal parts between sunset and sunrise,
   1st just after sunset, 8th just before sunrise) and day/night dream
   classification. Sunset/sunrise come from the same `pyswisseph`
   rise/set machinery TASK-002's Hora already uses
   (`backend/app/astro/panchang.py`) — don't duplicate it.
2. **Backend** — new router, e.g. `backend/app/routers/dream.py` +
   `backend/app/schemas/dream.py`: `POST /dream/interpret` accepting
   `dream_text` (min 20 chars, mirror the reference's validation),
   `dream_datetime`, `location` (reuse the existing
   `backend/app/services/geocoding.py` to resolve lat/lon), optional
   `kundli_id` for natal enrichment, and the context flags that modify
   interpretation: `daytime_dream`, `recalled_late` (forgotten then
   recalled), `after_nightmare`, `sick`, and `dreamer_role`
   (`ordinary | scholar_priest | ruler_leader` — the Prasna Marga
   querent-condition axis). Assemble a system prompt citing Swapna
   Prasna rules + the dream-moment planetary positions (reuse the
   `get_julian_day` + `get_planet_positions` Lahiri pattern from
   TASK-004's `_transit_summary` in `backend/app/routers/coffee_reading.py`)
   and route it through the existing Gemini provider
   (`backend/app/services/ai_provider.py`) the same way coffee reading
   and ai_chat do. Include the computed Yama + planet positions in the
   response so the UI can show the "calculation details".
3. **Web UI** — `frontend/app/dashboard/dream/page.tsx` +
   `frontend/components/dream/DreamInterpreter.tsx`: form (textarea, date/
   time picker, location input with geocode autocomplete — reuse the
   `/geocode` proxy pattern from `frontend/app/api/`), context-flag
   toggles, result panel (interpretation + a collapsible "Vedic
   calculation details" section showing Yama, Moon sign, key planets).
   Token-styled, no new deps.
4. **Mobile UI** — `mobile/app/(tabs)/dream.tsx` +
   `mobile/components/dream/DreamInterpreterNative.tsx` mirroring the
   web form against `mobile/lib/api.ts`.

**Acceptance Criteria:**
- [ ] Yama computation verified against a hand-computed reference (known
      sunset/sunrise for a date+location → correct yama index for sample
      times, including a dream after sunrise → daytime), backend unit test.
- [ ] `dream_text` shorter than 20 chars → 422 with a clear message.
- [ ] Prompt assembly includes the dream-moment planetary positions and the
      selected context flags (assert on the prompt text in a backend test,
      not on live AI output — same approach as TASK-004's
      `TestTransitSynthesis`).
- [ ] `kundli_id` ownership enforced (BOLA) exactly like every other
      kundli-scoped endpoint (conftest `make_kundli(owner=...)` pattern).
- [ ] Both UIs render in all 4 themes with token utilities only.
- [ ] `cd frontend && npx jest && npx tsc --noEmit`; backend:
      `cd backend && .venv/bin/pytest`. No new dependencies.

**Done when:** entering a dream (web + mobile) with when/where returns an
interpretation grounded in the dream-moment chart + Yama, with the
calculation details collapsible, and natal enrichment appears when a
kundli is linked.

**Decisions needed:**
- Whether natal enrichment (natal Moon sign + current dasha lord) is v1 or
  deferred — the reference doesn't have it; it's our differentiator given
  kundlis are already first-class here, but it widens scope (dasha lookup).
- Free vs tier-gated: ai_chat gates thinking mode by tier; dream
  interpretation is a heavier prompt than coffee reading's — propose
  free tier = instant-model single response, paid tier = premium model +
  follow-up chat, but needs a product call.

---

### TASK-010 — AI Dream Interpreter (Swapna Prasna) — COMPLETED 2026-09-09

**Added:** 2026-09-09 · **Priority:** medium · **Scope:** web + mobile ·
**Completed:** 2026-09-09 (same session as spec; commit recorded in git
log).

**Resolution:** both open decisions closed during the session brief:
(1) **natal enrichment ships in v1** — when `kundli_id` is linked,
`generate_chart` already computes dashas, so natal Moon + current
dasha lord costs nothing extra (`_natal_enrichment` in
`backend/app/routers/dream.py`); (2) **tier handling follows the
existing split** — free → `GEMINI_MODEL`, premium →
`GEMINI_PREMIUM_MODEL`, quota consumed under the new `FEATURE_DREAM =
"dream"` key (rate 1 default, env-overridable per Task 42); **follow-up
chat deferred** — that is ai_chat's entire conversation machinery, not a
dream add-on; record as a future ledger item if wanted.

1. **Backend** — new `backend/app/astro/yama.py`: `get_yama(dream_utc,
   lat, lon)` resolves the night bracketing the dream via
   `swe.rise_trans` (the hora machinery), detects daytime dreams (the
   Sun is up iff the next solar event is a *set*), divides the night
   into 8 equal Yamas with a clamp at sunrise, and flags circumpolar
   latitudes with `fallback=True` onto a clock-anchored 18:00→06:00
   night. 21 tests in `backend/tests/test_yama.py` pin 9 boundary cases
   against a hand-computed Delhi reference night (2026-09-09:
   sunset 13:03:49 UT / sunrise 00:33:21 UT → yamas of ~1.4365h) plus
   Tromsø polar-night fallback and a Reykjavik high-latitude daytime
   check.
2. **Backend endpoint** — `POST /dream/interpret` in
   `backend/app/routers/dream.py` + `backend/app/schemas/dream.py`:
   quota first (402 short-circuits before geocoding), then
   `geocode_place` (422 when unresolvable — the Yama is
   location-dependent), Yama resolution, optional kundli 404/403 +
   enrichment, context modifiers and dreamer role injected into the
   `DREAM_SYSTEM_PROMPT`, tier-model selection, FALLBACK_MARKER-aware
   `_parse_interpretation`. Router registered in `app/main.py`.
   17 tests in `backend/tests/test_dream.py` (validation, BOLA, quota
   ordering, 422 unresolvable location, prompt-assertions, degraded
   output shapes, tier model selection).
3. **Web** — `frontend/app/api/dream/interpret/route.ts` (bearer-token
   proxy with same-origin guard), `frontend/hooks/useDreamInterpret.ts`
   (402 → outcome, not error), `frontend/components/dream/
   DreamInterpreter.tsx` (textarea + datetime + location + flag toggles
   + role select) and `DreamOutput.tsx` (Yama badge — 4th/8th Yamas get
   accent as the classically prophetic ones — interpretation, omens,
   remedy), `frontend/app/dashboard/dream/page.tsx` (auth-guarded,
   kundli-independent), entry links on the dashboard home. Tests:
   `DreamOutput.test.tsx` (5) + `route.test.ts` (4). Note: the web form
   uses a plain location input — the backend re-geocodes free text, so
   no autocomplete wiring was needed (the ledger's
   "reuse the /geocode proxy pattern" was one option, not a
   requirement).
4. **Mobile** — `mobile/lib/api.ts` gains `postDreamInterpret` +
   types; `mobile/components/dream/DreamInterpreterNative.tsx` (Switch
   flags, role pills, result card); `mobile/app/dream.tsx` as a
   top-level authenticated route (a Prasna reading needs no kundli, so
   it doesn't nest under `[id]` — registered in `app/_layout.tsx` with
   `Stack.Protected`), entry link on the kundlis list chrome row.
   Typed routes regenerated (`.expo/types/router.d.ts`).

**Suites:** 606 backend pytest / 356 frontend jest / tsc clean (frontend
+ mobile). Mobile has no jest setup — typecheck is its gate.

**Decisions needed:** (resolved — see Resolution above)

---

### TASK-011 — Backend Support for User Preferences (Web UI Overhaul)

**Added:** 2026-09-10 · **Priority:** low · **Scope:** backend + frontend API proxy.

**What to build:**
During the Web UI overhaul (Phase 1-5 of the glassmorphism redesign), the layout was restructured into a tabbed dashboard (Daily Brew, Birth Chart, Dream Oracle). Currently, navigation state (like the last visited tab) or user preference for the default tab is not persisted.
1. **Backend** — Add a `default_dashboard_tab` field to the User schema/model (or a generic `preferences` JSON column). Update the user profile endpoint to accept updates to this field.
2. **Frontend** — Update the `DashboardNav` to read and set this preference via a server action or API call, so users land on their preferred tool.

**Acceptance Criteria:**
- [ ] User schema includes a mechanism to store dashboard preferences.
- [ ] API endpoint allows updating the preference.
- [ ] Next.js frontend fetches this preference on login/dashboard load and redirects/defaults to the correct tab.

**Done when:** A user can set their default tab to "Dream Oracle", sign out, sign back in, and immediately land on the Dream Oracle tab.

---

### TASK-012 — 3D chart pricing config + access-grant schema

**Added:** 2026-09-18 · **Priority:** medium · **Scope:** web (DB only) + backend.

**What to build:**
Foundational schema for the 3D Celestial Birth Chart Reader (`docs/3D_CHART_PLAN.md`), superseding that doc's generic `PlatformConfig`/`Transaction` models with a typed, dual-mirrored pricing table plus a dedicated access-grant table, following the existing `SubscriptionPlan`/`CreditPack` conventions.
1. Add to `frontend/prisma/schema.prisma`:
   - `ThreeDChartConfig` singleton — `id @default("singleton")`, `priceInRupees Int @default(499)`, `durationDays Int @default(180)`, `updatedAt`, `@@map("three_d_chart_config")`.
   - `ThreeDChartAccess` — `id`, `userId`, `kundliId`, `purchasedAt`, `expiresAt`, `active Boolean @default(true)`, relations to `User`/`Kundli` with `onDelete: Cascade`, `@@unique([userId, kundliId])`, `@@index([expiresAt])`, `@@map("three_d_chart_access")`.
2. Create migration `frontend/prisma/migrations/0009_three_d_chart_access/` and apply it.
3. Seed one default `ThreeDChartConfig` row (499 / 180) in `frontend/prisma/seed.ts`.
4. Add mirror SQLAlchemy models `backend/app/models/three_d_chart_config.py` and `backend/app/models/three_d_chart_access.py`, following `backend/app/models/credit_pack.py`'s `mapped_column("camelCaseName", ...)` convention.

**Acceptance Criteria:**
- [ ] `npx prisma migrate deploy` (or dev) applies cleanly against local DB.
- [ ] Seed creates exactly one `ThreeDChartConfig` row with defaults 499/180.
- [ ] Backend can `select()` both new tables without error.

**Done when:** Migration applied + seeded, both ORMs importable, commit+push.

---

### TASK-013 — Backend service + `three_d_chart` payment kind

**Added:** 2026-09-18 · **Priority:** medium · **Scope:** backend.

**What to build:**
1. New `backend/app/services/three_d_chart_service.py`:
   - `get_config(db) -> ThreeDChartConfig`
   - `has_access(db, user_id, kundli_id) -> bool` — Premium subscriber → `True`; else active unexpired `ThreeDChartAccess` row → `True`; else `False`.
   - `grant_access(db, user_id, kundli_id, duration_days) -> None` — row-locked upsert on the `(userId, kundliId)` unique constraint: extend from `max(now, current expiresAt)` if a row exists, else create. Mirrors `_subscription_plan_apply_effect` in `backend/app/services/payment_service.py:150-181`.
2. Register `"three_d_chart"` in `KIND_HANDLERS` (`backend/app/services/payment_service.py:184`):
   - `validate_and_price`: load `Kundli` by `reference_id`; raise `UnknownReferenceError` if missing; return `get_config(db).price_in_rupees`.
   - `apply_effect`: call `grant_access(db, payment.user_id, payment.reference_id, config.duration_days)`.

**Acceptance Criteria:**
- [ ] Unit tests for `has_access` (premium, active grant, expired grant, no grant).
- [ ] Unit tests for `grant_access` (create + extend + reset-if-lapsed).
- [ ] Unit tests for `KIND_HANDLERS["three_d_chart"]` pricing/effect (including deactivated/missing-kundli edge cases).
- [ ] `cd backend && .venv/bin/pytest` passes.

**Done when:** Service + kind registered, tests green, commit+push.

---

### TASK-014 — Access-check endpoint + frontend proxy routes

**Added:** 2026-09-18 · **Priority:** medium · **Scope:** web + backend.

**What to build:**
1. New backend router `backend/app/routers/three_d_chart.py`: `GET /three-d-chart/access/{kundli_id}` — ownership-checked exactly like `backend/app/routers/chart.py` (404 if kundli missing, 403 if not owner), returns `{ hasAccess, expiresAt, priceInRupees, durationDays, isPremium }`. Register in `backend/app/main.py`.
2. New frontend proxy `frontend/app/api/three-d-chart/access/[id]/route.ts` (`GET`) — mirrors `frontend/app/api/chart/[id]/route.ts`'s auth + Prisma ownership check, then proxies to the backend endpoint above.
3. New frontend proxy `frontend/app/api/three-d-chart/purchase/[id]/route.ts` (`POST`) — same Prisma ownership check first (404-before-403), then forwards to backend `POST /payments/initiate` with `kind="three_d_chart"`, `reference_id=<id>`, and `simulate_outcome` passed through from the body (default `"succeed"`). Returns the created `Payment` id so the caller can redirect to `/checkout/[id]`.

**Acceptance Criteria:**
- [ ] Backend router tests: 404 for missing kundli, 403 for non-owner, 200 with correct shape for owner (with/without existing access).
- [ ] Frontend route tests (Jest) for both new proxies: 404/403/200 paths, and that purchase forwards the fixed kind + correct reference_id.
- [ ] `cd frontend && npx jest && npx tsc --noEmit` and `cd backend && .venv/bin/pytest` pass.

**Done when:** Endpoints + proxies implemented and tested, commit+push.

---

### TASK-015 — Admin pricing config UI

**Added:** 2026-09-18 · **Priority:** low · **Scope:** web + backend.

**What to build:**
1. New admin page `frontend/app/admin/(panel)/three-d-chart/page.tsx` (follow the existing `subscription-plans`/`credit-packs` admin CRUD page pattern, simplified for a singleton: one form with `priceInRupees` + `durationDays`).
2. New frontend admin API route `frontend/app/api/admin/three-d-chart-config/route.ts` (`GET`/`PATCH`) — admin-guarded, proxies to a new backend admin endpoint `GET/PATCH /admin/three-d-chart/config`. (Do not write directly via Prisma the way `AppSettings` does — this config must stay dual-mirrored.)

**Acceptance Criteria:**
- [ ] Non-admin gets 403 on both the page and the API route.
- [ ] Admin can view and update price/duration; change reflected in TASK-014's access-check response for new purchases.
- [ ] Tests for the new backend admin endpoint and frontend proxy.

**Done when:** Admin can edit pricing end-to-end, tests green, commit+push.

---

### TASK-016 — R3F 3D viewer component + ChartTabs integration + upsell gate

**Added:** 2026-09-18 · **Priority:** high · **Scope:** web.

**What to build:**
1. Add `three`, `@react-three/fiber`, `@react-three/drei` to `frontend/package.json`.
2. New component `frontend/components/chart/ThreeDChartViewer.tsx`:
   - Consumes `ChartData` already fetched by `useChart` (no new fetch) — `planets[].longitude` mapped to spherical `(x, y, z)` per `docs/3D_CHART_PLAN.md`'s projection formula, `house_cusps.cusps` rendered as 12 house-cusp rays, orbit controls via `@react-three/drei`, hover/click cards.
   - When `hasAccess === false` (from TASK-014's access-check route): render a locked preview + upsell UI offering "Upgrade to Premium" (link to existing subscription purchase flow) or "Unlock for ₹{price} / {duration} days" (calls TASK-014's purchase proxy, then redirects to `/checkout/[id]`), following `SubscriptionBadge.tsx`'s tier-check pattern for the Premium branch.
3. Wire into `frontend/components/chart/ChartTabs.tsx`: add `"threeD"` to the `ChartView` union and `CHART_VIEWS` array, new render branch.

**Acceptance Criteria:**
- [ ] Jest tests for `ThreeDChartViewer`'s access-gate branches (locked/premium/purchased) and the longitude→xyz projection math.
- [ ] Manual check: `npm run dev`, open a kundli's chart, confirm the new tab renders, orbits/zooms, and the locked/unlocked states both render correctly for a free vs. premium test user.
- [ ] `cd frontend && npx jest && npx tsc --noEmit` passes.

**Done when:** Tab is live, gated correctly, verified in the browser, commit+push.

---

### TASK-017 — 3D astrolabe PDF/print export

**Added:** 2026-09-18 · **Priority:** low · **Scope:** web.

**What to build:**
1. New helper `frontend/lib/three-d-exporter.ts`: pure-math 2D SVG projection of the same planet/house-cusp coordinates used by `ThreeDChartViewer.tsx` (overhead ecliptic view), no 3D library at export time, no new PDF dependency (consistent with `ExportDossierModal.tsx`'s existing NFR constraint).
2. Extend `frontend/components/chrome/ExportDossierModal.tsx` to embed the generated SVG (black & white, print-safe) in the printable dossier when the user has 3D chart access.

**Acceptance Criteria:**
- [ ] Unit tests for the SVG projection helper (correct path coordinates for known longitude inputs).
- [ ] Manual check: "Print / Save as PDF" from the dossier modal includes the astrolabe graphic and prints cleanly.

**Done when:** Export includes the astrolabe, tests green, commit+push.

---

### TASK-018 — Expiry warning banner

**Added:** 2026-09-18 · **Priority:** low · **Scope:** web + backend.

**What to build:**
1. Backend: extend `three_d_chart_service.py` with a helper to find grants expiring within 7 days for a user; exposed via TASK-014's access-check response (`expiresAt` is already returned — "expiring soon" is computed in the frontend from that field, no new cron needed).
2. Frontend: small banner component shown on the 3D chart tab (and optionally the dashboard) when `expiresAt` is within 7 days, prompting renewal or Premium upgrade.

**Acceptance Criteria:**
- [ ] Banner renders only when `expiresAt` is within 7 days and access is not Premium-derived.
- [ ] Jest test for the "within 7 days" boundary condition.

**Done when:** Banner verified in-browser for a soon-to-expire test grant, commit+push.

---

## Completed

### TASK-015 — Admin pricing config UI

**Added:** 2026-09-18 · **Priority:** low · **Completed:** 2026-09-18 (commit `7b07ed1`).

**Resolution:** backend `GET/PATCH /admin/three-d-chart-config` with a local `require_admin` dependency (mirrors `credit_packs.py` — no shared admin dependency module in this codebase); frontend proxy `app/api/admin/three-d-chart-config/route.ts` via `requireAdminBackendToken`; admin page `app/admin/(panel)/three-d-chart/page.tsx`, a two-field singleton editor modeled on `settings/page.tsx`. Fields are snake_case `price_in_rupees`/`duration_days` (matches the backend's un-aliased admin-CRUD schema convention, unlike the camelCase `ThreeDChartAccessResponse` used for frontend passthrough). Used the flat route `/admin/three-d-chart-config` (matching `/admin/credit-packs`, `/admin/settings`) instead of the plan's literal nested `/admin/three-d-chart/config`. Nav link + `layout-structure.test.ts` guarded-pages list updated. Suites at close: 781 backend pytest / 529 frontend jest, tsc clean.

---

### TASK-014 — Access-check endpoint + frontend proxy routes

**Added:** 2026-09-18 · **Priority:** medium · **Completed:** 2026-09-18 (commit `5a1f7b6`).

**Resolution:** `GET /three-d-chart/access/{kundli_id}` (404-before-403 ownership check, mirrors `routers/chart.py`); frontend proxies `app/api/three-d-chart/access/[id]` (GET) and `app/api/three-d-chart/purchase/[id]` (POST, forwards to `POST /payments/initiate` with fixed `kind=three_d_chart`) as planned.

---

### TASK-013 — Backend service + `three_d_chart` payment kind

**Added:** 2026-09-18 · **Priority:** medium · **Completed:** 2026-09-18 (commit `3a6764e`).

**Resolution:** `three_d_chart_service.py` (`get_config`/`has_access`/`grant_access`) plus `"three_d_chart"` registered in `KIND_HANDLERS` as planned.

---

### TASK-012 — 3D chart pricing config + access-grant schema

**Added:** 2026-09-18 · **Priority:** medium · **Completed:** 2026-09-18 (commit `1da1016`).

**Resolution:** `ThreeDChartConfig` + `ThreeDChartAccess` Prisma models/migration + seed, SQLAlchemy mirrors, as planned. Superseded the plan doc's generic `PlatformConfig`/`Transaction` models — see the architecture-decision note carried into TASK-013's `KIND_HANDLERS` reuse.

---

### TASK-008 — Vedic drishti (aspect rays) on the Bhava inspector

**Added:** 2026-09-09 · **Priority:** low · **Completed:** 2026-09-09.

**Resolution:** shipped as client-side sign-count math (v1 per the task's
own recommendation — no backend change, no API field). Both open decisions
resolved: 1. *Client-side* — `frontend/lib/drishti.ts` + a byte-for-byte
mirror `mobile/lib/drishti.ts` (`planetsAspectingHouse`, `drishtiHousesFrom`,
`DRISHTI_ASPECT_OFFSETS`). The math runs on the already-derived whole-sign
`house_number` (chalit join — sidereal, coordinate-consistent per
`types/chart.ts`), which sidesteps the tropical `house_cusps.ascendant`
mismatch that sign-count math from `sign_index` + Ascendant would have hit.
2. *Rahu/Ketu convention* — 5th/7th/9th (the common modern Parashari
convention); some schools give the nodes no drishti at all — noted here in
case a stricter school is ever wanted. Classical set: 7th for all,
Mars 4th/8th, Jupiter 5th/9th, Saturn 3rd/10th; outer planets + Ascendant
cast none. Display: "Drishti (Planetary Aspects)" section under Occupying
Planets in the web ChartTabs Bhava inspector and the mobile chart.tsx
inspector — one row per (planet, aspect) pair with a `drishti` badge
(testIDs `drishti-<house>-<planet>`, theme tokens only); empty state when
no aspects land. **"Aspect rays drawn onto the chart" was interpreted as
per-house badge listing in the inspector** (what the task's Display line
actually asks for) rather than SVG rays across the chart canvas. Tests: 14
new jest unit tests in `frontend/lib/drishti.test.ts` (offset table, all
wrap-arounds, non-classical bodies, occupant exclusion, multi-aspect
sorting) — the tables are byte-identical mirrors so the mobile side is
covered by the same math; tsc gates it. **Suites: 372 frontend / 628
backend (unchanged), tsc clean (web + mobile).** Inspector not
browser-verified (no local DB — same caveat as TASK-005/006/007/010).

### TASK-006 — Synastry: "Dual Blend" coffee synthesis output

**Added:** 2026-09-07 · **Priority:** low · **Scope:** web + mobile ·
**Completed:** 2026-09-09.

**Resolution:** shipped end-to-end. The unspecified Moon-sign → roast-style
table was authored mirroring the Sun table's tone (`MOON_SIGN_ROAST_PROFILES`
in `backend/app/services/synastry_blend.py` — roast *styles* like "Deep
Midnight Dark", disjoint vocabulary from the Sun bean archetypes). The
combined note is keyed off the classical aspect between partner A's Sun
sign and partner B's Moon sign (same / harmonious trine+3-11 / complementary
7th+kendra / nuanced 6-8+2-12 axes). 1. Backend — `synastry_blend.py`
(reuses Task 21's `SUN_SIGN_ROAST_PROFILES`; zero AI, zero quota);
`SynastryResponse.dual_blend` (`schemas/synastry.py::DualBlendInfo`,
nullable); `routers/synastry.py` reads A's Sun + B's Moon from the same
two `generate_chart` calls it already made — no extra round trip, degrades
to `null` if A's chart lacks a Sun. 2. Web `DualBlend.tsx` + mobile
`DualBlendNative.tsx` cards beside GunaBreakdown, token-styled, partner
names from the selector; hidden when `dual_blend` is absent. 3. Tests:
`test_synastry_blend.py` (10: 144-pair completeness, aspect notes,
vocabulary disjointness) + 3 new endpoint tests (present + exact shape,
no-Sun degradation, A/B side-swap). Suites: **621 backend / 358 frontend,
tsc clean (web + mobile)**. NOT browser-verified (no local DB — same
caveat as TASK-005/010).

### TASK-005 — Transit category filter tabs + Sade Sati / Dhaiya analysis

**Added:** 2026-09-07 · **Priority:** medium · **Scope:** web + mobile ·
**Completed:** 2026-09-09.

**Resolution:** all four items shipped. Decisions from the ledger: the
v1 category→planet mapping is `Saturn → career, Jupiter/Venus →
relationships, Rahu/Ketu → health, everything else → all`
(`PLANET_CATEGORY` in `backend/app/services/transit_forecast.py`), and
**Dhaiya ships in v1** alongside Sade Sati.

1. **Backend detection** — new `backend/app/astro/sade_sati.py`:
   `compute_sade_sati_analysis(chart, now)` reads the natal Moon sign from
   the chart payload (accepts `sign_index` or legacy `sign_name`-only
   fixtures), computes `house_from_moon = (saturn − moon) % 12 + 1` with
   Saturn sampled at 00:00 UT on the evaluation date (same Lahiri/sampling
   convention as `transit_forecast`, so card dates match the ingress
   timeline). Phases: 12th-from-Moon → `sade_sati_rising` (sev 2),
   1st → `sade_sati_peak` (sev 3), 2nd → `sade_sati_setting` (sev 2);
   4th → `dhaiya_4th`, 8th → `dhaiya_8th` (sev 1). Window start/end dates
   come from a bounded daily ephemeris walk (`_find_window`, 30-year cap)
   — no hardcoded ephemeris. Missing natal Moon degrades to neutral
   (house 0, card hidden) rather than raising.
2. **Backend wiring** — `prediction_service.py` now imports the astro
   module (the old inline dict version was removed); **`routers/
   prediction.py` previously computed but never forwarded `sade_sati`** —
   the response field was always null, which the web card silently masked.
   Fixed by attaching `result.get("sade_sati")` to `PredictionResponse`.
   Ingress events carry `category` stamped from `PLANET_CATEGORY`
   (`IngressEvent` gained the field with a backward-compatible "all"
   default). Coffee remedies live in `sade_sati.REMEDIES` (one recipe per
   phase: brew method + Indian bean origin + mineral note) rather than
   being squeezed into `daily_brew_service`'s roast tables — the Sade Sati
   copy is phase-specific, not roast-specific.
3. **Tests** — new `backend/tests/test_sade_sati.py` (11 tests): all five
   phase keys + neutral + missing-Moon + sign_name-only fixtures,
   hand-computed against Saturn in Pisces (2025-03-30 → 2027-06-03 per the
   real ephemeris; Aries Moon → 12th/rising, Pisces → 1st/peak, Aquarius →
   2nd/setting, Sagittarius → 4th/dhaiya, Leo → 8th/dhaiya, Scorpio →
   5th/neutral), plus `PLANET_CATEGORY` table and real-ephemeris category
   stamping.
4. **Web UI** — `usePrediction.ts` types extended (category, SadeSatiRemedy
   /SadeSatiAnalysis); `TransitTimeline.tsx` renders four filter tabs
   (All/Career/Relationships/Health, `role="tablist"`) above the list that
   filter client-side with per-category empty copy; `PredictionOutput.tsx`
   card now also shows window dates (`start → end`), a severity meter
   (● glyphs), and the `sade-sati-remedy` box (Brew/Bean/Note).
5. **Mobile UI** — `lib/api.ts` types mirror web (`category` on
   IngressEvent, `sade_sati` on PredictionData); `TransitTimelineNative`
   gets the same four filter tabs; `predictions.tsx` renders a new
   `SadeSatiCard` (overline + title + phase badge + narrative + window +
   severity + remedy box) above the timeline, only when `sade_sati` is
   present.

Suites: 561 backend / 331 frontend jest / frontend + mobile tsc clean.
**Not verified in-browser:** no local Postgres/Docker available and the
deployed backend predates this change — filter clicks and card rendering
are covered by the new jest component tests
(`TransitTimeline.test.tsx`, `PredictionOutput.test.tsx` extensions).

### TASK-004 — Tasseography: Rim/Body/Base zone mapping + oracle transit synthesis

**Added:** 2026-09-07 · **Priority:** low · **Scope:** web + mobile ·
**Completed:** 2026-09-09.

**Resolution:** most of this task pre-shipped in `e6355ee` — the zone field
already existed on `SymbolReading` (`backend/app/schemas/coffee_reading.py`,
capitalised `"Rim" | "Body" | "Base"` rather than the spec's lowercase) with
lenient defaulting to "Body" in the router's `_parse_reading`, and the web
`CoffeeReadingResult.tsx` already grouped symbols under the three zone
headings. The real deltas closed this session:

1. **Backend transit synthesis** — new `_transit_summary(now)` in
   `backend/app/routers/coffee_reading.py`: computes current Sun+Moon
   sidereal positions via `get_julian_day` + `get_planet_positions`
   (Lahiri, same convention as the chart pipeline) and appends a
   "Current transits: Sun transits …; Moon transits …" line to the
   tasseography system prompt, with prompt copy instructing the model to
   let transits colour the reading's timing and tone. Ephemeris failures
   are caught and logged — the prompt degrades to natal-only rather than
   500ing the endpoint. Only Sun+Moon are synthesised (outer-planet
   transits move too slowly to matter for a single sitting).
2. **Tests** — new `TestTransitSynthesis` class (4 tests): integration
   asserts "Current transits:" + Sun/Moon transit lines land in the
   system prompt passed to `generate_vision` (the shared `_run_success`
   helper was hoisted to module level to accept a `get_planet_positions`
   fake/raiser); unit tests pin the Sun+Moon-only selection, Lahiri
   ayanamsa, and empty-string degradation. Suite: 550 backend.
3. **Mobile zone grouping** — `mobile/lib/api.ts` `CoffeeSymbolReading`
   gained `zone?: "Rim" | "Body" | "Base"`; `coffee-reader.tsx` now
   renders symbols under three labeled zone sections (Rim/Body/Base,
   uppercase accent headings mirroring the web labels), defaulting
   zone-less entries to Body like the backend/web.

Suites: 550 backend / 324 frontend jest / frontend + mobile tsc clean.

### TASK-003 — Planetary dignity status + interactive Bhava (house) inspector

**Added:** 2026-09-07 · **Priority:** medium · **Scope:** web + mobile ·
**Completed:** 2026-09-09.

**Resolution:** the backend half (items 1 + AC 3) pre-shipped in `e6355ee`
along with the full **web** UI (PlanetTable dignity column, tap-hotspots +
Bhava Inspector panel with HOUSE_KARAKAS in ChartTabs.tsx) — this session
verified the wiring end-to-end and closed the remaining gaps:

1. **Classical accuracy fix (dignity.py)** — Venus exaltation/debilitation
   ranges were capped at 15° (0–15° Pisces / Virgo); classical Parashari
   range is 0–27° (deep exaltation at 27° Pisces). Fixed both; added
   `test_venus_dignity` pinning 26.9°/27°/28° boundaries plus new tests for
   Mars, Mercury, Jupiter (all ranges + boundary-inclusive conventions),
   unknown planets (Rahu/Ketu/Uranus → neutral), and all 7 planets exalted
   at 0°. Test file grew 3 → 9 tests. No other shipped test asserted the
   old range.
2. **Mobile tap-to-inspect (the real gap)** — `NorthIndianChartNative.tsx`
   + `SouthIndianChartNative.tsx` gained `onSelectHouse`/`selectedHouse`
   props: transparent Rect/Polygon tap hotspots mirroring the web
   `renderHotspot` geometry (north: 12-house diamond incl. corner-diagonal
   triangles; south: sign cells mapped to houses via Ascendant's sign),
   with selected-house highlight (currentColor at 0.12 opacity).
   `mobile/.../chart.tsx` renders a Bhava Inspector card (house title,
   primary karaka, significations, occupying planets with degree + dignity
   badge, Clear button) below the chart, mirroring web ChartTabs; HOUSE_
   KARAKAS table ported (kept in sync note on both sides). Also added a
   compact "Planets" ephemeris list with dignity badges under all chart
   views (mobile had no PlanetTable equivalent — the dignity column is the
   AC-1 mobile surface). `mobile/types/chart.ts` `RawChartPlanet` gained
   the optional `dignity` field to match the backend/web shape.
3. **Aspect rays (drishti) — DEFERRED per the task's own guidance**: checked
   `backend/app/services/conditions/planet_in_house.py` first as instructed;
   it contains no aspect computation (house-membership only), and there is
   no other Vedic drishti engine in the backend. Rather than invent one
   here, aspect rays are recorded as a follow-up (see Open section,
   TASK-008 note added below) — not blocking this task.

Verification: backend 546 pytest (was 540; +6 net dignity tests), frontend
324 jest + tsc clean, mobile tsc clean. No new dependencies.

### TASK-002 — Panchang & Planetary Hora clock + energy barometers + brew ritual FX

**Added:** 2026-09-07 · **Priority:** medium · **Scope:** web + mobile ·
**Completed:** 2026-09-09.

**Resolution:** all five build items shipped across two commits. Commit
`e6355ee` delivered items 1–4: `backend/app/astro/panchang.py` (Tithi 30×12°
Sun-Moon separation, Nakshatra 27×13⅓°, Yoga 27 (Sun+Moon)/13⅓°, plus
`compute_gauge_score` = 50 + 25·cos θ + 25·sin 3θ transit-aspect wave),
`calculate_energy_barometers` (Focus=Saturn/Sun, Creativity=Mercury/Moon,
Serenity=Venus/Moon, Vitality=Mars/Sun), `GET /daily-brew/panchang` +
PanchangResponse schema, and the four card components
(PanchangCard/EnergyBarometers web + _Native mobile) already mounted on both
daily-brew screens. Commit (this one) delivered the previously-missing item
5 — **Brew Ritual FX**: new `BrewRitualCard.tsx` (web, client component —
4-step pour-over timer Bloom/First pour/Second pour/Drawdown @45s each,
daily mantra rotation, pause/resume/reset) mounted in
`DailyBrewView.tsx`; celebration FX is pure CSS in `globals.css`
(`.brew-ritual-particle` confetti + `.brew-ritual-steam`, colors from theme
tokens, `prefers-reduced-motion` disables animation entirely) playing once
for 5s per completed brew; native twin `BrewRitualCardNative.tsx` uses core
`Animated` (NOT reanimated — the task text guessed it was a dependency; it
isn't, and none was added) with per-particle translate/rotate/opacity
interpolation, mounted in `mobile/.../daily-brew.tsx`. Also tokenized the
previously-hardcoded gauge colors (web `bg-warning/success/accent/danger`,
native `c.warning` etc.) so all cards follow the 4-theme switcher.
Verification: 21 new backend tests in `test_panchang.py` — reference values
hand-verified against Drik Panchang (New Delhi 2026-09-07 06:00 IST →
Ekadashi Krishna #26, Punarvasu #7, Vyatipata #17) plus tithi/nakshatra
boundary rules and gauge-score properties (harmonious > square, 0-100
bounds, transit-sensitivity). Suites: backend 540 passed, frontend 324
passed, both `tsc --noEmit` clean, no new dependencies.



**Added:** 2026-09-09 · **Priority:** high (correctness-adjacent) · **Scope:** backend.

**Context:** BUG-009's fix established that birth times were interpreted as
**Local Mean Time** (UT = LMT − longitude/15) — the classical convention.
Most users pasting a time from a birth certificate mean **civil time**
(IST = UT + 5:30 for India). The two differ by up to ~30 minutes for
Indian longitudes, enough to change the Ascendant. Full entry lives in
`docs/bugs.md` as BUG-012.

**Resolution:** owner picked civil time. `chart_service.py` now resolves
the IANA timezone from the birth coordinates (`timezonefinder` + `zoneinfo`,
`_civil_to_utc`) — historical offsets included (pre-1955 Indian births get
Calcutta Time +5:53:28, DST countries get seasonal offsets). LMT survives
only as the fallback when the timezone lookup misses. `CALC_VERSION = 3`
invalidates all v2 (LMT) cached charts; the chart response now exposes
`birth_timezone`. No schema/UI change was needed — no per-kundli timezone
column, since the timezone is derived from stored coordinates at compute
time. BUG-012 closed in `docs/bugs.md`.

**Completed:** 2026-09-09.

### TASK-008 — Chart correctness: LMT conversion + classical varga rules + divisional UI + cache invalidation

**Added:** 2026-09-09 · **Priority:** high · **Scope:** backend + web + mobile.

**Original spec (kept for history):** the user reported charts disagreed
with classical Vedic software (reference: RoxyAPI/jyotish-vedic-astrology-app
— an API client, useful as a data-shape reference only, not integrable).
Investigation found four defects; all fixed:

1. **LMT conversion (BUG-009)** — `chart_service.py` treated birth time as
   UTC. Fixed with `_lmt_to_utc()`; `CALC_VERSION = 2` invalidates all
   pre-fix cached charts.
2. **Classical varga rules (BUG-010)** — `vedic.py` used one generic
   `(sign × divisor + floor(deg/(30/divisor))) % 12` formula for all 15
   divisional charts; only D9 is classically correct that way. Replaced
   with 15 per-varga Parashari rule functions (`_VARGA_RULES`) and locked
   against a hand-computed reference table
   (`test_vedic.py::TestClassicalVargaReferenceValues`).
3. **Divisional UI (web)** — `frontend/components/chart/ChartTabs.tsx` new
   "Divisional" tab with 15-varga picker rendering `NorthIndianChart`;
   helpers in `frontend/types/chart.ts`
   (`DIVISIONAL_CHART_NAMES`, `divisionalChartPlanets`).
4. **Divisional UI (mobile)** — `mobile/app/(tabs)/kundlis/[id]/chart.tsx`
   new "Var" tab with the same picker; `mobile/types/chart.ts` mirrored.
   Also fixed a pre-existing typed-routes error in
   `mobile/app/(tabs)/kundlis/[id]/index.tsx` (`Href` type).
5. **Cache invalidation (BUG-011)** — the web PATCH proxy
   (`frontend/app/api/kundli/[id]/route.ts`) never cleared `chart_cache`
   after birth-data edits; it now deletes cached rows on any
   birth-data-touching update.

**Verification:** Nehru reference chart (1889-11-14 23:30, Allahabad) →
Ascendant Leo 0.18°, Sun Scorpio 0.29°, Moon Cancer 18.15°, D9 Moon
Sagittarius — matches published Vedic sources. Backend 519 tests pass;
frontend 324 tests + `tsc` clean; mobile `tsc` clean.

**Completed:** 2026-09-09. Follow-up closed same day: BUG-012 / TASK-009 —
convention switched to civil time (CALC_VERSION 3).

---

### TASK-001 — Notification center: "cosmic alerts" toasts for transit events

### TASK-001 — Notification center: "cosmic alerts" toasts for transit events

**Added:** 2026-09-07 · **Priority:** medium · **Scope:** web (`frontend/`)
only for v1.

**Original spec (kept for history):**

**What to build:**

A user-facing notification center that surfaces **"cosmic alerts"** —
short-lived toast messages plus a persistent inbox — when notable transit
events occur for the signed-in user's kundlis.

1. **Toast component** — `frontend/components/ui/Toast.tsx`
   - Client component; renders a stack of toasts fixed to the top-right,
     `z-50`, `pointer-events-auto` on the toast itself only.
   - Variants keyed to semantic tokens: `info` (accent), `success`,
     `warning`, `danger`. Cosmic-alert toasts use `info`/`accent` styling
     with an optional celestial glyph (SVG star/moon — inline SVG, no new
     dependency).
   - Auto-dismiss after a configurable delay (default ~6s) with an explicit
     close button; animated entrance/exit (CSS transition, respect
     `prefers-reduced-motion` like `globals.css` already does for the
     celestial background).
   - Announce via `role="status"` / `aria-live="polite"` for screen readers.

2. **Toast provider** — `frontend/components/ui/ToastProvider.tsx` +
   `frontend/hooks/useToast.ts`
   - A `useToast()` hook returning `{ showToast }` where
     `showToast({ title, message, variant?, duration? })` pushes onto a
     context-held queue. Mount `ToastProvider` inside `Providers` in
     `frontend/app/providers.tsx` (it already wraps every route).
   - Keep it dependency-free (no toast library) — consistent with the
     project's pattern of hand-rolled primitives against theme tokens.

3. **Transit event detection** — `frontend/lib/transit-events.ts`
   - Pure functions that take a `RawChartData` (with `transit_planets`
     populated) and return a list of detected events. v1 event set:
     - **Sign ingress**: a transiting planet's sign differs from its natal
       position's sign for that kundli.
     - **Retrograde station**: a transiting planet is retrograde
       (`RawChartPlanet` exposes retrograde state — verify the field name in
       `types/chart.ts` before coding).
   - Return a stable event type:
     `{ id, kind: "ingress" | "retrograde", planet, detail, severity }`.
   - Unit-test these detectors exhaustively — they are pure logic.

4. **Notification center** — `frontend/components/notifications/NotificationCenter.tsx`
   - Bell icon button in the dashboard header
     (`frontend/app/dashboard/layout.tsx`, next to `ThemeSwitcher`) with an
     unread-count badge.
   - Dropdown/panel listing persistent alerts (localStorage-backed, key
     prefix `coffeewithastro:alerts:` — same convention as the theme
     storage key `coffeewithastro:theme` in `lib/theme-provider.tsx`):
     mark-read, mark-all-read, clear. Panel uses `Card` styling + tokens.
   - When new events are detected on page load, fire toasts for unread ones
     (dedupe by event `id` so a reload doesn't re-toast).

5. **Data wiring** — `frontend/hooks/useTransitAlerts.ts`
   - Given the signed-in user's kundlis (already fetchable via
     `/api/kundli` — see existing `app/api/kundli/route.ts`), fetch today's
     transit positions per kundli via the chart proxy
     (`/api/chart/[id]` with a `transit_date=today` query — VERIFY whether
     the proxy route forwards query params; if not, extend it minimally).
   - Debounce/guard against refetch storms; only run on dashboard pages.

**Out of scope (v1):** push notifications, email, background schedulers,
n8n integration, per-kundli alert preferences UI. Do not add dependencies.

**Acceptance Criteria:**
- [ ] `Toast.tsx` renders stacked toasts at top-right, `z-50`, token-styled,
      dismissible, `aria-live="polite"`, reduced-motion aware.
- [ ] `useToast()` usable from any client component; `ToastProvider` mounted
      in `frontend/app/providers.tsx`.
- [ ] `transit-events.ts` detects ingress + retrograde events from chart
      data, with unit tests covering positive, negative, and empty-data
      cases.
- [ ] `NotificationCenter` bell in the dashboard header shows unread badge;
      panel persists read/unread state across reloads via localStorage.
- [ ] New alerts toast once per event id; reload does not duplicate toasts.
- [ ] Works in both "Midnight Roast" and "Stardust Latte" themes (no
      hardcoded colors — token utilities only).
- [ ] `npx jest` (all suites pass, including new tests), `npx tsc --noEmit`
      clean. No new npm dependencies.

**Done when:** Signed in on prod → open a dashboard page whose kundli has a
detected transit event → toast appears top-right; bell shows unread badge;
opening the panel and marking read persists across reload; other pages are
unaffected.

**Decisions needed (ask the user before or during implementation):**
- Which kundli(s) drive alerts for a user with multiple kundlis (v1
  suggestion: primary/first kundli only).
- Toast duration and maximum simultaneous toasts (v1 suggestion: 6s, cap 3,
  older collapse).

**Completed:** 2026-09-07. All acceptance criteria met.

**Design refinement vs. the spec above (important for future work):** the
spec's literal "transit sign differs from natal sign" ingress rule would
fire for ~11 of 13 bodies every single day (a transit planet is almost
never in its natal sign), flooding the inbox with non-events. The shipped
detector is **change-driven** instead: events fire when a body's *transit*
state changes relative to the previous observation (persisted
`TransitSnapshot`):

- `ingress` — transit sign changed since last observation ("X enters Y").
- `retrograde` — retrograde flag flipped ("stations retrograde" =
  warning / "stations direct" = success).

First-ever observation establishes the baseline and emits nothing.
`Ascendant`, `Rahu`, `Ketu` are excluded (Ascendant moves a sign every
~2h; Rahu/Ketu are permanently retrograde).

**Shipped (commit: see git log "TASK-001"):**
- `frontend/components/ui/Toast.tsx` + `ToastProvider.tsx` — hand-rolled
  toast stack (top-right, z-50, `aria-live="polite"`, reduced-motion
  aware, 6s default auto-dismiss, cap 3) with `useToast()` hook; provider
  mounted in `frontend/app/providers.tsx`.
- `frontend/lib/transit-events.ts` — pure change-driven detectors
  (`detectTransitEvents`, `mergeAlerts`, `todayIsoDate`) + tests.
- `frontend/lib/alerts-storage.ts` — localStorage layer, keys
  `coffeewithastro:alerts:{events,read,snapshot,toasted}` (prefix matches
  `coffeewithastro:theme`); every accessor degrades safely when storage
  throws (privacy modes).
- `frontend/components/notifications/NotificationCenter.tsx` — bell +
  dropdown inbox (unread badge, mark-read per item, mark-all-read, clear,
  Escape/outside-click close) + tests.
- `frontend/hooks/useTransitAlerts.tsx` — orchestration: one transit check
  per session (no polling), primary kundli = first item of GET /api/kundli
  (creation desc), toasts only events not in the `toasted` guard set (a
  reload never re-toasts), snapshot pass-through on transient chart
  failure so the next success can't flood. Exposes `CosmicAlertsBell`,
  mounted in `frontend/app/dashboard/layout.tsx` header.
- `frontend/app/api/chart/[id]/route.ts` — proxy now accepts
  `transit_date=YYYY-MM-DD` and routes those requests to the backend's
  **POST /chart** (the backend's GET /chart/{id} hardcodes
  `transit_date=None` and never computes transits). Backend cache is keyed
  per (kundli, house_system, cache_date) so transit requests cannot
  pollute the natal cache.
- Tests: 49 new (toast 5, detectors 16, storage 8, NotificationCenter 11,
  hook 9). Suite total 321; `npx tsc --noEmit` clean; no new dependencies.
- **Mobile follow-up:** Expo app has no alerts surface yet — needs its own
  task if wanted.

## Verification recipes (copy-paste)

```bash
# Frontend tests + typecheck
cd frontend && npx jest && npx tsc --noEmit

# Toast/notifications only
cd frontend && npx jest components/ui components/notifications lib/transit-events
```
