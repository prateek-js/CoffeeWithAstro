# Task 32 Review (iter 1) — Web UI: Barista Chat Screen

Commit reviewed: `adfe759` — "Add Task 32: web Barista Chat screen with quota counter and purchase modal"

## Verdict
APPROVE

## Summary
The implementation matches plan.md Task 32 closely. All four acceptance criteria are satisfied by code inspection; the two extra files (`frontend/hooks/useBaristaChat.ts`, nav link on the kundli detail page) are consistent with the established Task 27/29 patterns, not scope creep. No backend files were touched. TypeScript compiles clean and the full Jest suite passes (verified independently, not from the engineer's claims).

## Verification
- TypeScript: `npx tsc --noEmit` — PASS (exit 0, no output)
- Jest: `npm test` — PASS (28 suites / 186 tests)
- Build: not re-run (summary claims clean build; tsc + jest cover the changed code; risk negligible)

## Acceptance Criteria Check
1. **Message append + loading + reply** — MET. `ChatInterface.handleSend` → `useBaristaChat.sendMessage` appends the user message before the fetch, `sending` drives `data-testid="chat-loading-indicator"`, and the assistant reply from `POST /api/ai/chat` is appended on success. (frontend/components/ai/ChatInterface.tsx, frontend/hooks/useBaristaChat.ts)
2. **QuotaCounter** — MET. `useBaristaChat` sets quota state from each success response's `free_questions_remaining`/`token_balance`; `QuotaCounter` renders both and returns null until data arrives. (frontend/hooks/useBaristaChat.ts:100-105, frontend/components/ai/QuotaCounter.tsx)
3. **402 → TokenPurchaseModal** — MET. `sendMessage` checks `response.status === 402` *before* the generic `!response.ok` branch and returns `{kind: "quota_exhausted"}`; `ChatInterface` opens the modal and skips setting an error. The user's message stays in the list, which is reasonable. (frontend/hooks/useBaristaChat.ts:82-84, frontend/components/ai/ChatInterface.tsx:41-46)
4. **Bearer via backend-token.ts** — MET. The proxy calls `getBackendToken(session)` and sets `Authorization: Bearer ${token}`; returns 401 without minting when there is no session; the Auth.js session token is never forwarded. (frontend/app/api/ai/chat/route.ts:44-47)

## Additional checks
- **Error status propagation** — proxy returns `NextResponse.json(data, {status: upstreamResponse.status})`, so 402/403/404/422 pass through verbatim; unreachable upstream maps to 502. Client maps 401/403/404 to specific messages. Correct.
- **Ownership guard** — page.tsx mirrors the Daily Brew page exactly: `redirect("/signin")` without session, collapsed `notFound()` for missing/non-owned kundli. Consistent with Task 25/29 pattern.
- **Backend untouched** — commit touches only `frontend/**`. In scope.
- **Extra files** — `useBaristaChat.ts` matches the existing `useDailyBrew`/`useChart`/`useSynastry` hook convention; nav link matches the Daily Brew/Synastry links on the detail page. Both reasonable.
- **TokenPurchaseModal reuse** — wired via its existing `{isOpen, onClose}` API, unchanged.

## Findings

### Critical
None.

### Important
None.

### Suggestions (non-blocking)
- **frontend/hooks/useBaristaChat.ts:82-84**: On 402 the response body is discarded. If the backend's 402 payload carries the final `token_balance`/`free_questions_remaining` (Task 31's shape may include it), updating quota state here would keep the counter accurate after exhaustion instead of leaving a stale pre-exhaustion value on screen. Cosmetic only — the purchase modal is the primary response.
- **frontend/app/api/ai/chat/route.ts:60-63**: `conversation_history` is forwarded as an unbounded client-controlled array. Pydantic validates shape and ownership/quota are enforced server-side, so this is safe today, but a client-side cap (e.g. last N turns) would bound request size. Already noted by the engineer as a follow-up.
- **frontend/hooks/useBaristaChat.ts:60-63**: `sending` in the `useCallback` dependency array recreates the callback each send; harmless, but the guard could read state via a ref to keep the callback stable. Pure style.
