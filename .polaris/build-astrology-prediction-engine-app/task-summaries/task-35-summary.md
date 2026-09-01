# Task 35 Summary — Web UI: Coffee Cup Reader Screen

**Status:** DONE
**Commit:** `f7178a2ab190ca6820767866ed54f1bb338903e8`

## What was implemented

The web Coffee Cup Reader page (per-kundli), following the established per-kundli page pattern (Server Component auth/ownership guard → client orchestrator → hook → Next.js proxy route):

- `frontend/app/dashboard/kundlis/[id]/coffee-reader/page.tsx` — Server Component: `auth()` redirect to `/signin` if no session; single collapsed `notFound()` for both "kundli missing" and "not owner" (mirrors barista-chat/predictions pages).
- `frontend/components/coffee/CoffeeReaderView.tsx` (client orchestrator, in the plan's scope per the pattern) — owns `useCoffeeReading` state, renders uploader, submit button, loading state, result, quota counter, error, and the `TokenPurchaseModal`.
- `frontend/components/coffee/ImageUploader.tsx` — client-side validation BEFORE submission: rejects non-JPEG/PNG and files >5MB (constants mirror Task 34's server limits). Supports file picker, drag-and-drop (highlighted dropzone), and camera capture via a second `<input accept="image/jpeg,image/png" capture="environment">` inside a "Take photo" label. Shows an image preview (object URL, revoked on replace/clear) with filename and a "choose a different image" reset.
- `frontend/components/coffee/CoffeeReadingResult.tsx` — renders the `{symbol, meaning}` list and the summary. The backend's degradation marker (FALLBACK_MARKER prefix on the summary string) is rendered as-is so degraded output stays visible.
- `frontend/hooks/useCoffeeReading.ts` — mirrors `useBaristaChat`: POSTs multipart `FormData` (`kundli_id` + `image`) to `/api/coffee-reading`; maps 402 to a `quota_exhausted` outcome (no generic error), 422/401/403/404 to friendly messages, stores `{symbols, summary}` + quota state from `{free_questions_remaining, token_balance}`.
- `frontend/app/api/coffee-reading/route.ts` — proxy route: mints the backend JWT via `getBackendToken(session)` (never forwards the Auth.js session cookie), passes the `FormData` body straight through as multipart with the `Authorization: Bearer` header — the image is never unpacked into JSON or base64-buffered. Local 422 only when the body isn't parseable multipart / missing `kundli_id` or file; all upstream statuses (402/403/404/422) pass through verbatim.
- `frontend/app/dashboard/kundlis/[id]/page.tsx` — added a "Coffee Reader" nav link matching the existing Daily Brew / Synastry / Barista Chat link pattern.

## Acceptance criteria verification

- **Client-side 5MB/JPEG-PNG rejection before submission** — `ImageUploader.acceptSelected` checks `candidate.type` against `["image/jpeg","image/png"]` and `candidate.size > 5*1024*1024` and refuses to set the file; verified by code inspection (no test required per plan).
- **Preview before submission** — object-URL preview rendered inside the dropzone once a valid file is accepted; plus drag-and-drop and `<input capture="environment">` camera option. Verified by code inspection.
- **Multipart proxy with bearer token, no JSON buffering** — `route.ts` mints the token via `frontend/lib/backend-token.ts`, re-forwards the parsed `FormData` as the fetch body (multipart passthrough). Verified by code inspection; `npx tsc --noEmit` passes.
- **Success renders symbols+summary; 402 opens token-purchase flow** — `CoffeeReaderView` calls `readCup`; a `quota_exhausted` outcome opens Task 21's `TokenPurchaseModal` (`isOpen`/`onClose` props, same as ChatInterface). Verified by code inspection.

## Verification

- `npx tsc --noEmit` — pass (no output)
- `npm test` — 28 suites / 186 tests pass
- `npm run build` — succeeds; `/dashboard/kundlis/[id]/coffee-reader` present in route output

## Deviations

- Added `CoffeeReaderView.tsx` (client orchestrator) beyond the plan's four listed files — this follows the repo's established page → client-orchestrator → hook pattern (Tasks 32/33) and keeps the Server Component page thin, consistent with the "client orchestrator component if the pattern calls for one" allowance in the dispatch.

## Issues / follow-ups (not fixed, with rationale)

- The 402 path does not currently refresh the displayed quota before the modal opens; the quota state shown is whatever the last successful response returned (null on first use). Same behavior exists on the Barista Chat page, so it's consistent — noted as a potential polish item, not a Task 35 gap.
- `ImageUploader`'s `<input capture>` uses `capture="environment"`; on desktop browsers that ignore `capture`, it behaves as a normal file picker, which matches the task's "on supporting devices" wording.
- No automated tests added — plan.md explicitly marks Task 35 "none — UI-only"; validation and AI logic are covered by Task 34's backend tests.
