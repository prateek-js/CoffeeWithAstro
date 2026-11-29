# AI token accounting, Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Count input, output and thinking tokens for every AI call, by feature, model, outcome (call or cache hit) and arm; record tokens saved on cache hits; persist daily totals; show them on an admin page.

**Architecture:** A small `ai_usage` module buffers events in memory and flushes batched upserts into a daily-totals table. The provider reports usage through an internal return value (not a return-type change for callers). The cache stores the tokens each stored answer cost, so a later hit can record what it saved. The admin page reads through a FastAPI admin endpoint, following the consultation-packages pattern.

**Tech Stack:** FastAPI, SQLAlchemy async, `google-genai==1.47.0`, Prisma migrations, Next.js admin pages, pytest and jest.

**Spec:** `docs/superpowers/specs/2026-11-29-ai-token-accounting-design.md`. Ledger: TASK-062 in `docs/tasks.md`.

**Branch:** implement on a new branch from `main` (suggest `feat/ai-token-accounting`), not on `docs/feature-designs`.

## Global Constraints

- Work in `Coding/Self/CoffeeWithAstro` (personal git identity). Never touch global git config.
- Accounting never raises, never blocks and never changes any returned text. Every recording and flushing path is wrapped so a failure is logged once and swallowed.
- A provider response without usage data is counted as an **unknown** call (`unknown_calls`), never as zero tokens.
- A cache hit adds one `hit` event and the **saved** tokens read from the stored row; it adds no provider tokens. Rows stored before this change have null tokens and count as a hit with unknown savings.
- No prompt or answer text is stored in the totals; only counts. No per-user data.
- The public signatures keep working: `generate_text(system_prompt, user_prompt, model=None, cache=None)` and `generate_vision(...)` return `str` exactly as before; the new `feature` argument is optional.
- `arm` is one of `plain`, `grounded`, `na` (default `na`).
- The Prisma migration is applied to production **before** the backend code that writes the new columns is deployed (the 2026-09-21 incident: production was six migrations behind). Ship Task 1 as its own commit and deploy.
- No new user-facing behaviour. No new `console.log`, no `any`, Tailwind and tokens only. Run `/pre-check` before pushing; backend must have no new failing tests; frontend jest has 6 known pre-existing failures.

## Review Focus

- A provider response with no `usage_metadata`, or with only some fields (for example no thinking tokens): counted as unknown or with the fields that exist, never as zero, never an exception.
- The accounting database is down or the flush fails: the AI call result is unchanged, the in-memory buffer stays bounded (cap it, dropping the oldest), and the next flush recovers.
- Two workers flush totals for the same day, feature and model at the same moment: the counts add up and neither overwrites the other.
- A call that crosses midnight UTC, and a flush that happens after midnight for events recorded before it: each event lands on the day it was recorded.
- A cache hit on a pre-migration row (null tokens) or on a row whose answer was produced by a different model: recorded as a hit with unknown savings, not as zero and not as a wrong number.

---

### Task 1: Migration and models (ships first, deploys first)

**Files:**
- Modify: `frontend/prisma/schema.prisma`, `backend/app/models/ai_response_cache.py`, `backend/app/models/__init__.py` (if models are registered there)
- Create: `frontend/prisma/migrations/<next free number>_ai_token_usage/migration.sql`, `backend/app/models/ai_token_usage_daily.py`
- Test: `backend/tests/test_model_metadata.py`

**Interfaces:**
- Produces (Prisma): on `AiResponseCache` add `inputTokens Int?`, `outputTokens Int?`, `thinkingTokens Int?`; new
```prisma
model AiTokenUsageDaily {
  id String @id @default(cuid()); day DateTime @db.Date; feature String; model String; outcome String; arm String @default("na")
  calls Int @default(0); unknownCalls Int @default(0)
  inputTokens BigInt @default(0); outputTokens BigInt @default(0); thinkingTokens BigInt @default(0)
  savedInputTokens BigInt @default(0); savedOutputTokens BigInt @default(0)
  @@unique([day, feature, model, outcome, arm]) @@index([day]) @@map("ai_token_usage_daily")
}
```
- Produces (SQLAlchemy): `AiTokenUsageDaily` mirroring it, and the three nullable token columns on `AiResponseCache`.

- [ ] **Step 1: Write failing metadata assertions** in `test_model_metadata.py`: `AiTokenUsageDaily.__table__` has the unique constraint on `(day, feature, model, outcome, arm)`; `AiResponseCache.__table__` has nullable `inputTokens`, `outputTokens`, `thinkingTokens` columns. Run `cd backend && python -m pytest tests/test_model_metadata.py -v`; expected FAIL.
- [ ] **Step 2: Edit the Prisma schema and the two SQLAlchemy models;** generate the migration SQL with `prisma migrate diff` between the old and new schema (as migrations 0019 and 0020 were) and save it as the next free migration; run `cd frontend && npx prisma generate`.
- [ ] **Step 3: Run the metadata test and `cd backend && python -m pytest`; expected PASS.**
- [ ] **Step 4: Commit,** and note in the commit that this must be deployed (migration applied) before Task 3 ships.
```bash
git add frontend/prisma backend/app/models backend/tests/test_model_metadata.py
git commit -m "feat(ai-usage): token usage table and token columns on the response cache"
```

### Task 2: The `ai_usage` module

**Files:**
- Create: `backend/app/services/ai_usage.py`
- Modify: `backend/app/main.py` (start the periodic flush in `lifespan`, flush once on shutdown)
- Test: `backend/tests/test_ai_usage.py`

**Interfaces:**
- Consumes: `AiTokenUsageDaily` (Task 1), the app's async session factory (the same one `ai_cache` uses for its own sessions).
- Produces:
```python
@dataclass(frozen=True)
class Usage:
    input_tokens: Optional[int]
    output_tokens: Optional[int]
    thinking_tokens: Optional[int]
def extract_usage(response: Any) -> Usage          # reads response.usage_metadata: prompt_token_count, candidates_token_count, thoughts_token_count; any missing field is None
def record(feature: str, model: str, outcome: Literal["call", "hit"], *, arm: str = "na",
           usage: Optional[Usage] = None, saved: Optional[Usage] = None) -> None     # never raises
async def flush() -> None                          # batched upsert (INSERT ... ON CONFLICT DO UPDATE SET col = col + excluded.col); never raises
def start_background_flush(interval_seconds: float = 10.0) -> None
async def stop_background_flush() -> None          # flushes once more
MAX_BUFFERED_KEYS = 5000
```
  The bucket day is the UTC date at `record` time. `usage is None` or all fields None counts one `unknown_calls`. Confirm the three `usage_metadata` field names against `google-genai==1.47.0` (install it in the venv and inspect `types.GenerateContentResponseUsageMetadata`) before relying on them.

- [ ] **Step 1: Write failing tests:** `extract_usage` with a `SimpleNamespace(usage_metadata=SimpleNamespace(prompt_token_count=10, candidates_token_count=5, thoughts_token_count=3))` gives `Usage(10, 5, 3)`; with a missing `usage_metadata` gives all None; with only prompt and candidates gives thinking None; `record` for the same key twice then `flush` produces one upsert with doubled counters (use a fake session capturing the statement and params); a `call` with no usage increments `unknown_calls` and adds no tokens; a `hit` with `saved` adds saved tokens and no `input_tokens`; `record` called with a broken argument does not raise; a `flush` whose session raises does not raise and the buffer does not exceed `MAX_BUFFERED_KEYS` after 6,000 distinct keys; an event recorded at 23:59:59 UTC and flushed after midnight lands on the earlier day (freeze time).
- [ ] **Step 2: Run to confirm failure.** `cd backend && python -m pytest tests/test_ai_usage.py -v`; expected FAIL (module not found).
- [ ] **Step 3: Implement the module** with a module-level buffer guarded by a lock, and wire `start_background_flush` and `stop_background_flush` into `lifespan` beside the existing startup and shutdown code.
- [ ] **Step 4: Run to confirm pass,** then the full `python -m pytest`.
- [ ] **Step 5: Commit.** `git add backend && git commit -m "feat(ai-usage): buffered, never-failing usage recorder with daily upserts"`

### Task 3: Capture usage in the provider and the cache

**Files:**
- Modify: `backend/app/services/ai_provider.py`, `backend/app/services/ai_cache.py`
- Test: `backend/tests/test_ai_provider.py`, `backend/tests/test_ai_provider_cache.py`, `backend/tests/test_ai_cache.py` (extend; update any test that stubs `_generate_text_uncached` or `_generate_vision_uncached` for the new internal return value)

**Interfaces:**
- Consumes: `ai_usage.extract_usage`, `ai_usage.record`, `Usage`.
- Produces:
```python
async def generate_text(system_prompt: str, user_prompt: str, model: Optional[str] = None,
                        cache: Optional[CachePolicy] = None, feature: Optional[str] = None,
                        arm: str = "na") -> str
async def generate_vision(..., feature: Optional[str] = None) -> str       # existing parameters unchanged, feature added last
# internal: _generate_text_uncached(...) -> tuple[str, Usage]; _generate_vision_uncached(...) -> tuple[str, Usage]
@dataclass(frozen=True)
class CacheEntry: text: str; usage: Optional[Usage]
async def ai_cache.lookup_entry(key: str) -> Optional[CacheEntry]       # lookup(key) stays and returns entry.text
async def ai_cache.store(key, *, policy, model, response, ttl_seconds, usage: Optional[Usage] = None) -> bool
```
  The accounting feature name is `feature` if given, else `cache.feature` if a policy is given, else `"unknown"`. A canned fallback (no key or provider failure) records nothing, because no tokens were spent.

- [ ] **Step 1: Write failing tests:** an uncached call with a fake client whose response has usage records one `call` event with those tokens and the right feature and model; a response without usage records an unknown call; no API key (canned text) and a provider exception record nothing; a cache miss stores the row with the three token columns; a cache hit records one `hit` event with `saved` equal to the stored tokens and no provider tokens; a hit on a legacy row (null tokens) records a hit with unknown savings; `ai_usage.record` patched to raise leaves the returned text unchanged; with `cache=None` the call still records usage; the return type is `str` in every path.
- [ ] **Step 2: Run to confirm failure.** `cd backend && python -m pytest tests/test_ai_provider.py tests/test_ai_provider_cache.py tests/test_ai_cache.py -v`; expected FAIL.
- [ ] **Step 3: Implement.** Change the two internal functions to return `(text, usage)` and have the public wrappers unpack them (a `ContextVar` side channel is not safe here, because single-flight may run the producer in another task); have `_produce` keep the usage in a closure variable to pass to `ai_cache.store`; call `ai_cache.lookup_entry` in `generate_text` and record the hit with the stored usage as `saved`.
- [ ] **Step 4: Run the three test files and the full backend suite; expected PASS.**
- [ ] **Step 5: Commit.** `git add backend && git commit -m "feat(ai-usage): record tokens per call and saved tokens per cache hit"`

### Task 4: Label every call site

**Files:**
- Modify: `backend/app/routers/jaimini_reading.py`, `dream.py`, `coffee_reading.py`, `yearly_report.py`; `backend/app/services/chat_service.py` (two calls), `prediction_service.py`, `agent_tools.py`
- Test: `backend/tests/test_ai_usage_labels.py`

**Interfaces:**
- Consumes: the `feature` argument (Task 3) and the constants in `app/ai_quota_config.py` (`FEATURE_CHAT`, `FEATURE_PREDICTION`, `FEATURE_COFFEE_READING`, `FEATURE_DREAM`, `FEATURE_JAIMINI_READING`, `FEATURE_YEARLY_REPORT`).
- Produces: new labels `"chart_essence"` (the essence generation in `chat_service.py`) and `"agent_tool"` (in `agent_tools.py`); `"chat_summary"` is reserved for TASK-064.

- [ ] **Step 1: Write the failing test:** parse every `.py` file under `backend/app` with `ast`, find each call to `generate_text` or `generate_vision`, and assert it passes a `feature=` keyword; the test names any offender. Run it; expected FAIL listing the 8 call sites.
- [ ] **Step 2: Add `feature=` to all 8 calls** using the constants above.
- [ ] **Step 3: Run the label test and the full backend suite; expected PASS.**
- [ ] **Step 4: Commit.** `git add backend && git commit -m "feat(ai-usage): label every AI call with its feature"`

### Task 5: Admin endpoint, proxy and page

**Files:**
- Create: `backend/app/services/ai_pricing.py`, `frontend/app/api/admin/ai-usage/route.ts`, `frontend/app/admin/(panel)/ai-usage/page.tsx`
- Modify: `backend/app/routers/admin.py` (add `GET /admin/ai-usage`), `frontend/app/admin/(panel)/layout.tsx` (nav entry "AI Usage")
- Test: `backend/tests/test_ai_usage_admin.py`, `frontend/app/api/admin/ai-usage/route.test.ts`, `frontend/app/admin/(panel)/ai-usage/page.test.tsx`

**Interfaces:**
- Consumes: `AiTokenUsageDaily`, `require_admin`, `requireAdminBackendToken` (`lib/admin-guard.ts`; follow `app/api/admin/consultation-packages/route.ts`).
- Produces:
```python
def price_for(model: str) -> Optional[tuple[float, float]]   # per million tokens (input, output) from AI_PRICE_<MODEL>_INPUT_PER_MILLION / _OUTPUT_PER_MILLION; model key uppercased with non-alphanumerics replaced by "_"; None when unset
# GET /admin/ai-usage?from=YYYY-MM-DD&to=YYYY-MM-DD ->
# { rows: [{ day, feature, model, calls, hits, unknownCalls, inputTokens, outputTokens, thinkingTokens, savedInputTokens, savedOutputTokens, estimatedCost: number | null }], totals: {...}, hitRate: number | null }
```

- [ ] **Step 1: Write failing backend tests:** a non-admin gets 403 and a signed-out caller 401 (same order as the other admin routes); totals and `hitRate` (hits over calls plus hits) are correct for a fixture; the default range is the last 7 days and `to` before `from` is 422; `estimatedCost` is null when no price is set and correct when `AI_PRICE_GEMINI_X_INPUT_PER_MILLION` and the output price are set (monkeypatch `price_for` inputs); unknown calls are shown separately from zero.
- [ ] **Step 2: Implement the endpoint and `ai_pricing`;** run the tests.
- [ ] **Step 3: Write failing frontend tests:** the proxy returns 401/403 from the guard without calling upstream and passes a valid response through, with a 502 on upstream failure; the page renders totals by feature and model, the hit rate, tokens saved, a cost column only when any row has a cost, and a clear "tokens only: set AI_PRICE_* to see cost" note otherwise.
- [ ] **Step 4: Implement the proxy, page and nav entry;** run the frontend tests and `cd frontend && npx tsc --noEmit`.
- [ ] **Step 5: Commit.** `git add backend frontend && git commit -m "feat(ai-usage): admin AI usage endpoint and page"`

### Task 6: Verification, deploy order, ledger

**Files:**
- Modify: `docs/tasks.md`, `docs/superpowers/specs/2026-11-29-ai-token-accounting-design.md` (note the final migration number)

- [ ] **Step 1: Quality gates.** `cd backend && python -m pytest`; `cd frontend && npx tsc --noEmit && npx jest` (only the 6 known failures); `/pre-check`.
- [ ] **Step 2: Deploy order.** Merge and deploy the Task 1 commit first; confirm the migration applied in production (the `_prisma_migrations` table lists it) before deploying Tasks 2 to 5.
- [ ] **Step 3: Production check.** After one day of traffic, open `/admin/ai-usage`: every feature that ran appears with a non-"unknown" label, totals look plausible against the provider's own dashboard, and the unknown-call count is small.
- [ ] **Step 4: Ledger.** Update TASK-062 with what shipped and the first week's numbers.
- [ ] **Step 5: Push.** `git push -u origin HEAD`
