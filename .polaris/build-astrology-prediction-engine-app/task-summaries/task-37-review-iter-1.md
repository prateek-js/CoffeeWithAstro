# Task 37 Review — Iter 1 (commit cfc669c)

## Verdict
REQUEST_CHANGES

## Summary
Task 37 studio chrome (FidelityProvider + FidelityToggle + SpecInspectorOverlay + spec-catalog) is well-built: the admin gating is genuine and verified against the real Auth.js session shape, the CSS treatment and print neutralization are correct, and all verification commands pass. One Important finding: the spec catalog cites an invented `GET /api/ai/quota` endpoint that does not exist in this codebase (quota state comes from the POST response bodies of `/api/ai/chat`, `/api/prediction`, `/api/coffee-reading`). AC 4 as written ("at least one entry per new screen") is met, but the task's verification brief requires bindings to reference real endpoints, and the overlay presents the invented endpoint to admins as fact.

## Verification
- Typecheck (`npx tsc --noEmit`): PASS (no output)
- Tests (`npm test`): PASS — 31 suites / 205 tests (matches engineer's claim)
- Build (`npm run build`): PASS — compiled, middleware bundle emitted
- Scope check: no backend files, no Task 36 feature files, `.polaris/` untouched in cfc669c — confirmed

## Requirements Check (AC line-by-line)
- [x] **AC 1 — admin gating**: MET, verified hard. `FidelityToggle` (frontend/components/chrome/FidelityToggle.tsx:20) early-returns `null` on `status !== "authenticated" || session?.user?.role !== "ADMIN"`; `SpecInspectorOverlay` computes the same `isAdmin` and both returns `null` AND skips mounting the capture-phase click listener (frontend/components/chrome/SpecInspectorOverlay.tsx:32, 76). The session type genuinely exposes `role` to client components: `frontend/types/next-auth.d.ts` augments `Session.user` with non-optional `role: Role`, and `frontend/auth.config.ts`'s `session` callback sets `session.user.role = token.role ?? "USER"` (JWT strategy), with `jwt` callback reading the role from the DB at sign-in (`frontend/auth.ts`). The gate is a strict `=== "ADMIN"` (no loose check, no truthy fallback), and matches the exact pattern used at `frontend/app/dashboard/page.tsx:25` and `frontend/middleware.ts:27`. This is the Task 9 pattern, as required.
- [x] **AC 2 — lo-fi treatment**: MET. `FidelityProvider` sets `data-fidelity` on `<html>` in an effect (frontend/lib/fidelity-provider.tsx:90-93). `globals.css` lines 171-236 apply dashed outlines to `.lofi-target` and `[data-spec-id]` plus `content: attr(data-spec-label)` labels in lo-fi, a subtle warning outline in mid-fi, and hide labels at hi-fi. Coverage verified: `.lofi-target` is on Card, Button, Badge, SectionHeading (Task 26 primitives); `data-spec-id`/`data-spec-label` on all five screen orchestrator roots (DailyBrewView, SynastryView, ChatInterface, PredictionView, CoffeeReaderView). `--border`, `--surface-muted`, `--warning`, `--font-geist-mono` CSS variables all exist. Provider is mounted unconditionally in `frontend/app/dashboard/layout.tsx` wrapping header + children, with `min-h-screen` and the flex column preserved — no Task 21-style layout regression (build + tests confirm).
- [x] **AC 3 — spec inspector click-to-inspect**: MET. Capture-phase document click listener resolves `closest("[data-spec-id]")`, `preventDefault`/`stopPropagation` so links/buttons don't fire mid-inspection, panel renders inline (fixed-position dialog) — no navigation. Covered by a real interaction test (arm → click annotated descendant → panel shows Daily Brew entry).
- [~] **AC 4 — catalog entry per new screen**: Entries exist for all five screens (daily-brew, synastry, barista-chat, prediction-engine, coffee-reader) plus Card/Badge/Button primitives. AC as written is met, but see Important finding on invented API bindings.
- [x] **Print neutralization**: New `@media print` block (`globals.css` lines ~230-242) removes outlines and hides `::before` labels under `[data-fidelity]`. Task 36's print flow uses `visibility: hidden` on `body *` anyway, which hides the inspector panel/banner/badge chrome in all cases; the new block is belt-and-suspenders. No conflict found.
- [~] **localStorage lo-fi vector**: The provider is mounted unconditionally and persists fidelity to localStorage (`coffeewithastro:fidelity`), and `readStoredFidelity()` runs on mount for ALL users. A non-admin can therefore enable lo-fi via devtools localStorage edit, and an admin's lo-fi choice persists if a non-admin later uses the same browser. There is no visible control for non-admins (AC 1's "never sees either control" is satisfied — neither component renders), the treatment is purely cosmetic/local, and no data changes. The in-code comment documents this trade-off explicitly. Judged ACCEPTABLE with the note recorded here; no server state is affected and there is no client-visible control. (Suggestion-level.)

## Findings

### Critical
None.

### Important
- **frontend/lib/spec-catalog.ts:80, 94, 108**: The catalog cites `GET /api/ai/quota` as an API binding for barista-chat, prediction-engine, and coffee-reader. **This endpoint does not exist** — `frontend/app/api/ai/` contains only `chat/` (POST only, verified via grep for route exports), and no hook or component ever fetches `/api/ai/quota` (grep across `frontend/` returns only spec-catalog itself). Quota state is populated exclusively from the POST responses of `/api/ai/chat`, `/api/prediction`, and `/api/coffee-reading` (`useBaristaChat.ts:71`, `usePrediction.ts:55`, `useCoffeeReading.ts:66`). All other catalog bindings verified real: `GET /api/daily-brew/[kundliId]`, `GET /api/kundli`, `POST /api/synastry`, `POST /api/prediction`, `POST /api/ai/chat`, `POST /api/coffee-reading` all exist as routes and are fetched by the corresponding hooks. Fix: correct the three binding strings to describe the actual mechanism (quota derived from the chat/prediction/coffee-reading POST response bodies), or describe the Task 31 backend quota endpoint if the intent was to reference the upstream FastAPI quota (in which case the label should name the backend route, not a nonexistent Next.js proxy).

### Suggestions
- **frontend/components/chrome/SpecInspectorOverlay.tsx:117-122**: The inspecting banner is `fixed inset-x-0 top-0 z-[100]` and will overlay the dashboard header's left area while inspecting; harmless since inspection is transient, but a `top-0` banner overlapping the header means the header controls (including the Cancel-carrying banner's own page context) are obscured during inspect mode. Cosmetic, admin-only.
- **frontend/lib/fidelity-provider.tsx:88-93**: `writeStoredFidelity` runs on every mount (including initial hi-fi), writing the default to localStorage on first visit for every user. Harmless but slightly noisy; could skip writing when value === stored value. Non-blocking.
- **frontend/components/chrome/FidelityToggle.tsx:35**: Template-literal className concatenation here and in SpecInspectorOverlay is consistent with the existing house style (ThemeSwitcher), so no change needed — noting for consistency only.
- **Tests**: The 9 tests in `FidelityToggle.test.tsx` are genuine: `useSession` is mocked with session shapes matching the real Auth.js session type (`{ user: { id, role } }`, statuses `authenticated`/`loading`/`unauthenticated`), non-admin renders are asserted as null-render (not just visibility), and the interaction test exercises the real capture-phase click path and catalog rendering. No test-proves-nothing concern.

## Summary of claims vs reality
1. Admin gating with real `session.user.role` — VERIFIED CORRECT (type augmentation + session callback confirmed).
2. Lo-fi CSS + annotations coverage + provider mount — VERIFIED; localStorage devtools vector exists but is control-less and cosmetic — noted as acceptable.
3. Inspector + catalog per screen — VERIFIED except the invented `GET /api/ai/quota` bindings (Important).
4. 9 tests asserting null-render/render with realistic session shapes — VERIFIED.
5. Print neutralization, scope containment, 31/205 test claim — ALL VERIFIED.
