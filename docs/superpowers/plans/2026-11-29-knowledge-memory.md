# Knowledge memory, Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Steps marked **[Prateek]** need a product decision or an astrologer's review and must not be done by an agent.

**Goal:** A reviewed library of about 297 textbook entries (plain and classical text), shown through a "What this means" panel with no AI call, and optionally added to chat and prediction prompts as a small grounding block, off by default and enabled only from measured numbers.

**Architecture:** One shared key scheme, pinned by a fixture both sides test against. Entries live in a Prisma table written only by Next admin routes; drafting is a FastAPI admin endpoint that returns text without storing it. Users read approved entries through a Next route that picks the register from the profile. The backend reads the same table (read-only model) to build a capped grounding block, selected deterministically and placed before the personal parts of the prompt.

**Tech Stack:** Prisma + PostgreSQL, FastAPI + SQLAlchemy, Next.js 15 route handlers and pages, `google-genai` via `generate_text`, jest and pytest.

**Spec:** `docs/superpowers/specs/2026-11-29-knowledge-memory-design.md`. Ledger: TASK-061 in `docs/tasks.md`. Token accounting (TASK-062) is needed to measure grounding; building tasks 1 to 7 does not depend on it.

**Branch:** implement on a new branch from `main` (suggest `feat/knowledge-memory`), not on `docs/feature-designs`.

## Global Constraints

- Work in `Coding/Self/CoffeeWithAstro` (personal git identity). Never touch global git config.
- **Only `APPROVED` entries are ever shown to a user or sent to the AI.** A `DRAFT` is invisible everywhere except the admin page.
- **No predictions in the library.** Entries describe general meaning only: no "you will", no dates, no medical, legal or financial claims. Plain text at most **60 words**, classical text at most **90 words**. Parashari tradition only.
- **Registers:** `plain` for the GENERAL profile and `classical` for the ASTROLOGER profile, chosen on the server from the database profile. Grounding always uses `classical`. Signed-out callers get nothing.
- Keys are exactly the 297 in the spec's table (`ascendant:<sign>`, `planet_house:<planet>:<1-12>`, `planet_sign:<planet>:<sign>`, `nakshatra:<name>`, `dasha_lord:<planet>`, `house:<1-12>`, `planet:<planet>`, `sign:<sign>`). Planet names: Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn, Rahu, Ketu. Sign and nakshatra spellings are those in `backend/app/astro/constants.py` (`SIGN_NAMES`, `NAKSHATRA_NAMES`), which the chart data already uses. Any key outside the set is rejected (400) by every route.
- `knowledge_entries` has a **single writer**: the Next admin routes (Prisma). The backend model is read-only. Drafting is `POST /admin/knowledge/draft` (FastAPI, `require_admin`), which **returns** the draft and stores nothing.
- Tap-to-explain uses no AI, no credit and no quota. It hides itself when no approved entry exists for the keys it asked for.
- Grounding is behind `KNOWLEDGE_GROUNDING_ENABLED` (default off) and `KNOWLEDGE_GROUNDING_FEATURES` (default empty; allowed `chat`, `prediction`). With it off, every prompt is **byte-identical** to today's. Cap: 8 entries and about 2,400 characters, dropping from the end of the priority list. Yearly report and Jaimini reading are not grounded in this task.
- Grounding priority order: `ascendant:<sign>`, `planet_sign:Moon:<sign>`, `nakshatra:<Moon nakshatra>`, `planet_sign:Sun:<sign>`, `dasha_lord:<Mahadasha lord>`, `dasha_lord:<Antardasha lord>`, then for predictions `planet:<planet>` for each transiting planet in ingress-date order. Missing or unapproved entries are skipped and the next moves up.
- Release order for review: A = the 54 basics plus the 27 nakshatras; B = `planet_house` (108); C = `planet_sign` (108).
- Calls into the AI for drafting are admin only, sequential, logged, and not charged to any user. If TASK-062's `feature` argument exists, label them `feature="knowledge_draft"`; if not, omit it and add the label when TASK-062 lands.
- UI flag `knowledge_library` (default FREE). Tailwind and tokens only, no `any`, no new `console.log`. Run `/pre-check` and `tsc` before pushing; backend must have no new failing tests; frontend jest has 6 known pre-existing failures.
- The Prisma migration is applied to production before code that reads the table is deployed.

## Review Focus

- The model drafts a prediction ("you will marry in 2027"), a date, a medical claim, or text over the length limits: the draft is rejected with a reason and nothing is stored.
- A key that is not one of the 297 (a typo, a hostile string, 500 keys in one request): rejected or capped on every route, never a 500 and never a query that scans the table.
- A GENERAL user gets classical text, or an ASTROLOGER gets plain text, through any route or through grounding: pinned by tests on the server-chosen register.
- Grounding when some or all of the selected entries are unapproved or missing: skipped in order; with none left there is no block, no header and a prompt identical to the ungrounded one.
- An admin edits an approved entry: `version` goes up, the entry is only still approved if the admin said so explicitly, and a user fetching right after sees the new text, not a stale copy.

---

### Task 1: The key scheme, pinned on both sides

**Files:**
- Create: `backend/app/services/knowledge_keys.py`, `backend/scripts/gen_knowledge_keys_fixture.py`, `frontend/lib/knowledge-keys.ts`, `frontend/lib/__fixtures__/knowledge-keys.json`
- Test: `backend/tests/test_knowledge_keys.py`, `frontend/lib/knowledge-keys.test.ts`

**Interfaces:**
- Produces (backend):
```python
PLANETS: tuple[str, ...]          # the 9 names above
@dataclass(frozen=True)
class KnowledgeKeyInfo: key: str; kind: str; title: str
def key_ascendant(sign: str) -> str; def key_planet_house(planet: str, house: int) -> str
def key_planet_sign(planet: str, sign: str) -> str; def key_nakshatra(name: str) -> str
def key_dasha_lord(planet: str) -> str; def key_house(house: int) -> str
def key_planet(planet: str) -> str; def key_sign(sign: str) -> str
def all_keys() -> List[KnowledgeKeyInfo]       # exactly 297, unique, stable order
def is_valid_key(key: str) -> bool
```
- Produces (frontend, same names in camelCase): `keyAscendant`, `keyPlanetHouse`, `keyPlanetSign`, `keyNakshatra`, `keyDashaLord`, `keyHouse`, `keyPlanet`, `keySign`, `allKnowledgeKeys(): { key: string; kind: string; title: string }[]`, `isValidKnowledgeKey(key: string): boolean`, and `registerFor(profile: UserProfile): "plain" | "classical"`.

- [ ] **Step 1: Write failing backend tests:** `all_keys()` has 297 unique keys, 12 `ascendant`, 108 `planet_house`, 108 `planet_sign`, 27 `nakshatra`, 9 `dasha_lord`, 12 `house`, 9 `planet`, 12 `sign`; builders produce e.g. `"planet_house:Saturn:7"` and `"planet_sign:Moon:Taurus"`; `is_valid_key` is false for `"planet_house:Saturn:13"`, `"planet:Pluto"`, `""` and a 500-character string; the list equals the fixture file `frontend/lib/__fixtures__/knowledge-keys.json`.
- [ ] **Step 2: Run to confirm failure.** `cd backend && python -m pytest tests/test_knowledge_keys.py -v`; expected FAIL.
- [ ] **Step 3: Implement the backend module** from `app.astro.constants` (`SIGN_NAMES`, `NAKSHATRA_NAMES`) and write the fixture with `gen_knowledge_keys_fixture.py` (run it, commit the JSON).
- [ ] **Step 4: Write failing frontend tests:** `allKnowledgeKeys()` deep-equals the fixture; builders and `isValidKnowledgeKey` behave as above; `registerFor("GENERAL")` is `"plain"` and `registerFor("ASTROLOGER")` is `"classical"`. Run `cd frontend && npx jest lib/knowledge-keys.test.ts`; expected FAIL.
- [ ] **Step 5: Implement the frontend module** with its own copies of the planet, sign and nakshatra lists (the fixture test fails if they drift); run both suites; expected PASS.
- [ ] **Step 6: Commit.** `git add backend frontend && git commit -m "feat(knowledge): shared key scheme pinned by a fixture"`

### Task 2: Table, migration and read-only model

**Files:**
- Modify: `frontend/prisma/schema.prisma`
- Create: `frontend/prisma/migrations/<next free number>_knowledge_entries/migration.sql`, `backend/app/models/knowledge_entry.py`
- Test: `backend/tests/test_model_metadata.py`, `frontend/lib/knowledge-schema.test.ts`

**Interfaces:**
- Produces:
```prisma
enum KnowledgeStatus { DRAFT APPROVED }
model KnowledgeEntry {
  id String @id @default(cuid()); key String @unique; kind String; title String
  plainText String; classicalText String; status KnowledgeStatus @default(DRAFT); version Int @default(1)
  source String; model String?; reviewedBy String?; reviewedAt DateTime?; createdAt DateTime @default(now()); updatedAt DateTime @updatedAt
  @@index([kind, status]) @@map("knowledge_entries")
}
```
  SQLAlchemy `KnowledgeEntry` mirrors it (read-only by convention: only `select` is used in the backend). `source` is `ai_draft` or `admin`.

- [ ] **Step 1: Write failing tests:** the backend metadata test asserts the table, the unique `key`, and the columns; the frontend test reads `schema.prisma` and asserts `KnowledgeEntry.key` is `@unique` and the `KnowledgeStatus` enum has exactly `DRAFT` and `APPROVED`.
- [ ] **Step 2: Run to confirm failure; edit the schema; generate the migration SQL with `prisma migrate diff` (as 0019 and 0020 were); run `npx prisma generate`; add the model.**
- [ ] **Step 3: Run both tests; expected PASS.**
- [ ] **Step 4: Commit,** and deploy this commit (migration applied) before anything reads the table. `git add backend frontend && git commit -m "feat(knowledge): knowledge_entries table and read-only model"`

### Task 3: Drafting endpoint (backend)

**Files:**
- Create: `backend/app/services/knowledge_drafting.py`, `backend/app/routers/admin_knowledge.py` (or add to `admin.py` if that is the convention for small admin routes)
- Modify: `backend/app/main.py` (include the router)
- Test: `backend/tests/test_knowledge_drafting.py`

**Interfaces:**
- Consumes: `knowledge_keys.is_valid_key`, `generate_text`, `is_ai_failure`, `settings.GEMINI_MODEL`, `require_admin`.
- Produces:
```python
MAX_PLAIN_WORDS = 60; MAX_CLASSICAL_WORDS = 90
def build_draft_prompts(info: KnowledgeKeyInfo) -> tuple[str, str]          # (system, user); Parashari textbook meaning only, JSON {"plain": str, "classical": str}
def validate_draft(plain: str, classical: str) -> Optional[str]            # None when OK, else a reason: empty, too long, predictive wording ("you will", "will happen"), a 4-digit year, medical/legal/financial wording
def parse_draft(raw: str) -> Optional[tuple[str, str]]                     # JSON object with two non-empty strings, else None
# POST /admin/knowledge/draft  body {"key": str} -> 200 {"key", "plain", "classical", "model"} | 400 invalid_key | 422 {"reason"} | 502 ai_failed
```

- [ ] **Step 1: Write failing tests** (patch `generate_text`): an invalid key is 400 and the model is never called; a valid answer returns both texts and the model name and **stores nothing** (no session writes); a failure string (`is_ai_failure`) gives 502; an unparseable answer gives 422; `validate_draft` rejects "You will meet a partner in 2027", a 70-word plain text, a 100-word classical text, "consult a doctor" style wording and an empty string, and accepts a clean 40-word textbook sentence; a non-admin gets 403 and signed-out 401; the prompt contains the key's title and the rules (no predictions, no dates, no medical, legal or financial claims, word limits).
- [ ] **Step 2: Run to confirm failure.** `cd backend && python -m pytest tests/test_knowledge_drafting.py -v`; expected FAIL.
- [ ] **Step 3: Implement.** Sequential only (a module-level `asyncio.Lock`), one INFO log line per call with the key and outcome, no text logged.
- [ ] **Step 4: Run the test and the full backend suite; expected PASS.**
- [ ] **Step 5: Commit.** `git add backend && git commit -m "feat(knowledge): admin drafting endpoint with validation, stores nothing"`

### Task 4: Admin API (Next, Prisma)

**Files:**
- Create: `frontend/app/api/admin/knowledge/route.ts`, `frontend/app/api/admin/knowledge/draft/route.ts`, `frontend/app/api/admin/knowledge/[key]/route.ts`
- Test: a `route.test.ts` next to each

**Interfaces:**
- Consumes: `requireAdminBackendToken` (same guard order as `app/api/admin/users/[id]/profile/route.ts`: 401 before 403), `prisma`, `isValidKnowledgeKey`, `allKnowledgeKeys`, the backend draft endpoint through the guard's backend token.
- Produces:
```ts
// GET /api/admin/knowledge?kind=&status= -> { coverage: { kind: string; total: number; approved: number; draft: number }[]; items: { key; kind; title; status; version; hasPlain: boolean; hasClassical: boolean; updatedAt }[] } (every one of the 297 keys, missing ones with status "MISSING")
// POST /api/admin/knowledge/draft body { keys: string[] (1-10) } -> { drafted: string[]; skipped: { key; reason }[] }   // stores DRAFT rows with source "ai_draft"; skips keys that already have any row
// GET /api/admin/knowledge/[key] -> full entry; PATCH body { plainText, classicalText, approve: boolean } -> entry
```
  PATCH validates both texts with the same limits as the backend (words, no predictive wording: a shared list of banned patterns is duplicated in `lib/knowledge-validate.ts` and pinned to the backend's by a test using one list of sample strings), bumps `version`, sets `source: "admin"`, sets `status` to `APPROVED` only when `approve` is true (else `DRAFT`), and on approval sets `reviewedBy` (the admin's user id) and `reviewedAt`.

- [ ] **Step 1: Write failing tests:** every route is 401 signed out and 403 for a non-admin before any database call; an unknown key is 400; list returns 297 items with correct coverage and `MISSING` for absent rows; the draft route calls the backend once per key (patch `fetch`), stores `DRAFT` with `source: "ai_draft"`, skips keys that already have a row, stores nothing when the backend returns 422 or 502 and reports the reason; more than 10 keys is 400; PATCH with `approve: false` leaves or sets `DRAFT` and bumps `version`; with `approve: true` sets `APPROVED`, `reviewedBy`, `reviewedAt`; a predictive text is 422 and changes nothing; an edit of an approved entry with `approve: false` returns it to `DRAFT`.
- [ ] **Step 2: Run to confirm failure; implement; run to confirm pass.** `cd frontend && npx jest app/api/admin/knowledge`.
- [ ] **Step 3: Commit.** `git add frontend && git commit -m "feat(knowledge): admin API for coverage, drafting and approval"`

### Task 5: Admin page

**Files:**
- Create: `frontend/app/admin/(panel)/knowledge/page.tsx`
- Modify: `frontend/app/admin/(panel)/layout.tsx` (nav entry "Knowledge")
- Test: `frontend/app/admin/(panel)/knowledge/page.test.tsx`

**Interfaces:**
- Consumes: the admin API from Task 4; follow `app/admin/(panel)/consultation-packages/page.tsx` for structure and style.

- [ ] **Step 1: Write failing tests:** shows coverage per kind ("86 of 297 approved" total and per kind); filters by kind and status; "Draft missing" drafts the next batch of 10 missing keys in the chosen kind and refreshes; an edit dialog shows both texts with live word counts, a "Save as draft" and a "Save and approve" button; saving predictive text shows the server's reason; a release marker shows whether releases A, B and C are fully approved.
- [ ] **Step 2: Run to confirm failure; implement; run to confirm pass;** `cd frontend && npx jest "app/admin/(panel)/knowledge" && npx tsc --noEmit`.
- [ ] **Step 3: Commit.** `git add frontend && git commit -m "feat(knowledge): admin page to draft, edit, approve and track coverage"`

### Task 6: Read API, flag and the panel

**Files:**
- Create: `frontend/app/api/knowledge/route.ts`, `frontend/hooks/useKnowledge.ts`, `frontend/components/knowledge/KnowledgePanel.tsx`
- Modify: `frontend/lib/feature-flags.ts` (add `knowledge_library`, group "Features", `defaultMode: "FREE"`, `platforms: ["web"]`), the pinned flag tests
- Test: `frontend/app/api/knowledge/route.test.ts`, `frontend/hooks/useKnowledge.test.ts`, `frontend/components/knowledge/KnowledgePanel.test.tsx`

**Interfaces:**
- Produces:
```ts
// GET /api/knowledge?keys=a,b,c -> { entries: { key: string; title: string; text: string; version: number }[] }   // signed-in only; approved only; at most 20 keys; text chosen by registerFor(profile) from the database profile
export function useKnowledge(keys: string[]): { entries: KnowledgeEntryView[]; loading: boolean }
export function KnowledgePanel(props: { keys: string[]; heading?: string }): JSX.Element | null   // renders the entries that exist, in the order asked; null when none
```

- [ ] **Step 1: Write failing tests:** signed-out is 401; more than 20 keys is 400 and an invalid key is 400; a DRAFT entry is never returned; a GENERAL profile receives `plainText` and an ASTROLOGER `classicalText` (two requests, same key); a missing key is simply absent; the hook returns nothing and does not fetch for an empty key list; the panel renders the stack in the asked order, renders nothing when there are no entries, and is hidden when the `knowledge_library` flag is `HIDDEN` or `DISABLED`.
- [ ] **Step 2: Run to confirm failure; implement; run to confirm pass.**
- [ ] **Step 3: Commit.** `git add frontend && git commit -m "feat(knowledge): read API, flag and What this means panel"`

### Task 7: The three surfaces

**Files:**
- Modify: `frontend/components/chart/PlanetTable.tsx`, `frontend/components/daily-brew/PanchangCard.tsx`, `frontend/app/dashboard/kundlis/[id]/page.tsx` (add a `ChartBasicsCard` in `frontend/components/knowledge/ChartBasicsCard.tsx`)
- Test: extend `PlanetTable.test.tsx`, add a `PanchangCard` test and `ChartBasicsCard.test.tsx`

**Interfaces:**
- Consumes: `KnowledgePanel`, the key builders, the chart's `sign_name`, `nakshatra_name`, `house_number`.
- Produces: `export function ChartBasicsCard(props: { ascendantSign: string; moonSign: string; sunSign: string }): JSX.Element | null`.

- [ ] **Step 1: Write failing tests:** tapping a planet row requests `planet:<planet>`, `planet_house:<planet>:<house>` and `planet_sign:<planet>:<sign>` in that order and shows whichever exist; the Ascendant row requests `ascendant:<sign>`; the panchang card's nakshatra asks for `nakshatra:<name>`; the Chart basics card asks for `ascendant:<sign>`, `sign:<Moon sign>` labelled Moon and `sign:<Sun sign>` labelled Sun; with no approved entries nothing extra renders and the existing tests still pass unchanged.
- [ ] **Step 2: Run to confirm failure; implement.** Check the page registry in `lib/user-profile.ts` for the kundli detail page's audience; the card must only appear where the profile may open the page.
- [ ] **Step 3: Run `cd frontend && npx jest components app && npx tsc --noEmit`; expected PASS.**
- [ ] **Step 4: Commit.** `git add frontend && git commit -m "feat(knowledge): tap-to-explain on the chart table, Daily Brew and kundli basics"`

### Task 8: Grounding (backend, off by default)

**Files:**
- Create: `backend/app/knowledge_config.py`, `backend/app/services/knowledge_service.py`
- Modify: `backend/app/services/chat_service.py` (`build_system_prompt`, `get_barista_reply`), `backend/app/services/prediction_service.py` (`build_prediction_prompts`, `get_prediction`)
- Test: `backend/tests/test_knowledge_service.py`, extend `backend/tests/test_ai_chat.py` and the prediction tests

**Interfaces:**
- Consumes: `KnowledgeEntry` model, `knowledge_keys`, `_current_dasha_lords` (`daily_brew_service.py`), the chart dict (`planets` with `name`, `sign_name`, `nakshatra_name`; `dashas`).
- Produces:
```python
# knowledge_config.py
def grounding_enabled() -> bool; def grounding_features() -> FrozenSet[str]   # allowed: "chat", "prediction"
def sample_percent() -> int            # KNOWLEDGE_GROUNDING_SAMPLE_PERCENT, default 100, clamped 0-100
def max_entries() -> int; def max_chars() -> int       # 8 and 2400
# knowledge_service.py
def select_grounding_keys(chart: dict, now: datetime, feature: str, transit_planets: Optional[List[str]] = None) -> List[str]
async def get_approved_entries(db: AsyncSession, keys: List[str]) -> Dict[str, KnowledgeEntry]       # APPROVED only, one query
def build_reference_block(entries: List[KnowledgeEntry], max_chars: int) -> Optional[str]            # classical text; None when empty
async def grounding_block_for(db, chart, now, feature, transit_planets=None, rng=random.random) -> tuple[Optional[str], str]   # (block, arm) with arm "grounded" or "plain"
# build_system_prompt(..., reference_block: Optional[str] = None); build_prediction_prompts(..., reference_block: Optional[str] = None)
```
  The block is headed "Reference meanings (general textbook context, not facts about this person):" and sits after the persona and framing and before the personal parts. `arm` is passed to `generate_text(..., arm=arm)` when TASK-062's argument exists.

- [ ] **Step 1: Write failing tests:** `select_grounding_keys` returns the priority order for a fixture chart (chat: six keys; prediction with two transiting planets: eight, with a third dropped by the cap); it is deterministic across calls; entries missing or DRAFT are skipped and the next key moves up; `build_reference_block` uses classical text, never exceeds `max_chars`, and returns None for no entries; with `KNOWLEDGE_GROUNDING_ENABLED` unset, or the feature not in the list, both prompt builders return text **byte-identical** to the stored current output and no database query is made; with it on and no approved entries the prompt equals the ungrounded one (no header); with `sample_percent` 0 the arm is always `plain`, with 100 always `grounded`, and an injected `rng` makes 50 reproducible; the block appears before the personal parts and not in the user prompt.
- [ ] **Step 2: Run to confirm failure.** `cd backend && python -m pytest tests/test_knowledge_service.py tests/test_ai_chat.py -v`; expected FAIL.
- [ ] **Step 3: Implement the config, the service and the wiring;** fetch entries in `get_barista_reply` and `get_prediction` before building prompts so the builders stay pure.
- [ ] **Step 4: Run the new tests and the full backend suite; expected PASS.**
- [ ] **Step 5: Commit.** `git add backend && git commit -m "feat(knowledge): optional grounding block behind switches, off by default"`

### Task 9: Replay, review, rollout, ledger

**Files:**
- Create: `backend/scripts/replay_grounding.py`, `backend/scripts/fixtures/grounding_cases.json`
- Modify: `docs/tasks.md`

- [ ] **Step 1: Build the replay.** `grounding_cases.json` holds about 10 synthetic charts with a chat question or prediction category each (no real user data). The script runs each case with grounding off and on, prints prompt sizes in characters for both, and with `GEMINI_API_KEY` set writes the paired answers side by side to a markdown file for review. Run it manually; it is not part of the test suite.
- [ ] **Step 2: Review the library [Prateek or a delegated astrologer].** Approve release A first (54 basics plus 27 nakshatras), then B, then C, using the admin page. Record the dates in the ledger.
- [ ] **Step 3: Tap-to-explain rollout.** Keep the `knowledge_library` flag on FREE once release A is approved; confirm in a browser at 1360 px and 390 px, both themes and both profiles, that GENERAL sees plain text and ASTROLOGER classical text, and that nothing renders for keys with no approved entry.
- [ ] **Step 4: Grounding decision [Prateek].** After TASK-062 is live, run a trial with `KNOWLEDGE_GROUNDING_ENABLED=true`, `KNOWLEDGE_GROUNDING_FEATURES=chat` and `KNOWLEDGE_GROUNDING_SAMPLE_PERCENT=20`; compare average input tokens, output tokens and cost per request by arm in `/admin/ai-usage`; run the replay and have an astrologer judge about 10 pairs. Proposed gate: grounded equal or better in at least 8 of 10 and the cost increase acceptable to Prateek. If the gate fails, leave grounding off; tap-to-explain still stands.
- [ ] **Step 5: Quality gates and ledger.** `/pre-check`, `cd frontend && npx tsc --noEmit && npx jest`, `cd backend && python -m pytest`; update TASK-061 with what shipped, the approval dates, the measured numbers and the grounding decision, then `git push -u origin HEAD`.
