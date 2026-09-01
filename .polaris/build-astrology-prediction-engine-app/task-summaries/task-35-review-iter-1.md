# Task 35 Review — Web UI: Coffee Cup Reader Screen (iter 1)

**Commit:** `f7178a2` · **Files:** 7 created/modified, +585 lines

## Verdict

APPROVE

## Summary

The Coffee Cup Reader screen implements all four acceptance criteria correctly and matches the house pattern from Tasks 32/33 (page → client orchestrator → hook → proxy route). The documented deviations (CoffeeReaderView, useCoffeeReading, nav link) follow the established pattern exactly and are not scope creep. Full verification re-run: tsc clean, 28 suites / 186 tests pass, production build succeeds with the route present. No Critical or Important findings.

## Verification

- Tests: PASS — 28 suites / 186 tests (re-run independently)
- Typecheck: PASS — `npx tsc --noEmit` clean (re-run)
- Lint: NOT_RUN (not part of task's stated verification; tsc+build clean)
- Build: PASS — `npm run build` compiled successfully; `/dashboard/kundlis/[id]/coffee-reader` present in route output (re-run)

## Requirements Check (plan.md Task 35)

- [x] **AC1 — Client-side 5MB / JPEG-PNG rejection before submission, matching Task 34:** `ImageUploader.acceptSelected` (frontend/components/coffee/ImageUploader.tsx:42-52) checks `candidate.type` against `["image/jpeg","image/png"]` and `candidate.size > 5*1024*1024`, mirroring the backend's `MAX_IMAGE_BYTES` / `ALLOWED_IMAGE_CONTENT_TYPES` in backend/app/routers/coffee_reading.py:41-42 exactly. Rejection happens before `onImageSelected` fires, so submission is impossible with an invalid file.
- [x] **AC2 — Preview before submission; drag-and-drop; `<input capture>`:** Object-URL preview rendered inside the dropzone (ImageUploader.tsx:107-125); drag-and-drop handlers on the dropzone (lines 80-100); camera capture via `<input type="file" accept="image/jpeg,image/png" capture="environment">` "Take photo" label (lines 147-157) — matches "on supporting devices" wording.
- [x] **AC3 — Multipart proxy with minted bearer token, no JSON buffering:** frontend/app/api/coffee-reading/route.ts:31-79. Token minted via `getBackendToken(session)` (401 short-circuit if null); body is the parsed `FormData` passed directly as the fetch body — no base64/JSON transformation anywhere. The Auth.js session cookie is never forwarded; only the `Authorization: Bearer` header. Upstream statuses pass through verbatim (route.ts:78-79), so the 402 reaches the client intact.
- [x] **AC4 — Success renders symbols+summary; 402 opens purchase flow:** `CoffeeReadingResult` renders the symbol list and summary; the backend's `FALLBACK_MARKER`-prefixed summary is rendered as-is, keeping degradation visible (consistent with Task 34's contract). `CoffeeReaderView.handleSubmit` maps a `quota_exhausted` outcome to `TokenPurchaseModal` with `isOpen`/`onClose` — verified against the actual props interface in frontend/components/subscription/TokenPurchaseModal.tsx:25-28. Matches the ChatInterface (Task 32) usage.

## Additional checks

- **Page guard pattern:** coffee-reader/page.tsx is byte-for-byte consistent with barista-chat/page.tsx: `auth()` → `redirect("/signin")` → single collapsed `notFound()` for both "missing" and "not owner". This is the actual sibling pattern (barista-chat and predictions both collapse); the summary's claim is accurate. The daily-brew redirect-vs-notFound divergence is a pre-existing inconsistency outside this task's scope.
- **Error mapping in useCoffeeReading.ts:** 402 is intercepted first and returned as a dedicated outcome (lines 71-74) — not swallowed into the generic error path. 401/403/404/422 get sensible fallback messages, with upstream `error`/`detail` taking precedence. Network errors are caught and surfaced.
- **Object URL lifecycle:** revoked on replace (line 58) and on clear (line 72). No unmount revoke — see Suggestion 1.
- **Backend contract match:** hook sends `kundli_id` + `image` field names, matching FastAPI's `Form(...)`/`File(...)` parameter names; response parsing matches `CoffeeReadingResponse` (symbols/summary/free_questions_remaining/token_balance).
- **Scope:** commit touches only the 7 expected frontend files; no backend files; no `.polaris/` state. Nav link in `kundlis/[id]/page.tsx` mirrors the Daily Brew / Synastry / Barista Chat link block. Deviations are pattern-consistent, not scope creep.

## Findings

### Critical
None.

### Important
None.

### Suggestions
- **frontend/components/coffee/ImageUploader.tsx:56-61:** The object URL is created inside a `setPreviewUrl` state-updater function, and there is no `useEffect` cleanup to revoke the URL on unmount. Two consequences: (a) in React StrictMode the updater may run twice, creating a second object URL that is never revoked (dev-only leak); (b) navigating away with an image still selected leaves one blob URL unreferenced until GC. Neither leaks in production practice and it matches the pattern's simplicity bar — non-blocking.
- **frontend/components/coffee/CoffeeReaderView.tsx:34-37:** On 402, the displayed quota counter is not refreshed before the modal opens (stale/null on first use). Consistent with the Barista Chat page's behavior; already noted by the engineer as a polish item.
- **frontend/hooks/useCoffeeReading.ts:85:** The 422 fallback message hardcodes "JPEG or PNG under 5MB" — correct today since the only local 422s are malformed-multipart (caught earlier at the route) and backend file validation, but worth remembering if 422 ever carries other meanings.

## Notes

Plan.md's Task 35 spec is satisfied exactly as written. The "Testing: none — UI-only" clause is honored (no tests added; backend tests from Task 34 cover validation and AI logic).
