# AI response cache rollout, Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Steps marked **[Prateek]** need production credentials or a product decision and must not be attempted by an agent.

**Goal:** Switch on the already-built AI response cache in production, one feature at a time, with proof that it works on a real database, a rollback path at every stage, and recorded hit-rate numbers.

**Architecture:** No new cache code. Two small test additions pin current behaviour (each feature's scope, and what `AI_CACHE_ENABLED` alone turns on); the rest is a verified, staged environment-variable rollout on Railway.

**Tech Stack:** Railway environment variables, the existing `ai_cache` service and `ai_response_cache` table, Prisma migrations, pytest.

**Spec:** `docs/ai-response-cache-design.md` (Phase 1 and its rollout), ledger TASK-063 in `docs/tasks.md`.

**Branch:** the two test additions go on a new branch from `main` (suggest `chore/ai-cache-rollout`).

## Global Constraints

- Work in `Coding/Self/CoffeeWithAstro` (personal git identity). Never touch global git config. Never run the smoke script against production; never print or paste a database URL.
- **Always set `AI_CACHE_FEATURES` explicitly** when enabling. With `AI_CACHE_ENABLED=true` and no `AI_CACHE_FEATURES`, the built-in default list (`yearly_report`, `jaimini_reading`, `prediction`, `chat`, `dream`, `coffee_reading` in `backend/app/ai_cache_config.py`) turns on all six, including chat, dream and coffee reading, which the cache design wanted off for version one.
- Staged order, one change per stage, a day or two apart: `jaimini_reading`, then add `yearly_report`, then add `prediction`. Chat, dream and coffee reading stay off until the week-one review.
- Rollback at every stage: unset `AI_CACHE_ENABLED` (Railway redeploys on a variable change). Today's behaviour then returns exactly.
- A cache hit still consumes one user credit (the design's recommended default) until Prateek decides otherwise.
- Production's database must have the cache migrations applied before the flag is turned on; production was six migrations behind on 2026-09-21.
- Run `/pre-check` before pushing the test additions; backend must have no new failing tests.

## Review Focus

- `AI_CACHE_ENABLED=true` with `AI_CACHE_FEATURES` unset or misspelt (for example `jaimini` instead of `jaimini_reading`): the runbook must make the effective feature list visible before and after the change.
- A cache table missing in production when the flag is on: lookups and stores degrade to a miss and the answer is still served; verified once on purpose in staging.
- A `shared`-scope feature whose prompt later gains a name or free-text field: the scope test must fail for it.
- Two identical requests at the same moment (a double click): one provider call, one stored row.
- A prediction or report served from cache after the user's chart data or the rules changed: the key changes with the prompt, so it must miss; confirm with a real edit in staging.

---

### Task 1: Pin each feature's cache scope and the default-features behaviour (code)

**Files:**
- Create: `backend/tests/test_ai_cache_policies.py`

**Interfaces:**
- Consumes: `CachePolicy` and its `scope`, `feature`, `user_id` fields (`app/services/ai_cache.py`), `ai_cache_config.is_cache_active_for`, `ai_cache_config.get_ttl_seconds`, and the policy construction at each call site (`jaimini_reading.py`, `yearly_report.py`, `prediction_service.py`, `chat_service.py`, `dream.py`, `coffee_reading.py`). Read each call site first and assert what it actually builds.
- Produces: tests only.

- [ ] **Step 1: Write the tests.**
  - One test per feature asserting the policy it builds: Jaimini reading is `shared`; category-only predictions are `shared`; a prediction with a free-text question is `user` with the caller's id; yearly report, chat and dream are `user`; coffee reading's key includes the image bytes (use `_vision_cache_key` with two different images and assert different keys).
  - `test_enabled_without_feature_list_activates_all_six`: with `AI_CACHE_ENABLED=true` and `AI_CACHE_FEATURES` unset, `is_cache_active_for` is true for all six features. This documents the surprise on purpose.
  - `test_feature_list_restricts_activation`: with `AI_CACHE_FEATURES=jaimini_reading`, only that feature is active and the other five are not.
  - `test_disabled_switch_wins`: with `AI_CACHE_ENABLED` unset or false, no feature is active even if `AI_CACHE_FEATURES` is set.
- [ ] **Step 2: Run.** `cd backend && python -m pytest tests/test_ai_cache_policies.py -v`. Expected: PASS if the code already behaves this way; any FAIL is a real finding. Record it in the ledger and do not change the cache code without Prateek.
- [ ] **Step 3: Commit.** `git add backend/tests/test_ai_cache_policies.py && git commit -m "test(ai-cache): pin per-feature scope and the enable switch behaviour"`

### Task 2: Verify production's migrations **[Prateek]**

- [ ] **Step 1:** From `frontend/`, with the production `DATABASE_URL` in the shell only (never written to a file or pasted into chat), run `npx prisma migrate status`. Expected: "Database schema is up to date" and the cache migrations (`ai_response_cache`, `ai_precomputed_result`) listed as applied.
- [ ] **Step 2:** If any migration is pending, deploy through the normal path (the Vercel build runs `scripts/migrate-deploy.js`), then re-run Step 1 until it is clean. Do not continue otherwise.
- [ ] **Step 3:** Write the result and the date into the TASK-063 ledger entry.

### Task 3: Smoke test on a real Postgres

**Files:** none changed; uses `backend/scripts/ai_cache_smoke.py`.

- [ ] **Step 1: Start a throwaway database.** `docker run -d --name cwa-smoke -e POSTGRES_PASSWORD=smoke -p 5433:5432 postgres:16` (or any local Postgres).
- [ ] **Step 2: Apply the migrations.** `cd frontend && DATABASE_URL=postgresql://postgres:smoke@localhost:5433/postgres npx prisma migrate deploy`.
- [ ] **Step 3: Run the smoke script** exactly as its header shows, with the same local `DATABASE_URL`, non-placeholder `SECRET_KEY` and `AGENT_TOKEN_SECRET`, and a generated `CHART_PAYLOAD_KEY`: `cd backend && .venv/bin/python scripts/ai_cache_smoke.py`. Expected: exit code 0 with every check passing (upsert, hit counting, expiry on the database clock, purge, delete, users foreign key).
- [ ] **Step 4: Prove the degrade path once.** Drop the `ai_response_cache` table in the throwaway database, call `generate_text` with the cache enabled (a small script or an existing test with a real connection), and confirm the answer is returned and a miss is logged, with no exception. Recreate the table.
- [ ] **Step 5: Clean up** (`docker rm -f cwa-smoke`) and record the outcome in the ledger.

### Task 4: Confirm the defaults **[Prateek]**

- [ ] **Step 1:** Prateek confirms or changes, in the TASK-063 ledger entry: (1) a cache hit still consumes a credit; (2) `shared` scope only for Jaimini readings and category-only predictions; (3) chat and dream stay off for now; (4) the TTLs in `ai_cache_config.py` (reports 30 days, Jaimini 30 days, prediction 1 day, chat 6 hours, dream 1 day).
- [ ] **Step 2:** If a default changes, make that one change and its test on the same branch before Task 5.

### Task 5: Staged enable **[Prateek]**, with an agent watching the numbers

For each stage, set the Railway variables, wait for the redeploy, then watch for the stated period.

- [ ] **Stage 1 (`jaimini_reading`):** set `AI_CACHE_ENABLED=true` and `AI_CACHE_FEATURES=jaimini_reading`. Check the effective list in the `GET /admin/ai-status` response (cache section). Watch 48 hours.
- [ ] **Stage 2 (add `yearly_report`):** set `AI_CACHE_FEATURES=jaimini_reading,yearly_report`. Watch 48 hours.
- [ ] **Stage 3 (add `prediction`):** set `AI_CACHE_FEATURES=jaimini_reading,yearly_report,prediction`. Watch 7 days.
- [ ] **Pass check at each stage:** (a) repeat requests show hits (the `hits` counter in `/admin/ai-status`, or `/admin/ai-usage` once TASK-062 is live); (b) provider failures do not rise; (c) `skips` are explained (canned fallbacks and non-JSON are never stored); (d) the `ai_response_cache` table size is growing slowly and expired rows are being purged; (e) no user-visible change except faster repeats.
- [ ] **If any check fails:** unset `AI_CACHE_ENABLED`, confirm `/admin/ai-status` shows the cache inactive, write down what failed in the ledger, and stop.

### Task 6: Week-one review and ledger

- [ ] **Step 1:** Record, per feature, the expected and the actual hit rate (from `/admin/ai-usage` if TASK-062 has shipped, otherwise from the counters) and the estimated tokens saved if available.
- [ ] **Step 2:** Decide, with Prateek, whether to enable chat and dream, and whether hits should stop consuming a credit.
- [ ] **Step 3:** Update TASK-063 in `docs/tasks.md` with every result above and the date of each stage, and push the branch: `git push -u origin HEAD`.
