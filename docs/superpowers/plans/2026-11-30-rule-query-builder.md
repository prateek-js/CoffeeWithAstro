# Rule query builder, per-rule charts and test panel, Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give admins a query-style rule editor (rows with AND/OR, a live "WHEN … IN … THEN …" sentence), a per-rule chart setting (one or several divisional charts, all or any), and a test panel that runs an unsaved draft on up to 10 saved charts, hosted in the admin site.

**Architecture:** The condition tree format does not change. A pure module converts between the tree and a row model (AND binds tighter than OR) and builds the sentence. The evaluator gains a non-short-circuiting `explain_tree` and a multi-chart evaluator that every rule-using caller adopts, backed by a before/after characterization test. Two new columns on `rules` (`charts`, `chartsMatch`) are admin-only. A new admin-only `POST /rules/preview` powers the test panel. New admin pages host the shared editor.

**Tech Stack:** FastAPI + SQLAlchemy + Prisma migration, Next.js 15 admin pages and proxy routes, React Flow (existing canvas), jest and pytest.

**Spec:** `docs/superpowers/specs/2026-11-30-rule-query-builder-design.md`. Ledger: TASK-065 in `docs/tasks.md`.

**Branch:** implement on a new branch from `main` (suggest `feat/rule-query-builder`), not on `docs/feature-designs`.

## Global Constraints

- Work in `Coding/Self/CoffeeWithAstro` (personal git identity). Never touch global git config.
- **The saved tree format is unchanged:** `{type: "AND"|"OR", children: [...]}` and `{type: "LEAF", conditionType, params}`.
- **Existing rules and callers are unchanged.** A rule with an empty `charts` list is evaluated exactly as today: in the chart the caller chose, or the natal chart. A characterization test over a fixed rule set and chart runs **before** the evaluator change and **after**, and must be identical.
- **Chart "D1" means the unmodified base chart data**, never `apply_divisional_chart(..., "D1")`: the D1 entry in `divisional_charts` carries synthetic zeroed degrees, so substituting it would change degree-dependent conditions (combust, pada, nakshatra). Any other chart name goes through `apply_divisional_chart`.
- **Valid chart names** are the keys of the backend's divisional table in `backend/app/astro/vedic.py` (D1, D2, D3, D4, D7, D9, D10, D12, D16, D20, D24, D27, D30, D40, D45, D60 as present in code; read the table, do not hardcode). A rule has at most **5** charts, no duplicates. `charts_match` is `"all"` (default) or `"any"`.
- **Admin-only (server side):** only an ADMIN may send `charts`, `charts_match` or `tier` on create or update; a non-admin who includes any of them gets **403**. Non-admins never see the Query tab, the chart selector, the tier selector or the test panel. The preview endpoint is admin only (401 signed out, 403 non-admin).
- **Permissions unchanged:** an admin can edit and delete admin rules only; other users' rules stay view-only in the admin list. Admin-created rules are admin rules (global); they carry a tier (FREE or PREMIUM, default FREE), which this plan makes settable (today no API path sets it).
- **Connector semantics:** a flat row list uses precedence, AND binds tighter than OR ("A AND B OR C" is "(A AND B) OR C"); explicit groups override. The sentence always prints the brackets implied by precedence.
- **Round trip:** a tidy tree comes out identical; every tree comes out logically equivalent; merely opening a rule in the Query view never changes what is saved (the editor tracks a dirty flag and only re-serialises after an edit in the Query view). An empty group cannot be saved.
- **The sentence is generated, never stored.** Format: `WHEN <conditions> IN <charts> THEN "<summary>"`; charts joined by `AND` (all) or `OR` (any); with no charts it reads `IN the chart chosen when it is run`; THEN is omitted while the summary is empty.
- The preview endpoint stores nothing. No validation is added to rule create or update beyond the new fields (the spec's "same checks as a saved rule" does not exist today, so preview uses its own `validate_condition_tree`).
- Tailwind and tokens only, no `any`, no new `console.log`. Run `/pre-check` and `tsc` before pushing; backend must have no new failing tests; frontend jest has 6 known pre-existing failures.
- The Prisma migration is applied to production before the backend code that reads or writes the new columns is deployed.

## Review Focus

- A rule evaluated in `["D1"]` must give exactly the same result as the natal chart, including degree-dependent conditions; a rule in `["D1", "D9"]` with "all" needs both.
- Mixed connectors in every order ("A AND B OR C", "A OR B AND C", "A AND B AND C", "A OR B OR C") convert to the right tree and print the right brackets; a group inside a group; a single condition; a tree with a single-child group, same-operator nesting and an empty group.
- A non-admin sending `charts`, `charts_match` or `tier` (create and update), and an admin editing another user's rule: both refused with 403 and nothing written.
- A 10-chart preview where one kundli's chart cannot be generated (bad place data) or one condition type is unknown: that kundli or node reports an error, the others still return, and nothing is written.
- A KP condition combined with a chart other than D1: the editor warns, the sentence carries the note, and the preview marks it, instead of silently reading birth-chart KP data.

---

### Task 1: Evaluator: explain, multi-chart, characterization (backend, pure)

**Files:**
- Modify: `backend/app/services/evaluator.py`
- Create: `backend/tests/golden/evaluator_baseline.json`
- Test: `backend/tests/test_evaluator.py` (extend), `backend/tests/test_evaluator_multichart.py`

**Interfaces:**
- Consumes: `evaluate_tree`, `apply_divisional_chart`, `CONDITION_CHECKERS`, the chart-name table in `app/astro/vedic.py`.
- Produces:
```python
def valid_chart_names() -> tuple[str, ...]
def validate_condition_tree(node: Any) -> List[str]        # messages; [] when OK: unknown type, non-list or empty children, missing/unknown conditionType, non-dict params
def explain_tree(node: Dict[str, Any], chart_data: Dict[str, Any]) -> Dict[str, Any]
#   {"type": "AND"|"OR"|"LEAF", "matched": bool|None, "conditionType"?: str, "params"?: dict, "children"?: [...], "error"?: str}
#   no short-circuiting; a malformed or unknown node returns {"matched": None, "error": "..."} and never raises; AND matched = all children True (None children count as failed), OR = any
def evaluate_rule_in_charts(condition_tree, base_chart_data, charts: List[str], mode: str) -> bool
def evaluate_rules_multichart(rules: List[Any], base_chart_data: Dict[str, Any], default_chart: Optional[str] = None) -> List[Any]
#   a rule with an empty `charts` uses default_chart (None means the base chart as is); otherwise each of its charts in turn ("D1" = base chart data) combined by `charts_match` ("all"/"any"); substituted charts are cached per call; a tree that raises ValueError counts as not matched, as today
```
  Rules are read through `getattr(rule, "charts", None) or []` and `getattr(rule, "charts_match", "all")` so objects without the new attributes behave as before.

- [ ] **Step 1: Characterization first.** Add `test_evaluate_rules_results_are_unchanged_by_multichart` that builds a fixed set of about 15 rules (all 11 condition types, nested AND/OR) and one fixture chart, calls the current `evaluate_rules(rules, chart)` and compares the matched ids to `tests/golden/evaluator_baseline.json` (write the baseline from the **current** code before any change). Run `cd backend && python -m pytest tests/test_evaluator.py -v`; expected PASS.
- [ ] **Step 2: Write failing tests** in `test_evaluator_multichart.py`: `explain_tree` agrees with `evaluate_tree` on every fixture rule; it does not short-circuit (an AND whose first child fails still reports the later children); an unknown condition type yields an error node and no exception; `validate_condition_tree` flags empty children, unknown types and a non-dict params; a rule with `charts=["D1"]` matches exactly when the base chart does (use a degree-dependent condition such as combust or pada to prove D1 is the unmodified chart); a rule in `["D1","D9"]` with "all" needs both and with "any" needs one; a rule with no charts and `default_chart="D9"` equals the old behaviour of applying D9 first; `evaluate_rules_multichart` on the baseline rules (all with empty charts) returns exactly the baseline ids; an unknown chart name in a rule is treated as not matched, not an exception.
- [ ] **Step 3: Run to confirm failure,** implement the functions (reuse `evaluate_tree` for matching; build `explain_tree` as a separate walk), run the new file and the full `tests/test_evaluator*.py`; expected PASS with the baseline file unchanged.
- [ ] **Step 4: Commit.** `git add backend && git commit -m "feat(rules): explain_tree and multi-chart evaluation behind a characterization test"`

### Task 2: Migration and models

**Files:**
- Modify: `frontend/prisma/schema.prisma`, `backend/app/models/rule.py`
- Create: `frontend/prisma/migrations/<next free number>_rule_charts/migration.sql`
- Test: `backend/tests/test_model_metadata.py`

**Interfaces:**
- Produces: on `Rule` add `charts String[] @default([])` and `chartsMatch String @default("all")`; the SQLAlchemy `Rule` gains `charts` (list of strings, default empty) and `charts_match` (string, default `"all"`). `tier` already exists on both.

- [ ] **Step 1: Write failing assertions** in `test_model_metadata.py`: `Rule.__table__` has `charts` and `chartsMatch` columns with the defaults above. Run it; expected FAIL.
- [ ] **Step 2: Edit the schema and model; generate the migration SQL with `prisma migrate diff` (as 0019 and 0020 were); `npx prisma generate`.**
- [ ] **Step 3: Run the metadata test and the full backend suite; expected PASS.**
- [ ] **Step 4: Commit** as its own commit; it must be deployed (migration applied) before Task 3's code. `git add backend frontend/prisma && git commit -m "feat(rules): charts, chartsMatch columns on rules"`

### Task 3: Rule schemas, service and router (admin-only fields)

**Files:**
- Modify: `backend/app/schemas/rule.py`, `backend/app/services/rule_service.py`, `backend/app/routers/rules.py`
- Test: `backend/tests/test_rules.py` (extend)

**Interfaces:**
- Consumes: `valid_chart_names`, Task 2's columns.
- Produces: `RuleCreate`, `RuleUpdate` gain optional `charts: List[str]`, `charts_match: Literal["all","any"]`, `tier: Literal["FREE","PREMIUM"]`; `RuleResponse` and `RuleRedactedResponse` gain `charts`, `charts_match`, `tier`. Validation: every chart in `valid_chart_names()`, no duplicates, at most 5 (422 otherwise). `create_rule` and `update_rule` raise 403 `admin_only_fields` when a non-admin payload sets any of the three fields.

- [ ] **Step 1: Write failing tests:** an admin creates a rule with `charts=["D1","D9"]`, `charts_match="any"`, `tier="PREMIUM"` and the response carries them; a non-admin including any of the three on create or update gets 403 and nothing changes; an unknown chart, a duplicate and 6 charts each give 422; omitting the fields leaves existing behaviour and defaults (`[]`, `"all"`, the existing tier); `updated_at` changes after a PATCH that only changes `charts` (this is what invalidates stored results); an admin still cannot PATCH another user's rule (403, unchanged); `RuleRedactedResponse` shows `charts` but still hides `condition_tree` from non-admins for admin rules.
- [ ] **Step 2: Run to confirm failure.** `cd backend && python -m pytest tests/test_rules.py -v`; expected FAIL.
- [ ] **Step 3: Implement** the fields, the validators and the admin-only check in the service layer; confirm `updated_at` refreshes (use the model's `onupdate`, or set it explicitly in `update_rule` if it does not).
- [ ] **Step 4: Run the file and the full backend suite; expected PASS.**
- [ ] **Step 5: Commit.** `git add backend && git commit -m "feat(rules): admin-only charts, charts_match and tier on rules"`

### Task 4: Move every caller to the multi-chart evaluator

**Files:**
- Modify: `backend/app/routers/evaluate.py` (line near 162), `backend/app/services/prediction_service.py` (near 294), `backend/app/services/chat_service.py` (near 506), `backend/app/routers/yearly_report.py` (near 204)
- Test: extend `backend/tests/test_ai_chat.py`, the prediction and yearly-report tests, and the evaluate tests; add `backend/tests/test_rules_callers.py`

**Interfaces:**
- Consumes: `evaluate_rules_multichart(rules, base_chart_data, default_chart)`.
- Produces: `POST /evaluate` passes the **base** chart (no pre-applied divisional chart) and `default_chart=request.divisional_chart`; the other three pass their natal chart with `default_chart=None`. Matched-rule responses carry `charts` and `charts_match` (from `RuleResponse`).

- [ ] **Step 1: Write failing tests:** with all rules having empty charts, each of the four callers returns exactly what it returned before (reuse the baseline ids); with one rule set to `charts=["D9"]`, `POST /evaluate` with `divisional_chart="D1"` still evaluates that rule in D9 and the others in D1; the response includes `charts` for that rule; a source test asserts no call to `evaluate_rules(` remains outside `evaluator.py` (the AST or text scan names any offender).
- [ ] **Step 2: Run to confirm failure; switch the four call sites; run the new and the existing tests for those modules and the full backend suite; expected PASS.**
- [ ] **Step 3: Commit.** `git add backend && git commit -m "feat(rules): all rule-using callers evaluate per-rule charts"`

### Task 5: `POST /rules/preview`

**Files:**
- Modify: `backend/app/schemas/rule.py` (preview models), `backend/app/routers/rules.py`
- Test: `backend/tests/test_rules_preview.py`

**Interfaces:**
- Consumes: `validate_condition_tree`, `explain_tree`, `evaluate_rule_in_charts` logic, `generate_chart`, the kundli ownership convention (admins may read any kundli).
- Produces:
```python
class RulePreviewRequest(BaseModel):
    condition_tree: Dict[str, Any]; charts: List[str] = []; charts_match: Literal["all","any"] = "all"
    kundli_ids: List[str] = Field(min_length=1, max_length=10); house_system: str = Field(default="P", pattern="^[PW]$")
class ExplainNode(BaseModel): type: str; matched: Optional[bool]; condition_type: Optional[str] = None; params: Optional[Dict[str, Any]] = None; children: Optional[List["ExplainNode"]] = None; error: Optional[str] = None
class PreviewChartResult(BaseModel): chart: str; matched: bool; tree: ExplainNode; warnings: List[str] = []   # "kp_in_divisional" when a KP condition is evaluated in a chart other than D1
class PreviewKundliResult(BaseModel): kundli_id: str; name: str; matched: bool; charts: List[PreviewChartResult]; error: Optional[str] = None
# POST /rules/preview -> List[PreviewKundliResult]    (admin only; stores nothing)
```
  An empty `charts` previews in D1. `matched` combines the per-chart results by `charts_match`.

- [ ] **Step 1: Write failing tests:** 401 signed out, 403 non-admin; 422 for a tree that fails `validate_condition_tree`, an unknown chart, more than 5 charts, zero or 11 kundlis; an unknown kundli id returns that entry with `error: "not_found"` and the rest still evaluate; a kundli whose chart generation raises returns `error` for that entry only; a correct tick or cross per chart and per node for a fixture kundli; two charts with "all" and "any"; a KP leaf in D9 is returned with a note flag in the explanation node (`error` is None, `params` intact, and the response includes `warnings: ["kp_in_divisional"]` on the chart result: add `warnings: List[str] = []` to `PreviewChartResult`); no row is created or changed in `rules`, `chart_cache` writes are limited to what `generate_chart` already does.
- [ ] **Step 2: Run to confirm failure; implement; run to confirm pass.** `cd backend && python -m pytest tests/test_rules_preview.py -v`.
- [ ] **Step 3: Commit.** `git add backend && git commit -m "feat(rules): admin-only preview of a draft rule on saved charts"`

### Task 6: The query model, conversion and sentence (frontend, pure)

**Files:**
- Create: `frontend/lib/rule-query.ts`
- Test: `frontend/lib/rule-query.test.ts`

**Interfaces:**
- Consumes: `ConditionTreeNode`, `ConditionType` (`types/rule-builder.ts`).
- Produces:
```ts
export type Connector = "AND" | "OR";
export type QueryItem =
  | { kind: "condition"; id: string; conditionType: string; params: Record<string, unknown> }
  | { kind: "group"; id: string; model: QueryModel };
export interface QueryModel { items: QueryItem[]; connectors: Connector[] }   // connectors.length === items.length - 1
export interface QueryIssue { itemId: string | null; message: string }
export function treeToQuery(tree: ConditionTreeNode): { model: QueryModel; issues: QueryIssue[]; tidy: boolean }
export function queryToTree(model: QueryModel): ConditionTreeNode               // AND binds tighter than OR; a run of one item is that item
export function queryIssues(model: QueryModel): QueryIssue[]                      // no conditions; an empty group
export interface SentenceInput { model: QueryModel; charts: string[]; chartsMatch: "all" | "any"; summary: string; conditionTypes: ConditionType[] }
export function buildSentence(input: SentenceInput): string
export function phraseFor(leaf: { conditionType: string; params: Record<string, unknown> }, conditionTypes: ConditionType[]): string
export function usesKpWithNonD1(model: QueryModel, charts: string[]): boolean
export const BUILT_IN_PHRASE_SLUGS: readonly string[]
```
  Conversion rules (examples are tests): `AND(a,b,c)` is the flat rows `a AND b AND c`; `OR(AND(a,b),c)` is the flat rows `a AND b OR c`; `AND(OR(a,b),c)` is a group `(a OR b)` then `AND c`; `OR(a,b)` is `a OR b`; a single-child group unwraps; `AND(a, AND(b,c))` flattens; `OR(a, OR(b,c))` flattens; an empty group stays a group with an issue; `tidy` is true only when `queryToTree(treeToQuery(t))` deep-equals `t`.
  Phrases (exact strings, tests): `planet_in_house` "Mars is in house 7" (with `house_type: "chalit"` "Mars is in house 7 (chalit)"); `planet_in_sign` "Venus is in Libra" (from `sign` or `sign_index`); `planet_in_nakshatra` "Moon is in Pushya"; `planet_in_pada` "Moon is in pada 2"; `planet_state` "Mars is exalted" / "debilitated" / "in its own sign" / "combust"; `retrograde` "Saturn is retrograde" or "Saturn is not retrograde"; `house_lord` "the lord of house 7 is placed in house 10"; `aspect` "Jupiter aspects Moon"; `kp_sublord` "the KP sub lord of house 5 is Mercury" (or "of Moon" for a planet; `lord_type` star_lord reads "star lord"); `kp_significator` "Jupiter is a KP significator of house 10"; `yoga` from its params (read `conditions/yoga.py`); any other slug uses `"<condition type name>: key = value, key = value"`.

- [ ] **Step 1: Write failing tests:** every conversion example above; `queryToTree` on `a AND b OR c`, `a OR b AND c`, `a AND b AND c`, `a OR b OR c`, nested groups, a lone condition; `treeToQuery` then `queryToTree` is logically equivalent for a fixture set (evaluate both with a small in-test evaluator over truth assignments), and `tidy` is true for flat and nested-group trees but false for a single-child group and same-operator nesting; sentences: `WHEN Moon is in house 4 AND Jupiter aspects Moon IN D1 THEN "Strong support"`, `WHEN Moon is in house 4 AND Jupiter aspects Moon OR Venus is in Taurus` prints as `(… AND …) OR …`, a group prints brackets, two charts print `IN D1 AND D9` for all and `IN D1 OR D9` for any, no charts prints `IN the chart chosen when it is run`, an empty summary omits THEN, a KP leaf with D9 appends `(KP conditions always use the birth chart)`; `phraseFor` returns every phrase above and the generic fallback for an unknown slug; every slug in `BUILT_IN_PHRASE_SLUGS` has a phrase; `usesKpWithNonD1` true only for a KP leaf with a chart other than D1.
- [ ] **Step 2: Run to confirm failure.** `cd frontend && npx jest lib/rule-query.test.ts`; expected FAIL.
- [ ] **Step 3: Implement the module** (pure, no React).
- [ ] **Step 4: Run to confirm pass and `npx tsc --noEmit`; commit.** `git add frontend && git commit -m "feat(rules): query model, precedence conversion and sentence builder"`

### Task 7: Query view in the editor (admin only)

**Files:**
- Create: `frontend/components/rule-builder/QueryBuilderView.tsx`, `ChartsSelector.tsx`, `GeneratedSentence.tsx`
- Modify: `frontend/components/rule-builder/RuleEditorPage.tsx`, `RuleMetaForm.tsx`, `frontend/types/rule-builder.ts` (`RawRule`, `RuleMetaValues`: add `charts: string[]`, `charts_match`/`chartsMatch`, `tier`), `frontend/hooks/useRuleBuilder.ts` only if a small accessor is needed
- Test: component tests next to each, extend `RuleEditorPage.test.tsx`

**Interfaces:**
- Consumes: Task 6's module, `ConditionForm`, `useRuleBuilder` (`serializeTree`, `loadTree`), `useSession` role.
- Produces:
```ts
export function QueryBuilderView(props: { model: QueryModel; onChange(model: QueryModel): void; conditionTypes: ConditionType[]; issues: QueryIssue[] }): JSX.Element
export function ChartsSelector(props: { charts: string[]; chartsMatch: "all" | "any"; onChange(charts: string[], chartsMatch: "all" | "any"): void; kpWarning: boolean }): JSX.Element
export function GeneratedSentence(props: { sentence: string }): JSX.Element     // with a Copy button
```
  `RuleEditorPage` shows a Visual | Query switch for admins only. Switching Visual to Query calls `treeToQuery(serializeTree())`; switching back calls `loadTree(queryToTree(model))` **only if the model was edited**; saving serialises from whichever view was last edited and sends `charts`, `charts_match` and `tier` only when the caller is an admin.

- [ ] **Step 1: Write failing tests:** non-admins see no switch, no selector, no tier field and the payload has none of the three fields; for an admin the Query tab lists rows with connectors, Add condition and Add group work, removing the last condition is blocked with a message, and an empty group shows an error row and disables Save; the sentence updates as rows change and shows precedence brackets; opening a rule in the Query view and saving without edits sends the stored tree unchanged (assert the PATCH body's `condition_tree` deep-equals the loaded one); an edit in the Query view then switching to Visual shows the equivalent canvas; the charts selector enforces at most 5, shows the all/any toggle only when two or more are chosen, offers "Let the caller choose (as today)" (empty list), and shows the KP warning when `usesKpWithNonD1`; saving sends `charts` and `charts_match`; the tier selector offers FREE and PREMIUM in the admin variant only.
- [ ] **Step 2: Run to confirm failure; implement; run `cd frontend && npx jest components/rule-builder && npx tsc --noEmit`; expected PASS (existing rule-builder tests untouched).**
- [ ] **Step 3: Commit.** `git add frontend && git commit -m "feat(rules): Query view, charts selector and live sentence for admins"`

### Task 8: Test panel

**Files:**
- Create: `frontend/app/api/rules/preview/route.ts`, `frontend/components/rule-builder/RuleTestPanel.tsx`, `frontend/components/rule-builder/ExplainTree.tsx`
- Modify: `frontend/components/rule-builder/RuleEditorPage.tsx`, `frontend/types/rule-builder.ts` (preview types)
- Test: `frontend/app/api/rules/preview/route.test.ts`, `RuleTestPanel.test.tsx`, `ExplainTree.test.tsx`

**Interfaces:**
- Consumes: `requireAdminBackendToken`, `GET /api/kundli` (the admin's own kundlis), the preview endpoint.
- Produces:
```ts
// POST /api/rules/preview  (admin guard; body passthrough to FastAPI POST /rules/preview; 502 on upstream failure)
export function RuleTestPanel(props: { getDraft(): { condition_tree: ConditionTreeNode; charts: string[]; charts_match: "all" | "any" }; disabled: boolean }): JSX.Element
export function ExplainTree(props: { node: ExplainNodeView; conditionTypes: ConditionType[] }): JSX.Element
```

- [ ] **Step 1: Write failing tests:** the route is 401/403 from the guard without calling upstream and passes a valid response through; the panel lists the admin's own kundlis with checkboxes, limits selection to 10, disables Run until at least one is chosen and the draft is valid, shows one row per chart with a tick or cross per chart name, expands to the condition tree with a tick or cross on every node and the phrase for each condition, shows an entry-level error without hiding the other results, shows the warning text for `kp_in_divisional`, and sends the **unsaved** draft (no save request is made).
- [ ] **Step 2: Run to confirm failure; implement; run `cd frontend && npx jest app/api/rules/preview components/rule-builder && npx tsc --noEmit`; expected PASS.**
- [ ] **Step 3: Commit.** `git add frontend && git commit -m "feat(rules): admin test panel for unsaved rules on saved charts"`

### Task 9: Admin site hosting

**Files:**
- Create: `frontend/app/admin/(panel)/rules/new/page.tsx`, `frontend/app/admin/(panel)/rules/[id]/page.tsx`
- Modify: `frontend/app/admin/(panel)/rules/page.tsx`, `frontend/components/rule-builder/RuleEditorPage.tsx` (a `variant: "dashboard" | "admin"` prop that sets the post-save redirect and shows the tier selector)
- Test: page tests for both new pages and an extended `app/admin/(panel)/rules/page.test.tsx` (create it if absent)

**Interfaces:**
- Consumes: the existing admin panel layout and guard (admin pages sit behind the admin layout), `RuleEditorPage`.
- Produces: `/admin/rules/new` (create an admin rule) and `/admin/rules/[id]` (edit); the list gets a "New rule" button and an "Edit" link **only on rows where `is_admin_rule` is true**.

- [ ] **Step 1: Write failing tests:** the list shows Edit only for admin rules and none for other users' rules; "New rule" links to `/admin/rules/new`; the new page renders the editor in the admin variant (tier selector present, Query tab present); after saving it returns to `/admin/rules`; the edit page loads the full tree through `GET /api/rules/{id}` (not the admin list route); an attempt to open another user's rule shows the existing read-only notice and no save.
- [ ] **Step 2: Run to confirm failure; implement; run the tests and `cd frontend && npx tsc --noEmit`; expected PASS.**
- [ ] **Step 3: Commit.** `git add frontend && git commit -m "feat(rules): author admin rules from the admin site"`

### Task 10: Run Rules label, verification, ledger

**Files:**
- Modify: `frontend/types/evaluate.ts` (`MatchedRule`: `charts`, `charts_match`), the results display component used by `ResultsView`, `docs/tasks.md`, `docs/ui-features-web.md`

- [ ] **Step 1: Write a failing test:** a matched rule with `charts: ["D1","D9"]` and `charts_match: "all"` shows "evaluated in D1 and D9" beside its result on the results view; a rule with no charts shows nothing extra.
- [ ] **Step 2: Implement the label; run the test.**
- [ ] **Step 3: Quality gates.** `/pre-check`, `cd frontend && npx tsc --noEmit && npx jest` (only the 6 known failures), `cd backend && python -m pytest`.
- [ ] **Step 4: Browser check** at 1360 px and 390 px, both themes: create an admin rule in `/admin/rules/new` with mixed connectors and a group, confirm the sentence and brackets, open an old canvas rule in the Query view and save without edits (tree unchanged), set D1 and D9 with "all" and "any", run the test panel on two of your own charts and compare each result with a manual reading, confirm a non-admin account sees none of the new controls and gets 403 from the API when sending `charts`.
- [ ] **Step 5: Ledger and docs.** Update TASK-065 with what shipped; add the new admin pages, the Query tab and the preview endpoint to `docs/ui-features-web.md`. Record the known issue that KP conditions ignore divisional charts as a follow-up.
- [ ] **Step 6: Commit and push the branch.**
```bash
git add frontend docs/tasks.md docs/ui-features-web.md
git commit -m "feat(rules): show evaluated charts on results; docs and ledger"
git push -u origin HEAD
```
