# Task 34 — Backend: Coffee Cup Reader (Image Upload + Vision-Model Tasseography)

**Status**: DONE
**Commit**: `336445353bc3a35c080c4e218db0f7cdaf24577e`

## What was implemented

`POST /coffee-reading` — a multipart endpoint accepting `kundli_id` (form field) and an
`image` file (JPEG/PNG only, ≤5MB). Enforcement mirrors Task 31's `ai_chat` chain exactly:
404 (kundli missing) → 403 (not owned) → 402 `quota_exhausted` via `ai_quota.check_and_consume_quota`
(short-circuits before chart resolution or any AI call) → `chart_service.generate_chart` →
tasseography system prompt + real chart summary (reusing `chat_service._summarize_chart`,
including the `{"dashas": [...]}` wrapper-dict contract) → `ai_provider.generate_vision`.
Image bytes live only in memory for the duration of the call and are `del`'d after use —
no disk writes, no DB columns, no logging of image data.

## Files touched

- CREATE `backend/app/routers/coffee_reading.py` — endpoint, tasseography system prompt, `_parse_reading`
- CREATE `backend/app/schemas/coffee_reading.py` — `SymbolReading` (`{symbol, meaning}`), `CoffeeReadingResponse`
- MODIFY `backend/app/main.py` — register `coffee_reading_router`
- CREATE `backend/tests/test_coffee_reading.py` — 13 tests
- MODIFY `backend/requirements.txt` — add `python-multipart` (required by FastAPI for multipart; missing from the env and the file)
- `backend/app/services/ai_provider.py` — NOT modified: Task 30's `generate_vision(system_prompt, user_prompt, image_bytes, mime_type)` already supports JSON-mode + system prompt + in-memory bytes; nothing to extend.

## Acceptance criteria verification

- **422 validation**: tests cover >5MB (422), exactly 5MB (200), and non-JPEG/PNG content types
  (`image/gif`, `application/pdf`, `text/plain` → 422). Content-type checked before size.
- **In-memory only**: successful-call test asserts the exact bytes reach `generate_vision` with the
  right mime type; `builtins.open` is patched to raise on any filesystem access; a DB test asserts only
  the kundli SELECT executes (no INSERT, no image bytes in any statement). No new DB columns anywhere.
- **403/404 + 402 short-circuit**: endpoint tests mirror `test_ai_chat.py`; the 402 test asserts
  `generate_vision` and `generate_chart` are both never awaited.
- **Response shape**: symbols list of `{symbol, meaning}` + `summary` string, plus quota state.
  Patches applied at the import site (`app.routers.coffee_reading.X`) per the Task 31 review lesson.

## Deviations

1. **`_parse_reading` strips `FALLBACK_MARKER` before JSON parsing, then re-prefixes it onto the summary.**
   The plan asked for ai_provider's graceful-degradation approach; the canned vision fallback already
   ships the right `{symbols, summary}` shape, but the marker prefix blocks `json.loads`. Stripping-then-
   re-prefixing keeps both the marker signal (caller can detect degradation) and the canned symbols —
   response shape holds in the degraded case. Two intermediate test failures were fixed as part of this.
2. **No separate service module** — the plan's file list has no `coffee_reading` service, so service logic
   (prompt building, parsing) lives in the router, consistent with the plan's file layout. Chart-summary
   logic is reused from `chat_service._summarize_chart` rather than duplicated.
3. **`python-multipart` added to requirements.txt** — FastAPI form/multipart handling failed at startup
   without it; this is a dependency fix for the feature to work at all, not an approach change.

## Out-of-scope notes / follow-ups

- Full backend suite: 456 passed (was 443 before this task's 13 tests). No pre-existing failures.
- The duplicated `mock_get_db`/`mock_execute` test scaffolding across `test_ai_chat.py`, `test_transit_forecast.py`,
  and now `test_coffee_reading.py` would benefit from a shared conftest fixture — noted, not acted on
  (out of scope).
- `_parse_reading`'s fallback-summary branch treats malformed JSON by serving raw text as the summary;
  fine for now, but if Task 35's UI wants a distinct "degraded" flag, a `degraded: bool` field would be
  a schema change for a later task.
