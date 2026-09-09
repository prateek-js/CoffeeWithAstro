# Task 29 Summary — Web UI: Daily Brew & Synastry Screens

## What Was Implemented

Built two net-new, per-kundli dashboard screens directly against Task 25's design tokens (no separate reskin pass needed), each following the established Server Component (auth/ownership guard) + Client Component (data orchestrator) + hook + Next.js API proxy route pattern already used for the chart page (`app/dashboard/kundlis/[id]/chart/page.tsx`, `ChartTabs`, `useChart`, `app/api/chart/[id]/route.ts`).

**Daily Brew** (`/dashboard/kundlis/[id]/daily-brew`) — consumes Task 28's `GET /daily-brew/{kundli_id}`:
- Hero `RoastProfileCard` showing Sun sign, roast archetype, flavor-note pills, Moon sign/energy weather, and planetary governor (current Mahadasha/Antardasha lord).
- An "Elemental energy" card with Sun/Moon proportional bars (see Deviations — backend has no distinct numeric elemental-strength field, so these use fixed illustrative widths).
- An auspicious-hour callout card showing the current/next auspicious Hora window and the current Hora planet, with a `formatTime` helper for the ISO timestamps.

**Synastry** (`/dashboard/kundlis/[id]/synastry`) — consumes Task 27's `POST /synastry`:
- `PartnerSelector`: a `<select>` populated from `GET /api/kundli` (the current user's own kundlis only, subject kundli filtered out of the option list) plus a submit button.
- `GunaBreakdown`: renders all 8 Ashta Koota factors (Varna, Vashya, Tara, Yoni, Graha Maitri, Gana, Bhakoot, Nadi) each with score/max and a proportional progress bar (`role="progressbar"` with `aria-valuenow/min/max`), plus the total score, max score (36), and percentage. Falls back defensively to a zeroed factor if the backend ever omits one.

Both API proxy routes (`app/api/daily-brew/[id]/route.ts`, `app/api/synastry/route.ts`) resolve the Auth.js session via `auth()`, mint a short-lived backend JWT via `getBackendToken(session)` (Task 11 — never forwarding Auth.js's own session token), verify kundli ownership against Prisma before touching the backend (404 if missing, 403 if not owned — `/api/synastry` checks both kundli ids), then proxy to FastAPI with `Authorization: Bearer <token>` and pass through status/JSON. Both pages/views show a loading state while awaiting the response and a rendered error string on failure (401/403/404/generic, mirroring `useChart`'s status-code mapping).

Task 27/28's summaries were not present in `task-summaries/` (only task-28's was, and only after I'd already started); Task 27's and Tasks 24-26's contracts were confirmed by reading the backend source directly (`backend/app/schemas/synastry.py`, `backend/app/routers/synastry.py`, `backend/app/astro/synastry.py`, `backend/app/schemas/daily_brew.py`, `backend/app/routers/daily_brew.py`) and the frontend design-token/primitive source (`frontend/lib/design-tokens.ts`, `frontend/components/ui/Card.tsx`, `frontend/components/ui/Button.tsx`), all of which self-document their originating task numbers in comments.

## Files Modified

**Created:**
- `frontend/app/api/daily-brew/[id]/route.ts` — GET proxy: auth → mint backend token → ownership check → forward to `GET {API_BASE_URL}/daily-brew/{id}`.
- `frontend/app/api/synastry/route.ts` — POST proxy: auth → mint backend token → validate body → ownership check on both `kundli_id_a`/`kundli_id_b` → forward to `POST {API_BASE_URL}/synastry`.
- `frontend/components/daily-brew/RoastProfileCard.tsx` — presentational hero card (archetype, flavor notes, moon weather, planetary governor).
- `frontend/components/daily-brew/DailyBrewView.tsx` — client orchestrator using `useDailyBrew`; renders loading/error/success states, roast card, elemental-energy bars, auspicious-hour callout.
- `frontend/components/synastry/PartnerSelector.tsx` — partner-kundli `<select>` + submit form, filters out the subject kundli from options.
- `frontend/components/synastry/GunaBreakdown.tsx` — 8-factor Ashta Koota breakdown with per-factor progress bars and total score/percentage.
- `frontend/components/synastry/SynastryView.tsx` — client orchestrator using `useSynastry`; renders partner-list loading/error, `PartnerSelector`, compute error, and `GunaBreakdown` once a result exists.
- `frontend/hooks/useDailyBrew.ts` — `DailyBrewData` interface (mirrors `DailyBrewResponse`) + `useDailyBrew(kundliId)` fetch hook.
- `frontend/hooks/useSynastry.ts` — `SynastryData` interface (mirrors `SynastryResponse`) + `useSynastry(kundliId)` hook managing partner-list fetch and `computeSynastry` POST independently.
- `frontend/app/dashboard/kundlis/[id]/daily-brew/page.tsx` — Server Component: `auth()` redirect guard, collapsed `notFound()` on missing/wrong-owner kundli, renders `DailyBrewView`.
- `frontend/app/dashboard/kundlis/[id]/synastry/page.tsx` — Server Component, same guard pattern, renders `SynastryView`.

**Modified:**
- `frontend/app/dashboard/kundlis/[id]/page.tsx` — added "Daily Brew" and "Synastry" links next to the existing "Run Rules" link so the new pages are reachable from the UI (see Deviations — not in the plan's original file list).

## Verification

- **Tests**: passed. `npx jest` → 28 suites / 186 tests, all passing, no regressions. No new tests added, per the plan's explicit "Testing: none — UI-only pages consuming already-tested backend endpoints" note for this task.
- **Lint**: skipped — no linter configured in `frontend/` (`package.json` has no `lint` script, no ESLint dependency, no ESLint config files found). Manually applied the repo-agnostic `pre-check` skill's rule set (font declarations, inline styles, raw CSS, debugger statements, new console calls, hardcoded colors, `any` types, deep relative imports, unresolved TODO/FIXME) to every new/modified file by hand: no violations except one justified inline `style={{ width: ... }}` in `GunaBreakdown.tsx` for the data-driven progress-bar fill (Tailwind's static utility classes can't express a runtime-computed percentage; same category of exception as the pre-existing `RuleBuilderCanvas.tsx` inline style).
- **Typecheck**: passed. `npx tsc --noEmit -p tsconfig.json` — clean, no errors.
- **Build**: passed. `npm run build` — Next.js production build succeeded; new routes confirmed in the manifest: `/api/daily-brew/[id]`, `/api/synastry`, `/dashboard/kundlis/[id]/daily-brew` (1.77 kB), `/dashboard/kundlis/[id]/synastry` (2.48 kB).
- **Live/browser verification**: not performed. Checked for a runnable backend stack — `psql`/`pg_ctl`/`postgres` binaries are not present on PATH, and the Docker daemon is not running (`docker ps` → "Cannot connect to the Docker daemon... Is the docker daemon running?"), and no Homebrew-managed Postgres service is registered (`brew services list` has no postgres entry). Since the FastAPI backend requires a live `postgresql+asyncpg://` `DATABASE_URL`, the full stack (Postgres + FastAPI + Next.js dev server) could not be started in this environment, so the golden-path and error-state browser checks described in the task instructions were not completed. Everything else (typecheck, build, existing Jest suite) passed, and the two new proxy routes/hooks were written to mirror the exact, already-verified patterns used by the chart page's proxy route and `useChart` hook.

## Deviations

1. **Auto-fix — added navigation links.** `frontend/app/dashboard/kundlis/[id]/page.tsx` was not in the plan's Task 29 file list (only the 7 CREATE files were specified), but without a link the two new pages would be unreachable from the UI. Added "Daily Brew" and "Synastry" links styled identically to the existing sibling "Run Rules" link (pre-Task-26-reskin hardcoded classes) so the change stays minimal and consistent with its immediate neighbors rather than mixing in the newer design-token classes on an otherwise unrelated page.
2. **Design decision — "Elemental energy" bars use fixed illustrative widths.** The Daily Brew response (`DailyBrewResponse`) has no distinct numeric field for elemental/planetary strength separate from the roast/energy text fields already used elsewhere on the card. `DailyBrewView.tsx`'s Sun/Moon energy bars therefore render at fixed `w-3/4` / `w-2/3` widths as a simple proportional visualization rather than backend-driven values. This satisfies the acceptance criterion ("elemental-energy bars") without inventing new backend computation, which is out of this task's scope per the plan's own scope note.
3. **Missing prior task summaries.** `task-summaries/` had no `task-27-summary.md` (Ashta Koota synastry backend) nor `task-24/25/26-summary.md` (design tokens / reskin) at the time this task started. Compensated by reading the backend source (`schemas/synastry.py`, `routers/synastry.py`, `astro/synastry.py`) and frontend source (`lib/design-tokens.ts`, `components/ui/Card.tsx`, `components/ui/Button.tsx`) directly — all self-document their originating task numbers in comments, so the contracts were fully recoverable without needing to escalate.
4. **Unverified live browser check** (see Verification section above) — noted here as well since it's a direct consequence of environment constraints (no local Postgres, no running Docker daemon) rather than a defect in the implementation. Not treated as a blocker per the task's own explicit allowance for this scenario.
