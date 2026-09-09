# Task 15 Summary: Visual Rule Builder UI — React Flow Canvas

## What Was Implemented

Implemented the interactive AND/OR rule tree builder per plan.md Task 15 (lines ~385-406), using React Flow v12 (`@xyflow/react`) with Dagre (`@dagrejs/dagre`) auto-layout.

- **`frontend/lib/dagre-layout.ts`** (NEW) — `getLayoutedElements(nodes, edges, direction)`: builds a Dagre graph with fixed per-node-type dimensions (leaf nodes get a taller/wider box since they render `ConditionForm` inline), runs `dagre.layout()`, and returns a new `nodes` array with recomputed `position` (Dagre positions by center; React Flow positions by top-left, so `width/2`/`height/2` is subtracted). Pure function, no React dependency — does not mutate its inputs.
- **`frontend/hooks/useRuleBuilder.ts`** (NEW) — owns all canvas node/edge state via `useNodesState`/`useEdgesState`:
  - `addChild(parentId, kind)` — creates a new `AND`/`OR`/`LEAF` node + connecting edge, then re-runs Dagre layout over the whole graph.
  - `updateLeafData(nodeId, data)` — merges into a leaf node's `data` (conditionType/params) with **no** relayout, since editing a form shouldn't move nodes around.
  - `onBeforeDelete` — React Flow's guarded-deletion hook. Refuses to delete the root node. Confirms via `window.confirm` before removing a non-leaf node that has children (since deletion cascades to the whole subtree). Computes the full descendant-id set itself, removes those nodes/edges, re-runs Dagre layout, and always returns `false` — i.e. it performs the removal (with relayout) itself rather than letting React Flow apply its own default removal on top of state that has already moved on.
  - `serializeTree()` / `loadTree(tree)` — recursive serialize-to/reconstruct-from the exact `condition_tree` JSON shape `backend/app/services/evaluator.py` defines (`{"type": "AND"|"OR", "children": [...]}` / `{"type": "LEAF", "conditionType": ..., "params": {...}}`) — read directly from that module before writing any code, per the dispatch's Critical Context #3.
- **`frontend/components/rule-builder/RuleBuilderContext.tsx`** (NEW, not in Task 15's Files list — see "Additional supporting files" below) — a React context carrying `rootId`, `conditionTypes`, `addChild`, `updateLeafData`, `deleteNode`, so custom node components can reach them without React Flow's `nodeTypes` prop-passing limitation (it only ever passes each node its own `NodeProps`).
- **`frontend/components/rule-builder/ANDNode.tsx`** / **`ORNode.tsx`** (NEW) — operator nodes rendering "AND"/"OR", each with "+ AND"/"+ OR"/"+ Condition" buttons (calling `addChild`) and a "Delete" button (calling `deleteNode`, hidden on the root node).
- **`frontend/components/rule-builder/LeafConditionNode.tsx`** (NEW) — renders `ConditionForm` inline plus a "Delete" button.
- **`frontend/components/rule-builder/ConditionForm.tsx`** (NEW) — condition-type dropdown (options from the `conditionTypes` prop) plus a hand-written parameter form per condition-type slug, covering all 11 initial condition types from requirements.md #20, with exact param key names read directly from each checker module in `backend/app/services/conditions/` (e.g. `planet_in_house` → `planet`/`house`/`house_type`; `aspect` → `planet1`/`planet2`/`aspectSystem`/`aspectType`, camelCase per the checker's own param names, not snake_case — deliberately mirrored, not "fixed", since `evaluator.py`/the checkers are already-built consumers). Selecting a condition type resets `params` to `{}` (previous type's params are meaningless for a different type). A condition type slug not among the 11 (a future admin-added custom type, requirements.md #21) falls back to a raw JSON textarea for `params` — see Deviations.
- **`frontend/components/rule-builder/RuleMetaForm.tsx`** (NEW) — captures `name`, `category` (dropdown), `sentiment` (positive/negative/neutral), `strength` (1-10 range slider), `summary` (textarea). Exports `EMPTY_RULE_META` as the default/new-rule value.
- **`frontend/components/rule-builder/RuleBuilderCanvas.tsx`** (NEW) — a **controlled** component: node/edge state and mutation callbacks are all owned by `useRuleBuilder` and passed in as props by the caller (`RuleEditorPage`, see below). Wraps `<ReactFlow>` in `<ReactFlowProvider>` (needed for `useReactFlow().deleteElements`, which is how node "Delete" buttons route through `onBeforeDelete`), fetches `conditionTypes` from `/api/condition-types` once on mount, and renders `<Background />`/`<Controls />`.
- **`frontend/components/rule-builder/RuleEditorPage.tsx`** (NEW, not in Task 15's Files list — see below) — the client component used by both the `new` and `edit` pages: owns `useRuleBuilder()` + `RuleMetaForm` state, loads an existing rule from `GET /api/rules/{id}` in `edit` mode (populating both `meta` and the canvas via `builder.loadTree(rule.condition_tree)`), and saves via `POST /api/rules` (create) or `PATCH /api/rules/{id}` (edit), then `router.push("/dashboard/rules")` on success. Loads `RuleBuilderCanvas` via `next/dynamic(..., { ssr: false })` — satisfying that acceptance criterion directly in the one place the canvas is actually mounted.
- **`frontend/app/dashboard/rules/new/page.tsx`** / **`frontend/app/dashboard/rules/[id]/edit/page.tsx`** (NEW) — async Server Components doing only the `auth()` redirect-if-unauthenticated guard (mirroring `app/dashboard/kundlis/new/page.tsx`'s established pattern), then rendering `<RuleEditorPage mode="create"|"edit" .../>`. The edit page deliberately does **not** duplicate rule visibility/ownership checks via Prisma here (unlike the kundli/chart pages) — rule visibility is non-trivial business logic already owned by `rule_service.py` and surfaced through the proxy route; `RuleEditorPage` renders that route's 403/404 as an inline error, mirroring the `useChart`/`ChartTabs` pattern for chart access errors.
- **`frontend/types/rule-builder.ts`** (NEW, not in Task 15's Files list — see below) — shared types: `ConditionTreeNode` (mirroring evaluator.py's shape), `ConditionType`, `RuleMetaValues`, `CategoryOption`, `RawRule`, `RuleWritePayload`.
- **`frontend/package.json`** (MODIFY) — added `@xyflow/react@^12.11.3` and `@dagrejs/dagre@^3.1.1` as dependencies (installed from the npm registry; versions match requirements.md's research).
- **`frontend/jest.config.ts` / `frontend/jest.setup.ts`** (MODIFY / NEW, not in Task 15's Files list — see below) — see Deviations: a `structuredClone` polyfill was needed for Dagre to run under the `jsdom` Jest environment.

### Additional supporting files not in Task 15's literal Files list

`RuleBuilderContext.tsx`, `RuleEditorPage.tsx`, and `types/rule-builder.ts` are small implementation-detail files the listed components/pages needed to compose correctly (a context to avoid prop-drilling through React Flow's `nodeTypes`, a client wrapper so the server-component page guard + `next/dynamic({ssr:false})` composition works the same way `KundliForm` does for kundlis, and a shared types module matching the existing `types/chart.ts` convention). These are ordinary decomposition, not an architecture change, and are called out here for visibility rather than as a deviation requiring escalation.

## The Task 15 / Task 16 Proxy-Route Gap

Investigated the gap flagged in the dispatch before writing any code, by reading both Task 15's and Task 16's plan.md sections in full.

**Finding confirmed**: Task 16's own "Scope" line states it "Includes the Next.js API proxy routes for rules CRUD and evaluation," and its Files list is where `frontend/app/api/rules/route.ts`, `frontend/app/api/rules/[id]/route.ts`, and `frontend/app/api/condition-types/route.ts` are formally listed — not Task 15's. Yet Task 15's own acceptance criteria explicitly require calling `POST /api/rules`, `GET /api/rules/{id}`, and `GET /api/condition-types`, and Task 15's declared Dependencies are Task 13 (backend rules API) and Task 10 (kundli CRUD proxy-route conventions) — not Task 16. As literally sequenced, Task 15 cannot satisfy its own acceptance criteria without these routes existing first.

**Classification**: in-scope auto-fix, not an escalation. The plan's Files lists were miscategorized between the two tasks (Task 15 needs routes formally assigned to Task 16), not a deeper architectural disagreement — creating the routes doesn't change any approach, and Task 16's remaining scope (rules list page, run-rules flow, results page, `/api/evaluate`, `/api/categories`, `/api/chart/[id]`) is unaffected and left untouched.

**Resolution**: created the following as part of this task, following the exact proxy-route conventions established by Task 10 (`app/api/kundli/[id]/route.ts`) and Task 11 (`getBackendToken`, as already applied by `app/api/chart/[id]/route.ts`):

- **`frontend/app/api/rules/route.ts`** (NEW) — `GET`/`POST /api/rules`, proxying to FastAPI's `GET`/`POST /rules`.
- **`frontend/app/api/rules/[id]/route.ts`** (NEW) — `GET`/`PATCH`/`DELETE /api/rules/[id]`, proxying to FastAPI's `GET`/`PATCH`/`DELETE /rules/{id}`. `DELETE` isn't called by any Task 15 UI, but was added since it's trivial alongside `GET`/`PATCH` and Task 16's rule list page (Edit/Delete buttons per its own AC) would otherwise have to duplicate this exact file.
- **`frontend/app/api/condition-types/route.ts`** (NEW) — `GET /api/condition-types` only, proxying to FastAPI's `GET /condition-types`. `POST /condition-types` (ADMIN only, requirements.md #21) is deliberately **not** proxied — creating new condition types is the admin control panel's job (plan.md Task 17), and Task 15 never calls it.

All three routes follow the locked backend-token pattern exactly: `auth()` is called once, the resolved session is passed into `getBackendToken(session)`, and a `401` is returned immediately (without minting a token or calling FastAPI) if there is no session. Auth.js's own session token/cookie is never forwarded. All three are thin pass-throughs of both the response body and status code — no ownership/visibility re-implementation on the Next.js side, since that logic already lives correctly in `rule_service.py` (own rules + all admin rules visible to non-admins; 403 — not 404 — for a rule that exists but isn't visible to the caller, per Task 13's "Existence-leak design decision"). This satisfies the dispatch's Critical Context #2 (surface the 403 correctly, don't remap it) and does not worsen the known, tracked `condition_tree`-leak issue from Critical Context #4 (these routes pass through exactly what FastAPI returns; they don't cache or further propagate it).

**Note for whoever implements Task 16**: `frontend/app/api/rules/route.ts`, `frontend/app/api/rules/[id]/route.ts`, and `frontend/app/api/condition-types/route.ts` already exist as of this task. Check for their existence before recreating them — only `frontend/app/api/chart/[id]/route.ts` (already existed from Task 12, unrelated to this gap), `frontend/app/api/evaluate/route.ts`, and `frontend/app/api/categories/route.ts` remain unbuilt from Task 16's own Files list.

## Files Modified / Created

Per Task 15's own Files list:
- `frontend/components/rule-builder/RuleBuilderCanvas.tsx` — NEW
- `frontend/components/rule-builder/ANDNode.tsx` — NEW
- `frontend/components/rule-builder/ORNode.tsx` — NEW
- `frontend/components/rule-builder/LeafConditionNode.tsx` — NEW
- `frontend/components/rule-builder/ConditionForm.tsx` — NEW
- `frontend/components/rule-builder/RuleMetaForm.tsx` — NEW
- `frontend/hooks/useRuleBuilder.ts` — NEW
- `frontend/lib/dagre-layout.ts` — NEW
- `frontend/app/dashboard/rules/new/page.tsx` — NEW
- `frontend/app/dashboard/rules/[id]/edit/page.tsx` — NEW
- `frontend/package.json` — MODIFY (added `@xyflow/react`, `@dagrejs/dagre`)

Additional supporting files (see "Additional supporting files" above):
- `frontend/components/rule-builder/RuleBuilderContext.tsx` — NEW
- `frontend/components/rule-builder/RuleEditorPage.tsx` — NEW
- `frontend/types/rule-builder.ts` — NEW

Proxy-route gap fix (see above):
- `frontend/app/api/rules/route.ts` — NEW
- `frontend/app/api/rules/[id]/route.ts` — NEW
- `frontend/app/api/condition-types/route.ts` — NEW

Test infrastructure fix (see Deviations):
- `frontend/jest.config.ts` — MODIFY (added `setupFiles`)
- `frontend/jest.setup.ts` — NEW

Tests:
- `frontend/lib/dagre-layout.test.ts` — NEW
- `frontend/hooks/useRuleBuilder.test.ts` — NEW
- `frontend/components/rule-builder/ConditionForm.test.tsx` — NEW
- `frontend/app/api/rules/route.test.ts` — NEW
- `frontend/app/api/rules/[id]/route.test.ts` — NEW
- `frontend/app/api/condition-types/route.test.ts` — NEW

## Testing

Per plan.md's `Testing:` line — "adding a LeafConditionNode to an AND node adds a new node to the canvas state" and "the Dagre layout helper returns distinct x/y positions for a three-node tree" — plus reasonable additional coverage, following the repo's established Jest + React Testing Library conventions (mocked `auth`/`getBackendToken`/`fetch` for proxy routes, per `app/api/chart/[id]/route.test.ts`'s pattern; `renderHook`/`act` for the hook).

- **`lib/dagre-layout.test.ts`** — asserts a 3-node tree (root AND + 2 leaf children) gets 3 distinct `x,y` positions with the root above both children and the two leaf children side by side; asserts the function doesn't mutate its inputs; asserts a single-node graph lays out without error.
- **`hooks/useRuleBuilder.test.ts`** — initial state is a single root AND node with no edges; `addChild(ROOT_NODE_ID, "LEAF")` adds a new leaf node + connecting edge (the specified criterion); Dagre relayout produces distinct positions after two adds; `updateLeafData` merges data without touching other nodes; `serializeTree` produces the exact AND/OR/LEAF `condition_tree` shape; `loadTree` reconstructs nodes/edges from a `condition_tree` and lays them out; a full `onBeforeDelete` suite — refuses to delete the root, deletes a leaf without confirmation, asks for confirmation before removing a non-leaf with children and cancels correctly when declined, and removes the whole subtree when confirmed.
- **`components/rule-builder/ConditionForm.test.tsx`** — condition-type dropdown is populated from the `conditionTypes` prop; no parameter fields render until a type is selected; selecting "planet in house" produces a planet selector + house number input wired to the checker's exact `planet`/`house` param keys (the plan's explicit example); selecting "aspect" produces two planet selectors + an aspect-system selector, with the aspect-type selector appearing only when `aspectSystem === "western"` and disappearing again when switched back to "vedic" (the plan's other explicit example); selecting a new condition type resets `params`.
- **`app/api/rules/route.test.ts`**, **`app/api/rules/[id]/route.test.ts`**, **`app/api/condition-types/route.test.ts`** — for the proxy routes created as part of the gap fix above: 401 with no session (and FastAPI is never called), the backend token is minted and forwarded as `Authorization: Bearer`, request bodies are forwarded unchanged, and FastAPI's response status (200/201/204/403/404/422/500/502-on-unreachable) is passed through verbatim rather than remapped.

`RuleBuilderCanvas.tsx` itself (the actual `<ReactFlow>` mount) is not covered by an RTL render test — React Flow's runtime relies on browser layout APIs (`ResizeObserver`, etc.) that would need additional jsdom polyfilling beyond what this task's required tests call for; the hook (`useRuleBuilder`) and layout helper (`dagre-layout`) it's built on are both fully unit-tested in isolation instead, which is where the plan's own `Testing:` line targets coverage.

## Verification

- Tests: PASS — `npx jest` in `frontend/`: **78 passed, 0 failed, 13 suites** (all pre-existing suites still pass; 6 new suites added by this task).
- Typecheck: PASS — `npx tsc --noEmit` in `frontend/`: no errors.
- Build: PASS — `npm run build` in `frontend/`: compiles successfully; `/api/rules`, `/api/rules/[id]`, `/api/condition-types`, `/dashboard/rules/new`, `/dashboard/rules/[id]/edit` all appear in the route table alongside the existing routes.
- Lint: SKIPPED — no ESLint config exists in `frontend/` (established precedent per prior tasks; dispatch explicitly confirmed not to add one).

## Deviations

- **[in-scope auto-fix]**: Created the `/api/rules`, `/api/rules/[id]`, and `/api/condition-types` Next.js proxy routes, formally assigned to Task 16's Files list, because Task 15's own acceptance criteria require them and Task 15's declared Dependencies (Task 13, Task 10) don't include Task 16. Full reasoning and resolution documented above under "The Task 15 / Task 16 Proxy-Route Gap." Files: `frontend/app/api/rules/route.ts`, `frontend/app/api/rules/[id]/route.ts`, `frontend/app/api/condition-types/route.ts` (+ their `route.test.ts` files).
- **[auto-fix, test infrastructure]**: `hooks/useRuleBuilder.test.ts` needs `@testing-library/react`'s `renderHook`, which needs a DOM (`jsdom` test environment) — but `@dagrejs/dagre` v3 calls the global `structuredClone` internally, and `jest-environment-jsdom`'s sandboxed global object does not include Node's built-in `structuredClone` (it's a Node/browser global, not part of the DOM API jsdom emulates), producing `ReferenceError: structuredClone is not defined` the moment any test under `jsdom` triggers a Dagre layout. Fixed by adding `frontend/jest.setup.ts` (registered via `jest.config.ts`'s new `setupFiles`), which polyfills `structuredClone` using Node's `v8.serialize`/`v8.deserialize` (chosen over a naive `JSON.parse(JSON.stringify(...))` round-trip because the latter would silently corrupt non-JSON-safe values, e.g. `Infinity`, that dagre's internal graph layout math can produce). This is a test-environment-only fix; it does not touch application code or change how `dagre-layout.ts` itself works (which already passed fine under the `node` test environment, confirmed by running `dagre-layout.test.ts` alone before diagnosing the jsdom-specific gap).
- **[documented limitation, not a fix]**: `RuleMetaForm`'s category dropdown accepts an optional `categories: CategoryOption[]` prop (defaulting to `[]`, rendering only "Uncategorized"). Fetching live categories is `GET /api/categories`, which plan.md explicitly lists under Task 16 (line 421) and which the dispatch explicitly instructed NOT to build in this task. Rather than inventing a fake data source (e.g. hardcoding the 6 seeded category names with made-up ids, which would fail the `Rule.categoryId` foreign-key constraint on save) or omitting the dropdown (which would violate the plan's literal "category (dropdown)" acceptance criterion), `RuleMetaForm` is fully wired for a `categories` prop and defaults safely to "Uncategorized only" until Task 16 (which builds `/api/categories`) or Task 17 (admin category management) passes real fetched categories into it — no change to `RuleMetaForm` itself will be needed then.
- **[documented limitation, not a fix]**: `ConditionForm`'s parameter form is a hand-written switch over the 11 initial condition-type slugs (matching each checker's exact param keys, read from `backend/app/services/conditions/*.py`), not a generic renderer driven by each condition type's `param_schema` JSON. A condition type slug outside the initial 11 (a hypothetical future admin-added custom type, requirements.md #21) falls back to a raw JSON textarea for `params`. Building a generic `param_schema`-driven form renderer was not requested by Task 15's acceptance criteria (which give two concrete worked examples — "planet in house", "aspect" — both satisfied exactly) and no other task in the plan currently defines what a `param_schema` should contain structurally; inventing that contract now would be a scope expansion beyond what's asked.
- **[out-of-scope discovery, not acted on]**: Confirmed (per the dispatch's Critical Context #4) that `GET /rules`/`GET /rules/{id}` currently return admin rules' full `condition_tree` to non-admin end users in the raw FastAPI response. The new `/api/rules` proxy routes are pure pass-throughs and do not fix, cache, or otherwise propagate this further than the existing backend behavior already does. Left as the already-tracked follow-up it is.

## Fix Iteration 1

Addressed both Important findings from the iteration-1 review (`task-15-review-iter-1.md`, verdict REQUEST_CHANGES).

### Finding #1 — Admin rule's `condition_tree` decoded into the interactive canvas for non-admin callers

`RuleEditorPage.tsx`'s load effect unconditionally called `builder.loadTree(rule.condition_tree)` on any successful `GET /api/rules/{id}` response. Since `rule_service._is_visible` (backend, Task 13) returns `true` for admin rules regardless of the caller's role, `GET /rules/{id}` returns 200 with the full tree for a non-admin caller viewing any admin rule's id — and the editor then decoded that tree into React Flow node state and rendered every leaf's `ConditionForm` with its real params populated. This is a materially worse exposure than the already-tracked backend-level JSON leak (raw network response vs. a friendly, fully-decoded, copyable visual editor), and is a distinct issue from it.

**Fix, at the UI layer only (per dispatch scope) — `frontend/components/rule-builder/RuleEditorPage.tsx`:**
- Read the current caller's role via `useSession()` (`next-auth/react`) — confirmed this is the established pattern for accessing session role client-side: `SessionProvider` is already wired at the root (`app/providers.tsx`), and `middleware.ts` already does the identical `role !== "ADMIN"` string comparison server-side.
- The load effect now waits for `sessionStatus !== "loading"` before fetching/deciding — deciding while the session is still resolving would treat every caller (including real admins) as non-admin on first render, incorrectly blocking admins from their own tree on an initial mount race.
- After a successful `GET /api/rules/{id}`, if `rule.is_admin_rule && session?.user?.role !== "ADMIN"`, `builder.loadTree(rule.condition_tree)` is **never called** — a new `isReadOnlyAdminRule` state flag is set instead, and the function returns before reaching the `loadTree` call. This is the key property the review demanded: the tree must never be decoded into React Flow node state in the first place for that caller, not just hidden after the fact.
- When `isReadOnlyAdminRule` is set, the component renders a dedicated read-only notice (`data-testid="admin-rule-readonly-notice"`: "This is an admin-defined rule. Its condition logic is only visible to admins, so it cannot be viewed or edited here.") instead of `RuleMetaForm` + `RuleBuilderCanvas` — the canvas is never mounted for this case, consistent with `builder`'s node state never having been populated with the tree.
- Rule metadata (`name`/`category_id`/`sentiment`/`strength`/`summary`) is still captured into `meta` state before the admin-rule check, matching the review's focus specifically on `condition_tree` (the "proprietary rule logic") rather than the already-less-sensitive metadata fields, which the not-yet-fixed backend-level `GET /rules` list leak already exposes today regardless.

**Explicitly not claimed to be fixed by this change:** the separately-tracked backend-level gap (`GET /rules`/`GET /rules/{id}` including the raw `condition_tree` in the JSON response body for any admin rule, regardless of caller role) remains open and unscheduled (see memory's Security Follow-ups / `task-14-summary.md`'s Fix Iteration 1 note). This fix only stops this task's own UI from decoding that response into the visual editor; the proxy route (`frontend/app/api/rules/[id]/route.ts`) is unchanged and still passes the full tree through in the response body.

**Tests added** (`frontend/components/rule-builder/RuleEditorPage.test.tsx`, NEW — no test file previously existed for this component):
- `builder.loadTree` is never called and the read-only notice renders when a non-admin session loads an admin rule.
- `builder.loadTree` is still called normally when a non-admin session loads their own (non-admin) rule.
- `builder.loadTree` is still called normally when an admin session loads an admin rule (confirms the fix doesn't over-block admins).
- No fetch is issued and `loadTree` is not called while `useSession()`'s `status` is still `"loading"` (confirms the fix doesn't race a still-resolving session into treating an admin as non-admin).
- `next-auth/react`'s `useSession`, `next/navigation`'s `useRouter`, `@/hooks/useRuleBuilder`, and `@/components/rule-builder/RuleBuilderCanvas` are all mocked — the canvas mock avoids needing a real React Flow instance under jsdom (no prior test in this task rendered the real canvas either, per the original summary's Testing section), and the `useRuleBuilder` mock lets the suite assert directly on whether `loadTree` was invoked.

### Finding #2 — `NumberSelect` silently converts the blank placeholder to `0`

`ConditionForm.tsx`'s `NumberSelect` (used for `house`/`placed_in_house`/`pada`) ran `onChange(Number(event.target.value))` unconditionally. Re-selecting the blank `"Select…"` option sets `event.target.value` to `""`, and `Number("")` evaluates to `0` in JS — a plausible-looking but always-wrong value (no checker ever matches house/pada `0`), silently persisted with no validation catching it.

**Fix — `frontend/components/rule-builder/ConditionForm.tsx`:** `NumberSelect`'s `onChange` now passes `undefined` (not `0`) when `event.target.value === ""`; `NumberSelectProps.onChange`'s type was widened to `(value: number | undefined) => void` to match. This is option (b) from the review ("omits the key from `params` entirely rather than defaulting to `0`") — chosen over adding a new save-blocking validation layer because it's the smaller, more consistent change: `setParam` already stores whatever value it's given as-is, and `JSON.stringify` (used by `RuleEditorPage.handleSave` when POSTing/PATCHing `condition_tree`) already drops object keys whose value is `undefined` by itself, with zero other code changes needed to make the key vanish from the persisted payload rather than persisting as `0`. There is no pre-existing required-field-validation-before-save pattern anywhere else in `ConditionForm.tsx`/`RuleEditorPage.tsx` to be consistent with instead.

**Test added** (`frontend/components/rule-builder/ConditionForm.test.tsx`): re-selecting the blank placeholder on an already-set `house` param results in `value.params.house === undefined`, and `JSON.parse(JSON.stringify(value.params))` (mirroring the actual save-time serialization) does not have a `house` key at all — directly guarding against the `Number("") === 0` regression.

### Suggestions also fixed (low-risk, per dispatch discretion)

- **`kp_sublord`'s target-planet test-id/param-key mismatch**: the "Planet" target selector's `data-testid` was `param-target_planet` but it writes to the actual params key `planet`. Changed `paramKey` to `"planet"` so the test-id (`param-planet`) matches the key it sets. Purely cosmetic — no test or code read the old test-id string, and it doesn't collide with the `kp_significator` case's own `param-planet` since only one condition type's fields render at a time.
- **Generic save-error messaging**: `RuleEditorPage.handleSave`'s failure path now distinguishes a `403` response ("You do not have permission to save changes to this rule.") from other failures (unchanged generic message), mirroring the load path's existing `403`-vs-other distinction.

### Suggestions not acted on (per dispatch discretion — not required, judged non-trivial/out of scope)

- **No way to change a node's operator type post-creation**: a genuine UX gap, but changing it means adding new interaction affordances to `ANDNode`/`ORNode`, not a trivial fix; left as a documented limitation (Task 15's literal AC is already met — the root just needs to be *some* AND/OR node on init).
- **No pre-save validation of unfinished leaves** (`conditionType: ""`): would require traversing the whole tree and adding new save-blocking UI, which is new behavior beyond what either finding asked for — left as-is, consistent with the reviewer's own framing of it as "not a hard AC violation."

### Files Modified

- `frontend/components/rule-builder/RuleEditorPage.tsx` — MODIFY: `useSession()` guard before `builder.loadTree`; new `isReadOnlyAdminRule` state + read-only notice render branch; `handleSave`'s error path now distinguishes 403.
- `frontend/components/rule-builder/ConditionForm.tsx` — MODIFY: `NumberSelect` passes `undefined` (not `0`) for the blank placeholder; `kp_sublord`'s target-planet selector's `paramKey` corrected from `"target_planet"` to `"planet"`.
- `frontend/components/rule-builder/RuleEditorPage.test.tsx` — NEW: 4 tests covering the admin-rule guard (see Finding #1 above).
- `frontend/components/rule-builder/ConditionForm.test.tsx` — MODIFY: added 1 test covering the `NumberSelect` blank-placeholder regression (see Finding #2 above).

### Verification

- Tests: PASS — `npx jest` in `frontend/`: **83 passed, 0 failed, 14 suites** (78 baseline from iteration 1's review re-run + 1 new `ConditionForm` test + 4 new `RuleEditorPage` tests in 1 new suite; no regressions).
- Typecheck: PASS — `npx tsc --noEmit` in `frontend/`: no errors.
- Build: PASS — `npm run build` in `frontend/`: compiles successfully; same route table as before (no new routes added by this fix iteration).
- Lint: NOT_RUN — no ESLint config exists in `frontend/` (unchanged precedent).
