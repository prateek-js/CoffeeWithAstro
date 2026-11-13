# AI response cache - design

> **Status:** rollout steps 1-4 implemented behind `AI_CACHE_ENABLED` (default off); not yet
> (2026-11-13, later) Phase 2A's first use is BUILT: yearly-report revisits are free via
> `ai_precomputed_result` (migration `0017`) — see [2A](#2a-precomputed-results-build-first).
> Chat, dream and coffee reading are now in the default `AI_CACHE_FEATURES` list; coffee
> reading's key hashes the image bytes.
> verified on a real Postgres (run `backend/scripts/ai_cache_smoke.py`). Written 2026-11-13.
> Built with the design's recommended defaults: a hit still consumes credit, chat and dream
> are off by default, `shared` scope only for Jaimini readings and category-only predictions.
> **Goal:** stop paying Gemini (money and tokens) to regenerate an answer we already have, when
> a user, or different users with identical chart data, ask for the same thing again.

Contents: [What the code does today](#what-the-code-does-today) - [Design](#design) -
[Per-feature policy](#per-feature-policy) - [Quota semantics](#quota-semantics) -
[Failure and safety rules](#failure-and-safety-rules) - [Observability](#observability) -
[Rollout](#rollout) - [Tests](#tests) - [Risks](#risks) - [Decisions needed](#decisions-needed) -
[Phase 2](#phase-2---precomputed-results-and-semantic-cache-proposal) -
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

## Phase 2 - precomputed results and semantic cache (proposal)

> **Status:** proposal only, nothing built. Everything above is Phase 1 (exact-match cache).

Phase 1 helps reports, where the same chart and year give the same prompt. It will not help
chat at scale: every question and conversation history is different, so exact matches are rare.
Phase 2 is how the token savings extend to chat and to heavy per-chart content. Build it in the
order below, and only after Phase 1 has produced real numbers.

### 2.0 Measure tokens first (prerequisite)

We cannot claim token savings without counting tokens. Record the provider's reported prompt and
output token counts per call (the Gemini response carries usage metadata; confirm the field names
for the pinned SDK) and add them to the `ai_cache` counters, split by feature and by hit/miss.
A hit's saving is the tokens the same request would have used. Every later decision (is a
semantic cache worth it, which feature to precompute) should be made from these numbers.

### 2A. Precomputed results (build first)

A durable, per-chart store, different from the Phase 1 cache in three ways: no TTL, keyed by
chart and kind rather than by prompt hash, and invalidated by a change in inputs rather than by time.

Table `ai_precomputed_result` (Prisma + SQLAlchemy mirror, same conventions as Phase 1):

| column | notes |
|---|---|
| `id` | PK |
| `kundliId` | FK `kundlis` ON DELETE CASCADE, so deleting a chart deletes its results |
| `kind` | `yearly_report`, `jaimini_reading`, `chart_essence`, ... |
| `variant` | e.g. the year for a yearly report; empty otherwise |
| `inputsHash` | hash of everything the result depends on: chart data, matched rules text, prompt version, model |
| `content` | the validated JSON answer |
| `model`, `createdAt` | for debugging |

Unique on `(kundliId, kind, variant, inputsHash)`. A request computes the current `inputsHash`:
a row with that hash is served; otherwise the result is generated, validated with the same
rules as Phase 1 (never store failures or unparseable output), and stored. Editing a chart, a
rule, the prompt or the model changes the hash, so stale content is never served and old rows
can be purged later.

Kinds worth precomputing:
- **Yearly report and Jaimini reading** - already generated per request today; storing them
  durably per chart turns "regenerate every 30 days" into "regenerate when something changed".
- **Chart essence** - a short plain-language summary of the chart (strengths, current stretch
  of life, main themes). Chat then sends this instead of the long chart summary and rules text on
  every turn, which cuts input tokens on every chat message.
- **Periodic outlooks** (daily or monthly) - candidates for background generation.

Generation timing is a decision (see below): lazily on first request is simplest; background
generation after chart creation, nightly, or before a new year starts costs tokens for charts
nobody reads, so it needs a budget cap. If the provider offers a cheaper batch mode, use it for
non-urgent background work (check current pricing and limits before committing).

Quota is unchanged: a user still spends a credit when they ask for a report; background
generation is our cost, not theirs.

### 2B. Cheaper chat without a vector database

These need no new storage and likely save more per chat turn than a semantic cache:
- **Rolling conversation summary:** keep the last few turns verbatim plus a short summary of
  earlier ones, instead of resending the whole history.
- **Stable prefix first:** order each prompt as static instructions, then the chart essence
  (2A), then the conversation, so the provider's prefix caching and explicit context caching can
  apply. Confirm minimum prefix sizes and pricing in the current docs before relying on it.
- **Model routing:** the lite model for simple turns; the premium thinking model only where the
  user asked for it (already the case through `mode`).

### 2C. Semantic cache (last, and narrow)

Embed the question and return a stored answer to a sufficiently similar earlier question.

Why it is risky here: chat answers depend on the user's chart. "Will I get a promotion?" asked
by two different people must never share an answer. So it is only safe in two shapes:
1. **Non-personal questions** (general explanations that mention no chart). Needs a gate that
   classifies a question as personal or generic; a wrong "generic" verdict is the failure mode.
2. **Same user, same chart:** the user rephrases a question they already asked. Scope is
   `user:<id>` plus the chart's `inputsHash`, never shared.

Design points:
- Table `ai_semantic_cache`: `id`, `feature`, `scopeKey`, `embedding vector(N)`, `answer`,
  `createdAt`, `expiresAt`, `hitCount`, `userId` (FK cascade for per-user rows). Prefer storing
  the embedding and answer only, not the question text; embeddings can still reveal content, so
  per-user rows are deleted with the account like Phase 1 rows.
- **Shadow mode before serving:** compute the nearest match and log it without using it, then
  review a sample (human or judge model) to pick a similarity threshold that meets a precision
  target. Enable serving only after that, per feature.
- Embedding calls cost tokens too; the saving is only real when the avoided generation is much
  larger than the embedding call. 2.0's counters show whether it is.

### Where the data lives, and when to leave Postgres

Start with the existing Postgres: the exact-match cache and the precomputed results are plain
tables. For vectors, prefer the `pgvector` extension inside the same database if the managed
Postgres supports it (verify on Railway; I have not checked). Move out only when measurements
say so:
- **Exact-match lookups slow or the table large** (p95 lookup latency, table size): put a Redis
  in front for the exact-match path.
- **Many embeddings or slow nearest-neighbour queries:** a dedicated vector store (Qdrant,
  Pinecone, ...). Set the actual thresholds from measured latency and row counts, not guesses.

Moving later is cheap because callers only see `ai_cache` and the lookup/store functions; the
backing store can change behind them.

### Phase 2 rollout

1. 2.0 token accounting; run Phase 1 for a while and read the numbers.
2. 2A precomputed results for yearly report and Jaimini reading, then chart essence for chat.
3. 2B rolling summary and prompt ordering for chat.
4. 2C shadow mode; serve only if the measured precision is acceptable.

Each step is independently shippable and behind its own flag, like Phase 1.

### Phase 2 risks
- **Wrong answer from the semantic cache** shown to the wrong person. Mitigation: narrow scope,
  shadow mode, per-feature enablement, an easy kill switch.
- **Stale precomputed content.** The `inputsHash` must include every input (matched rules text,
  prompt version, model). A missing input silently serves old content; test each kind for it.
- **Background generation spend** on charts nobody reads. Mitigation: budget cap, lazy first.
- **Privacy:** stored embeddings and answers are user data; scope per user, delete with the
  account.
- **Over-building:** each step is worth doing only if 2.0's numbers show a meaningful saving.

### Phase 2 decisions needed
1. Precompute lazily on first request (recommended) or eagerly in the background?
2. Is it acceptable to store question embeddings (per-user scope, deleted with the account)?
3. Chat history policy: how many recent turns stay verbatim, and what the summary may keep.
4. Which comes first for chat: chart essence (2A) or rolling summary (2B)? Recommended: 2A.

## Alternatives considered

- **In-memory LRU in each process.** Zero infrastructure, but lost on every Railway redeploy and
  not shared between workers, so the hit rate is poor. Could sit in front of Postgres later.
- **Redis.** Faster and has native TTL, but adds a service to run and pay for. Not justified
  until Postgres lookups are shown to be slow.
- **Only rely on Gemini context caching.** Reduces input-token cost on misses but still pays
  for generation and still calls the API; it complements this design and does not replace it.
- **Caching in each router.** Six places to get the failure rules wrong; the chokepoint avoids that.
