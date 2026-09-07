# CoffeeWithAstro — Feature & Task Ledger

> **Purpose:** a portable, self-contained log of feature tasks. Any agent (or
> human) on any computer should be able to pick up an item here and implement
> it without prior session context.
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
> Last updated: 2026-09-07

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

*(none — pick from Completed history or add a new task)*

---

## Completed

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
