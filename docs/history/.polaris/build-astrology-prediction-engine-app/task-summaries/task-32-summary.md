# Task 32 Summary — Web UI: Barista Chat Screen

## What was implemented

The web Barista Chat page (per-kundli), mirroring the Task 29 Daily Brew architecture: Server Component auth/ownership guard → client orchestrator → state hook → Next.js proxy route → FastAPI `POST /ai/chat` (Task 31).

- `frontend/app/dashboard/kundlis/[id]/barista-chat/page.tsx` — Server Component: session redirect, collapsed `notFound()` for missing/non-owned kundli (identical pattern to Daily Brew page), renders header + `ChatInterface`.
- `frontend/app/api/ai/chat/route.ts` — POST proxy to FastAPI `/ai/chat`. Mints the backend JWT via `getBackendToken(session)` (`frontend/lib/backend-token.ts`); 401 if no token, never forwarding the Auth.js session token. Validates `kundli_id`/`message` (422), forwards `conversation_history` when present. Upstream status codes (402/403/404/422/502) pass through verbatim so the client can react — most importantly the 402 `quota_exhausted`.
- `frontend/components/ai/ChatInterface.tsx` — client orchestrator: message list (user/assistant bubbles), loading indicator while sending, input + Send form, `QuotaCounter`, and `TokenPurchaseModal` (Task 21, reused as-is via its `{isOpen, onClose}` API). On a 402 response the modal opens instead of an error. A manual "Buy tokens" link is also present.
- `frontend/components/ai/QuotaCounter.tsx` — displays free questions remaining and token balance, updated from each response's `{free_questions_remaining, token_balance}`; renders nothing until first quota data arrives.
- `frontend/hooks/useBaristaChat.ts` — chat state hook (pattern of `useDailyBrew`/`useChart`): append-only messages, sending flag, quota state, `sendMessage` returning a discriminated outcome (`success` | `quota_exhausted` | `error`) so the orchestrator can open the purchase modal on 402 rather than render an error. Passes prior turns as `conversation_history`.
- `frontend/app/dashboard/kundlis/[id]/page.tsx` (MODIFIED) — added a "Barista Chat" nav link in the existing button row (Daily Brew/Synastry added identical links in Tasks 29/27; kept consistent, minimal).

## Acceptance criteria verification

- **Message append + loading + real reply**: `ChatInterface` appends the user message optimistically, shows `data-testid="chat-loading-indicator"` while `sending` is true, then appends the assistant reply from `POST /api/ai/chat`. Verified by code walkthrough; full interactive verification requires a running backend + AI provider (GEMINI_API_KEY or fallback), consistent with plan.md's "testing: none" for this task.
- **QuotaCounter updated from responses**: quota state is set from each success response's `free_questions_remaining`/`token_balance` in `useBaristaChat` and rendered by `QuotaCounter`. Confirmed.
- **402 → TokenPurchaseModal opens**: `useBaristaChat` returns `{kind: "quota_exhausted"}` on HTTP 402; `ChatInterface.handleSend` opens the modal and returns without setting an error. Confirmed.
- **Bearer via backend-token.ts**: proxy route calls `getBackendToken(session)` and sets `Authorization: Bearer ${token}`; returns 401 without minting if no session. Confirmed.

## Verification run

- `npx tsc --noEmit` — clean.
- `npm test` (Jest) — 28 suites / 186 tests passed.
- `npm run build` — compiled successfully; `/dashboard/kundlis/[id]/barista-chat` appears in the route manifest.

## Deviations from plan

- Added one file not in the plan's list: `frontend/hooks/useBaristaChat.ts`. The codebase convention (Tasks 25–29) puts client data logic in `frontend/hooks/use*` hooks, so chat state follows that pattern instead of living inside the component. No approach change.
- Added a "Barista Chat" link on the kundli detail page. Plan.md's Task 32 files list didn't include it, but Tasks 27/29 established the nav-link-on-detail-page pattern and the dispatch permitted it for consistency. Minimal (one `Link`).

## Out-of-scope notes / follow-ups (not acted on)

- The proxy accepts `conversation_history` from the client as-is; FastAPI's Pydantic schema validates shape, and ownership/quota are enforced server-side, so this is safe — but a future hardening pass could cap history length client-side to bound request size.
- `TokenPurchaseModal` is the Task 21 placeholder ("Coming soon" on Buy) — real purchase is Task 40+ scope; wired in unchanged as instructed.
- No tests added, per plan.md ("none — UI-only"); the backend quota/chat logic is unit-tested in Task 31's suite.
