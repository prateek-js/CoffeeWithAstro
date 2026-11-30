# Knowledge memory: a reviewed textbook library, tap-to-explain, and grounded predictions

Date: 2026-11-29. Status: **Approved by Prateek 2026-11-29**, with the defaults listed under Open decisions accepted. Implementation plan: `docs/superpowers/plans/2026-11-29-knowledge-memory.md`. The design review's smaller gaps are settled below and marked "my call"; decision 0 was answered (token accounting is TASK-062). Ledger entry: TASK-061 in `docs/tasks.md`. Builds on `docs/ai-response-cache-design.md` (Phase 1 exact-match cache, Phase 2A stored per-chart results, including the chat chart essence, which are built).

## Intent
Prateek wants the app to build its own "memory" so it uses fewer AI tokens in chat and predictions, and the answers stay good. Decided in conversation:

- **Personal predictions stay fresh.** Two people matching the same rules can still differ because of the other planets, so a stored prediction is never reused for a different chart.
- **General textbook knowledge is stored once and reused:** ascendant qualities, a planet in each house, a planet in each sign, nakshatras, dasha lords, and the basic meaning of each house, planet and sign.
- Both uses are in: **(1) a library with tap-to-explain**, and **(2) grounding of personal predictions** with the relevant textbook entries.

The app's memory then has three layers: this new **textbook layer** (shared, static, reviewed), the **per-chart layer** (already built: chart essence, stored yearly reports, exact-match cache), and a **per-user layer** (a rolling chat summary, proposed in the cache design and not part of this task).

## Goals
- About 300 textbook entries, each with a **plain-language** version for GENERAL users and a **classical** version for ASTROLOGER users, drafted by AI once and **approved by an astrologer** before anyone sees them.
- **Tap-to-explain:** a "What this means" panel in the app that returns the stored entry instantly, with no AI call and no credit.
- **Grounding:** chat and category predictions can receive a small, fixed set of approved entries as reference, behind a switch, switched on only if measured results justify it.
- **Token accounting**, so the effect of grounding and caching is measured, not guessed.
- An admin screen to draft, edit, approve and track coverage.

## Non-goals
- No reuse of any personal prediction or reading across charts.
- No classifier that guesses whether a chat question is "generic" (a wrong guess would show the wrong text). Generic answers come only from explicit entry points such as tap-to-explain.
- No vector or semantic cache in this task.
- No textbook content inside Chart Lab (decided earlier: Chart Lab shows positions only).
- One tradition (Parashari) in version one; no Jaimini or KP entries, and no translations.
- No public, search-engine-facing "learn" pages (a possible later use).
- No mobile app work.

## Anti-goals
- **Nothing unreviewed is ever shown or sent to the AI.** Only `APPROVED` entries are used anywhere.
- **No predictions inside the library.** Entries describe what a placement means in general, never what will happen to a person, never dates, never medical, legal or financial claims.
- **Stored content must never go stale silently.** Editing an entry must invalidate anything that was built from it.
- **Grounding must never make a reading worse or the bill larger without our knowing.** It ships off, and is enabled only from measured numbers and a reviewed sample.
- A missing entry must never break a page or a prompt: the panel hides and the prompt skips it.

## What exists today (relevant facts)
- No prose meanings exist in the repo. A search for house, ascendant or planet-in-house text found only rule-builder conditions and calculation code. The textbook layer is genuinely new.
- Prediction prompts are built in `build_prediction_prompts` (`backend/app/services/prediction_service.py`): persona, natal summary, transit list, then rules context. Chat prompts are built in `build_system_prompt` (`backend/app/services/chat_service.py`): persona, framing, the stored chart essence, an optional rules context.
- The chat chart essence (`chart_essence`) is stored per chart in `ai_precomputed_result`, with an `inputsHash` over the algorithm version, model, birth data and rules (`essence_inputs_hash`, `backend/app/services/precomputed_results.py`). Yearly and Jaimini results are also stored with an `inputsHash`.
- The exact-match cache (`ai_response_cache`, `backend/app/services/ai_cache.py`) keys on the whole prompt, so a prompt change misses by design. It is controlled by `AI_CACHE_ENABLED` (default off) and `AI_CACHE_FEATURES`.
- **There is no token accounting.** A search of `backend/app` for token-usage fields found nothing, so no saving can be claimed yet.
- Admin authoring precedent: the consultation packages admin (Prisma table, admin API, admin page) and the rules admin. The planet hover card (`components/chart/PlanetHoverCard.tsx`) shows planet facts inside the SVG chart.
- Profiles: `lib/user-profile.ts` classifies each page `astrologer` / `general` / `both`; the profile is read from the database per request.

## Approaches considered
1. **Library with tap-to-explain only.** No AI per view, safe, and the cheapest. Chosen as the base.
2. **Library plus grounding of personal predictions (chosen, with grounding off until measured).** Adds consistency and reviewed wording to readings. It adds input tokens per request, so it is a quality feature that must justify its cost with numbers.
3. **Hand-written only.** Best quality, weeks of writing before anything ships. Rejected as the start; the review step keeps the quality bar.

Rejected for chat: an automatic "is this question generic?" shortcut, for the reason in Non-goals.

## Design

### Entries
About 297 keys (the 9 grahas include Rahu and Ketu):

| Kind | Key form | Count |
|---|---|---|
| Ascendant quality | `ascendant:<sign>` | 12 |
| Planet in house | `planet_house:<planet>:<1-12>` | 108 |
| Planet in sign | `planet_sign:<planet>:<sign>` | 108 |
| Nakshatra | `nakshatra:<name>` | 27 |
| Dasha lord | `dasha_lord:<planet>` | 9 |
| House meaning | `house:<1-12>` | 12 |
| Planet meaning | `planet:<planet>` | 9 |
| Sign meaning | `sign:<sign>` | 12 |

Each entry has a title, a **plain** text (at most about 60 words, no jargon, for GENERAL) and a **classical** text (at most about 90 words, traditional terms, for ASTROLOGER and for grounding). **Review order and releases (my call, from the design review):** release A is the 54 basics (ascendant, planet, sign, house, dasha lord) plus the 27 nakshatras, 81 entries, because the first three surfaces need exactly those keys (see Part 1). Release B adds planet in house (108), release C adds planet in sign (108). Each release is useful on its own, and each surface shows whatever approved entries exist for a tap.

### Storage
- Prisma model `KnowledgeEntry` plus a migration, mirrored by a read-only SQLAlchemy model: `key` (unique), `kind`, `title`, `plainText`, `classicalText`, `status` (`DRAFT` or `APPROVED`), `version` (increments on every edit), `source` (`ai_draft` or `admin`), `model`, `reviewedBy` and `reviewedAt` (no foreign key), timestamps.
- A **knowledge version** is a hash of the approved entries (key and version) that anything stored can include in its `inputsHash`.
- **Who writes what (my call, from the design review):**
  - `knowledge_entries` has a single writer, the Next admin routes (Prisma, like the consultation packages admin). The backend's SQLAlchemy model for it is read-only.
  - Drafting needs a model call, which lives in FastAPI. So there is an admin-only FastAPI endpoint (`POST /admin/knowledge/draft`, behind `require_admin`) that takes a key, calls `generate_text` and **returns** the draft JSON without storing it. The Next admin route then stores it as a `DRAFT` through Prisma. The batch script uses the same endpoint.
  - The token totals table is the opposite: the backend writes it (as it does `ai_response_cache` and `chart_cache`), and the Next admin view reads it through Prisma. The migration for both tables is a Prisma migration.
  - Rate limiting and logging of drafting live in the FastAPI endpoint.

### Drafting and review
- A backend script and an admin "Draft missing entries" action ask the lite model for one entry at a time, in a strict prompt: textbook meaning in the Parashari tradition only, no predictions, no dates, no medical, legal or financial claims, within the length limits, returned as JSON with both registers. A failed or unparseable answer stores nothing.
- Drafts are `DRAFT` and invisible everywhere. In the admin page an astrologer edits the two texts and approves. An edit bumps `version`; whether it stays approved is the admin's explicit choice on save.
- The admin page lists entries by kind and status, shows coverage ("86 of 297 approved"), and filters to what still needs review.

### Part 1: tap-to-explain
- `GET /api/knowledge?keys=a,b,c` (signed-in; Next route, Prisma-direct) returns only `APPROVED` entries, choosing the plain or classical text from the caller's profile on the server. Missing keys are simply absent. No quota, no credit.
- A small `KnowledgePanel` ("What this means") used in three places in version one: the planet table and ascendant on the chart page (astrologer pages), the nakshatra on the Daily Brew panchang card (both profiles), and a "Chart basics" card (ascendant, Moon sign, Sun sign) on the kundli detail page (both profiles, if the page is open to both; the builder confirms in the registry). A UI flag `knowledge_library` (default FREE) controls it.
- **Which keys each surface asks for (my call):**
  - **Chart basics card:** `ascendant:<sign>`, `sign:<Moon sign>` (labelled Moon) and `sign:<Sun sign>` (labelled Sun). Needs release A.
  - **Daily Brew panchang nakshatra:** `nakshatra:<name>`. Needs release A.
  - **Planet table row (chart page):** one tap opens a stack of up to three entries for that planet, in this order: `planet:<planet>`, `planet_house:<planet>:<house>`, `planet_sign:<planet>:<sign>`. With only release A the stack shows the planet's general meaning; releases B and C add the other two. Parts that have no approved entry are left out of the stack.
- The panel hides itself when there is no approved entry for any key it asked for. It takes a list of keys and renders the entries that exist.

### Part 2: grounding (behind a switch, off by default)
- A backend service reads approved entries and `select_grounding_keys(chart, now, feature)` chooses a small, deterministic list, in this priority order (my call, from the design review): 1 `ascendant:<sign>`, 2 `planet_sign:Moon:<Moon sign>`, 3 `nakshatra:<Moon nakshatra>`, 4 `planet_sign:Sun:<Sun sign>`, 5 `dasha_lord:<Mahadasha lord>`, 6 `dasha_lord:<Antardasha lord>`, then, for predictions only, `planet:<planet>` for each transiting planet in the window in order of ingress date. A cap (default 8 entries, about 2,400 characters) applies by dropping from the end of the list, and the **classical** text is always used. Missing or unapproved entries are skipped, and the next key moves up. (This means grounding needs release A plus `planet_sign` for the Moon and Sun; the admin page shows which grounding keys are still unapproved.)
- The selected entries form one "Reference meanings" block placed with the other static context, before the personal and conversation parts, so prefix caching can still apply. Missing entries are skipped.
- Controlled by `KNOWLEDGE_GROUNDING_ENABLED` (default off) and `KNOWLEDGE_GROUNDING_FEATURES` (default empty; allowed: `chat`, `prediction`), in the same style as the AI cache configuration. Yearly and Jaimini reports are not grounded in version one, so their stored `inputsHash` values stay unchanged.
- Because the exact-match cache keys on the whole prompt, an edited entry changes the prompt and naturally misses.

### Token accounting (now its own task, TASK-062; prerequisite for deciding Part 2)
*This section is kept as background; TASK-062's design doc is the specification, and this task consumes its totals (including the `grounded` and `plain` arm).*
- Record the provider's input and output token counts for every call (confirm the field names for the pinned SDK first) and persist daily totals by feature, model, whether the call was a cache hit, and whether it was grounded. The existing in-process counters reset on every deploy, so the totals are stored in a table.
- An admin view shows the totals, so the effect of the cache, the chart essence and grounding can be read as numbers.

### Deciding whether grounding stays on (my proposal)
- **Cost (live split, my call):** a config value `KNOWLEDGE_GROUNDING_SAMPLE_PERCENT` (default 0 while the switch is off) chooses per request whether grounding is applied; the arm (`grounded` or `plain`) is recorded as a dimension of the token totals, so average input tokens, output tokens and cost per request can be compared.
- **Quality (offline replay, my call):** a replay tool runs a fixed set of stored charts and sample questions through both arms, so the pairs really are paired, and writes the two outputs side by side for the astrologer's review. A live split cannot produce pairs, because the same request never goes through both arms.
- An astrologer reviews a sample (about 10 pairs per feature) for correctness and consistency. Proposed gate: grounded is judged equal or better in at least 8 of 10, and the cost increase is acceptable to Prateek. If not, grounding stays off and the library still delivers its value through tap-to-explain.

## Risks
- **Wrong or inconsistent textbook content,** because schools differ and the AI drafts. Mitigations: the review gate, one tradition labelled in the admin page, short entries.
- **Reviewer workload:** about 600 texts (two registers each). Batches in priority order, so the first useful release needs only the 54 basics.
- **Grounding adds tokens** rather than removing them. It ships off and is judged on numbers.
- **Stale stored content:** any stored result that includes knowledge must include the knowledge version in its `inputsHash`. A test per stored kind covers it (none in version one, since reports are not grounded).
- **Register mismatch:** a GENERAL user must never receive classical jargon, and an ASTROLOGER the simplified text. The server picks the register from the database profile.
- **Admin-only drafting cost** is small (about 300 calls) but should be rate limited and logged.

## Testing and verification (outline)
- Keys: the key generator produces exactly the 297 expected keys, with no duplicates.
- Drafting: invalid or failed model output stores nothing; drafts are invisible to `GET /api/knowledge`; approval makes an entry visible; an edit bumps `version`.
- Register: GENERAL gets plain text, ASTROLOGER gets classical, signed-out gets nothing; a missing key is absent, not an error.
- Grounding: `select_grounding_keys` is deterministic and capped; only approved entries are included; with the switch off the prompts are byte-identical to today's; the block sits before the personal parts.
- Token accounting: counters accumulate per feature and per hit or miss and survive a restart.
- Admin: the guard chain matches the other admin routes (401 before 403); coverage numbers are correct.
- Browser check at 1360 px and 390 px, both themes, both profiles.

## Open decisions
0. **What counts as success for "fewer tokens".** The design review pointed out that this task may deliver no direct saving: tap-to-explain removes an AI call only where users now ask chat these questions, and grounding adds tokens. **Decided by Prateek (2026-11-29):** the deliverables are the reviewed library with tap-to-explain and a numbers-based decision on grounding. The two changes most likely to cut tokens are planned as sibling tasks: switching on the existing exact-match cache (TASK-063) and the rolling chat summary (TASK-064). Token accounting was split out as its own prerequisite task (TASK-062, `docs/superpowers/specs/2026-11-29-ai-token-accounting-design.md`), because the cache rollout, the rolling summary and this task's grounding all need it.
1. **Reviewer and pace.** Default: Prateek (or a delegated astrologer) approves, starting with the 54 basics. Say if someone else should have review rights.
2. **Gate for enabling grounding.** Default: the 8-of-10 rule and Prateek's cost sign-off, as above.
3. **Where tap-to-explain appears first.** Default: the three places above.
4. **Free versus Premium.** Default: tap-to-explain is free for everyone.
5. **Tradition label.** Default: Parashari only, labelled in the admin page.

## Left to the builder
- The exact drafting prompt wording, within the rules above.
- The admin page layout, and the panel's visual design.
- Whether the backend caches approved entries in memory for a few minutes.
- The storage shape of the daily token totals.
