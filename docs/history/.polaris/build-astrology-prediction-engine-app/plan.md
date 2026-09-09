# Implementation Plan

## Overview

Build a full-stack astrology prediction engine from a Go placeholder repo. The system consists of two deployable units: a Next.js 15 App Router frontend (Vercel) and a Python FastAPI microservice alongside PostgreSQL (Railway). The frontend handles authentication (Auth.js v5, Google OAuth), kundli management, the visual rule builder (React Flow v12), and chart display (custom SVG components). The FastAPI service owns all ephemeris computation via pyswisseph plus entirely custom Python for Vedic/KP outputs (divisional charts, dashas, KP sublords, Chalit).

The build order is: repo scaffolding → database schema → FastAPI ephemeris core → Vedic/KP computation layers → chart API endpoints → Next.js scaffold + auth → kundli CRUD → chart rendering components → rules engine backend → rule builder UI → admin panel → rule evaluation → deployment configuration.

---

## Architecture Decisions

**Monorepo layout**: Two top-level directories — `frontend/` (Next.js) and `backend/` (FastAPI). The Go placeholder files (`main.go`, `go.mod`) are deleted in the first task. A root `.gitignore` covers both.

**Prisma as ORM (frontend-adjacent)**: Prisma runs from the `frontend/` directory and owns all schema migrations. The FastAPI service reads PostgreSQL directly via `asyncpg` + `sqlalchemy[asyncio]` with the same `DATABASE_URL`. This avoids running two migration systems; Prisma is the single source of truth for schema.

**pyswisseph ephemeris path**: Swiss Ephemeris `.se1` data files are bundled under `backend/ephe/`. A Dockerfile copies them into the Railway container. `swe.set_ephe_path()` is called at FastAPI startup.

**Chart computation caching**: Computed chart output (all planets, divisional charts, dashas, KP, Chalit, transits) is serialized as JSONB and stored in a `chart_cache` table keyed on `(kundli_id, house_system, cache_date)`. Cache is invalidated when the kundli is updated. Transit charts use `cache_date` to store the date of transit calculation.

**KP ayanamsa**: `swe_set_sid_mode` is called with `SE_SIDM_KRISHNAMURTI` (constant 5) for KP calculations, and with `SE_SIDM_LAHIRI` (constant 1) for all Vedic calculations. Each chart computation call sets the correct mode before computing.

**Condition tree storage**: Rules store the full AND/OR tree as JSONB in the `rules.condition_tree` column. GIN index with `jsonb_path_ops` supports `@>` containment queries. The condition tree JSON format is a recursive structure: `{ "type": "AND"|"OR"|"LEAF", "children": [...], "conditionType": "...", "params": {...} }`.

**Admin seeding**: At Auth.js v5 `signIn` callback time, if `user.email === process.env.ADMIN_EMAIL`, the Prisma record is upserted with `role: "ADMIN"`. This is checked on every sign-in to handle the seed-before-first-login case.

**Rule evaluation location**: Rule evaluation runs entirely in FastAPI. The Next.js API route `/api/rules/evaluate` sends `kundli_id` + `chart_system` + `divisional_chart` to the FastAPI `/evaluate` endpoint, which resolves chart data, evaluates every applicable rule, and returns matched results. Rules are fetched from PostgreSQL within FastAPI using `asyncpg`.

**React Flow SSR**: The rule builder canvas component is `"use client"` and loaded via `next/dynamic` with `ssr: false`. React Flow v12 (`@xyflow/react`) supports SSR internally but the dynamic import avoids hydration edge cases with canvas state.

**Dagre layout**: After any node add/remove in the rule builder, a `getLayoutedElements(nodes, edges)` helper is called to recompute node positions using `@dagrejs/dagre` with `rankdir: 'TB'`. This is called synchronously inside the React state update.

**North/South Indian SVG charts**: Two components — `NorthIndianChart.tsx` and `SouthIndianChart.tsx` — are pure SVG with no external dependencies. The North Indian grid is a 3×3 diamond with 12 triangular cells; the South Indian grid is a 4×4 fixed-sign grid. Both receive a `planets: PlanetPlacement[]` prop and render planet labels inside the appropriate cell.

**Aspect support**: The `aspect` leaf condition type has a sub-parameter `aspectSystem: "vedic" | "western"`. The FastAPI evaluator applies graha drishti logic for Vedic or degree-based orb checks for Western.

**Category tags**: Stored in a `categories` table (id, name, slug, created_by). Admins manage this table from the control panel. Categories are fetched at rule-builder load time.

---

## Architecture Decisions — Chunk G (Visual Identity, New Experience Screens, Studio Chrome, Mobile Parity)

These decisions govern Tasks 25–40, added after a reference UI prototype (`CoffeeWithAstroGeminiUI`, a Vite+React wireframe studio with mock data only) supplied the target visual identity and screen set. The prototype's own logic was evaluated file-by-file and is treated as a **visual/UX reference only** — its fake data and toy formulas are explicitly not reused; see the per-decision rationale below.

**Reskin vs. rebuild boundary**: Task 26 restyles the *existing* kundli, chart, rule-builder, and rules list/results surfaces (built in Tasks 9–17) by applying Task 25's design tokens to their existing markup/structure. No FastAPI logic, Prisma query, or component data-flow from Tasks 5–17 is altered by Task 26 — only class names, layout primitives, and shared `frontend/components/ui/*` wrappers change. This is a hard boundary: any task that needs new backend behavior for kundli/rules is out of scope for Task 26 and must be a separate task.

**Screen grouping resolves an ambiguity in scope**: the reference prototype has 6 conceptual screens. The human's locked decision #1 names 4 as "new real-feature screens" (Daily Brew, Coffee Cup Reader, Synastry, Barista Chat); Kundli Chart is explicitly a reskin target (Task 26); Prediction Engine is not named in either bucket. Since Prediction Engine is UI-net-new (no existing page renders a transit forecast or AI narrative today) even though it reuses Task 8's transit computation and the new AI provider service, it is scoped as a fifth new real-feature screen (Tasks 33) rather than silently dropped. This is a default resolution of an ambiguity the brief left open, not a locked decision — flagged in the summary.

**Daily Brew and Synastry are deterministic, not AI**: The reference prototype's `DailyBrewScreen.tsx` never calls an AI endpoint — it looks up a static `COFFEE_ROAST_PROFILES[sunSign]` table. Its `calculateSynastry()` is a hardcoded element-pair heuristic labeled with real Vedic category names (Varna, Vashya, Tara, Yoni, Graha Maitri, Gana, Bhakoot, Nadi) it does not actually compute. Per locked decision #1 ("real backend logic, not static mockups"), both screens are built as genuine deterministic Vedic computations extending the Task 6/7 layers: Daily Brew derives its "roast profile" from the kundli's actual Sun sign, Moon sign, nakshatra, and current Vimshottari Mahadasha/Antardasha lord (Task 28); Synastry implements the real 8-factor Ashta Koota Guna Milan (Varna, Vashya, Tara, Yoni, Graha Maitri, Gana, Bhakoot, Nadi; 36-point max) comparing two kundlis' Moon nakshatra/rashi positions (Task 27). Neither requires the AI provider or consumes token quota.

**Synastry partner selection**: the reference app lets the user free-type a partner's name and pick one zodiac sign from a dropdown — insufficient for a real Ashta Koota computation, which needs a full Moon nakshatra/rashi position. Synastry therefore compares two of the *user's own Kundli records* (e.g., self + a kundli created for a partner), reusing the existing Kundli CRUD (Task 10) rather than introducing a separate lightweight "partner profile" entity.

**AI provider choice**: the reference prototype's `server.ts` already demonstrates a minimal, working integration shape — Google Gemini via `@google/genai`, JSON-mode structured prompts, and a graceful local-fallback string when no API key is configured. Since this codebase has no existing LLM integration, Task 30 adopts the same provider and pattern (Google Gemini via the `google-genai` Python SDK, called from FastAPI, never from Next.js) specifically because it is already a validated shape in the supplied reference and because Gemini's multimodal models cover both the text use cases (Barista Chat, Prediction Engine narrative) and the vision use case (Coffee Cup Reader) with one provider. The local-fallback-when-no-key behavior is preserved so local development and CI do not require a live API key.

**AI token/quota economy is centralized**: Task 30 builds one quota-enforcement helper (`backend/app/services/ai_quota.py`) implementing requirements #36–41's rule (10 free questions, then `Subscription.tokenBalance` deduction, 402/403 when exhausted). Barista Chat (31), Prediction Engine's AI narrative (33), and Coffee Cup Reader (34) all call this same helper rather than each reimplementing quota logic — these are the only three AI-cost features in the new chunk.

**Barista Chat reconciles, not duplicates, the existing AI placeholder**: requirements.md #36–41 already scoped an "AI Chart Assistant" with exactly this token economy, and Task 23 already built a mobile-only placeholder chat screen ("AI integration coming soon") against it. Task 31/32 deliver the real backend/web implementation of that same assistant — this also fills a gap in the pre-existing plan (requirement #35 calls for AI chat UI on *both* web and mobile, but Tasks 16–24 never added a web AI chat surface). Task 23 is not rewritten (its mobile placeholder screen and scaffolding remain valid groundwork); Task 40 swaps its placeholder response logic for a real call to Task 31's endpoint. See Amendment 3.

**Coffee Cup Reader requires genuine image analysis, with no existing precedent anywhere**: the reference prototype's `CoffeeCupReaderScreen.tsx` has no image upload or camera capture at all — it is a 3-option preset picker that sends known symbol *names* (never image bytes) to a text-only Gemini endpoint. Locked decision #1 requires this to be a real feature, which means real image upload and a vision-capable model call, something neither this codebase nor the reference prototype has ever implemented. Task 34/35 implement: client-side file input / camera capture, a size-and-type-limited multipart upload (JPEG/PNG, 5MB max) proxied through Next.js to FastAPI, and a call to Gemini's vision-capable model with the image bytes plus birth-chart context. The image is passed through in-memory to the AI provider and is **not persisted** to disk or the database — there is no existing blob storage service in the stack, and adding one is out of scope for this chunk; if a durable image history is wanted later, that is a separate follow-up task, not silently absorbed here. This is the single highest-uncertainty, highest-effort task in the new chunk — flagged in the summary.

**Prediction Engine's transit timeline is real, its narrative is AI**: the reference prototype hardcodes a `UPCOMING_TRANSITS_2026_2027` array. Task 33's left-hand transit timeline is computed for real by scanning pyswisseph longitudes for Jupiter/Saturn/Rahu/Ketu over a forward date window and detecting sign-boundary crossings (`backend/app/services/transit_forecast.py`); only the right-hand narrative synthesis (given a category and the real transit data) calls the AI provider and consumes quota, matching the reference app's own split between its static transit list and its AI-called prediction panel.

**Theme preference persistence**: the Prisma `User` model (Task 2) has no existing preferences field. A nullable `themePreference` column is added directly to `User` (Task 25) rather than a new `UserPreference` table — a single low-cardinality value doesn't warrant a side table, and this matches the codebase's existing convention of flat scalar fields on the owning model (e.g. `Kundli.latitude`/`longitude`) rather than satellite settings tables. Unauthenticated visitors (marketing/sign-in pages) get `localStorage`-only persistence that is not synced anywhere; on sign-in, the persisted `User.themePreference` (if set) wins.

**Fidelity mode and Spec Inspector are admin-gated, not end-user-facing**: locked decision #2 requires all studio chrome to be kept as permanent real features, not stripped as dev-only tooling. However, the fidelity toggle (lo-fi/mid-fi/hi-fi wireframe rendering) and Spec Inspector (a per-component overlay exposing API bindings, prop schemas, and design-tool "Figma layer name" annotations) are both inherently design/dev-QA concepts — Spec Inspector in particular is not safe to expose to ordinary end users since it surfaces internal API endpoint names. The default resolution (Task 37) is to keep both as real, permanent, always-in-the-codebase features, gated behind the existing `ADMIN` role (the same RBAC primitive Task 9 already provides for `/admin/*`) rather than removed. **Human-confirmed (2026-08-21): admin-gate both.** The fidelity toggle's user-facing-vs-design-tool framing was raised as an open question per the original brief's instruction; the human chose to keep both restricted to `ADMIN`, accepting no end-user access to either in exchange for not exposing internal API endpoint names via Spec Inspector.

**Export Dossier revises a previously locked non-functional constraint**: requirements.md's Non-Functional Requirement #7 explicitly locked "no PDF export" for the original build. The reference prototype's own "export" is not a real PDF generator either — `ExportReportModal.tsx` does copy-to-clipboard of a markdown string plus a `window.print()` call. Task 36 adopts the same low-risk approach (no new PDF-generation dependency) and this is treated as a deliberate, human-approved scope revision of NFR #7, documented in Amendment 3, not a silent contradiction.

**Security follow-ups get a dedicated task, not a silent pass-through**: Task 38 exists specifically because this chunk is the third time chart-display and rules-display code paths are touched without the two previously-flagged gaps (BOLA ownership check on `backend/app/routers/chart.py`, `condition_tree` leak on `GET /rules`/`GET /rules/{id}`) being scheduled. None of Tasks 27/28/33's new routers modify `chart.py` or `rules.py` directly, so rather than opportunistically bundling the fix into an unrelated diff, Task 38 closes both gaps explicitly and on their own terms.

---

## Tasks

### Task 1: Repo Scaffold — Remove Go Placeholder, Initialize Monorepo Structure
- **Description**: Delete `main.go` and `go.mod`. Create the top-level directory structure for `frontend/` and `backend/`. Update `.gitignore` with entries for the new stack. No runnable code yet — only the skeleton directories and root-level config files.
- **Scope**: Covers deleting Go files, creating `frontend/`, `backend/`, `backend/ephe/` (empty placeholder for Swiss Ephemeris `.se1` files), `backend/app/`, updating `.gitignore`. Does not cover any application code or package initialization.
- **Files**:
  - DELETE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/main.go`
  - DELETE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/go.mod`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/` (directory)
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/` (directory)
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/ephe/.gitkeep`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/` (directory)
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/.gitignore`
- **Acceptance Criteria**:
  - [ ] `main.go` and `go.mod` no longer exist in the repo root
  - [ ] `frontend/` and `backend/` directories exist at repo root
  - [ ] `backend/ephe/` directory exists with a `.gitkeep`
  - [ ] `.gitignore` covers Node (`node_modules/`, `.next/`), Python (`__pycache__/`, `.venv/`, `*.pyc`), environment files (`.env`, `.env.local`), and OS files (`.DS_Store`)
- **Testing**: none — structural scaffolding with no runnable code
- **Dependencies**: none

---

### Task 2: Database Schema — Prisma Schema + Migrations
- **Description**: Initialize the Next.js project inside `frontend/` (to obtain `package.json`), then install Prisma and define the full schema covering all entities: `User` (with `role` field for RBAC), `Account`, `Session`, `VerificationToken` (Auth.js v5 Prisma adapter tables), `Kundli`, `ChartCache`, `Rule`, `ConditionType`, `Category`. Generate the initial migration SQL. The Prisma schema is the single source of truth for all table definitions.
- **Scope**: Covers `npx create-next-app` scaffolding of `frontend/`, Prisma installation, `schema.prisma` with all models and relations, initial migration file. Does not cover running migrations against a live database (that happens at deploy time) or any application logic.
- **Files**:
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/package.json` (via create-next-app)
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/prisma/schema.prisma`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/prisma/migrations/0001_initial/migration.sql`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/prisma/seed.ts`
- **Acceptance Criteria**:
  - [ ] `schema.prisma` defines: `User` (id, email, name, image, emailVerified, role enum [USER, ADMIN], createdAt), `Account`, `Session`, `VerificationToken` matching Auth.js v5 Prisma adapter expectations
  - [ ] `schema.prisma` defines: `Kundli` (id, userId, name, dateOfBirth DateTime, timeOfBirth String, placeOfBirth String, latitude Float?, longitude Float?, createdAt, updatedAt) with `user` relation
  - [ ] `schema.prisma` defines: `ChartCache` (id, kundliId, houseSystem String, cacheDate DateTime, chartData Json, createdAt) with `kundli` relation and a unique constraint on `(kundliId, houseSystem, cacheDate)`
  - [ ] `schema.prisma` defines: `Rule` (id, userId, name, categoryId?, conditionTree Json, sentiment String [positive/negative/neutral], strength Int, summary String, isAdminRule Boolean, createdAt, updatedAt)
  - [ ] `schema.prisma` defines: `ConditionType` (id, name, slug, paramSchema Json, createdAt, createdBy String)
  - [ ] `schema.prisma` defines: `Category` (id, name, slug, createdAt)
  - [ ] The `Rule.conditionTree` column has a GIN index with `jsonb_path_ops` defined via a raw SQL migration annotation
  - [ ] `prisma generate` succeeds without errors on the schema
  - [ ] `seed.ts` seeds the 11 initial condition types (planet in house, planet in sign, planet in nakshatra, planet in nakshatra pada, planet state, retrograde planet, aspect, house lord placement, KP sublord of house cusp, KP significators, specific yoga present) and the 6 default categories (career, marriage, health, finance, children, spirituality)
- **Testing**: none — schema definition; validated by `prisma validate` and `prisma generate` succeeding
- **Dependencies**: Task 1

---

### Task 3: FastAPI Service Scaffold + Health Endpoint
- **Description**: Initialize the FastAPI project inside `backend/`. Create `pyproject.toml` (or `requirements.txt`) listing all Python dependencies: `fastapi`, `uvicorn[standard]`, `pyswisseph`, `asyncpg`, `sqlalchemy[asyncio]`, `pydantic`, `httpx`. Create the main application entry point, startup event that sets `swe.set_ephe_path()`, and a `/health` endpoint. Create `Dockerfile` and `railway.toml` for Railway deployment. Includes the `backend/.env.example` listing required env vars.
- **Scope**: Covers `backend/` Python project setup, app factory, startup ephemeris path init, `/health` route, Dockerfile, Railway config. Does not cover any astrology logic or database access.
- **Files**:
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/requirements.txt`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/__init__.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/main.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/config.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/Dockerfile`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/railway.toml`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/.env.example`
- **Acceptance Criteria**:
  - [ ] `uvicorn app.main:app` starts without import errors
  - [ ] `GET /health` returns `{"status": "ok"}` with HTTP 200
  - [ ] Application startup calls `swe.set_ephe_path(settings.EPHE_PATH)` where `EPHE_PATH` defaults to `./ephe`
  - [ ] `Dockerfile` uses a `python:3.12-slim` base, copies `requirements.txt` and `app/` and `ephe/`, installs deps, and exposes port 8000
  - [ ] `railway.toml` sets build command to `pip install -r requirements.txt` and start command to `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
  - [ ] `.env.example` documents: `DATABASE_URL`, `EPHE_PATH`, `ALLOWED_ORIGINS`, `SECRET_KEY`
- **Testing**: none — validated by running `uvicorn app.main:app` and hitting `/health` locally
- **Dependencies**: Task 1

---

### Task 4: FastAPI Database Layer — SQLAlchemy Models + Async Session
- **Description**: Add the SQLAlchemy async models mirroring the Prisma schema (Kundli, Rule, ConditionType, Category, ChartCache) and configure the async engine and session factory. Add an `asyncpg`-backed database dependency (`get_db`) injectable into route handlers. Includes a startup check that the DB connection is reachable.
- **Scope**: Covers `backend/app/database.py`, `backend/app/models/` SQLAlchemy ORM classes, and the `get_db` dependency. Does not cover any route handlers or business logic beyond confirming connectivity.
- **Files**:
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/database.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/models/__init__.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/models/kundli.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/models/rule.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/models/condition_type.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/models/category.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/models/chart_cache.py`
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/main.py`
- **Acceptance Criteria**:
  - [ ] SQLAlchemy models define the same columns and types as the Prisma schema for Kundli, Rule, ConditionType, Category, ChartCache
  - [ ] `get_db()` yields an `AsyncSession` and closes it after the request
  - [ ] `DATABASE_URL` is read from environment; the engine uses `asyncpg` driver (`postgresql+asyncpg://...`)
  - [ ] FastAPI startup event issues a `SELECT 1` against the DB and logs success or failure without crashing the service
- **Testing**: none — validated by starting the service with a valid `DATABASE_URL` and confirming startup log shows DB connected
- **Dependencies**: Task 3

---

### Task 5: Ephemeris Core — Planetary Positions + House Cusps
- **Description**: Implement the core pyswisseph wrapper in `backend/app/astro/ephemeris.py`. This module provides: Julian Day Number conversion from datetime, planetary sidereal positions (longitude, latitude, speed/retrograde, sign index, degree within sign) for the 13 standard bodies (Sun, Moon, Mercury, Venus, Mars, Jupiter, Saturn, Rahu, Ketu, Uranus, Neptune, Pluto, Ascendant), and house cusp computation for Placidus ('P') and Whole Sign ('W') systems with polar-latitude fallback to Whole Sign. Ayanamsa is applied via `swe.set_sid_mode` + `SEFLG_SIDEREAL`. Nakshatra index and residual degree are derived from `swe_split_deg` with `SE_SPLIT_DEG_NAKSHATRA`. Nakshatra pada is computed from the residual: `pada = floor(residual_deg / 3.3333) + 1` clamped to 1–4.
- **Scope**: Covers Julian Day conversion, sidereal planet positions with Lahiri ayanamsa, nakshatra + pada calculation, house cusps for Placidus/Whole Sign, polar-latitude fallback logic. Does not cover divisional charts, dashas, KP, or Chalit (those are in Task 6).
- **Files**:
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/astro/__init__.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/astro/ephemeris.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/astro/constants.py`
- **Acceptance Criteria**:
  - [ ] `get_julian_day(dt: datetime, lat: float, lon: float) -> float` converts UTC-adjusted datetime to JD
  - [ ] `get_planet_positions(jd, ayanamsa_mode) -> list[PlanetData]` returns for each of 13 bodies: `planet_id`, `longitude` (sidereal), `sign_index` (0–11), `sign_name`, `degree_in_sign`, `nakshatra_index` (0–26), `nakshatra_name`, `pada` (1–4), `retrograde` (bool), `speed`
  - [ ] Rahu and Ketu are computed from the True Node (`SE_TRUE_NODE`); Ketu is Rahu + 180°
  - [ ] `get_house_cusps(jd, lat, lon, hsys) -> HouseCuspData` returns 12 cusps + Ascendant + MC for 'P' and 'W'
  - [ ] When `hsys='P'` and `abs(lat) > 66`, function falls back to `hsys='W'` and sets `fallback=True` in the response
  - [ ] `constants.py` defines: planet IDs, sign names (12), nakshatra names (27), varga divisors for D1–D60 classical set
- **Testing**: unit — pytest tests in `backend/tests/test_ephemeris.py` asserting positions for a known birth datetime (e.g., a well-documented horoscope with published planet positions)
- **Dependencies**: Task 3

---

### Task 6: Vedic Computation Layer — Divisional Charts, Dashas, Chalit
- **Description**: Implement all custom Vedic computation in `backend/app/astro/vedic.py`. This covers: (a) divisional chart (varga) positions for the full D1–D60 classical set by applying the varga formula to each planet's sidereal longitude; (b) Vimshottari Dasha engine computing five levels (Mahadasha, Antardasha, Pratyantar, Sukshma, Prana) from the Moon's nakshatra at birth with start/end dates; (c) Chalit chart via Bhava Madhya method — midpoints between consecutive Placidus house cusps, with planets mapped to the resulting equal-arc bhava ranges.
- **Scope**: Covers varga arithmetic for all 15 divisional charts, Vimshottari dasha period calculation to five levels, Chalit chart computation. Does not cover KP calculations (Task 7) or chart API endpoints (Task 8).
- **Files**:
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/astro/vedic.py`
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/astro/constants.py`
- **Acceptance Criteria**:
  - [ ] `compute_divisional_charts(planet_positions, ayanamsa_offset) -> dict[str, list[PlanetData]]` returns a dict keyed by chart name ("D1", "D2", …"D60") where each value is the list of planet positions in that varga
  - [ ] D9 (Navamsa) positions are computed by: sidereal longitude × 9 → take the sign index as `floor(result / 30) mod 12`; verified against a known reference chart
  - [ ] All 15 varga divisors (D1=1, D2=2, D3=3, D4=4, D7=7, D9=9, D10=10, D12=12, D16=16, D20=20, D24=24, D30=30, D40=40, D45=45, D60=60) are applied with the correct sign-cycle formula
  - [ ] `compute_vimshottari_dasha(moon_longitude, birth_dt) -> DashaTree` returns the dasha tree with at least 5 levels; each node has `lord`, `start_date`, `end_date`; the Mahadasha sequence follows the standard 120-year cycle starting from the Moon's nakshatra lord
  - [ ] `compute_chalit_chart(house_cusps, planet_positions) -> list[ChaliPlanetData]` places each planet in its Bhava Madhya bhava by finding which midpoint range its longitude falls in
- **Testing**: unit — pytest tests in `backend/tests/test_vedic.py` verifying D9 positions for a reference chart and that Vimshottari Mahadasha period lengths sum to 120 years
- **Dependencies**: Task 5

---

### Task 7: KP Computation Layer — KP Sublord Table + Significators
- **Description**: Implement KP-specific computations in `backend/app/astro/kp.py`. This includes: (a) the hardcoded 249-division KP sublord lookup table (27 nakshatras × Vimshottari sub-divisions, each record holding star lord, sub-lord, sub-sub-lord and the arc extent in degrees); (b) `get_kp_sublord(longitude) -> KPSublordRecord` that maps any sidereal longitude to its star lord/sub-lord/sub-sub-lord using the table; (c) `compute_kp_cusps(house_cusps) -> list[KPCuspData]` that maps each Placidus cusp to its sublord record; (d) `compute_kp_planet_sublords(planet_positions) -> list[KPPlanetSublord]` that maps each planet's longitude to its sublord record; (e) `compute_kp_significators(kp_cusps, planet_positions, house_cusps) -> dict[int, list[str]]` implementing the occupant-star-lord → occupant → owner-star-lord → owner priority hierarchy for all 12 houses. Krishnamurti ayanamsa is used for all KP longitude inputs via `swe_set_sid_mode(SE_SIDM_KRISHNAMURTI)` before computing KP positions.
- **Scope**: Covers the full 249-division table, cusp sublords, planet sublords, and significator computation. Does not cover Vedic calculations or the chart API.
- **Files**:
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/astro/kp.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/astro/kp_table.py`
- **Acceptance Criteria**:
  - [ ] `kp_table.py` defines `KP_SUBDIVISIONS: list[dict]` with 249 entries; each entry has `star_lord`, `sub_lord`, `sub_sub_lord`, `start_deg`, `end_deg` in absolute 0–360° sidereal longitude
  - [ ] `get_kp_sublord(longitude: float) -> KPSublordRecord` returns the correct record for any longitude in [0, 360)
  - [ ] `compute_kp_cusps` returns 12 records (one per Placidus cusp), each with cusp number, cusp longitude, star lord, sub-lord, sub-sub-lord
  - [ ] `compute_kp_significators` returns a dict mapping house number (1–12) to an ordered list of planet names in occupant-star-lord → occupant → owner-star-lord → owner priority
  - [ ] All KP computations use Krishnamurti ayanamsa by calling `swe.set_sid_mode(swe.SIDM_KRISHNAMURTI)` before the calculation and restoring Lahiri afterward
- **Testing**: unit — pytest in `backend/tests/test_kp.py` verifying that a known longitude (e.g., 0°00′ Aries sidereal) maps to the expected first-row sublord record
- **Dependencies**: Task 5

---

### Task 8: FastAPI Chart Endpoints — Chart Generation API
- **Description**: Wire all computation modules into FastAPI route handlers. Implement the chart generation endpoint `POST /chart` that accepts `kundli_id`, `house_system`, and `transit_date` (optional), orchestrates all computation calls (ephemeris, Vedic, KP), caches the result in `ChartCache`, and returns a unified JSON response. Implement `GET /chart/{kundli_id}` to retrieve cached chart data. Implement `POST /geocode` that calls OpenStreetMap Nominatim to resolve a place string to lat/lng. Implement `GET /divisional/{kundli_id}/{chart}` for fetching a single divisional chart from cache.
- **Scope**: Covers chart generation orchestration, caching logic, geocoding proxy, and FastAPI route definitions for chart-related endpoints. Does not cover rule evaluation (Task 14) or auth enforcement in FastAPI (JWT verification in FastAPI is Task 9).
- **Files**:
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/routers/__init__.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/routers/chart.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/schemas/__init__.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/schemas/chart.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/services/__init__.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/services/chart_service.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/services/geocoding.py`
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/main.py`
- **Acceptance Criteria**:
  - [ ] `POST /chart` accepts `{ kundli_id, house_system: "P"|"W", transit_date? }` and returns a unified `ChartResponse` containing: `planets`, `house_cusps`, `divisional_charts` (all 15), `dashas` (5 levels), `kp_cusps`, `kp_planet_sublords`, `kp_significators`, `chalit`, `transit_planets` (if `transit_date` provided)
  - [ ] Chart result is stored in `chart_cache` table; subsequent identical requests return cached data
  - [ ] `POST /geocode` accepts `{ place: string }` and returns `{ lat, lng, display_name }` by calling Nominatim `https://nominatim.openstreetmap.org/search?q={place}&format=json&limit=1`; lat/lng are stored on the Kundli record via a `PATCH /kundli/{id}/coordinates` call
  - [ ] `GET /chart/{kundli_id}?house_system=P` returns the most recently cached chart for that kundli + house system
  - [ ] If Placidus fails at polar latitude, response includes `{ "warning": "placidus_fallback", "actual_house_system": "W" }`
  - [ ] All endpoints return proper 404 if kundli not found, 422 for validation errors
- **Testing**: integration — pytest with a test PostgreSQL connection and pre-seeded kundli fixture, asserting the chart endpoint returns expected planet count and structure
- **Dependencies**: Task 4, Task 6, Task 7

---

### Task 9: Next.js Scaffold + Auth.js v5 Google OAuth
- **Description**: Configure the `frontend/` Next.js 15 App Router project with Tailwind CSS, install all frontend dependencies, and wire up Auth.js v5 with the Prisma adapter for Google OAuth. This covers: `auth.ts` config, the `[...nextauth]` route handler, `SessionProvider` wrapper in the root layout, middleware for protected routes, the sign-in page, and the admin-seeding logic (if `user.email === ADMIN_EMAIL`, set role to ADMIN in the `signIn` callback).
- **Scope**: Covers complete auth setup: Auth.js v5 config, Google OAuth flow, Prisma adapter integration, role enum propagation through JWT → session callbacks, session access in Server Components via `auth()`, client-side access via `useSession()`, middleware role guard for `/admin/*` routes, sign-in and sign-out pages. Does not cover any feature pages beyond auth flows.
- **Files**:
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/auth.ts`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/api/auth/[...nextauth]/route.ts`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/middleware.ts`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/layout.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/providers.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/(auth)/signin/page.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/(auth)/signout/page.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/dashboard/page.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/next.config.ts`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/.env.example`
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/package.json`
- **Acceptance Criteria**:
  - [ ] `npm run dev` starts the Next.js server without TypeScript or module errors
  - [ ] Visiting `/signin` renders a "Sign in with Google" button; clicking it initiates the Google OAuth flow
  - [ ] After successful sign-in, the user is redirected to `/dashboard`; `session.user.role` is populated
  - [ ] A user signing in with `ADMIN_EMAIL` receives `role: "ADMIN"` on their User record in PostgreSQL and in their session JWT
  - [ ] Middleware redirects unauthenticated users from `/dashboard/*` and `/admin/*` to `/signin`
  - [ ] Middleware returns 403 for authenticated non-Admin users attempting to access `/admin/*`
  - [ ] `auth()` server-side call in a Server Component returns the full session with `role`
  - [ ] `.env.example` documents: `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `AUTH_SECRET`, `ADMIN_EMAIL`, `DATABASE_URL`, `NEXT_PUBLIC_API_URL`
- **Testing**: none — auth flow is validated manually in the browser; middleware logic is straightforward conditional checks
- **Dependencies**: Task 2

---

### Task 10: Kundli Management — CRUD API Routes + UI
- **Description**: Implement full kundli CRUD in Next.js API routes (proxying to FastAPI where needed) and the kundli list/create/edit/delete UI pages. Kundli creation triggers geocoding via the FastAPI `/geocode` endpoint to resolve coordinates. The kundli detail page provides a link to view the birth chart. All routes enforce authentication via the `auth()` session check.
- **Scope**: Covers Next.js API routes for kundli CRUD, Prisma queries, geocoding call on create/update, kundli list page, create form, edit form, delete confirmation. Does not cover chart display (Task 12) or rules (Task 13+).
- **Files**:
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/api/kundli/route.ts`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/api/kundli/[id]/route.ts`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/dashboard/kundlis/page.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/dashboard/kundlis/new/page.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/dashboard/kundlis/[id]/page.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/dashboard/kundlis/[id]/edit/page.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/kundli/KundliForm.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/kundli/KundliCard.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/lib/api.ts`
- **Acceptance Criteria**:
  - [ ] `POST /api/kundli` creates a kundli record owned by the authenticated user; triggers geocoding and stores lat/lng if resolution succeeds
  - [ ] `GET /api/kundli` returns all kundlis belonging to the authenticated user only
  - [ ] `PATCH /api/kundli/[id]` updates the kundli if it belongs to the authenticated user; returns 403 otherwise
  - [ ] `DELETE /api/kundli/[id]` deletes the kundli if it belongs to the authenticated user; returns 403 otherwise
  - [ ] The kundli list page displays all user kundlis with name, DOB, and place
  - [ ] The create form validates: name (required), date of birth (required, valid date), time of birth (required, HH:MM format), place of birth (required, min 2 chars)
  - [ ] Submitting the create form shows a loading state, then redirects to the kundli detail page on success
  - [ ] The kundli detail page shows kundli fields and a "View Chart" button
- **Testing**: unit — Jest tests for the API route handlers asserting ownership enforcement (a user cannot access another user's kundli)
- **Dependencies**: Task 9, Task 8

---

### Task 11: FastAPI Authentication Middleware — JWT Verification
- **Description**: **Revised by Amendment 2 — see below for why.** The backend-side half of this task is already implemented and confirmed correct: `backend/app/auth.py` (`decode_token`/`get_current_user`, HS256 verification via `python-jose` against `settings.SECRET_KEY`) and the dependency-ordering fix in `backend/app/routers/chart.py` (auth checked before the `db` dependency) both stand as-is — no further backend changes are required, and `backend/tests/test_auth.py` continues to cover them. `backend/app/auth.py` never assumed anything about *how* the bearer token was minted, only that it is a valid HS256 JWS signed with the shared secret, so it is compatible with the new minting mechanism below without modification.

  What must be redone is the frontend-side half. The originally-committed approach (commit `23a8df6`) globally replaced Auth.js's default *encrypted* session-token format (JWE, `A256CBC-HS512`) with a *signed-only* format (JWS, HS256) by overriding `jwt.encode`/`jwt.decode` in `frontend/auth.config.ts` via a new `frontend/lib/jwt.ts` — this reached back into Task 9's already-approved config and removed confidentiality from every user's session cookie app-wide. Per human decision, this is reverted. Instead: (1) Auth.js's own session cookie stays exactly as Task 9 left it (default encrypted JWE, unmodified); (2) a new server-only helper, `frontend/lib/backend-token.ts`, mints a **separate, short-lived** HS256-signed JWT — derived from the current (already-decrypted) Auth.js session's `sub`/`role` claims — solely for use as the `Authorization: Bearer` token on calls from Next.js to FastAPI. This helper is the shared mechanism that Task 12's chart-proxy route consumes (and that Task 10's kundli API routes could adopt later if they ever need to call an authenticated FastAPI endpoint — they currently only call the unauthenticated `/geocode`, so no change to Task 10's files is required by this amendment).
- **Scope**: Covers: reverting `frontend/lib/jwt.ts` and the `jwt: { encode, decode }` override in `frontend/auth.config.ts` back to Task 9's approved shape; adding the new `frontend/lib/backend-token.ts` minting helper. Does not touch `backend/app/auth.py`, `backend/app/routers/chart.py`, or `backend/tests/test_auth.py` (already correct, confirmed compatible, left as-is). Does not wire the helper into any route handler — that consumption happens in Task 12 (chart-proxy route) and, if ever needed, in a future revisit of Task 10's kundli routes.
- **Files**:
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/auth.py` *(already committed in 23a8df6 — no further change)*
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/routers/chart.py` *(already committed in 23a8df6 — no further change)*
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/requirements.txt` *(already committed in 23a8df6 — no further change)*
  - DELETE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/lib/jwt.ts`
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/auth.config.ts` (remove the `jwt: { encode, decode }` override and its import; restore Task 9's approved config — Auth.js's default JWE session strategy)
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/lib/backend-token.ts`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/lib/backend-token.test.ts`
- **Acceptance Criteria**:
  - [ ] `frontend/lib/jwt.ts` no longer exists; `frontend/auth.config.ts` no longer references `jwt.encode`/`jwt.decode` and matches Task 9's originally-approved shape
  - [ ] Auth.js's session cookie is once again the default encrypted JWE (`A256CBC-HS512`) for every user — verified by decoding an issued session cookie and confirming it is not a plain three-part HS256 JWS
  - [ ] `frontend/lib/backend-token.ts` exports a function (e.g. `getBackendToken()`) that reads the current session (via `auth()`, or accepts an already-resolved session) and returns a short-lived (≤ 5 minutes) HS256 JWT signed with `AUTH_SECRET`, carrying `sub` (user id) and `role` claims that match the session
  - [ ] The minted token, when passed to `backend/app/auth.py`'s `decode_token`/`get_current_user`, verifies successfully and yields the correct `UserContext(user_id, role)` — confirmed with an end-to-end interop check (mint on the Node/`jose` side, decode on the Python/`python-jose` side with the same shared secret), matching the rigor of the original Task 11 interop check
  - [ ] Calling the helper with no active session returns `null` (or throws a clearly-typed error) rather than minting a token for an unauthenticated caller
  - [ ] `GET /chart/{id}` still returns 401 with no `Authorization` header, and 401 for an expired/invalid-signature token (regression — unchanged backend behavior, `backend/tests/test_auth.py` still green)
  - [ ] `get_current_user(token)` still returns `UserContext(user_id, role)` for a valid token minted by the new helper
  - [ ] `npm run build`, `npx tsc --noEmit`, `npx jest` (frontend) and `pytest tests/` (backend) all pass with no regressions
- **Testing**: unit — Jest test in `frontend/lib/backend-token.test.ts` covering: a mocked authenticated session produces a token with correct claims and a short expiry; no session yields `null`/error. Backend: no new backend tests are needed (verification logic is unchanged and already covered by `backend/tests/test_auth.py`), but the existing backend suite must stay green as a regression check.
- **Dependencies**: Task 8, Task 9

---

### Task 12: Chart Rendering — SVG Components + Chart Display Page
- **Description**: Build the chart display page and all visual chart components. This covers: (a) `NorthIndianChart.tsx` — a pure SVG component rendering the 12-cell diamond grid (3×3 outer grid with corner triangles forming a 12-house layout), planets placed in house cells; (b) `SouthIndianChart.tsx` — a pure SVG 4×4 fixed-sign grid where Aries is always top-left cell 2,1 and planets are placed by sign; (c) the chart display page that fetches chart data, renders a tab switcher for North/South/Dasha/KP views, and passes data to the appropriate SVG component; (d) planet position table; (e) Dasha timeline display; (f) KP sublord table display; (g) the Next.js API proxy route `/api/chart/[id]` that the chart page calls, which itself calls FastAPI's `/chart/{id}` with an `Authorization: Bearer` header. **Revised by Amendment 2**: that bearer token is minted per-request by Task 11's `frontend/lib/backend-token.ts` helper — it is a short-lived, purpose-built HS256 JWT, not Auth.js's own session cookie/token, which per Amendment 2 stays in its default encrypted-JWE form and is never forwarded to FastAPI directly.
- **Scope**: Covers all visual chart components, the chart detail page, and the `/api/chart/[id]` proxy route (including calling `frontend/lib/backend-token.ts` to obtain the bearer token before calling FastAPI). Does not cover the rule builder (Task 13) or rule evaluation output display (Task 16). Does not modify `frontend/lib/backend-token.ts` itself (added in Task 11) beyond consuming its exported function.
- **Files**:
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/chart/NorthIndianChart.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/chart/SouthIndianChart.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/chart/PlanetTable.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/chart/DashaTimeline.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/chart/KPTable.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/chart/ChartTabs.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/dashboard/kundlis/[id]/chart/page.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/api/chart/[id]/route.ts`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/hooks/useChart.ts`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/types/chart.ts`
- **Acceptance Criteria**:
  - [ ] `NorthIndianChart` renders a valid SVG with 12 house cells in the diamond layout; planets appear in the correct cell based on `house_number` in the chart data
  - [ ] `SouthIndianChart` renders a 4×4 grid where each cell is labeled with its fixed sign name; planets appear in the cell corresponding to their `sign_index`
  - [ ] Toggling between North Indian and South Indian views via the `ChartTabs` component does not trigger a network request
  - [ ] The planet table lists all 13 bodies with sign, degree, nakshatra, pada, retrograde indicator
  - [ ] The Dasha timeline displays Mahadasha + Antardasha rows with lord name, start date, end date
  - [ ] The KP sublord table displays all 12 cusps with star lord, sub-lord, sub-sub-lord columns
  - [ ] The chart page fetches data via the Next.js API proxy route (`/api/chart/[id]`); the route handler calls `frontend/lib/backend-token.ts`'s helper to mint a short-lived backend token and forwards it to FastAPI as `Authorization: Bearer <token>` — Auth.js's own session cookie is never forwarded as-is
  - [ ] `/api/chart/[id]` returns 401 if there is no authenticated Auth.js session (no backend token is minted for an unauthenticated caller)
  - [ ] House system selector (Placidus / Whole Sign) re-fetches the chart with the new `house_system` parameter
- **Testing**: unit — Jest + React Testing Library tests for `NorthIndianChart` asserting that a planet in house 1 renders inside the Lagna cell, and `SouthIndianChart` asserting a planet in Aries renders in the correct fixed-sign cell; a Jest test for the `/api/chart/[id]` route handler asserting it mints a token via the mocked helper and attaches it as the `Authorization` header on the outbound FastAPI call
- **Dependencies**: Task 10, Task 11

---

### Task 13: Rules Engine Backend — Rule CRUD + Condition Type API
- **Description**: Implement FastAPI endpoints for rule management: `POST /rules`, `GET /rules`, `GET /rules/{id}`, `PATCH /rules/{id}`, `DELETE /rules/{id}`. Implement condition type CRUD: `GET /condition-types`, `POST /condition-types` (admin only), `GET /categories`, `POST /categories` (admin only). Rules are scoped by user (user sees own + all admin rules); admins see all rules. Condition tree is stored as-is (JSONB); no validation of tree shape beyond JSON well-formedness at this layer.
- **Scope**: Covers rule CRUD, condition type management, category management, and admin-vs-user visibility scoping. Does not cover rule evaluation (Task 14).
- **Files**:
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/routers/rules.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/routers/condition_types.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/routers/categories.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/schemas/rule.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/schemas/condition_type.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/services/rule_service.py`
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/main.py`
- **Acceptance Criteria**:
  - [ ] `POST /rules` creates a rule owned by the authenticated user; `is_admin_rule` is set to `True` if the user has ADMIN role
  - [ ] `GET /rules` for a User returns their own rules + all admin rules; for an Admin returns all rules in the system
  - [ ] `PATCH /rules/{id}` and `DELETE /rules/{id}` return 403 if the authenticated user is not the rule owner (for user rules) or not Admin (for admin rules)
  - [ ] `GET /condition-types` returns all condition types including admin-defined custom types, sorted by name
  - [ ] `POST /condition-types` is restricted to ADMIN role (returns 403 for User role)
  - [ ] `GET /categories` returns all categories; `POST /categories` is ADMIN only
  - [ ] Rule schema validates: `name` (non-empty string), `sentiment` (one of "positive", "negative", "neutral"), `strength` (integer 1–10), `condition_tree` (valid JSON object)
- **Testing**: unit — pytest testing that a User role cannot call `POST /condition-types` (gets 403) and that `GET /rules` returns only own + admin rules for a non-admin user
- **Dependencies**: Task 11

---

### Task 14: Rule Evaluation Engine
- **Description**: Implement the rule evaluation service in `backend/app/services/evaluator.py`. The evaluator takes a fully computed chart (from `chart_service`) and a list of rules, and evaluates each rule's condition tree against the chart data. Evaluation is recursive: AND nodes require all children to pass, OR nodes require at least one child to pass, LEAF nodes dispatch to a condition-specific checker function. Implement checker functions for all 11 initial condition types. Implement the `POST /evaluate` FastAPI endpoint that accepts `kundli_id`, `house_system`, and optional `divisional_chart` parameter, runs all applicable rules, and returns matched rules grouped by category and sorted by strength descending.
- **Scope**: Covers the evaluator core, all 11 leaf condition checkers (including both Vedic and Western aspect logic), and the `/evaluate` endpoint. Checker for "specific yoga present" is a manual assertion — the condition always evaluates to `True` if the rule creator added it (the engine trusts the assertion). Does not cover the frontend results display (Task 16).
- **Files**:
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/services/evaluator.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/services/conditions/__init__.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/services/conditions/planet_in_house.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/services/conditions/planet_in_sign.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/services/conditions/planet_in_nakshatra.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/services/conditions/planet_in_pada.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/services/conditions/planet_state.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/services/conditions/retrograde.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/services/conditions/aspect.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/services/conditions/house_lord.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/services/conditions/kp_sublord.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/services/conditions/kp_significator.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/services/conditions/yoga.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/routers/evaluate.py`
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/main.py`
- **Acceptance Criteria**:
  - [ ] `evaluate_tree(node, chart_data) -> bool` correctly evaluates AND/OR trees recursively; AND returns False if any child fails; OR returns True if any child passes
  - [ ] Each condition checker returns a bool given its params dict and the chart_data context
  - [ ] `planet_state` checker correctly identifies exalted, debilitated, own sign, and combust (within 8° of Sun longitude) states
  - [ ] `aspect` checker supports `aspectSystem: "vedic"` (implementing all 7 graha drishti special aspects: Mars 4th/8th, Jupiter 5th/9th, Saturn 3rd/10th from natal position) and `aspectSystem: "western"` (conjunction ±10°, sextile ±6°, square ±8°, trine ±8°, opposition ±10°)
  - [ ] `yoga` checker always returns `True` (manual assertion — the rule creator's intent is trusted)
  - [ ] `POST /evaluate` returns only matched rules in `{ category: [rules sorted by strength desc] }` structure
  - [ ] Divisional chart target is applied by substituting the requested varga's planet positions into the chart_data before evaluation
  - [ ] Admin rules and user rules are mixed in the results; user rules appear above admin rules within the same category group
- **Testing**: unit — pytest with a fixture chart and synthetic rules asserting AND/OR tree evaluation produces correct boolean outcomes, including a rule with both a passing and failing child under OR (should match)
- **Dependencies**: Task 8, Task 13

---

### Task 15: Visual Rule Builder UI — React Flow Canvas
- **Description**: Build the interactive AND/OR rule tree builder using React Flow v12 (`@xyflow/react`) with Dagre layout. This covers: custom node components (`ANDNode`, `ORNode`, `LeafConditionNode`), the Dagre auto-layout helper, `useRuleBuilder` hook managing nodes/edges state, the condition parameter form rendered inside `LeafConditionNode` (fetching condition types from `/api/condition-types`), add-node controls (add AND/OR child to an operator node), delete-node guard using `onBeforeDelete`, and saving the tree to the rules API. The canvas is loaded via `next/dynamic` with `ssr: false`.
- **Scope**: Covers the full rule builder canvas, all custom node types, Dagre layout, condition parameter forms for all 11 initial condition types, and saving/loading a rule. Does not cover the rule list page (Task 16).
- **Files**:
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/rule-builder/RuleBuilderCanvas.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/rule-builder/ANDNode.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/rule-builder/ORNode.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/rule-builder/LeafConditionNode.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/rule-builder/ConditionForm.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/rule-builder/RuleMetaForm.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/hooks/useRuleBuilder.ts`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/lib/dagre-layout.ts`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/dashboard/rules/new/page.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/dashboard/rules/[id]/edit/page.tsx`
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/package.json`
- **Acceptance Criteria**:
  - [ ] `@xyflow/react` and `@dagrejs/dagre` are listed as dependencies in `package.json`
  - [ ] The canvas renders with a root AND/OR node on initialization; the tree can be built by adding child nodes to any operator node
  - [ ] Adding a leaf condition node opens `ConditionForm` inside the node; the form shows a dropdown of condition types fetched from `/api/condition-types`
  - [ ] Selecting a condition type renders the appropriate parameter inputs (e.g., selecting "planet in house" shows planet selector + house number input; "aspect" shows two planet selectors + aspect type + aspect system [vedic/western])
  - [ ] After any node add/remove, Dagre relayout is triggered and all node positions are updated
  - [ ] The `onBeforeDelete` hook shows a confirmation before removing a non-leaf node (which would remove its subtree)
  - [ ] `RuleMetaForm` captures name, category (dropdown), sentiment (positive/negative/neutral), strength (1–10 slider), and summary text
  - [ ] Saving the rule serializes the canvas tree to the condition tree JSON format and `POST /api/rules`; on success, redirects to the rule list page
  - [ ] Loading an existing rule from `GET /api/rules/{id}` reconstructs the canvas node/edge state and applies Dagre layout
  - [ ] The canvas component is wrapped in `next/dynamic({ ssr: false })`
- **Testing**: unit — Jest + React Testing Library tests asserting that adding a LeafConditionNode to an AND node adds a new node to the canvas state, and that the Dagre layout helper returns distinct x/y positions for a three-node tree
- **Dependencies**: Task 13, Task 10

---

### Task 16: Rules List + Evaluation Results UI
- **Description**: Build the rules list page (showing user's own rules + admin rules), the "Run Rules" flow for a kundli (divisional chart selector, submit to evaluate endpoint), and the results display page showing matched rules grouped by category, sorted by strength, with sentiment indicator and summary.
- **Scope**: Covers rules list page, run rules form/page, and evaluation results display. Includes the Next.js API proxy routes for rules CRUD and evaluation. Does not cover the rule builder canvas (Task 15).
- **Files**:
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/dashboard/rules/page.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/dashboard/kundlis/[id]/run-rules/page.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/dashboard/kundlis/[id]/results/page.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/api/rules/route.ts`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/api/rules/[id]/route.ts`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/api/chart/[id]/route.ts`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/api/evaluate/route.ts`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/api/condition-types/route.ts`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/api/categories/route.ts`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/rules/RuleCard.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/rules/ResultsView.tsx`
- **Acceptance Criteria**:
  - [ ] The rules list page shows the user's own rules and all admin rules; each rule card shows name, category badge, sentiment indicator, and strength
  - [ ] Each rule card has Edit and Delete buttons; Edit navigates to the rule builder; Delete calls `DELETE /api/rules/{id}` with confirmation
  - [ ] The "Run Rules" page for a kundli shows a divisional chart selector (D1–D60 options) defaulting to D1, and a "Run" button
  - [ ] Submitting the Run Rules form calls `POST /api/evaluate` → FastAPI `/evaluate`; shows a loading state
  - [ ] The results page groups matched rules by category, sorts by strength descending within each group, and renders positive/negative/neutral with a distinct color indicator
  - [ ] No matched rules shows an empty state message
  - [ ] All Next.js API proxy routes attach an `Authorization: Bearer` header to their FastAPI calls using a token minted by `frontend/lib/backend-token.ts` (Task 11/Amendment 2) — not Auth.js's own session cookie/token forwarded as-is
- **Testing**: none — integration-level user flow; covered by acceptance criteria validated in browser
- **Dependencies**: Task 14, Task 15

---

### Task 17: Admin Control Panel
- **Description**: Build the admin section of the Next.js frontend: an admin layout with role guard, the condition types management page (view list, add new type with name + parameter schema JSON editor), the categories management page (view + add), and the all-rules view showing rules across all users with user attribution.
- **Scope**: Covers all admin pages, admin API proxy routes, and the condition type parameter schema editor (a simple JSON textarea with validation). Does not add new FastAPI endpoints (those are in Task 13); uses existing `POST /condition-types`, `GET /condition-types`, `POST /categories`, `GET /rules`.
- **Files**:
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/admin/layout.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/admin/page.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/admin/condition-types/page.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/admin/categories/page.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/admin/rules/page.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/api/admin/condition-types/route.ts`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/api/admin/categories/route.ts`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/api/admin/rules/route.ts`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/admin/ConditionTypeForm.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/admin/SchemaEditor.tsx`
- **Acceptance Criteria**:
  - [ ] Navigating to `/admin` as a User role returns 403 (enforced by middleware from Task 9)
  - [ ] The admin layout renders a sidebar with links to Condition Types, Categories, All Rules
  - [ ] The condition types page lists all existing types; clicking "Add New" shows the `ConditionTypeForm` with name input and a JSON textarea for `paramSchema`
  - [ ] Submitting a new condition type calls `POST /api/admin/condition-types` → FastAPI; the new type appears immediately in the list without page reload
  - [ ] The categories page lists all categories; admins can add new categories; new categories appear in the rule builder's category dropdown
  - [ ] The all-rules page lists all rules across all users with the user's email as attribution; no edit/delete controls (admins can only delete admin rules, which is available on the admin rule cards in the rules list)
  - [ ] `SchemaEditor` validates that the entered JSON is parseable before allowing form submission
- **Testing**: none — admin UI is validated by role-based access check in middleware; functional correctness is validated in browser
- **Dependencies**: Task 16

---

### Task 18: Deployment Configuration — Vercel + Railway
- **Description**: Finalize all deployment configuration: `vercel.json` for the frontend, `railway.toml` and `Dockerfile` refinements for the backend (already started in Task 3), environment variable documentation for both platforms, and a `README.md` covering local development setup, environment variable reference, and the Swiss Ephemeris file download step. Includes a download script or instructions for obtaining the `sepl_18.se1` ephemeris file (required for pyswisseph planet calculations) and placing it in `backend/ephe/`.
- **Scope**: Covers Vercel config, Railway config, `Dockerfile` final review, environment variable reference, ephemeris file setup instructions, and README for local dev. Does not change any application code.
- **Files**:
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/vercel.json`
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/Dockerfile`
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/railway.toml`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/download_ephe.sh`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/README.md`
- **Acceptance Criteria**:
  - [ ] `vercel.json` sets the root directory to `frontend/` and `buildCommand` to `npm run build`
  - [ ] `Dockerfile` runs `download_ephe.sh` (or uses a pre-downloaded `COPY ephe/`) as part of the image build to ensure ephemeris files are present at `./ephe`
  - [ ] `railway.toml` defines the build and start commands; service name matches the Railway project service name
  - [ ] `README.md` documents: prerequisite tools, local dev setup for both frontend and backend, all required environment variables for both services, and the ephemeris file setup step
  - [ ] `GET /health` on the deployed Railway URL returns `{"status": "ok"}`
  - [ ] The deployed Next.js frontend on Vercel loads the sign-in page without errors
  - [ ] `NEXT_PUBLIC_API_URL` is documented as the Railway FastAPI URL set in Vercel environment variables
- **Testing**: none — deployment validation is done by hitting live URLs post-deploy
- **Dependencies**: Task 3, Task 9, Task 16, Task 17, Task 19, Task 20, Task 21, Task 22, Task 23, Task 24, Task 29, Task 32, Task 35, Task 37, Task 38, Task 40 (per Amendment 1 and Amendment 3 — final deployment docs must cover mobile setup, subscription/AI environment variables including `GEMINI_API_KEY`, and every Chunk G surface, so this task is sequenced after the last leaf task of every chunk)

---

---

### Task 19: Schema Migration — Subscription Table + Rule Tier + Description Fields
- **Description**: Add the new fields required for the Free/Premium system to the Prisma schema and generate a migration: (a) `Subscription` model (id, userId unique, tier enum FREE/PREMIUM, tokenBalance Int default 0, freeQuestionsUsed Int default 0, startedAt DateTime, expiresAt DateTime?); (b) `tier` field (FREE/PREMIUM enum, default FREE) on the `Rule` model for admin rules; (c) `description` String? field on the `Rule` model. Update the SQLAlchemy `Rule` and add a `Subscription` model in FastAPI. Update `seed.ts` to set `tier: FREE` on all initial condition type seed records (rules, not condition types — update the 11 condition types if needed, and set tier on seeded admin rules if any).
- **Scope**: Covers Prisma schema amendment, migration SQL, SQLAlchemy model updates, `seed.ts` update. Does not change any API routes or UI.
- **Files**:
  - MODIFY: `frontend/prisma/schema.prisma`
  - CREATE: `frontend/prisma/migrations/0002_subscription_rule_tier/migration.sql`
  - MODIFY: `frontend/prisma/seed.ts`
  - MODIFY: `backend/app/models/rule.py`
  - CREATE: `backend/app/models/subscription.py`
  - MODIFY: `backend/app/models/__init__.py`
- **Acceptance Criteria**:
  - [ ] `schema.prisma` defines `Subscription` with: id, userId (unique FK to User), tier (SubscriptionTier enum: FREE/PREMIUM, default FREE), tokenBalance (Int default 0), freeQuestionsUsed (Int default 0), startedAt (DateTime), expiresAt (DateTime?)
  - [ ] `schema.prisma` adds `tier` (RuleTier enum: FREE/PREMIUM, default FREE) and `description` (String?) to the `Rule` model
  - [ ] `prisma generate` succeeds; `prisma validate` passes
  - [ ] SQLAlchemy `Rule` model includes `tier` (String) and `description` (String nullable) columns
  - [ ] SQLAlchemy `Subscription` model mirrors the Prisma schema
  - [ ] `seed.ts` sets `tier: "FREE"` on admin rules created during seeding
- **Testing**: none — validated by `prisma validate` and `prisma generate`
- **Dependencies**: Task 2 (amends schema from Task 2)

---

### Task 20: Subscription Enforcement — API Layer
- **Description**: Add subscription-aware logic to the FastAPI and Next.js API layers: (a) `POST /kundli` checks the user's kundli count and returns 403 with `{"error": "kundli_limit_reached", "limit": 5}` if the free user already has 5 kundlis; (b) `GET /rules` and `POST /evaluate` filter out premium admin rules for free-tier users; (c) `POST /auth/callback` in Auth.js (via `signIn` event) creates a `Subscription` record with tier=FREE if one doesn't already exist; (d) FastAPI adds a `GET /subscription/me` endpoint returning the current user's subscription tier and token balance; (e) Next.js API proxy route `/api/subscription` forwards to FastAPI.
- **Scope**: Covers kundli limit enforcement, rule tier filtering, subscription auto-creation on sign-in, subscription API. Does not cover the pricing page UI (Task 21) or AI token deduction (Task 23).
- **Files**:
  - MODIFY: `frontend/app/api/kundli/route.ts`
  - MODIFY: `backend/app/routers/rules.py`
  - MODIFY: `backend/app/routers/evaluate.py` (or chart.py)
  - CREATE: `backend/app/routers/subscription.py`
  - MODIFY: `frontend/auth.ts` (signIn callback creates Subscription)
  - CREATE: `frontend/app/api/subscription/route.ts`
- **Acceptance Criteria**:
  - [ ] A free user with 5 kundlis gets a 403 with `kundli_limit_reached` error on `POST /api/kundli`; a premium user has no limit
  - [ ] `GET /rules` returns premium admin rules only when `user.subscription.tier == PREMIUM`
  - [ ] `POST /evaluate` excludes premium admin rules from evaluation for free-tier users
  - [ ] Auth.js `signIn` callback creates a `Subscription(tier=FREE)` record if one does not exist for the user
  - [ ] `GET /subscription/me` returns `{tier, tokenBalance, freeQuestionsUsed}`
- **Testing**: unit — pytest asserting that a free user hitting the kundli limit gets 403, and that premium rules are absent from the evaluate response for a free user
- **Dependencies**: Task 19, Task 13, Task 14, Task 10

---

### Task 21: Pricing & Upgrade UI — Web
- **Description**: Build the pricing/upgrade pages for the web frontend: (a) a `/pricing` page showing Free and Premium plan cards with feature comparison and placeholder "Upgrade" CTAs; (b) a `/dashboard/upgrade` page shown when hitting the kundli limit or attempting to access premium content, with the same pricing cards and CTAs; (c) a subscription status indicator in the dashboard nav (shows current tier + token balance); (d) the token purchase modal (placeholder — shows pack options like "100 tokens for ₹1000" with non-functional buy buttons).
- **Scope**: Covers pricing page, upgrade prompt page, nav tier badge, token purchase modal UI. All payment CTAs are non-functional placeholders. Does not wire up any real payment gateway.
- **Files**:
  - CREATE: `frontend/app/pricing/page.tsx`
  - CREATE: `frontend/app/dashboard/upgrade/page.tsx`
  - CREATE: `frontend/components/subscription/PricingCards.tsx`
  - CREATE: `frontend/components/subscription/TokenPurchaseModal.tsx`
  - CREATE: `frontend/components/subscription/SubscriptionBadge.tsx`
  - MODIFY: `frontend/app/dashboard/layout.tsx` (or equivalent nav component)
- **Acceptance Criteria**:
  - [ ] `/pricing` renders Free and Premium plan cards with a feature list and "Upgrade" button (non-functional)
  - [ ] When a free user hits the 5-kundli limit, they are redirected to `/dashboard/upgrade` with an explanation
  - [ ] The dashboard nav shows the user's current tier (FREE/PREMIUM badge) and token balance
  - [ ] The token purchase modal shows at least two pack options with prices in ₹; clicking "Buy" shows a "Coming soon" message
- **Testing**: none — UI-only; validated in browser
- **Dependencies**: Task 20, Task 9

---

### Task 22: Mobile App — Expo Scaffold + Auth + Kundli + Chart
- **Description**: Initialize the Expo (React Native) app in `mobile/` directory. Set up Google OAuth via Expo Auth Session. Implement the core mobile screens: kundli list, add/edit kundli, and birth chart viewer (North/South Indian chart rendered as SVG via `react-native-svg`, Dasha list, KP table). The mobile app communicates with the FastAPI backend via the same API endpoints as the web app, passing the Google OAuth token for authentication.
- **Scope**: Covers Expo project scaffold, Google OAuth on mobile, kundli CRUD screens, chart display screens. The rule builder is explicitly out of scope for mobile. SVG chart components are re-implemented for React Native using `react-native-svg` (the web SVG components are Next.js/DOM-specific and cannot be reused directly).
- **Files**:
  - CREATE: `mobile/` — full Expo project scaffold
  - CREATE: `mobile/app/(auth)/signin.tsx`
  - CREATE: `mobile/app/(tabs)/kundlis/index.tsx`
  - CREATE: `mobile/app/(tabs)/kundlis/[id]/index.tsx`
  - CREATE: `mobile/app/(tabs)/kundlis/new.tsx`
  - CREATE: `mobile/app/(tabs)/kundlis/[id]/chart.tsx`
  - CREATE: `mobile/components/chart/NorthIndianChartNative.tsx`
  - CREATE: `mobile/components/chart/SouthIndianChartNative.tsx`
  - CREATE: `mobile/lib/api.ts`
- **Acceptance Criteria**:
  - [ ] `npx expo start` runs without errors
  - [ ] Google Sign-In works on iOS simulator via Expo Auth Session
  - [ ] Kundli list screen shows all kundlis for the authenticated user
  - [ ] Adding a new kundli (name, DOB, time, place) creates it via the API; free-user kundli limit shows an upgrade prompt
  - [ ] The chart screen fetches and displays the birth chart with North/South Indian toggle (rendered with `react-native-svg`)
  - [ ] Dasha list and KP sublord table are displayed in scrollable list views
- **Testing**: none — validated in Expo Go / iOS simulator
- **Dependencies**: Task 12, Task 10

---

### Task 23: Mobile App — Rules Results + AI Assistant Placeholder
- **Description**: Add the remaining mobile screens: (a) run-rules screen (divisional chart selector + Run button, results grouped by category + strength); (b) AI chart assistant screen (chat interface with message input, placeholder responses, free question counter display, token balance + purchase prompt when quota reached). Both screens are connected to the same FastAPI endpoints as the web app.
- **Scope**: Covers mobile rules results screen and AI assistant placeholder chat UI. AI responses are placeholder only — no real AI provider. Token balance is read from the subscription API.
- **Files**:
  - CREATE: `mobile/app/(tabs)/kundlis/[id]/run-rules.tsx`
  - CREATE: `mobile/app/(tabs)/kundlis/[id]/results.tsx`
  - CREATE: `mobile/app/(tabs)/kundlis/[id]/ai-chat.tsx`
  - CREATE: `mobile/components/rules/ResultCard.tsx`
  - CREATE: `mobile/components/ai/ChatInterface.tsx`
  - CREATE: `mobile/components/subscription/UpgradePrompt.tsx`
- **Acceptance Criteria**:
  - [ ] Run-rules screen shows a divisional chart picker (D1 default) and a Run button; results screen shows matched rules grouped by category with sentiment color and strength
  - [ ] AI chat screen shows a text input and a message list; sending a message appends the user message and a placeholder response ("AI integration coming soon")
  - [ ] Free questions counter is displayed; after 10 messages, an upgrade/token purchase prompt is shown
  - [ ] Token balance is displayed and decremented (UI-only) after the free quota
- **Testing**: none — validated in Expo Go
- **Dependencies**: Task 22, Task 16

---

### Task 24: Admin — Subscription Management UI
- **Description**: Add subscription management to the admin control panel: a user management page listing all users with their email, role, and current subscription tier, with a dropdown to change a user's tier (FREE → PREMIUM and vice versa). The tier change calls a new FastAPI admin endpoint `PATCH /admin/users/{id}/subscription`.
- **Scope**: Covers admin user list page, tier change UI, FastAPI admin subscription endpoint. Does not add payment processing.
- **Files**:
  - CREATE: `frontend/app/admin/users/page.tsx`
  - CREATE: `frontend/app/api/admin/users/[id]/subscription/route.ts`
  - CREATE: `backend/app/routers/admin.py`
  - MODIFY: `backend/app/main.py`
- **Acceptance Criteria**:
  - [ ] `/admin/users` lists all users with email, role, tier
  - [ ] Admin can change a user's tier via a dropdown; change is persisted immediately
  - [ ] `PATCH /admin/users/{id}/subscription` requires ADMIN role; returns 403 for non-admin callers
- **Testing**: unit — pytest asserting non-admin caller gets 403 on the subscription patch endpoint
- **Dependencies**: Task 17, Task 20

---

## Chunk G — Visual Identity, New Experience Screens, Studio Chrome, Mobile Parity (Tasks 25–40)

Added after a reference UI prototype (`CoffeeWithAstroGeminiUI`) supplied a target visual identity ("cosmic coffee-shop" dark amber/black, serif+mono type, rounded-2xl cards, 4-theme switcher) and 6 conceptual screens (Daily Brew, Kundli Chart, Coffee Cup Reader, Prediction Engine, Synastry, Barista Chat) plus "studio chrome" (theme switcher, fidelity toggle, Spec Inspector, Design System modal, Export Dossier). Per human-locked decisions: the 4 new screens named (Daily Brew, Coffee Cup Reader, Synastry, Barista Chat) — plus Prediction Engine, scoped in via the Architecture Decisions addendum above — are real functional features with real backend logic, not static mockups; all studio chrome is a permanent real product feature, not dev tooling to be stripped; existing kundli/rules/chart functionality keeps its Tasks 1–17 backend wiring and is only reskinned. See the "Architecture Decisions — Chunk G" section above for the reasoning behind every non-obvious call in this chunk.

---

### Task 25: Design System Foundation — Theme Tokens, Provider, Persisted Preference, Switcher
- **Description**: Define the 4-theme design token set (`cosmic-dark`, `roasted-mocha`, `paper-blueprint`, `starlight-light` — colors, typography scale, radii, elevation) as a typed config, a React context (`ThemeProvider`) that applies the active theme as CSS variables/Tailwind data-attributes, and a `ThemeSwitcher` chrome component mounted in the dashboard nav. Add a nullable `themePreference` column to `User` so the choice persists across sessions/devices for authenticated users; unauthenticated visitors fall back to `localStorage` only.
- **Scope**: Covers the token config, provider, switcher UI, the Prisma migration and its Next.js API route for reading/writing the preference. Does not restyle any existing page (that is Task 26) and does not build any of the new screens.
- **Files**:
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/lib/design-tokens.ts`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/lib/theme-provider.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/chrome/ThemeSwitcher.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/api/preferences/theme/route.ts`
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/prisma/schema.prisma` (add `User.themePreference String?`)
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/prisma/migrations/0003_user_theme_preference/migration.sql`
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/layout.tsx` (wrap children in `ThemeProvider`)
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/globals.css` (theme CSS variable blocks)
- **Acceptance Criteria**:
  - [ ] `design-tokens.ts` exports all 4 themes with color/typography/radii/elevation values, typed with a shared `Theme` interface
  - [ ] `ThemeProvider` applies the active theme via a `data-theme` attribute on `<html>` (or equivalent) with no flash-of-wrong-theme on initial load for authenticated users (theme read server-side from `User.themePreference` before first paint)
  - [ ] `ThemeSwitcher` renders all 4 theme options; selecting one updates the UI immediately and calls `PATCH /api/preferences/theme`
  - [ ] `PATCH /api/preferences/theme` persists the choice on `User.themePreference` for the authenticated user; returns 401 if unauthenticated
  - [ ] An unauthenticated visitor's theme choice is stored in `localStorage` and applied on next visit without a network call
  - [ ] `prisma generate` and `prisma validate` succeed after the schema change
- **Testing**: unit — Jest test for `ThemeSwitcher` asserting selecting a theme calls the preference API with the correct payload; Jest test for the API route asserting 401 without a session and successful persistence with one
- **Dependencies**: Task 9

---

### Task 26: Web Reskin — Kundli, Chart, Rule Builder, and Rules Surfaces
- **Description**: Apply Task 25's design tokens to the existing kundli list/detail/forms (Task 10), chart display components and page (Task 12), rule builder canvas and node components (Task 15), and rules list/results pages (Task 16). This is a pure visual pass: class names, spacing, color, typography, and card/button primitives change; no data-fetching, route, prop shape, or business logic changes. A small shared `frontend/components/ui/` primitives set (Card, Button, Badge, SectionHeading) is introduced so the new screens in later tasks can reuse the same visual language instead of restyling from scratch.
- **Scope**: Covers restyling the files listed below and introducing the shared `ui/` primitives. Does not touch any FastAPI route, Prisma query, or `frontend/lib/backend-token.ts` consumption pattern — those remain exactly as Tasks 10/12/15/16 left them. Does not restyle `/admin/*` (Task 17) — the admin panel is out of scope for this reskin pass and continues to render with default Tailwind styling until a future task, if any, addresses it.
- **Files**:
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/ui/Card.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/ui/Button.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/ui/Badge.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/ui/SectionHeading.tsx`
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/kundli/KundliForm.tsx`
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/kundli/KundliCard.tsx`
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/chart/ChartTabs.tsx`
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/chart/PlanetTable.tsx`
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/chart/DashaTimeline.tsx`
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/chart/KPTable.tsx`
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/rule-builder/ANDNode.tsx`
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/rule-builder/ORNode.tsx`
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/rule-builder/LeafConditionNode.tsx`
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/rules/RuleCard.tsx`
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/rules/ResultsView.tsx`
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/dashboard/kundlis/page.tsx`
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/dashboard/rules/page.tsx`
- **Acceptance Criteria**:
  - [ ] Every restyled page/component renders using `frontend/components/ui/*` primitives and Task 25's design tokens (verified by the absence of hardcoded hex colors in the modified files)
  - [ ] `NorthIndianChart.tsx`/`SouthIndianChart.tsx` SVG rendering logic (house/sign placement) is unchanged — only surrounding chrome (tabs, tables, page layout) is restyled, confirmed by their existing Jest tests from Task 12 still passing unmodified
  - [ ] The rule builder canvas still saves/loads identical condition-tree JSON after restyling (Task 15's existing Jest tests pass unmodified)
  - [ ] Switching themes via Task 25's `ThemeSwitcher` visibly changes every restyled surface without a page reload
  - [ ] All existing Jest suites for Tasks 10, 12, 15, and 16 pass with no test file changes required beyond snapshot updates (if any snapshot tests exist)
- **Testing**: unit — existing Jest suites from Tasks 10/12/15/16 re-run as regression; no new test logic is required since this task changes presentation, not behavior
- **Dependencies**: Task 25, Task 16, Task 15, Task 12, Task 10

---

### Task 27: Backend — Ashta Koota Synastry Engine + API
- **Description**: Implement real Vedic synastry (Guna Milan) in `backend/app/astro/synastry.py`: the 8 Ashta Koota factors — Varna (1 pt), Vashya (2 pts), Tara (3 pts), Yoni (4 pts), Graha Maitri (5 pts), Gana (6 pts), Bhakoot (7 pts), Nadi (8 pts) — computed from each kundli's Moon nakshatra and rashi (sign), totaling a 36-point score with a per-factor breakdown. Add `POST /synastry` accepting `{kundli_id_a, kundli_id_b}`, resolving both kundlis' cached/computed charts via the existing `chart_service`, and returning the full breakdown plus the total score and percentage.
- **Scope**: Covers the 8-factor Guna Milan algorithm and the synastry endpoint/schema. Does not cover any UI (Task 29) and does not add a new "partner profile" entity — both charts are resolved from existing `Kundli` records.
- **Files**:
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/astro/synastry.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/routers/synastry.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/schemas/synastry.py`
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/main.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/tests/test_synastry.py`
- **Acceptance Criteria**:
  - [ ] `compute_ashta_koota(moon_a, moon_b) -> SynastryResult` returns all 8 factor scores, their individual max points, a per-factor textual insight, and `total_score`/`max_score` (36) with `percentage`
  - [ ] Varna, Vashya, Tara, Yoni, Graha Maitri, Gana, Bhakoot, and Nadi are each computed from the standard classical lookup rules (nakshatra/rashi-based), not a placeholder or element-based heuristic
  - [ ] `POST /synastry` returns 404 if either kundli does not exist, and 403 if the caller does not own both kundlis
  - [ ] `POST /synastry` resolves each kundli's Moon position via the same `chart_service` orchestration used by `POST /chart`, so results are consistent with each kundli's own chart page
- **Testing**: unit — pytest verifying each of the 8 factor calculators against a known reference pair of nakshatras/rashis with a published Guna Milan score, plus AND'ing the totals to the expected 36-point maximum
- **Dependencies**: Task 6, Task 8

---

### Task 28: Backend — Daily Brew Deterministic Profile Engine + API
- **Description**: Implement `backend/app/services/daily_brew_service.py` deriving a "coffee roast profile" purely from a kundli's already-computed chart: Sun sign (roast archetype/flavor notes lookup table), Moon sign (a short "energy weather" blurb), current Vimshottari Mahadasha/Antardasha lord (a "planetary governor" label), and an auspicious-hour window derived from the classical Hora sequence for the current weekday. Add `GET /daily-brew/{kundli_id}` returning the assembled profile.
- **Scope**: Covers the deterministic profile derivation and its endpoint. No AI call, no token quota consumption — this reuses Task 6's dasha computation and Task 5's planet positions only. Does not cover the UI (Task 29).
- **Files**:
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/services/daily_brew_service.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/astro/hora.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/routers/daily_brew.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/schemas/daily_brew.py`
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/main.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/tests/test_daily_brew.py`
- **Acceptance Criteria**:
  - [ ] `get_daily_brew_profile(kundli_id, db) -> DailyBrewProfile` returns an archetype/flavor-notes lookup keyed by the kundli's real sidereal Sun sign (not a hardcoded default), the current Mahadasha/Antardasha lord read from Task 6's dasha tree evaluated at "now", and a Moon-sign-derived blurb
  - [ ] `hora.py` implements the classical planetary hour sequence (7 planets, sunrise-anchored, weekday-ruler-first) and returns the current hour's ruling planet plus the next auspicious window for a given planet
  - [ ] `GET /daily-brew/{kundli_id}` returns 403 if the caller does not own the kundli, 404 if it does not exist
  - [ ] The profile changes correctly across the calendar day as the current Antardasha/Hora advances (verified with a fixed-clock test)
- **Testing**: unit — pytest fixing the system clock and asserting the returned Hora/Antardasha lord matches the expected classical sequence for a known birth chart and known test timestamp
- **Dependencies**: Task 6, Task 8

---

### Task 29: Web UI — Daily Brew & Synastry Screens
- **Description**: Build the Daily Brew page (per-kundli, consuming Task 28's endpoint: hero roast-profile card, elemental energy bars, auspicious-hour callout) and the Synastry page (per-kundli, consuming Task 27's endpoint: a partner-kundli selector restricted to the user's own kundlis, the 8-factor Ashta Koota breakdown with per-factor progress bars, and the total 36-point score). Both are built directly against Task 25's design tokens (net-new screens, no separate reskin pass needed).
- **Scope**: Covers both pages, their components, and the Next.js API proxy routes that mint a backend token (Task 11 pattern) before calling FastAPI. Does not add any new backend computation — purely consumes Tasks 27/28.
- **Files**:
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/dashboard/kundlis/[id]/daily-brew/page.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/dashboard/kundlis/[id]/synastry/page.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/api/daily-brew/[id]/route.ts`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/api/synastry/route.ts`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/daily-brew/RoastProfileCard.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/synastry/PartnerSelector.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/synastry/GunaBreakdown.tsx`
- **Acceptance Criteria**:
  - [ ] The Daily Brew page renders the roast archetype, flavor notes, auspicious hour, and planetary governor from real API data, styled with Task 25's active theme
  - [ ] The Synastry page's partner selector lists only kundlis owned by the current user (fetched via the existing `GET /api/kundli`); selecting two kundlis and submitting calls `POST /api/synastry`
  - [ ] `GunaBreakdown` renders all 8 factors with score/max and a proportional bar, plus the total score and percentage
  - [ ] Both API proxy routes attach an `Authorization: Bearer` header minted via `frontend/lib/backend-token.ts`, not Auth.js's session token forwarded directly
  - [ ] Both pages show a loading state while awaiting the backend response and an error state on failure
- **Testing**: none — UI-only pages consuming already-tested backend endpoints; validated in browser against Tasks 27/28's test-covered logic
- **Dependencies**: Task 27, Task 28, Task 25, Task 11

---

### Task 30: AI Provider Integration — LLM Service + Token/Quota Enforcement
- **Description**: Add the shared AI infrastructure consumed by Tasks 31/33/34: `backend/app/services/ai_provider.py` wrapping the Google Gemini API (`google-genai` SDK) with two functions — `generate_text(system_prompt, user_prompt) -> str` (JSON-mode structured responses) and `generate_vision(system_prompt, user_prompt, image_bytes, mime_type) -> str` — both falling back to a deterministic local canned response when `GEMINI_API_KEY` is unset (mirroring the reference prototype's `server.ts` graceful-degradation pattern, so local dev/CI never requires a live key). Add `backend/app/services/ai_quota.py::check_and_consume_quota(user_id, db) -> QuotaResult` implementing requirements #36–41: the first 10 questions (`Subscription.freeQuestionsUsed`) are free, then each further call deducts 1 from `Subscription.tokenBalance`, raising a 402 with `{"error": "quota_exhausted"}` when both are exhausted.
- **Scope**: Covers the AI provider wrapper and the quota helper only. Does not add any user-facing endpoint — Tasks 31/33/34 are the first callers.
- **Files**:
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/services/ai_provider.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/services/ai_quota.py`
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/requirements.txt` (add `google-genai`)
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/.env.example` (add `GEMINI_API_KEY`)
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/config.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/tests/test_ai_provider.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/tests/test_ai_quota.py`
- **Acceptance Criteria**:
  - [ ] `generate_text`/`generate_vision` call the Gemini API when `GEMINI_API_KEY` is set, and return a clearly-labeled canned fallback string when it is not, without raising
  - [ ] `check_and_consume_quota` allows and increments `freeQuestionsUsed` for the first 10 calls per user, then deducts `tokenBalance` by 1 per call, then raises a 402 `quota_exhausted` once both are zero
  - [ ] A user with no `Subscription` record yet is treated as FREE tier with 0 usage (auto-created per Task 20's `signIn` logic; this helper does not itself create the record, only reads/updates it)
  - [ ] All quota state changes are persisted transactionally (a failed AI call after quota was consumed does not silently lose the deduction, nor does it double-charge on retry within the same request)
- **Testing**: unit — pytest for `ai_provider.py` mocking the Gemini client to assert both the success path and the no-API-key fallback path; pytest for `ai_quota.py` asserting the free-question counter, token deduction, and the 402 exhaustion path
- **Dependencies**: Task 20

---

### Task 31: Backend — Barista Chat Endpoint (Real AI Assistant)
- **Description**: Implement `POST /ai/chat` accepting `{kundli_id, message, conversation_history?}`, building a system prompt from the kundli's real chart summary (Sun/Moon/Ascendant, current dasha, top KP significators) plus a "coffee-shop astrologer barista" persona, calling `ai_provider.generate_text`, enforcing quota via `ai_quota.check_and_consume_quota` before the call, and returning the reply plus updated quota state. This is the real implementation behind requirements #36–41's "AI Chart Assistant."
- **Scope**: Covers the chat endpoint, its schema, and prompt construction. Does not cover the web UI (Task 32) or the mobile UI swap (Task 40).
- **Files**:
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/routers/ai_chat.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/schemas/ai_chat.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/services/chat_service.py`
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/main.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/tests/test_ai_chat.py`
- **Acceptance Criteria**:
  - [ ] `POST /ai/chat` returns 403 if the caller does not own `kundli_id`, 404 if it does not exist
  - [ ] The system prompt includes real chart data resolved via `chart_service`, not placeholder text
  - [ ] Quota is checked and consumed before the AI call; a 402 `quota_exhausted` response is returned without calling the AI provider if quota is already exhausted
  - [ ] The response includes `{reply, free_questions_remaining, token_balance}` so the client can render an updated counter without a second request
- **Testing**: unit — pytest asserting ownership enforcement, quota-exhaustion short-circuits before the (mocked) AI call, and a successful call returns the expected response shape
- **Dependencies**: Task 30, Task 8

---

### Task 32: Web UI — Barista Chat Screen
- **Description**: Build the web Barista Chat page (per-kundli): a message list, text input, free-question counter, token balance display, and an upgrade/purchase prompt (reusing Task 21's `TokenPurchaseModal`) when quota is exhausted. This is the first web-side AI chat surface in the product (Task 23's equivalent was mobile-only).
- **Scope**: Covers the chat page, its components, and the Next.js proxy route. Does not add any backend logic.
- **Files**:
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/dashboard/kundlis/[id]/barista-chat/page.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/api/ai/chat/route.ts`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/ai/ChatInterface.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/ai/QuotaCounter.tsx`
- **Acceptance Criteria**:
  - [ ] Sending a message appends it to the visible message list, shows a loading indicator, then appends the real reply from `POST /api/ai/chat`
  - [ ] `QuotaCounter` displays free questions remaining and token balance, updated from each response's `{free_questions_remaining, token_balance}`
  - [ ] When a 402 `quota_exhausted` response is received, `TokenPurchaseModal` (Task 21) opens instead of showing an error
  - [ ] The proxy route attaches an `Authorization: Bearer` header minted via `frontend/lib/backend-token.ts`
- **Testing**: none — UI-only; the underlying quota/chat logic is unit-tested in Task 31
- **Dependencies**: Task 31, Task 25, Task 21

---

### Task 33: Backend & Web — Prediction Engine (Transit Forecast + AI Narrative)
- **Description**: Implement `backend/app/services/transit_forecast.py::find_upcoming_ingresses(natal_chart, from_date, to_date) -> list[IngressEvent]`, scanning pyswisseph longitudes for Jupiter, Saturn, Rahu, and Ketu across the requested window and detecting sign-boundary crossings — a real replacement for the reference prototype's hardcoded transit array. Add `POST /prediction` accepting `{kundli_id, category, question?}`, returning the real ingress list plus an AI-generated narrative (via Task 30's provider, quota-gated) synthesizing the transits for the requested category. Build the corresponding web page: a transit timeline (left) sourced from the real ingress list, and a query box + narrative output panel (right) sourced from the AI call.
- **Scope**: Covers the transit-scanning service, the prediction endpoint, and its web page. The transit-scan portion is deterministic and quota-free; only the narrative portion consumes AI quota.
- **Files**:
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/services/transit_forecast.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/routers/prediction.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/schemas/prediction.py`
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/main.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/tests/test_transit_forecast.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/dashboard/kundlis/[id]/predictions/page.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/api/prediction/route.ts`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/predictions/TransitTimeline.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/predictions/PredictionOutput.tsx`
- **Acceptance Criteria**:
  - [ ] `find_upcoming_ingresses` correctly identifies at least the known sign-change dates for Jupiter and Saturn within a test window against a published ephemeris reference date
  - [ ] `POST /prediction` returns 403/404 for ownership/existence, and 402 `quota_exhausted` (without an AI call) if the caller's quota is exhausted, mirroring Task 31's enforcement point
  - [ ] The web page's transit timeline renders the real ingress list with planet, from-sign, to-sign, and date; it does not use any hardcoded transit data
  - [ ] Submitting a category/question calls `POST /api/prediction` and renders the narrative, category-specific highlights, and updated quota counter
- **Testing**: unit — pytest for `transit_forecast.py` against a known ephemeris window; pytest for the prediction endpoint's ownership/quota short-circuit
- **Dependencies**: Task 30, Task 8, Task 25

---

### Task 34: Backend — Coffee Cup Reader (Image Upload + Vision-Model Tasseography)
- **Description**: Implement `POST /coffee-reading` accepting a multipart request (`kundli_id`, an image file ≤5MB, JPEG/PNG only), validating the file, and calling `ai_provider.generate_vision` with the image bytes plus the kundli's chart summary and a tasseography-analysis system prompt, quota-gated via Task 30's helper. The image is never persisted — it is read into memory, forwarded to the AI provider, and discarded after the response is returned. Returns a structured reading: detected symbol descriptions plus an interpretation.
- **Scope**: Covers the upload validation, the vision-model call, and the endpoint/schema. Does not persist images anywhere (explicitly out of scope — see the Architecture Decisions addendum). Does not cover the web UI (Task 35).
- **Files**:
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/routers/coffee_reading.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/schemas/coffee_reading.py`
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/services/ai_provider.py` (confirm/extend vision call path added in Task 30 with tasseography-specific prompt handling)
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/main.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/tests/test_coffee_reading.py`
- **Acceptance Criteria**:
  - [ ] `POST /coffee-reading` rejects files over 5MB or with a content-type other than `image/jpeg`/`image/png` with a 422
  - [ ] A valid upload is passed to `ai_provider.generate_vision` in-memory; no file is written to disk or referenced by a new DB column
  - [ ] Ownership/existence checks (403/404) and quota enforcement (402 `quota_exhausted`) mirror Tasks 31/33
  - [ ] The response includes at least a list of `{symbol, meaning}` entries and an overall `summary` string
- **Testing**: unit — pytest asserting file-size/type validation, that no filesystem or DB write occurs on a successful call (mocked AI provider), and the quota short-circuit path
- **Dependencies**: Task 30

---

### Task 35: Web UI — Coffee Cup Reader Screen
- **Description**: Build the web Coffee Cup Reader page (per-kundli): a file input with drag-and-drop and an in-browser camera capture option (`<input capture>` on supporting devices), an image preview, a submit button calling Task 34's endpoint, and a structured result display (symbol list + summary).
- **Scope**: Covers the upload UI, preview, and result rendering. Does not add any backend logic.
- **Files**:
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/dashboard/kundlis/[id]/coffee-reader/page.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/api/coffee-reading/route.ts`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/coffee/ImageUploader.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/coffee/CoffeeReadingResult.tsx`
- **Acceptance Criteria**:
  - [ ] `ImageUploader` rejects files over 5MB or non-JPEG/PNG client-side before submission, matching Task 34's server-side limits
  - [ ] Selecting/capturing an image shows a preview before submission
  - [ ] The proxy route forwards the multipart body to FastAPI with a bearer token minted via `frontend/lib/backend-token.ts`, without buffering the entire file into a JSON payload
  - [ ] A successful response renders the symbol list and summary; a 402 response opens the upgrade/token-purchase flow (Task 21)
- **Testing**: none — UI-only; upload validation and AI logic are unit-tested in Task 34
- **Dependencies**: Task 34, Task 25

---

### Task 36: Studio Chrome — Design System Modal & Export Dossier
- **Description**: Build the Design System reference view (renders Task 25's live token config — color swatches, type scale, radii, elevation samples — as a real reference page, not a static screenshot) and the Export Dossier feature: a Markdown "dossier" generator (`frontend/lib/dossier.ts`) that assembles a kundli's chart summary, dasha snapshot, and latest matched rules (from Task 16) into a formatted document, rendered in a modal with copy-to-clipboard and a print-optimized stylesheet for browser print-to-PDF (`window.print()`) — the same low-risk approach the reference prototype itself uses, with no new PDF-generation dependency.
- **Scope**: Covers both chrome features as real, permanent, always-available product features (not admin-gated, per locked decision #2's "more clearly reasonable" callout). Revises NFR #7's "no PDF export" lock — see Amendment 3. Does not cover fidelity mode or Spec Inspector (Task 37).
- **Files**:
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/chrome/DesignSystemModal.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/design-system/page.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/lib/dossier.ts`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/chrome/ExportDossierModal.tsx`
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/globals.css` (print stylesheet block)
- **Acceptance Criteria**:
  - [ ] `/design-system` (and/or the modal opened from dashboard nav) renders all 4 themes' token values live from `design-tokens.ts`, not hardcoded duplicate values
  - [ ] `dossier.ts` produces a Markdown string containing the kundli's name/DOB/place, Sun/Moon/Ascendant, current dasha, and the most recent matched-rules result set (if any) for that kundli
  - [ ] `ExportDossierModal` offers "Copy to clipboard" (copies the Markdown) and "Print / Save as PDF" (triggers `window.print()` against a print-optimized layout)
  - [ ] Neither feature requires a new backend endpoint — both compose data already available from existing Next.js API routes
- **Testing**: unit — Jest test for `dossier.ts` asserting the generated Markdown contains the expected sections given fixture kundli/rule-result data
- **Dependencies**: Task 25, Task 16, Task 26

---

### Task 37: Studio Chrome — Fidelity Mode & Spec Inspector (Admin-Gated Design QA)
- **Description**: Build the fidelity mode toggle (lo-fi/mid-fi/hi-fi rendering variants applied via a `FidelityProvider` context, mirroring the reference prototype's dashed-border "wireframe" treatment at lo-fi) and the Spec Inspector overlay (click-to-inspect annotation showing a component's UX intent, API binding, and props schema, sourced from a `frontend/lib/spec-catalog.ts` analogous to the reference's `WIREFRAME_SPEC_CATALOG`). Both are real, permanent, always-in-the-codebase features per locked decision #2, gated behind the existing `ADMIN` role rather than exposed to ordinary end users.
- **Scope**: Covers both toggles and their gating. **Admin-gating both is a human-confirmed locked decision (2026-08-21), not a default.** Does not cover the Design System modal or Export Dossier (Task 36).
- **Files**:
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/lib/fidelity-provider.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/chrome/FidelityToggle.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/chrome/SpecInspectorOverlay.tsx`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/lib/spec-catalog.ts`
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/dashboard/layout.tsx` (mount both, admin-role-conditional)
- **Acceptance Criteria**:
  - [ ] `FidelityToggle` and `SpecInspectorOverlay` render only when `session.user.role === "ADMIN"`; a non-admin authenticated user never sees either control (verified via the existing session role check pattern from Task 9's middleware)
  - [ ] Selecting lo-fi mode visibly applies a dashed-border/annotation treatment to at least the reskinned surfaces from Task 26 and the new screens from Tasks 29/32/33/35
  - [ ] Activating Spec Inspector and clicking an annotated component shows its catalog entry (UX intent, API binding, props schema) without navigating away from the page
  - [ ] `spec-catalog.ts` includes at least one entry per new screen added in this chunk (Daily Brew, Synastry, Barista Chat, Prediction Engine, Coffee Cup Reader)
- **Testing**: unit — Jest test asserting `FidelityToggle`/`SpecInspectorOverlay` do not render for a non-admin session and do render for an admin session
- **Dependencies**: Task 25, Task 26

---

### Task 38: Security Hardening — Chart Ownership Enforcement + Rule Condition-Tree Redaction
- **Description**: Close the two previously-flagged, never-scheduled security gaps now that a third UI-touching chunk is passing through chart-display and rules-display code paths: (a) add explicit ownership checks to `backend/app/routers/chart.py`'s endpoints (`GET /chart/{kundli_id}`, `GET /divisional/{kundli_id}/{chart}`) so they 403 for a caller who is not the kundli's owner, not just 404 for a nonexistent one — closing the gap flagged in Task 8/11/12 reviews; (b) apply the same `condition_tree` redaction pattern already used for `POST /evaluate` (commit `cd7b099`'s `EvaluatedRuleResponse`/`_serialize_rule`) to `GET /rules` and `GET /rules/{id}`, nulling `condition_tree` for admin rules when the caller is not an ADMIN.
- **Scope**: Covers exactly these two fixes in `chart.py` and `rules.py`. Does not add new ownership/visibility concepts beyond what already exists for these two resources.
- **Files**:
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/routers/chart.py`
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/routers/rules.py`
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/schemas/rule.py`
  - CREATE: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/tests/test_chart_ownership.py`
  - MODIFY: `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/tests/test_rules.py` (if it exists from Task 13; extend redaction coverage)
- **Acceptance Criteria**:
  - [ ] `GET /chart/{kundli_id}` and `GET /divisional/{kundli_id}/{chart}` return 403 (not 200 or a bare 404) when the authenticated caller does not own the kundli, and continue to return 404 for a genuinely nonexistent kundli
  - [ ] `GET /rules` and `GET /rules/{id}` return `condition_tree: null` for admin rules (`is_admin_rule=True`) when the caller's role is not ADMIN, while still returning the caller's own rules' condition trees in full
  - [ ] Task 14's existing `/evaluate` redaction and Task 8/11/12's existing chart auth behavior are unchanged (regression-checked) — this task only adds the two missing checks, it does not touch the already-correct paths
  - [ ] Both fixes are covered by tests with a live cross-user attempt (User A's token against User B's kundli/rule)
- **Testing**: unit — pytest asserting 403 for a non-owner on both chart endpoints, and `condition_tree is None` for a non-admin caller's `GET /rules`/`GET /rules/{id}` response on an admin rule
- **Dependencies**: Task 8, Task 13, Task 20, Task 27

---

### Task 39: Mobile — Theme Parity, Reskin, and Daily Brew/Synastry/Prediction Screens
- **Description**: Port Task 25's design tokens to a native theme context (`mobile/lib/theme.ts` + a React Native `ThemeProvider`, using `StyleSheet`-based theme resolution since the project has no existing styling library dependency to build on), restyle Task 22's existing kundli list/detail and chart screens to match, and add native equivalents of the Daily Brew, Synastry, and Prediction Engine screens consuming Tasks 28/27/33's endpoints.
- **Scope**: Covers native theming, the reskin of Task 22's existing screens, and the 3 new native screens. Does not cover Barista Chat or Coffee Cup Reader on mobile (Task 40) and does not add the rule builder to mobile (still explicitly out of scope, per Task 22).
- **Files**:
  - CREATE: `mobile/lib/theme.ts`
  - CREATE: `mobile/components/chrome/ThemeSwitcherNative.tsx`
  - MODIFY: `mobile/app/(tabs)/kundlis/index.tsx`
  - MODIFY: `mobile/app/(tabs)/kundlis/[id]/index.tsx`
  - MODIFY: `mobile/app/(tabs)/kundlis/[id]/chart.tsx`
  - CREATE: `mobile/app/(tabs)/kundlis/[id]/daily-brew.tsx`
  - CREATE: `mobile/app/(tabs)/kundlis/[id]/synastry.tsx`
  - CREATE: `mobile/app/(tabs)/kundlis/[id]/predictions.tsx`
  - CREATE: `mobile/components/daily-brew/RoastProfileCardNative.tsx`
  - CREATE: `mobile/components/synastry/GunaBreakdownNative.tsx`
  - CREATE: `mobile/components/predictions/TransitTimelineNative.tsx`
- **Acceptance Criteria**:
  - [ ] `ThemeSwitcherNative` offers all 4 themes and applies them across the app without a restart
  - [ ] The existing kundli list/detail and chart screens visually match the web reskin's color/typography choices (adapted for native components)
  - [ ] Daily Brew, Synastry, and Prediction Engine screens fetch from the same FastAPI endpoints as web (Tasks 28/27/33), passing the same mobile OAuth token used by Task 22's existing screens
  - [ ] The Synastry screen's partner selector lists the user's own kundlis, matching the web behavior from Task 29
- **Testing**: none — validated in Expo Go / iOS simulator, matching the existing testing convention for Tasks 22/23
- **Dependencies**: Task 22, Task 27, Task 28, Task 33, Task 25

---

### Task 40: Mobile — Real Barista Chat, Coffee Cup Reader & Chrome Parity (Supersedes AI Placeholder)
- **Description**: Replace Task 23's placeholder `ai-chat.tsx` response logic ("AI integration coming soon") with a real call to Task 31's `POST /ai/chat` endpoint, keeping its existing free-question-counter and token-balance UI (now wired to real quota data instead of a UI-only placeholder). Add a native Coffee Cup Reader screen using `expo-image-picker`/`expo-camera` for real image capture, submitting to Task 34's endpoint. Add native equivalents of Task 36's Design System reference and Export Dossier (using the native `Share` API in place of clipboard/`window.print()`). Fidelity mode and Spec Inspector (Task 37) are explicitly **not** ported to mobile — they are a browser-rendered, component-tree-inspection concept with no native equivalent in this codebase, and building a bespoke native inspector is out of scope for this chunk; this is a deliberate scope boundary, not a silent omission.
- **Scope**: Covers the AI-chat placeholder swap, the new Coffee Cup Reader screen, and native chrome parity for Design System/Export Dossier only. Does not add native fidelity mode or Spec Inspector.
- **Files**:
  - MODIFY: `mobile/app/(tabs)/kundlis/[id]/ai-chat.tsx`
  - CREATE: `mobile/app/(tabs)/kundlis/[id]/coffee-reader.tsx`
  - CREATE: `mobile/components/coffee/ImageCaptureNative.tsx`
  - CREATE: `mobile/app/design-system.tsx`
  - CREATE: `mobile/components/chrome/ExportDossierModalNative.tsx`
- **Acceptance Criteria**:
  - [ ] The AI chat screen sends real messages to `POST /ai/chat` and renders real replies; the free-question counter and token balance reflect the response's `{free_questions_remaining, token_balance}` instead of a static placeholder
  - [ ] A 402 `quota_exhausted` response opens the existing `UpgradePrompt` component (from Task 23) rather than showing a generic error
  - [ ] The Coffee Cup Reader screen captures or picks an image, uploads it to Task 34's endpoint, and renders the symbol/summary result
  - [ ] The native Design System screen and Export Dossier modal render the same underlying token/dossier data as their web counterparts, using native-appropriate sharing (`Share.share()`) instead of clipboard/print
- **Testing**: none — validated in Expo Go, matching Tasks 22/23's existing convention
- **Dependencies**: Task 23, Task 31, Task 34, Task 39, Task 36

---

### Task 41: Private Ops Admin UI — Rule Verification + Deployment Hub (extends /admin)

- **Description**: **Fully specified 2026-09-01 (Amendment 6).** The "private ops admin UI" is implemented as an **extension of the existing role-gated `/admin` panel (Task 17)** — not a separate application. The existing `ADMIN` role check is the sole enforcement mechanism for the surface; the "private/restricted network" requirement is satisfied by documentation (a runbook section covering optional IP-allowlist / VPN / reverse-proxy deployment patterns), not by new code paths. The untracked `admin/` scaffold at the repo root is committed to the repo as **reference material only** (design inspiration for UX; not built or deployed). Two new tabs are added to `/admin`:
  1. **Rule Verification tab** — lets an admin select a Rule and run it against previously-saved kundlis (real `GET /kundli` data), reusing Task 16's real rule-evaluation pipeline (`POST /evaluate` semantics) rather than the scaffold's sample-profile mock evaluation. Results render per-kundli (matched / not matched with reason), so admins can sanity-check rules against real charts before enabling them.
  2. **Deployment Hub tab** — links + runbooks only: cards for the three deploy targets (backend FastAPI on Railway, frontend Next.js on Vercel, mobile Expo via EAS) linking to their respective dashboards, plus embedded runbook content (env vars, migrations, health checks — extending Task 18's README deployment docs into the UI). **No deploy triggering, no stored credentials, no provider API integrations.**
- **Scope**: In: the two `/admin` tabs above, the docs/runbook section, committing the `admin/` scaffold as reference. Out (explicitly): network-restriction middleware (role gate + docs only, per human decision), live deploy triggering or any provider API tokens in the app, any behavior change to existing Task 16/17 rule-builder/evaluation flows.
- **Files**:
  - CREATE: `frontend/app/admin/verify/page.tsx` (Rule Verification tab)
  - CREATE: `frontend/app/admin/deployment/page.tsx` (Deployment Hub tab)
  - CREATE: supporting client components under `frontend/components/admin/` (e.g. `RuleVerifier.tsx`, `DeploymentHub.tsx`) following the established page → client-orchestrator → hook pattern
  - CREATE: `frontend/app/api/admin/verify/route.ts` (proxy: admin-authenticated rule evaluation against a saved kundli, backend JWT via `frontend/lib/backend-token.ts`)
  - CREATE: `docs/admin-runbook.md` (private-network deployment patterns: IP allowlist / VPN / reverse proxy, plus the existing deployment env/migration/health-check runbook)
  - ADD (untracked → tracked): the `admin/` scaffold directory committed as `reference/admin-scaffold/` (verified secret-free; node_modules absent) with a README note marking it reference-only
  - MODIFY: `frontend/app/admin/page.tsx` + `frontend/app/admin/layout.tsx` (nav links for the two new tabs)
- **Acceptance Criteria**:
  - [ ] `/admin/verify` lets an ADMIN pick a rule and one or more saved kundlis, runs the real evaluation pipeline, and renders per-kundli match results; non-ADMIN sessions are denied (403) at both page guard and API route
  - [ ] `/admin/deployment` renders the three deploy-target cards with working external links and runbook content; contains no credentials and no deploy-trigger capability
  - [ ] `docs/admin-runbook.md` documents at least one concrete private-network exposure pattern (IP allowlist, VPN, or reverse-proxy) with steps
  - [ ] The `admin/` scaffold is committed under `reference/admin-scaffold/` and builds touch none of its files
  - [ ] Existing `/admin` tabs (rules, condition-types, categories, users) remain functional; `tsc --noEmit`, jest, and `next build` pass
- **Testing**: frontend jest for the new API proxy route's auth/status passthrough; page/component tests only where the pattern has them (Tasks 17/37 convention). Manual browser verification of both tabs as an ADMIN session.
- **Dependencies**: Task 16 (rule evaluation pipeline), Task 17 (admin panel + guards), Task 10 (kundli list API), Task 18 (deployment runbook content to embed).

---

### Task 42: Barista Astro AI — Mobile-Only Rebranded Chat, Instant/Thinking Modes, Credit Packs

- **Description**: **Fully specified 2026-09-01 (Amendment 6); amended 2026-09-02 (Amendment 7 — see below).** "Barista Astro AI" is the **rebrand and extension of the existing Barista Chat lineage** (Tasks 30/31/32/40) — not a distinct feature. Per Amendment 7 it is **mobile-only**: the chat exists in the Expo app, and the web Barista Chat surface shipped by Task 32 is **removed** (web keeps its other AI surfaces — Prediction Engine narrative and Coffee Cup Reader). The existing quota engine (`backend/app/services/ai_quota.py`, currently hardcoded `FREE_QUESTIONS_LIMIT = 10` and flat 1:1 token deduction) is extended with:
  1. **Configurable free-tier limit**: the free chat allowance becomes configuration (default Y = 10) rather than a hardcoded constant. After the free allowance, a free user is prompted to **either subscribe or buy tokens** — free users CAN buy (simulated) token packs, but purchased tokens are valid **only for Instant mode**.
  2. **Per-feature credits-per-use config**: each AI feature — chat, prediction, coffee reading — gets its own configurable credits-per-use value (replacing the implicit flat 1:1), with defaults of 1 preserving current behavior.
  3. **Instant vs. Thinking modes (chat only)**: the mobile "Barista Astro AI" chat exposes two modes. **Instant** = current behavior (direct Gemini call), available to free users (free allowance, then purchased tokens). **Thinking** = **premium-only, regardless of token balance**: FREE-tier users requesting Thinking get a clear up-sell rejection even if they hold purchased tokens. Premium Thinking requests: the backend augments the chat prompt with the user's stored rule-evaluation context (rules matching their chart from the rules engine) in addition to the chart summary, and marks the response `"mode": "thinking"`.
  4. **Subscription-based charging**: consumption continues to debit `Subscription.tokenBalance`; premium subscribers receive their token allowance via their subscription (granted on tier upgrade / renewal — admin grant flow from Task 24 remains the provisioning mechanism for the prototype).
  5. **Credit packs (simulated)**: 3 purchasable packs — 500 / 1000 (+10% bonus = 1100) / 5000 (+20% bonus = 6000) — defined as backend-validated configuration with fixed placeholder prices. "Purchase" adds the pack's credits (+bonus) to `tokenBalance` with no real payment, clearly labeled as a simulated checkout. Packs remain purchasable on **both web and mobile** (web features — prediction, coffee reading — also consume tokens), while the chat itself is mobile-only. Real payment integration is deferred to placeholder **Task 43**.
- **Scope**: In: quota-engine configuration (free limit + per-feature rates), Thinking mode with rules-context augmentation and premium-only gate, rebranding the mobile chat to "Barista Astro AI", **removal of the web chat surface** (page, nav link, client components/hook dedicated to it — backend `POST /ai/chat` and its proxy stay, since mobile calls them), simulated credit packs with purchase UI on both platforms. Out (explicitly): real payment providers (Apple IAP / Stripe) — deferred to Task 43; any change to the Gemini provider plumbing (Task 30) beyond mode selection; any new standalone web chat feature.
- **Files**:
  - MODIFY: `backend/app/services/ai_quota.py` (config-driven free limit + per-feature rates; keep fail-closed + row-lock semantics)
  - MODIFY: `backend/app/services/chat_service.py` (Thinking mode: rules-context augmentation + mode marker in response)
  - MODIFY: `backend/app/routers/ai.py` + `backend/app/routers/subscription.py` (mode parameter; simulated pack purchase endpoint `POST /subscription/purchase-pack`; Thinking premium gate)
  - CREATE: `backend/app/config/ai_quota_config.py` (or equivalent module: free limit Y, per-feature rates, pack definitions) with env-overridable values
  - MODIFY: `mobile/app/(tabs)/kundlis/[id]/ai-chat.tsx` + `mobile/lib/api.ts` (rebrand, mode selector, Thinking up-sell for free users, pack purchase UI)
  - CREATE: `frontend/app/api/subscription/purchase-pack/route.ts` (web proxy for pack purchase)
  - MODIFY: `frontend/app/api/ai/chat/route.ts` — retain for mobile-adjacent flows only if still referenced; otherwise remove
  - REMOVE: web Barista Chat surface — `frontend/components/ai/ChatInterface.tsx`, `frontend/hooks/useBaristaChat.ts` (if unused after removal), the barista-chat page under `frontend/app/dashboard/kundlis/[id]/`, its nav link, and associated tests (verify no other consumer before deleting each)
  - MODIFY: admin subscription surfaces if needed for pack/rate visibility (read-only; no new admin CRUD requirement)
- **Acceptance Criteria**:
  - [ ] Free chat allowance and per-feature credits-per-use are read from config (defaults: Y = 10, all feature rates 1) and changing them changes actual consumption without code edits to call sites
  - [ ] Web chat surface is fully removed (no route, no nav link, no orphaned components; web build passes)
  - [ ] Thinking mode is rejected for FREE-tier users with a clear up-sell error **even when they have a positive token balance**; PREMIUM Thinking responses include rules-context-informed personalization and are marked as Thinking in the response payload
  - [ ] After the free allowance, a free user's mobile chat shows the subscribe-or-buy-tokens prompt; purchased tokens enable Instant mode
  - [ ] Simulated pack purchase (`POST /subscription/purchase-pack`) credits the pack amount + bonus to `tokenBalance` atomically (row-locked like the existing quota helper), validates pack ids, and rejects unknown packs with 422; purchase UI present on web and mobile, labeled as simulation
  - [ ] Prediction and coffee-reading consumption rates respect the per-feature config (default 1 = behavior unchanged today)
  - [ ] Backend pytest and frontend jest suites pass; mobile `tsc`/lint pass
- **Testing**: backend pytest for quota config, pack purchase (success/unknown-pack/race), Thinking premium gate (including free-user-with-tokens rejection), and unchanged-default equivalence (existing quota tests must pass unmodified with defaults); frontend jest for purchase-pack proxy route; mobile validated in Expo Go per convention.
- **Dependencies**: Task 30 (AI provider + quota engine), Task 31 (chat endpoint), Task 32 (web chat — now removed by this task), Task 40 (mobile chat), Task 20 (subscription service), Task 24 (admin subscription management).

---

### Task 43: Placeholder — Real Payment Integration for Credit Packs

- **Description**: **Placeholder task, deliberately under-specified.** Replace Task 42's simulated credit-pack checkout with a real payment provider — Apple In-App Purchase for the mobile app (required by App Store policy for digital credits) and Stripe (or equivalent) for web — while keeping the backend pack definitions, bonus math, and `tokenBalance` crediting from Task 42 unchanged. Per the human's explicit instruction this is deferred until the prototype is validated and near production deploy: *"for payment integration we will add later once we test out everything and are near to deploy live/production but lets keep a placeholder + placeholder task for same where packs can be purchased via mobile, web both."*
- **Scope**: Recording future work only. Explicitly does not cover: provider choice finalization, pricing/currency, store compliance (Apple IAP review guidelines), webhooks/receipt validation, or refund handling. All deferred to a future planning pass.
- **Files**: None yet — to be determined during replanning.
- **Acceptance Criteria**:
  - [ ] Deferred — to be defined when this task is replanned with full requirements.
- **Testing**: Deferred.
- **Dependencies**: Task 42 (pack definitions + crediting endpoint to replace the simulation behind).

---

### Task 44: Admin UI Hardening — Username/Password Admin Login

- **Description**: **Fully specified 2026-09-02 (Amendment 7).** The `/admin` panel (Tasks 17/41) is additionally **locked via a dedicated admin username + password** — a second, app-internal credential layer on top of the existing ADMIN-role session gate. Concretely: an admin login screen at `/admin/login` that authenticates against dedicated admin credentials (username + password stored server-side / in env, e.g. `ADMIN_UI_USERNAME` / `ADMIN_UI_PASSWORD_HASH`), establishes a short-lived admin-UI session (cookie or token distinct from the Google-OAuth user session), and gates ALL `/admin` routes (existing rules/condition-types/categories/users tabs + Task 41's verify/deployment tabs) and ALL `frontend/app/api/admin/*` proxy routes behind it. Non-password access is denied even for a valid ADMIN-role Google session; password access is impossible without the ADMIN role.
- **Scope**: In: admin login page, credential store + verification (bcrypt/argon2 hash, never plaintext), admin-UI session establishment + middleware guarding every admin page and admin API proxy route, logout, lockout/rate-limit on failed attempts (basic). Out (explicitly): user-facing username/password auth for non-admin users (end users keep Google OAuth only); 2FA; credential rotation tooling; audit logging beyond what exists.
- **Files**:
  - CREATE: `frontend/app/admin/login/page.tsx` (+ supporting component)
  - CREATE: `frontend/lib/admin-auth.ts` (credential verification, session issuance/validation)
  - MODIFY: `frontend/middleware.ts` or `auth.config.ts` (route-protection addition for `/admin/*`)
  - MODIFY: every `frontend/app/api/admin/*/route.ts` (enforce the admin-UI session in addition to role)
  - MODIFY: `backend/app/config.py` or env docs (new admin-UI credential env vars; update README env inventory from Task 18)
- **Acceptance Criteria**:
  - [ ] `/admin` pages and `/api/admin/*` proxies reject requests without a valid admin-UI password session, including valid ADMIN-role Google sessions lacking the password login
  - [ ] Admin login accepts the configured username/password, issues a short-lived admin session, and provides logout
  - [ ] Credentials are stored hashed (never plaintext-compare in code), and failed-attempt rate limiting exists (basic counter/lockout)
  - [ ] Non-admin users with stolen admin password still cannot access (role check retained)
  - [ ] tsc/jest/next build pass; new jest tests cover the login route + guard
- **Testing**: jest for credential verification (hash match/mismatch, lockout), admin-API gating with/without admin-UI session; manual verification of the login flow deferred to QA.
- **Dependencies**: Task 17 (admin panel + role gate), Task 41 (verify/deployment tabs to cover).

---

### Task 45: Mobile Biometric Login

- **Description**: **Fully specified 2026-09-02 (Amendment 7).** The Expo mobile app gains **biometric login**: after a successful first sign-in, the user can enable biometric unlock (Face ID / fingerprint via the device's secure enclave) so subsequent app launches skip the OAuth flow. Implementation via `expo-local-authentication` with credentials/tokens stored in `expo-secure-store`. Enabling is user-initiated (toggle in app settings or post-login prompt); disabling revokes the stored credential. Fallback path: biometric failure or unenrolled device falls back to the normal sign-in flow. Google OAuth itself (Task 22) is unchanged — biometrics gate access to the stored session, they do not replace it.
- **Scope**: In: biometric capability detection, enable/disable toggle, secure token storage, unlock gate on app launch, graceful fallback. Out (explicitly): passcode-only fallback beyond what the OS provides, replacing OAuth, desktop/web behavior.
- **Files**:
  - ADD dependency: `expo-local-authentication` (+ `expo-secure-store` if not already present)
  - MODIFY: `mobile/app.json` (Face ID usage description — same permission-string discipline Task 40's review enforced)
  - CREATE: biometric unlock gate component (app-launch guard) + settings toggle
  - MODIFY: mobile auth/session storage to persist refresh material in secure storage
- **Acceptance Criteria**:
  - [ ] After enabling biometrics and relaunching, app presents the biometric prompt before any authenticated screen; on success the user lands signed-in
  - [ ] Failing biometric auth (or unenrolled device) falls back to the normal sign-in flow without crashing or dangling session state
  - [ ] Disabling the toggle removes stored secure-session material
  - [ ] `npx tsc --noEmit` + `npx expo lint` pass; app.json permission strings present
- **Testing**: none automated — Expo Go validation per Tasks 22/40 convention (biometrics can't be exercised in CI); noted honestly in the summary.
- **Dependencies**: Task 22 (mobile scaffold + auth), Task 40 (mobile chrome parity).

---

### Task 46: Personalized Prediction Engine — Tier-Based Model + Rules Gating

- **Description**: **Fully specified 2026-09-02 (Amendment 7).** The prediction report (Task 33's engine + web/mobile Prediction screens) becomes **tier-personalized**: the generated report is composed from (a) the rules added by admins via the rules engine, and (b) a generic Gemini-generated narrative — and WHICH Gemini model + WHICH rules apply depends on the user's subscription tier:
  - **Premium users**: Gemini **Thinking model**; the prompt's rules context includes only rules **marked for premium users** (rule-tier flag already exists on the Rule model from Task 19's tiered-rules work — verify exact field/semantics in `backend/app/models/rule.py`).
  - **Free users**: Gemini **instant/lite model**; rules context includes only rules **marked for free users**.
  - Both tiers: the report remains grounded in the real transit forecast (Task 33's `transit_forecast.py`) + chart summary + applicable admin rules — the tier changes model choice and rule visibility, not the underlying astro math. `GEMINI_API_KEY` stays backend-only; the server routes tier-appropriate requests.
- **Scope**: In: backend prediction pipeline tier branch (model selection + rules filtering by rule tier), prompt assembly changes, response marker (`"engine": "premium_thinking" | "free_lite"` or equivalent), frontend/mobile display of the tier basis, tests. Out (explicitly): changing quota consumption (Task 42's per-feature config governs rates); changing the rules-engine evaluation itself; new endpoints.
- **Files**:
  - MODIFY: `backend/app/services/prediction_service.py` (tier branch: model + rules filter)
  - MODIFY: `backend/app/services/ai_provider.py` (expose the thinking-tier model alongside the existing flash default, if not already parameterized)
  - MODIFY: `backend/app/routers/prediction.py` (pass tier; extend response payload)
  - MODIFY: web `frontend/` Prediction view + `mobile/app/(tabs)/kundlis/[id]/predictions.tsx` (surface the tier basis / model label where the report renders)
- **Acceptance Criteria**:
  - [ ] Premium users' reports are generated with the thinking model and include only premium-marked rules in the context; free users' reports use the lite model and free-marked rules
  - [ ] Response payload marks which engine/tier produced the report, and the UI surfaces it
  - [ ] Quota consumption continues via Task 42's per-feature config (prediction rate), unchanged flow otherwise
  - [ ] Rules with no tier marking resolve sensibly (defined behavior — e.g. visible to both — documented in code and tests)
  - [ ] Backend pytest covers both tiers incl. model-choice and rules-filter assertions; frontend jest + mobile tsc/lint pass
- **Testing**: backend pytest with tier fixtures (free/premium × rules-marked-free/premium/unmarked); verify prompt-construction receives the correct filtered ruleset (mock the provider); frontend jest for display; mobile Expo Go per convention.
- **Dependencies**: Task 33 (prediction engine), Task 19 (tier field), Task 30 (AI provider), Task 42 (per-feature quota config).

### Amendment 1 — 2026-08-15: Mobile app, Free/Premium tiers, AI assistant placeholder added

**What changed:**
- Added 6 new tasks (19–24) covering: schema migration for subscription/tier (Task 19), subscription enforcement API (Task 20), pricing/upgrade UI web (Task 21), Expo mobile scaffold + auth + chart (Task 22), mobile rules + AI placeholder (Task 23), admin subscription management (Task 24)
- Total task count: 18 → 24
- Task 18 dependencies updated: now also depends on Tasks 19–24 being in place before final deployment docs are complete (README must document mobile setup and env vars)
- Chunk plan updated: Chunk E (admin + deploy) now includes Tasks 19–24

**Why:**
- User requested mobile app (Expo), Free/Premium subscription tiers with 5-kundli limit, tiered admin rules, rule description field (condition tree hidden from users), pricing placeholder UI, and AI assistant placeholder with token system
- All decisions locked in discussion: Expo React Native for mobile, focused mobile feature set (no rule builder on mobile), Subscription table for tier state, tier field on Rule model, separate description field on Rule, AI provider TBD

---

### Amendment 2 — 2026-08-16: Task 11 frontend token-minting mechanism replaced (Auth.js session format reverted)

**Trigger:** Escalation from Task 11's review (`task-summaries/task-11-review-iter-1.md`, iteration 1, verdict ESCALATE). The reviewer found that Task 11's frontend-side auto-fix — overriding Auth.js's `jwt.encode`/`jwt.decode` in `frontend/auth.config.ts` (new `frontend/lib/jwt.ts`) to switch every user's session token from Auth.js's default encrypted JWE to a plain HS256-signed JWS — was a security-relevant, application-wide change that reached back into Task 9's already-approved config, removed confidentiality from every session token (exposing `role`, notably ADMIN status, to anything with token/log access), and foreclosed on a materially less invasive alternative that was never surfaced for a decision.

**Decision:** Mint a separate, short-lived HS256-signed JWT server-side (from the already-decrypted Auth.js session) specifically for `Authorization: Bearer` calls to FastAPI. Auth.js's own session cookie stays exactly as Task 9 left it — the default encrypted JWE, unmodified. The already-committed `frontend/lib/jwt.ts` and the `jwt: { encode, decode }` addition to `frontend/auth.config.ts` (commit `23a8df6`) are reverted. `backend/app/auth.py`'s verification logic is confirmed to need no change — it only ever assumed a valid HS256 JWS signed with the shared secret, never anything about how that JWS was minted.

**Tasks affected:**
- **Task 11** — rewritten. Backend-side deliverables (`backend/app/auth.py`, `backend/app/routers/chart.py` dependency ordering, `backend/tests/test_auth.py`) are preserved as already-correct groundwork requiring no further changes. Frontend-side deliverables are replaced: revert `frontend/lib/jwt.ts` and the `auth.config.ts` override, add a new shared helper `frontend/lib/backend-token.ts` that mints the short-lived backend-facing JWT from the current session.
- **Task 12** — updated to make explicit that its `/api/chart/[id]` proxy route (now listed under Files, previously implicit in the acceptance criteria only) obtains its FastAPI bearer token from Task 11's new `frontend/lib/backend-token.ts` helper rather than forwarding Auth.js's session token directly.
- **Task 16** — one acceptance criterion's wording corrected for consistency ("forward the Authorization header ... using the session JWT" → using a token minted by `frontend/lib/backend-token.ts`); no scope change, since Task 16 was already going to add FastAPI-calling proxy routes and needed the same bearer-token mechanism as Task 12.
- No other tasks changed. Task 10's kundli API routes were reviewed as part of this replan and confirmed to call only the unauthenticated FastAPI `/geocode` endpoint — they require no changes, though `frontend/lib/backend-token.ts` is placed in the shared `frontend/lib/` module specifically so they (or any future authenticated backend call) can adopt it later without relocation.

---

### Amendment 3 — 2026-08-20: Chunk G added (visual identity, 5 new real-feature screens, permanent studio chrome, mobile parity); AI assistant placeholder superseded; NFR #7 revised for Export Dossier

**Trigger:** Human-supplied reference UI prototype (`CoffeeWithAstroGeminiUI`, a Vite+React "wireframe studio" with mock data) established a target visual identity and 6 conceptual screens beyond the original requirements, plus a set of "studio chrome" tooling (theme switcher, fidelity toggle, Spec Inspector, Design System modal, Export Dossier). This is a human-initiated scope expansion, not an escalation from a task review.

**Decision:** Per explicit, locked human instructions:
1. Four of the reference app's screens — Daily Brew, Coffee Cup Reader, Synastry, Barista Chat — are built as real functional features with real backend logic, not static mockups. The Prediction Engine screen is scoped in as a fifth new real-feature screen (a default resolution, not separately named in the original instruction, documented in the Architecture Decisions addendum above).
2. All "studio chrome" (theme switcher, fidelity toggle, Spec Inspector overlay, Design System modal, Export Dossier modal) is kept as a permanent, real product feature — not stripped as dev-only tooling.
3. Existing kundli-making, rule-building, and rules-display functionality (Tasks 1–17's backend wiring) is preserved exactly; only its visual presentation is reskinned (Task 26). No underlying kundli/chart/rule logic is replaced or rebuilt.
4. Added as new tasks (25–40) appended to this plan, going through the same per-task engineer/reviewer review loop as Tasks 1–24.

**Specific reconciliations resolved by this amendment:**
- **AI assistant placeholder (Task 23) vs. Barista Chat**: Task 23's mobile "AI Chart Assistant" placeholder (`mobile/app/(tabs)/kundlis/[id]/ai-chat.tsx`, canned "AI integration coming soon" replies) was already tracked in requirements as the eventual home for real AI chat. Rather than rewriting Task 23 retroactively, the real implementation is delivered as new work: Task 30 (shared Gemini provider + quota engine), Task 31 (backend `POST /ai/chat`), Task 32 (the first web-side chat surface — Task 23's placeholder had no web equivalent), and Task 40 (swaps Task 23's mobile placeholder response logic for a real call to Task 31, preserving its existing counter/balance UI). Task 23 itself is left as originally written and is not amended — it is superseded in effect by Task 40, not rewritten in place, so its task-summary remains an accurate historical record of what was actually built at that point in sequence.
- **NFR #7 ("no PDF export") vs. Export Dossier (Task 36)**: The original requirements' non-functional constraint ruling out PDF export is revised. Task 36 introduces an Export Dossier feature (Markdown dossier + copy-to-clipboard + browser print-to-PDF via `window.print()`) at the human's explicit direction that all reference-app chrome, including Export Dossier, ships as a real permanent feature. This is deliberately implemented via the browser's native print pipeline — the same low-risk approach the reference prototype itself uses — rather than introducing a new PDF-generation dependency, keeping the revision as narrow as possible: NFR #7 is relaxed specifically for this user-triggered, client-side, dependency-free export path, not opened up to a general PDF-generation subsystem.

**Tasks affected:**
- Added: Tasks 25–40 (this entire chunk). Total task count: 24 → 40.
- Modified: Task 18's `Dependencies` line extended to include the terminal tasks of this chunk (Tasks 29, 32, 35, 37, 38, 40) alongside the already-pending Tasks 19–24, so final deployment documentation covers every chunk's environment variables and setup steps (notably `GEMINI_API_KEY` from Task 30).
- Not modified: Task 23 (see reconciliation above — superseded in effect by Task 40, not rewritten).
- Chunk plan updated: this work is tracked as Chunk G (Visual Identity, New Experience Screens, Studio Chrome, Mobile Parity), inserted after Chunk F (Tasks 19–24) in file order but with several tasks' `Dependencies` pointing back into Chunks A–F (Tasks 6, 8, 9, 10, 11, 12, 13, 15, 16, 20, 21, 22, 23) rather than starting a clean dependency chain from Task 24 — this chunk reskins and extends existing surfaces rather than building on a green field.

**Open question, resolved 2026-08-21:** Task 37's admin-gating of the fidelity toggle and Spec Inspector was raised as an open question (default resolution, not a locked decision). The human confirmed: admin-gate both, restricted to the `ADMIN` role, not end-user-facing. Task 37's own text has been updated to reflect this as a locked decision.

---

### Amendment 4 — 2026-08-22: Placeholder task added for future private ops admin UI

**Trigger:** The human stated they have already added an `admin` folder intended to be reachable only over a private/restricted network path, distinct from Task 17's role-gated `/admin` panel, with two intended tabs — a rule builder (including verification against saved birth charts) and a deployment-management surface for the backend/frontend/mobile apps. The human explicitly asked for only a placeholder task to be recorded now, with detailed requirements to be gathered later: *"for now just add this task. later after everything is done we can go through the requirements of this again."*

**Decision:** Added Task 41 as a deliberately under-specified placeholder — no acceptance criteria, files, network-restriction mechanism, or deployment tooling decided. Not scheduled for implementation as part of the current task sequence; will be replanned once Tasks 18–40 are complete and full requirements are gathered from the human.

**Tasks affected:**
- Added: Task 41 (placeholder only). Total task count: 40 → 41.
- No existing tasks modified — Task 41 has no confirmed dependency relationship yet to Task 16 (rule evaluation) or Task 17 (existing role-gated admin panel); that relationship is itself one of the open questions deferred to replanning.

---

### Amendment 5 — 2026-08-22: Placeholder task added for "Barista Astro AI" credit-based mobile chat

**Trigger:** The human asked for a mobile-only in-app AI chat feature, branded "Barista Astro AI", backed by the Gemini Flash model, with a credit system (100 free credits initially, then purchasable in 3-4 pack tiers, e.g. a bonus-credit tier like "buy 1000, get 10% free"), covering both birth-chart-specific and general astrology questions, with a configurable credit-to-question/chat mapping. The human explicitly deferred detail: *"once this task starts we can discuss it more in details."*

**Decision:** Added Task 42 as a deliberately under-specified placeholder — no pricing tiers, credit-mapping mechanism, or UX decided. Flagged, but did not resolve, a significant open question: this plan already has an unimplemented "Barista Chat" AI lineage (Task 30's Gemini provider + quota helper, Task 31's backend endpoint, Task 32's web UI, Task 40's mobile swap) using a different quota model (10 free questions, then flat 1:1 token deduction) under a near-identical name. Whether Task 42 replaces/rebrands, extends, or runs alongside that existing lineage on mobile is explicitly left open for the human to resolve during replanning, not assumed here.

**Tasks affected:**
- Added: Task 42 (placeholder only). Total task count: 41 → 42.
- No existing tasks modified — Tasks 30/31/32/40 are unchanged; their possible relationship to Task 42 is the open question deferred to replanning.

---

### Amendment 6 — 2026-09-01: Tasks 41/42 fully specified from placeholder status; Task 43 payment placeholder added

**Trigger:** Implementation phase reached Tasks 41/42 (the two placeholders from Amendments 4/5). Per the established convention for placeholders, requirements were gathered from the human before implementation, via structured questions on both tasks.

**Task 41 decisions (human-locked):**
1. The ops UI is an **extension of the existing role-gated `/admin` panel**, not a separate app (the Amendment 4 "distinct security model" premise is retired).
2. The "private/restricted network" requirement is enforced by the existing `ADMIN` role gate **plus documentation only** — no IP-allowlist middleware, no private deployment. A runbook (`docs/admin-runbook.md`) covers optional IP-allowlist / VPN / reverse-proxy patterns.
3. The deployment tab is **links + runbooks** for Railway/Vercel/EAS — no deploy triggering, no stored provider tokens.
4. The untracked `admin/` scaffold is **merged into the repo** (as reference-only material, secret-swept, under `reference/admin-scaffold/`).

**Task 42 decisions (human-locked):**
1. "Barista Astro AI" is the **rebrand + extension of the existing Barista Chat lineage** (Tasks 30/31/32/40) — the Amendment 5 open question is resolved in favor of extension; no distinct second chat feature is built.
2. Free-tier limit becomes configurable (default X=10, replacing the hardcoded `FREE_QUESTIONS_LIMIT`).
3. **Per-feature credits-per-use config** for chat / prediction / coffee-reading (defaults 1, preserving current behavior).
4. Chat gains **Instant vs. Thinking modes**: Thinking is premium-only, routes through the backend with the Gemini key, and augments the prompt with the user's stored rules-engine context alongside the chart summary for personalized results. Charging remains subscription-token-based, with a token **top-up** path via simulated credit packs.
5. Credit packs are **simulated** (e.g. 500 / 1000 (+10%) / 5000 (+20%)), available on **both web and mobile**; real payment integration is deferred to a new placeholder.

**Tasks affected:**
- Rewritten: Task 41 (placeholder → fully specified implementation task), Task 42 (placeholder → fully specified implementation task).
- Added: Task 43 (payment placeholder). Total task count: 42 → 43.
- No other tasks modified. Tasks 30/31/32/40 are extended by Task 42 but not rewritten.

---

### Amendment 7 — 2026-09-02: Five new human requirements → Tasks 42 amended, 44/45/46 added

**Trigger:** At the session pause after Task 41's approval, the human supplied five new requirements verbatim. Grouped by the orchestrator as: one amendment to the already-specified Task 42, two new tasks, and one new task — recorded here as Amendment 7.

**The five requirements (human's words, condensed):**
1. "Barista Astro AI will be on mobile only, no chat on web ui."
2. "in barista ai free chat also will be limited to some Y numbers only. lets keep that to 10 now, and after that ask user to either subscribe or buy tokens. so free user can also take tokens but that will be only valid for instant answer model and not thinking model. thinking model is only for premium user."
3. "Admin ui will be used for rules and manage the deployments and will be locked via admin user name and password."
4. "mobile app will also have normal biometric login as well"
5. "when we show prediction to user the report generated will be based on rules we add and generic predictor using our gemini key... personalized prediction based on free tier user vs premium user. premium user we will use gemini thinking model which along with its analysis will go through admin added rules marked for premium user. for free user gemini instant/lite model with admin added rules for free user."

**Grouping decisions:**
- Req 1 + Req 2 → **Task 42 amended** (was already fully specified in Amendment 6 on 2026-09-01): chat becomes **mobile-only** (web Barista Chat surface from Task 32 removed; backend `POST /ai/chat` stays — mobile calls it directly), free chat allowance Y=10 configurable, free users may buy (simulated) token packs that are valid **for Instant only**, Thinking remains **premium-only even with a positive token balance**.
- Req 3 → **Task 44 added** (Admin UI username/password lock, layered on top of the ADMIN role gate for every /admin page + admin API proxy).
- Req 4 → **Task 45 added** (mobile biometric login: `expo-local-authentication` + `expo-secure-store`, user-enabled toggle, fallback to normal sign-in).
- Req 5 → **Task 46 added** (tier-personalized prediction: premium → Gemini Thinking + premium-marked rules; free → Gemini instant/lite + free-marked rules; response engine marker surfaced in UI).
- Task 43 (payments placeholder) unchanged.

**Tasks affected:**
- Amended: Task 42 (mobile-only + free-tier buy-tokens nuance).
- Added: Tasks 44, 45, 46. Total task count: 43 → 46.
- No other tasks modified. Task 32's web chat surface is explicitly marked removed-by-Task-42 rather than rewritten.

---

## Confidence

| Dimension | Level | Rationale |
|-----------|-------|-----------|
| Scope definition | High | All 40 tasks are fully scoped with acceptance criteria. Mobile, subscription, AI placeholder, and Chunk G's reskin/new-screens/chrome/security scope are each clearly bounded, with an explicit reskin-vs-rebuild file boundary (Task 26) and one open question flagged rather than silently decided (Task 37's admin-gating). |
| Feasibility | Medium | Core risk unchanged: KP table accuracy and ephemeris math. Mobile adds Expo Auth Session Google OAuth complexity on iOS. Chunk G adds a genuinely new feasibility question: the Google Gemini `google-genai` SDK integration (Task 30) is unverified against this codebase (no existing AI provider dependency), though the graceful local-fallback pattern bounds the blast radius if the live API proves unreliable in CI/local dev. |
| Estimation risk | High | Task 34 (Coffee Cup Reader's real vision-model image upload/analysis) is the single highest-variance new item — multipart upload validation, vision-model prompt design, and non-persistence guarantees are all new territory for this codebase. Tasks 39–40 (mobile parity for theming, 3 new native screens, and swapping Task 23's AI placeholder for a real call) compound Tasks 22–23's already-flagged Expo variance. Task 26 (web reskin across 4 existing feature areas) is comparatively low-variance since it is presentation-only with existing regression tests as a safety net. |
