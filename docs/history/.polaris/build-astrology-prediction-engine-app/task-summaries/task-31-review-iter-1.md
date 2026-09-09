# Task 31 Review — Iteration 1

Commit reviewed: `d3b818f` — "Add Task 31: Barista Chat endpoint (POST /ai/chat) with real-chart system prompt and quota enforcement"

## Verdict
REQUEST_CHANGES

## Summary
The endpoint structure, ownership enforcement, quota short-circuit ordering, and response shape all match the acceptance criteria and the repo's established patterns, and the test suite is genuinely good (it asserts the mocks are never awaited on exhaustion, not just that a 402 is returned). However, the dasha-extraction line in `_summarize_chart` is written against the wrong chart shape: `chart_service.generate_chart` returns `dashas` as a dict `{"dashas": [...]}`, not a list. I reproduced this against the real pipeline — every real request will crash with `TypeError: string indices must be integers` inside `_current_dasha_lords`, i.e. a 500 on the dasha line of the system prompt. The unit tests pass synthetic `dashas: [...]` lists, so they mask the bug. The documented Task 28 deviation (empty-list IndexError) is acceptable as an auto-fix; it does not warrant ESCALATE.

## Verification
- Tests: PASS — `pytest tests/test_ai_chat.py` 12 passed; full suite `pytest tests/` 432 passed (run in `backend/.venv`)
- Lint: NOT_RUN — no linter configured in `backend/` (consistent with prior tasks)
- Typecheck: NOT_RUN — no mypy/pyright configured in `backend/`
- Build: NOT_RUN — FastAPI backend, no build step
- Runtime reproduction: executed `_summarize_chart` with a chart in the exact shape `chart_service.generate_chart` produces (`dashas` as the dict returned by `compute_vimshottari_dasha`) — crashes with `TypeError: string indices must be integers` at `chat_service.py:81` → `daily_brew_service.py:189`.

## Requirements Check (AC)
- [x] 403 non-owner / 404 missing — met. Router checks existence then `kundli.user_id != user.user_id`, identical to `daily_brew.py:45-48` and `synastry.py:53-56`. Also correctly maps service `ValueError("...not found...")` → 404.
- [ ] System prompt includes real chart data — **unmet at runtime**. Sun/Moon/Ascendant/KP extraction uses the correct real shapes (verified `_planet_data_to_dict` fields and `kp_sig_serialised` string keys), but the dasha line assumes `chart["dashas"]` is a list while the real pipeline produces `{"dashas": [...]}`. The `if dashas else (None, None)` guard does not save it: a real tree dict is truthy, so `_current_dasha_lords` is called with the wrapper dict and crashes. In practice every real kundli request 500s; the "not available" fallback only triggers for the empty-list shape the tests fabricate.
- [x] Quota checked/consumed before AI call, 402 short-circuit — met and verified. `check_and_consume_quota` is literally the first statement in `get_barista_reply`; tests assert `generate_chart.await_count == 0` and `generate_text.await_count == 0` on exhaustion, both at service and endpoint level. The engineer's claim holds.
- [x] Response `{reply, free_questions_remaining, token_balance}` — met. `ChatResponse` schema and both service/endpoint tests assert all three fields.

`Testing:` expectation (unit pytest) honored: 12 tests covering ownership, quota short-circuit, response shape, and prompt content.

## Findings

### Critical
- **`backend/app/services/chat_service.py:81`**: `dashas = chart.get("dashas") or []` then `_current_dasha_lords(dashas, now) if dashas else (None, None)` assumes `dashas` is a list. The real chart from `chart_service.generate_chart` (both freshly computed, `chart_service.py:295`, and cached, `chart_service.py:198`) carries `"dashas"` as a dict `{"dashas": [...]}` — `daily_brew_service.py:270` correctly unwraps with `chart.get("dashas", {}).get("dashas", [])`. With the real shape, `_current_dasha_lords` iterates the dict's string keys and crashes on `chapter["start_date"]` (`daily_brew_service.py:189`) with `TypeError: string indices must be integers`. Net effect: **POST /ai/chat returns 500 for every real kundli with a populated chart** — the flagship AC ("system prompt includes real chart data") fails at runtime. The tests never catch this because their fixtures use a synthetic `dashas: [...]` list rather than anything derived from `compute_vimshottari_dasha` / `generate_chart`. The fix is to unwrap the tree (`(chart.get("dashas") or {}).get("dashas", [])`) — or better, add a test whose `dashas` fixture comes from the real producer shape. Note the empty-list guard added for the IndexError auto-fix is also dead weight against the real shape (a truthy wrapper dict bypasses it).

### Important
- **`backend/app/services/chat_service.py:181-182` (test `test_returns_reply_and_updated_quota_state` and `TestPromptConstruction` fixture)**: the `fake_chart` fixtures shape (`"dashas": []` / `dashas` as list) does not match the production chart contract, which is why the Critical bug above is invisible to the suite. At least one test should use a chart dict built from `compute_vimshottari_dasha(...)` output (or the same `{"dashas": {"dashas": [...]}}` shape `daily_brew_service.py:270` expects) to lock the contract. This is Important because the test suite's purpose here — proving the prompt carries real chart data — is currently defeated by the fixture shape.
- **Quota burned on failure paths after consumption** (`chat_service.py:186-198`): if `generate_chart` or `generate_text` raises (e.g. geocode failure, provider error), the quota has already been consumed and is not refunded, and the client receives a 4xx/5xx with no `free_questions_remaining` to update its counter. Refund-on-failure is arguably a Task 30 (quota helper) concern rather than Task 31's, but the call-site ordering makes the loss concrete here. Flagging as Important for the orchestrator to route; not blocking Task 31's own ACs.

### Suggestions
- **`backend/app/routers/ai_chat.py:68-71`**: mapping "not found" → 404 via substring matching on the error message is fragile (a message like "Token pack not found" would misroute). The kundli existence check in the router already covers the 404 case, so the service's ValueError for a missing kundli is nearly unreachable; consider a dedicated exception or error code instead of string sniffing.
- **`backend/app/schemas/ai_chat.py:16-18`**: `ChatHistoryMessage.role` accepts any string; if you care, constrain to a Literal["user", "assistant"]. Also `message` has no `max_length` — a multi-megabyte message goes straight into the prompt; a sane cap (e.g. 4000 chars) would bound provider cost.
- **`backend/app/services/chat_service.py:186`**: `house_system="P"` is hardcoded with `transit_date=None` — correct (natal, matches POST /chart default), but a one-line comment noting "same as POST /chart natal" would make the intent explicit.
- On the documented deviation: `_current_dasha_lords` crashing on an empty dasha list is a latent defect in Task 28's code, but it is unreachable in the real pipeline (`compute_vimshottari_dasha` always returns 9 mahadashas; `daily_brew_service.py:270` always passes a populated list in practice). Fixing the call site in `chat_service.py` only is a reasonable scope-bounded auto-fix. **This does not warrant ESCALATE** — it is a latent, currently-unreachable defect, not a plan-level problem; the guard should be hardened (or moved into `_current_dasha_lords` itself) in a later fix cycle (Task 38 is a fine landing spot). Note, however, that this iteration's Critical finding is a *different* shape bug at the same call site, so the "out of scope" framing around that line deserves fresh scrutiny, not just the IndexError note.

## Note on re-verification of the engineer's claims
- "402 before AI/chart, mocks never awaited" — verified true (service and endpoint tests, plus reading the service order).
- "System prompt built from real chart data" — structurally true for planets/KP, **falsified at runtime for dasha** (see Critical).
- "Empty-dasha IndexError fixed at call site" — verified the guard exists and handles `dashas: []` without raising.
