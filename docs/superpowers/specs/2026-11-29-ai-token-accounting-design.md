# AI token accounting

Date: 2026-11-29. Status: **Approved by Prateek 2026-11-29.** Implementation plan: `docs/superpowers/plans/2026-11-29-ai-token-accounting.md`. Ledger entry: TASK-062 in `docs/tasks.md`. Prerequisite for TASK-063 (enable the AI cache), TASK-064 (rolling chat summary) and Part 2 of TASK-061 (knowledge grounding). It is "2.0 Measure tokens first" from `docs/ai-response-cache-design.md`, made its own task.

## Intent
Prateek wants fewer AI tokens in chat and predictions. Today nothing in the backend counts tokens (a search of `backend/app` for provider usage fields found nothing), so no saving can be proved and no change can be judged. This task records tokens per call, persists them, and shows them to the admin.

## Goals
- Record input, output and thinking tokens for every text and vision call, by **feature**, **model**, **outcome** (a real provider call, or a cache hit) and **arm** (plain, or grounded, for the knowledge task).
- For a cache hit, record the tokens it **saved**, using the numbers stored when the answer was first generated.
- Persist daily totals so they survive deploys (the existing in-process counters reset on every deploy).
- An admin view with totals, hit rate, tokens saved and, when prices are configured, an estimated cost.

## Non-goals
- No per-user tracking and no prompt or answer text stored; only counts.
- No billing, quotas or credit changes. User credits are untouched.
- No change to any function's return value or any user-facing behaviour.
- No mobile or web user interface beyond the admin page.

## Anti-goals
- **Accounting must never break or slow a call.** Any failure while counting is swallowed (logged once), and the answer is returned as before.
- No double counting: a cache hit adds a hit and saved tokens, never provider tokens.
- No estimate presented as a measurement: a call whose provider response had no usage data is counted as a call with `unknown` tokens, not as zero.

## What exists today
- Every text feature goes through `generate_text(system_prompt, user_prompt, model, cache)` in `backend/app/services/ai_provider.py`, and vision goes through `generate_vision`. Both return a plain string, so tokens cannot travel in the return value.
- The cache layer (`backend/app/services/ai_cache.py`, `ai_response_cache` table) already counts hits, misses and skips in memory, shown at `/admin/ai-status`. Stored rows keep the answer text but not the tokens it cost.
- `CachePolicy.feature` already names the feature for cached calls. Calls without a cache policy have no feature name.

## Design

### Capturing usage
- `_generate_text_uncached` and `generate_vision` read the provider response's usage metadata (input, output, and for thinking models the thinking tokens). The exact field names must be confirmed against the pinned `google-genai` version before coding, because the package is not installed in this environment.
- A new optional argument `feature: Optional[str] = None` on both functions names the call for accounting; it defaults to `cache.feature` when a cache policy is given, and to `"unknown"` otherwise. Existing callers are then updated to pass their feature, so every call is labelled.
- A small `ai_usage` module records one event: `record(feature, model, outcome, arm, input_tokens, output_tokens, thinking_tokens, saved_input_tokens, saved_output_tokens)`. It never raises.

### Cache hits and saved tokens
- `ai_response_cache` gains `input_tokens`, `output_tokens` and `thinking_tokens` columns, filled when an answer is stored. On a hit, the saved tokens are those stored values. Rows stored before this change have null values and count as a hit with unknown savings.

### Storage
- A Prisma model and migration for `ai_token_usage_daily`: `day` (date, UTC), `feature`, `model`, `outcome` (`call` or `hit`), `arm` (`plain`, `grounded`, or `na`), and counters `calls`, `input_tokens`, `output_tokens`, `thinking_tokens`, `saved_input_tokens`, `saved_output_tokens`, `unknown_calls`. Unique on the first five columns.
- The backend upserts with `INSERT ... ON CONFLICT DO UPDATE SET counter = counter + excluded.counter`, so concurrent workers do not lose counts. To limit writes, events are batched in memory and flushed every few seconds and on shutdown; a lost batch on a crash is acceptable.
- The backend writes the table (as it does `ai_response_cache`). The admin page reads it through a FastAPI admin endpoint and a Next proxy route, following the consultation-packages admin pattern (corrected while planning; the page does not read the table through Prisma).

### Admin view
- A new admin page `/admin/ai-usage` (same guard chain as the other admin pages): a date range, totals by feature and model, hit rate, tokens saved, and an estimated cost when `AI_PRICE_<MODEL>_INPUT_PER_MILLION` and `..._OUTPUT_PER_MILLION` environment values are set (otherwise tokens only). The existing `/admin/ai-status` page links to it.

## Risks
- **SDK field names or a missing field** (some responses lack usage data). Counted as unknown, never as zero.
- **Write volume.** Batching bounds it to a handful of upserts per interval. Watch it after launch.
- **A new column on `ai_response_cache`** is a Prisma migration that must be applied to production before the code that writes it ships. The 2026-09-21 incident (a production database six migrations behind) is the reason this is called out. The code must tolerate the columns being absent until the migration is applied, or the rollout order must guarantee it.

## Testing and verification (outline)
- A mocked provider response with usage data is recorded with the right counts; a response without usage is recorded as unknown; a recording failure does not change the returned text.
- A cache hit records saved tokens from the stored row and adds no provider tokens; an old row with null tokens records unknown savings.
- Batching: concurrent events for the same key add up after a flush; two simulated workers do not overwrite each other.
- Every existing `generate_text` caller passes a feature (a test that no call site is left on `unknown`).
- The admin page's guard order matches the other admin routes and totals are correct for a fixture.
- Full backend suite; the existing cache and provider tests still pass unchanged.

## Open decisions
1. **Price configuration.** Default: optional environment prices, tokens-only when unset.
2. **Retention.** Default: keep daily rows indefinitely (they are tiny).

## Left to the builder
- The exact flush interval and batching structure.
- The admin page layout.
- The migration number and column types.
