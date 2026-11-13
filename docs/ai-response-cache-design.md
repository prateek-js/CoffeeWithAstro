# AI response cache - design

> **Status:** proposed, not built. Written 2026-11-13.
> **Goal:** stop paying Gemini (money and tokens) to regenerate an answer we already have, when
> a user, or different users with identical chart data, ask for the same thing again.

Contents: [What the code does today](#what-the-code-does-today) - [Design](#design) -
[Per-feature policy](#per-feature-policy) - [Quota semantics](#quota-semantics) -
[Failure and safety rules](#failure-and-safety-rules) - [Observability](#observability) -
[Rollout](#rollout) - [Tests](#tests) - [Risks](#risks) - [Decisions needed](#decisions-needed) -
[Alternatives](#alternatives-considered)

---

## What the code does today

Facts this design depends on (all verified in the repo on 2026-11-13):

- **One chokepoint.** Every text feature calls `ai_provider.generate_text(system_prompt,
  user_prompt, model=...)` (`backend/app/services/ai_provider.py`): chat, prediction, yearly
  report, Jaimini reading, dream, and the agent tools. Coffee-cup reading uses a separate
  `generate_vision` (image bytes, never persisted).
- **Failures return a string, not an exception.** A missing key or any API error returns the
  canned text prefixed with `FALLBACK_MARKER`; `is_ai_failure()` detects it. Failures are
  classified and counted in an in-process ledger (`/admin/ai-status`).
- **Quota is charged before the AI call and refunded on failure.** `check_and_consume_quota`
  runs first (402 if exhausted); callers call `refund_quota` when `is_ai_failure(raw)` is true
  (`ai_quota.py`, `yearly_report.py`, `chat_service.py`, ...).
- **Prompts are deterministic functions of chart data.** The system prompt embeds a chart
  summary (Sun/Moon/Ascendant, current Mahadasha/Antardasha at `now`, top KP significators) and
  the matched rules text. `now` only affects the dasha lords, so the prompt changes only when
  the chart, the rules, or the running dasha changes - not every second. Chat adds
  `conversation_history` + `message` as JSON in the user prompt.
- **An unrelated `chart_cache` table exists.** It caches computed chart JSON per
  `(kundliId, houseSystem, cacheDate)`. It is not an AI cache and stays as is.
- **Schema changes go through Prisma** (`frontend/prisma/schema.prisma`, migrations
  latest is `0015_agent_daily_usage`); the SQLAlchemy models in `backend/app/models/` mirror it. The next
  migration is `0016`.

## Design

Cache **inside `generate_text`**, keyed on the exact request. No call site needs to know the
cache exists except to pass a policy.

```
caller -> check_and_consume_quota -> generate_text(system, user, model, cache=CachePolicy)
                                        |
                                        +-- key = sha256(SCHEMA_V | model | system | user)
                                        +-- policy.enabled? -> lookup (key, scope, not expired)
                                        |      hit  -> return stored text (no Gemini call)
                                        |      miss -> single-flight Gemini call
                                        |                -> store ONLY if valid + not a failure
                                        +-- return text (same string contract as today)
```

### Cache key

`sha256` over: `CACHE_SCHEMA_VERSION`, `model`, `system_prompt`, `user_prompt`, plus the policy's
`scope`. Because the prompts already carry the chart facts, rules text and dasha lords, the key
**invalidates itself** when any of those change, and when someone edits a prompt template.
Including `model` means switching Gemini models cleanly misses instead of serving old-model
output. Bump `CACHE_SCHEMA_VERSION` only if the stored response format changes.

### Scope

- `user:<user_id>` - the answer may contain or reflect user-specific free text (chat, dream).
- `shared` - the prompt contains only chart facts and rules, so any user with an identical
  prompt would get an identical answer anyway (e.g. category-only predictions, Jaimini reading).
  This is where most of the saving is, and it is **opt-in per feature**.

Scope is part of the hash, so a `shared` row can never be read as a `user` row.

### Storage: Postgres table `ai_response_cache`

Postgres is already in the stack, there is no new infrastructure, and rows survive deploys
(Railway redeploys on every variable change). Add Redis only if lookup latency becomes a
measured problem.

| column | type | notes |
|---|---|---|
| `key` | text PK | hex sha256 |
| `feature` | text | `prediction`, `yearly_report`, ... (for metrics and purge) |
| `scope` | text | `shared` or `user` |
| `user_id` | text null, FK `users` ON DELETE CASCADE | set for `user` scope so account deletion removes cached answers |
| `model` | text | for debugging and targeted purge |
| `response` | text | the raw string `generate_text` returned |
| `created_at` | timestamptz | default now() |
| `expires_at` | timestamptz | lookup ignores expired rows |
| `hit_count` | int | default 0 |
| `last_hit_at` | timestamptz null | |

Index on `expires_at`, and on `(feature, created_at)`. **Prompts are never stored**, only their
hash, so the table adds no new copy of user free text beyond the model's own answer.

Delivery: Prisma model + migration `0016_ai_response_cache` in `frontend/prisma`, mirrored by
`backend/app/models/ai_response_cache.py`.

### Single-flight

Concurrent identical requests (a user double-clicking, a report page reloaded) should share one
Gemini call. Keep a per-process `dict[key, asyncio.Future]`; the first request makes the call,
others await it. Per-process only: across workers a rare duplicate call is acceptable.

### Expiry and cleanup

- Reads ignore rows where `expires_at <= now()`.
- Writes opportunistically delete a small batch of expired rows (`LIMIT 100`) so the table
  cannot grow unbounded without a cron job. A scheduled purge can be added later.

### Gemini-side caching (complementary, not a substitute)

Separately from this table, order prompts so the **static part comes first** (instructions,
rules text) and the per-user part last, which lets Gemini's own prefix caching apply on cache
misses. Check the current Gemini docs for minimum prefix sizes and pricing before investing in
explicit context caching; it only pays off if the static prefix is large.

### Configuration

Read live (not at import), following `app/ai_quota_config.py`:

- `AI_CACHE_ENABLED` - master switch, **default off** until measured in production.
- `AI_CACHE_TTL_<FEATURE>_SECONDS` - per-feature override of the defaults below.

## Per-feature policy

| Feature | Cache? | Scope | Default TTL | Why |
|---|---|---|---|---|
| Yearly report | yes | per-kundli via prompt, `user` | 30 days | Expensive premium call; same chart + year gives the same report. Year is inside the prompt. |
| Jaimini reading | yes | `shared` | 30 days | Prompt is built from chart inputs only. |
| Prediction (category only) | yes | `shared` | 24 h | Prompt is tier + chart summary + rules. Short TTL because the dasha can roll over. |
| Prediction (free-text question) | yes | `user` | 24 h | The question text is user input. |
| Chat | **off in v1** | `user` if enabled | 1 h | History makes exact repeats rare, and a user who re-asks usually wants a fresh answer. Revisit with real hit-rate data. |
| Dream | **off in v1** | `user` if enabled | 24 h | Free-form dream text, low repeat rate. |
| Coffee reading (vision) | **never** | - | - | Image input; bytes are deliberately never persisted. |

## Quota semantics

**Recommended: a cache hit still consumes the normal credit.** The user received a complete
report, so charging is consistent, and it needs no change to any call site's
consume-then-refund flow. The saving is our Gemini bill, not the user's credits. A hit never
fails, so it never triggers a refund.

The alternative (hits are free, i.e. consume after a miss or refund on a hit) is better
marketing but changes the order of operations in six call sites and weakens the existing
"consume first, fail closed" guarantee. If chosen, do it as a follow-up behind its own flag.

## Failure and safety rules

1. **Never store a failure.** Do not store when `is_ai_failure(raw)` is true (canned fallback or
   empty). Otherwise one outage or a retired model keeps being served after the fix.
2. **Store only text that parses as a JSON object**, since every feature requests JSON mode.
   A truncated or prose answer (we saw this with a thinking model and a small token cap) is not
   worth replaying.
3. **A cache error must never break a request.** Any DB error on lookup or store is logged and
   treated as a miss; the request proceeds to Gemini.
4. **Callers that fail to parse a cached answer** should evict it (`invalidate(key)`) before
   falling back, so one bad row cannot be replayed until its TTL ends.
5. **Per-user rows are deleted with the user** (FK cascade), and `user` scope is part of the
   key, so one user's answer is never returned to another.
6. **Shared scope only where the prompt holds no free text.** Reviewed per feature in the table
   above; adding a new feature defaults to `user` scope.
7. **Model changes miss cleanly** because `model` is in the key.

## Observability

Extend the existing in-process ledger and `GET /admin/ai-status` with `cache`:
`hits`, `misses`, `stores`, `skipped` (by reason: failure, invalid JSON, disabled), `errors`.
Add one structured log line per lookup (`ai_cache feature=... outcome=hit|miss`). Counters are
per-process like the rest of the ledger, which the endpoint already documents. The durable
numbers are in the table itself (`hit_count` per row, `feature`, `created_at`), so a SQL
query gives the real hit rate across restarts and workers.

Measure first: run with `AI_CACHE_ENABLED` on for the shared-scope features only and read the
hit rate before extending to anything else. I am deliberately not estimating savings here; the
hit rate depends on real traffic that this repo does not contain.

## Rollout

1. Prisma model + migration `0016`, SQLAlchemy model, settings (flag default off).
2. `ai_cache` service: key building, get/put/invalidate, expiry purge, single-flight. Unit
   tests with the failure rules above.
3. Wire `CachePolicy` into `generate_text`; no behaviour change while the flag is off.
4. Enable per feature in the order: Jaimini, yearly report, prediction. Add the counters to
   `/admin/ai-status`.
5. After a week of data, decide on chat and dream, and on hit-free credits.

Each step is independently committable and revertible; turning `AI_CACHE_ENABLED` off restores
today's behaviour exactly.

## Tests

- Same prompts + model + scope hit; any change to model, system prompt, user prompt or scope misses.
- A `user` row is never returned to a different user; a `shared` row is returned across users.
- Expired rows miss; the opportunistic purge removes expired rows and no live ones.
- Canned fallback, empty text and non-JSON text are never stored.
- DB errors on lookup/store degrade to a miss without raising.
- Concurrent identical calls make one provider call (single-flight).
- Flag off: provider is called every time and nothing is written.
- Quota: a hit consumes exactly one credit, and no refund path runs.
- Deleting a user cascades to their cache rows.

## Risks

- **Stale answer after a rules edit.** Rules text is inside the prompt, so edits change the key.
  This relies on matched-rules text being in the prompt for the feature; verify per feature
  before enabling.
- **Shared scope leaks personalization.** Only safe where the prompt has no per-user text. If a
  feature later adds a name or a free-text field to its prompt, it must move to `user` scope;
  a test asserting each feature's scope is worth having.
- **Replayed poor answer.** One bad generation is served until TTL ends. Mitigated by JSON
  validation and caller-side eviction; short TTLs on anything not clearly stable.
- **Table growth.** Bounded by TTL plus the opportunistic purge; watch size after launch.
- **Preview models.** `gemini-3.1-pro-preview` may change behaviour without a model-id change,
  so cached premium answers could outlive a silent model update. Keep premium TTLs modest
  while the premium model is a preview.

## Decisions needed

1. Cache hits consume credit (recommended) or are free?
2. OK to use `shared` scope for category-only predictions and Jaimini readings?
3. Chat and dream: leave off for v1 (recommended)?
4. Default TTLs in the policy table - adjust?

## Alternatives considered

- **In-memory LRU in each process.** Zero infrastructure, but lost on every Railway redeploy and
  not shared between workers, so the hit rate is poor. Could sit in front of Postgres later.
- **Redis.** Faster and has native TTL, but adds a service to run and pay for. Not justified
  until Postgres lookups are shown to be slow.
- **Only rely on Gemini context caching.** Reduces input-token cost on misses but still pays
  for generation and still calls the API; it complements this design and does not replace it.
- **Caching in each router.** Six places to get the failure rules wrong; the chokepoint avoids that.
