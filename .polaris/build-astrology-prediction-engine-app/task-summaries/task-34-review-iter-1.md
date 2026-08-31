# Task 34 Review — Iter 1 — Backend: Coffee Cup Reader (Image Upload + Vision Tasseography)

**Commit**: `3364453` — `Add Task 34: Coffee Cup Reader — POST /coffee-reading with vision tasseography`
**Verdict**: APPROVE

## Verification

- Tests: **PASS** — `cd backend && .venv/bin/python3 -m pytest -q` → **456 passed**, 5 warnings (Python 3.9 EOL FutureWarning from google-auth, pre-existing, not related to this change). Matches the engineer's claimed count.
- Lint/Typecheck: N/A (none configured for the backend; pytest is the gate).
- Build: implicit in the test run (app factory imports all routers successfully).

## Requirements Check (plan.md Task 34 ACs)

- [x] **422 validation (≤5MB, JPEG/PNG only)** — `backend/app/routers/coffee_reading.py:115-127`: content-type checked against `ALLOWED_IMAGE_CONTENT_TYPES = {"image/jpeg", "image/png"}`; size check uses `> MAX_IMAGE_BYTES` so exactly 5MB passes (test `test_exactly_5mb_is_allowed` asserts 200; `test_rejects_oversized_file_with_422` uses 5MB+1 → 422). Missing `kundli_id` form field / missing `image` file are enforced by FastAPI's `Form(...)`/`File(...)` required params → 422 automatically. Three disallowed content types (`image/gif`, `application/pdf`, `text/plain`) tested → 422.
- [x] **In-memory only, no disk/DB persistence** — `image.read()` into bytes, passed to `generate_vision`, `del image_bytes` after. No `open()`/`tempfile`/`aiofiles` anywhere in the router; no new DB column (models untouched; diff touches only router/schema/main/requirements/tests). Test `test_image_forwarded_in_memory_not_written_to_disk` patches `builtins.open` to raise on any filesystem access and asserts exact bytes + mime type reach `generate_vision` (`mock_vision.await_args.args`). `test_no_db_write_of_image_data` asserts only one SELECT statement ran and no INSERT. Verified `ai_provider.generate_vision` (lines 118-150) itself never persists.
- [x] **403/404 + 402 enforcement chain** — Router order: 422 validation → kundli SELECT → 404 → 403 → `check_and_consume_quota` (402) → `generate_chart` → AI call. Matches Task 31's `chat_service.get_barista_reply` order (quota before chart/AI; 404/403 in the router before the service call). `test_quota_exhausted_returns_402_without_vision_call` asserts `mock_chart.await_count == 0` and `mock_vision.await_count == 0` — AI call provably absent on the 402 path.
- [x] **Response shape** — `CoffeeReadingResponse` has `symbols: List[SymbolReading]` (`{symbol, meaning}`) + `summary: str`, plus quota fields consistent with Task 31's `ChatResponse`.

## Notable claims verified

- **ai_provider.py untouched** — `git show 3364453 --stat` lists 5 files, no `ai_provider.py`. The call site matches `generate_vision(system_prompt, user_prompt, image_bytes, mime_type)` exactly; the tasseography system prompt is passed via `system_instruction` and JSON-mode via `response_mime_type: "application/json"` in the existing Task 30 implementation. Signature and call site line up.
- **python-multipart** — `git show 3364453^:backend/requirements.txt | grep multipart` → no match; present at line 15 after the commit. Without it FastAPI's multipart form parsing fails at startup, so this is a legitimate dependency fix.
- **FALLBACK_MARKER handling** — `_parse_reading` strips the marker before `json.loads` and re-prefixes it onto the summary. Verified against `_CANNED_VISION` in ai_provider.py: the canned payload is `FALLBACK_MARKER\n{json with symbols+summary}` — after stripping, it parses to `{"symbols": [...], "summary": ...}` with the correct shape. `test_canned_fallback_marker_survives_in_summary` covers this. Degraded non-JSON/empty paths return `symbols: []` + non-empty string summary — shape holds. Marker convention is consistent with Task 30/31 (marker preserved for caller detection, not swallowed).
- **Dashas wrapper contract** — chart summary reuses `chat_service._summarize_chart`, which handles the `{"dashas": [...]}` wrapper via `(chart.get("dashas") or {}).get("dashas", [])` and degrades to "Current Vimshottari dasha: not available" when empty/missing. The exact Task 31 500-class bug is avoided by reuse, and the mocked chart fixtures in tests use the correct wrapper shape.
- **Mock patch targets** — all `patch(...)` calls target `app.routers.coffee_reading.check_and_consume_quota` / `generate_chart` / `generate_vision` (the import site, since the router imports symbols directly), per the Task 31 review lesson. Correct.
- **No image logging** — router logs nothing containing image bytes; `generate_vision`'s failure path logs only an exception message.
- **Scope** — files touched: `routers/coffee_reading.py`, `schemas/coffee_reading.py`, `main.py` (router registration only), `requirements.txt`, `tests/test_coffee_reading.py`. `status.json` untouched. `ai_provider.py` untouched (plan listed it as MODIFY but the vision path already existed from Task 30; "confirm/extend" wording is satisfied by confirming — reasonable deviation, documented in the summary).

## Findings

### Critical
None.

### Important
None.

### Suggestions
- **backend/tests/test_coffee_reading.py:341-347** (`test_no_db_write_of_image_data`): the final assertion `assert not any(...) or True` is vacuous — it always passes regardless of the condition, and the comment ("image stored only via Mock attribute assignment is n/a") acknowledges this. Dead assertion; the meaningful coverage (statement log checks) is above it. Harmless but misleading; consider removing it or tightening to assert no `db.add`/`db.commit` calls via `AsyncMock.assert_not_called` on a wrapped mock.
- **backend/app/routers/coffee_reading.py:127**: the full image body is read into memory before the size check (`await image.read()`), so a hostile client can send an arbitrarily large multipart body that gets buffered before rejection. Fine for this app's scale (mirrors typical FastAPI patterns, and Task 35's proxy enforces limits client-side too), but a `Content-Length` pre-check or streaming size counter would harden it if this ever fronts untrusted traffic.
- **backend/app/routers/coffee_reading.py:71-82** (`_parse_reading` non-JSON fallback): when the real (non-canned) model returns non-JSON, the raw text is served as the summary with no marker prefix, so callers cannot distinguish degraded-provider output from a normal reading. The engineer noted this in the summary as a possible later `degraded: bool` schema field — agreed, defer to Task 35 if the UI needs it.
- Test scaffolding duplication (`mock_get_db`/`mock_execute` across test_ai_chat/test_transit_forecast/test_coffee_reading) — engineer already flagged; a shared conftest fixture is the right future cleanup.

## Notes

- Validation-before-DB order (422 before 404/403) does mean an unauthenticated caller can learn format expectations without owning a kundli — but this leaks no resource existence and matches the dispatch prompt's framing; Task 31's precedent is followed. Not a finding.
- Quota is consumed before `generate_chart`; if chart resolution then throws, the user's quota is consumed without a reading — same behavior as Task 31 (`get_barista_reply`), so consistent, not a regression.
