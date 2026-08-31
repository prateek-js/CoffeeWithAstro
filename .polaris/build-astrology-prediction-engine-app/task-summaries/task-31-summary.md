# Task 31 Summary: Backend — Barista Chat Endpoint (Real AI Assistant)

## What Was Implemented
Implemented `POST /ai/chat`, the real backend for the AI Chart Assistant (requirements #36–41), following the Task 27/28 ownership-check-then-delegate pattern and Task 30's provider/quota APIs.

- `backend/app/services/chat_service.py` (NEW):
  - `get_barista_reply(kundli_id, message, conversation_history, user_id, db, now=None) -> dict` — order of operations per acceptance criteria: (1) `ai_quota.check_and_consume_quota` is called FIRST, so a 402 `quota_exhausted` short-circuits before any chart resolution or AI call; (2) the real chart is resolved via Task 8's `chart_service.generate_chart` (Placidus, natal, cached-or-computed — identical pipeline to POST /chart); (3) the system prompt is built from the **real chart summary** (Sun/Moon/Ascendant sign + degree + nakshatra/pada, current Vimshottari Mahadasha/Antardasha at `now` reusing Task 28's `_current_dasha_lords`, and the top-3 KP significator houses ranked by strength) plus the "coffee-shop astrologer barista" persona, and the user prompt serialises `{conversation_history, message}` as JSON; (4) `ai_provider.generate_text` is called; the JSON-mode `{"reply": ...}` output is parsed leniently (raw text served on non-JSON/empty responses; the Task 30 `FALLBACK_MARKER` canned text is passed through verbatim so degradation stays detectable). Returns `{reply, free_questions_remaining, token_balance}`. `now` is injectable for deterministic dasha selection (mirrors `transit_date`).
- `backend/app/schemas/ai_chat.py` (NEW) — `ChatRequest {kundli_id, message (min_length=1), conversation_history?}` with `ChatHistoryMessage {role, content}`, and `ChatResponse {reply, free_questions_remaining, token_balance}`.
- `backend/app/routers/ai_chat.py` (NEW) — POST /ai/chat: kundli existence (404) then ownership (403) via the same `kundli.user_id != user.user_id` pattern as synastry/daily-brew, then delegates to `get_barista_reply`, mapping "not found" `ValueError` → 404 and other `ValueError` → 422.
- `backend/app/main.py` (MODIFIED) — imported and registered `ai_chat_router`.
- `backend/tests/test_ai_chat.py` (NEW) — 12 tests (see Testing).

## Files Modified
- `backend/app/routers/ai_chat.py` — CREATE
- `backend/app/schemas/ai_chat.py` — CREATE
- `backend/app/services/chat_service.py` — CREATE
- `backend/app/main.py` — MODIFIED (router registration)
- `backend/tests/test_ai_chat.py` — CREATE

## Testing
Task 31's `Testing:` line specifies: "unit — pytest asserting ownership enforcement, quota-exhaustion short-circuits before the (mocked) AI call, and a successful call returns the expected response shape." `tests/test_ai_chat.py` follows the repo's pytest conventions (`@pytest.mark.asyncio` per-test marks as in test_daily_brew/test_synastry — not a module-level pytestmark, since endpoint tests are sync TestClient tests; AsyncMock `patch.object` mocking; `TestClient(app, raise_server_exceptions=False)` with `dependency_overrides` for `get_db`/`get_current_user`). 12 tests:
- `TestGetBaristaReply` (4 async) — service-level with mocked quota/chart/AI: reply + quota-state response shape, order-of-operations (quota await_count 1 before chart/generate; system prompt asserted to contain real Sun/Moon/Ascendant sign + nakshatra names + "Barista" persona + KP significators, not placeholders), 402 short-circuits with `generate_chart`/`generate_text` await_count 0, non-JSON model output served as raw text, conversation history forwarded in the user prompt.
- `TestPromptConstruction` (3) — `_summarize_chart` unit test against a synthetic chart with real dasha-boundary selection (Jupiter Mahadasha/Venus Antardasha at 2026-08-01) and top-3 KP ranking; `_parse_reply` handles the Task 30 canned-fallback text (FALLBACK_MARKER preserved), empty input, and garbage.
- `TestAiChatEndpoint` (5) — TestClient: 404 missing kundli, 403 non-owner, 402 quota_exhausted through the real service path (quota helper patched to raise; chart and AI-provider mocks asserted never awaited — i.e., the AI call truly does not happen on exhaustion), 200 success returning `{reply, free_questions_remaining, token_balance}` with history forwarded to the service, and service "not found" ValueError → 404.

## Verification
- Tests: passed — `pytest tests/test_ai_chat.py` 12 passed; full backend suite `pytest tests/` 432 passed (was 420; +12 new), 1 pre-existing Pydantic deprecation warning + 1 unrelated Python 3.9 FutureWarning.
- Lint: skipped — no linter configured in `backend/` (no ruff/flake8/pylint config; consistent with all prior backend task summaries).
- Typecheck: skipped — no mypy/pyright configuration in `backend/`.
- Build: skipped — FastAPI backend, no separate build step.

## Deviations
- **[auto-fix]**: Task 28's `_current_dasha_lords` raises `IndexError` when given an empty Mahadasha list (its `_select` helper indexes `chapters[0]` before the empty check) — exposed by chat_service unit tests that pass minimal fixtures with `"dashas": []`. Fixed within this task's scope by guarding the call site: `_summarize_chart` only invokes `_current_dasha_lords` when `dashas` is non-empty, falling back to "not available" in the prompt. No change was made to `daily_brew_service.py` itself (out of scope; its only real caller always passes a populated tree) — Files: `backend/app/services/chat_service.py`
- **[out-of-scope discovery, not acted on]**: The above empty-list crash in `_current_dasha_lords` would also affect any future direct caller with an empty dasha list; noted here for Task 38/finalization review if desired.

## Escalation Report
None — task completed normally.

## Fix Iteration 1

## Findings Addressed
- **Critical — runtime crash on the dasha line**: `_summarize_chart` (`backend/app/services/chat_service.py`) was unwrapping `chart["dashas"]` as if it were already the mahadasha list. The real contract from `chart_service.generate_chart` (and `compute_vimshottari_dasha`, which it calls) returns `dashas` as the wrapper dict `{"dashas": [...]}`. Fixed the extraction to `(chart.get("dashas") or {}).get("dashas", [])`, mirroring the unwrap `daily_brew_service.py:270` already does. Verified by hand against a genuine `compute_vimshottari_dasha(108.1515, datetime(1889, 11, 14, 18, 8, 37))` tree (Nehru's chart, same fixture data used in `test_vedic.py`) before and after the fix: before, `_summarize_chart` raised `TypeError: string indices must be integers`; after, it correctly renders "Saturn Mahadasha, Jupiter Antardasha" for `now=2026-08-01`. The prior empty-list guard (`if dashas else (None, None)`) is preserved and still correctly falls back to "not available" — it was never the problem, it just couldn't help against a truthy wrapper dict of the wrong shape.
- **Important — fixtures didn't match the production chart contract**: Rewrote `backend/tests/test_ai_chat.py`'s dasha fixtures to use the real producer output. Added a `_real_dasha_tree()` helper that calls `compute_vimshottari_dasha` directly (same Nehru birth data as `test_vedic.py`) and returns the genuine `{"dashas": [...]}` wrapper. `test_returns_reply_and_updated_quota_state` and `test_summarize_chart_includes_sun_moon_ascendant_dasha_and_kp` now build their `fake_chart`/`chart` fixtures from this real tree instead of a synthetic list, so a future shape regression in either `compute_vimshottari_dasha`/`generate_chart` or `_summarize_chart`'s consumption of it will fail the test suite instead of passing silently. `test_summarize_chart_includes_sun_moon_ascendant_dasha_and_kp` also asserts on the tree's own contract (`set(tree.keys()) == {"dashas"}`, 9 mahadashas, each with populated antardashas) before using it, so the fixture itself is locked to the producer's shape. Added a new test, `test_summarize_chart_handles_missing_or_empty_dashas`, covering both the empty-wrapper (`{"dashas": {"dashas": []}}`) and missing-key shapes, to keep the "not available" fallback path covered now that the happy path uses a real tree.

## Files Modified
- `backend/app/services/chat_service.py` — `_summarize_chart`: unwrap `chart["dashas"]["dashas"]` instead of treating `chart["dashas"]` as the list itself; added an explanatory comment referencing the same unwrap in `daily_brew_service.py`.
- `backend/tests/test_ai_chat.py` — added `_real_dasha_tree()` helper (calls `compute_vimshottari_dasha` with the `test_vedic.py` Nehru fixture data); switched `test_returns_reply_and_updated_quota_state`'s `fake_chart["dashas"]` and `test_summarize_chart_includes_sun_moon_ascendant_dasha_and_kp`'s `chart["dashas"]` to use it; updated the dasha assertions in the latter to the real tree's actual mahadasha/antardasha at `now=2026-08-01` (Saturn/Jupiter, computed from the real Nehru chart rather than an invented boundary); added `test_summarize_chart_handles_missing_or_empty_dashas` for the empty/missing fallback path.

## Notes on Finding 3 (quota not refunded on failure)
Per review routing, left as-is and not acted on in this iteration — it's a Task 30 (quota helper)/exception-path concern, already flagged in the Task 30 review and in this task's own Deviations section. No code change made for it.

## Notes on Finding 4 (Task 28 empty-list IndexError deviation)
No change — the reviewer confirmed the call-site-only guard in `_summarize_chart` (fallback to "not available" when the mahadasha list is empty) is a reasonable scope-bounded fix and does not warrant touching `daily_brew_service.py`'s `_current_dasha_lords` itself. That guard is retained unchanged in this iteration (it now correctly receives the *unwrapped* list, so it behaves as originally intended).

## Verification
- Tests: passed — `pytest tests/test_ai_chat.py` 13 passed (was 12; +1 new fallback-coverage test); full backend suite `pytest tests/` 433 passed (was 432, now includes the new test), same pre-existing warnings as before (1 Pydantic deprecation, Python 3.9 FutureWarnings from `google-auth`).
- Lint: skipped — no linter configured in `backend/` (consistent with prior iterations).
- Typecheck: skipped — no mypy/pyright configuration in `backend/`.
- Build: skipped — FastAPI backend, no separate build step.
