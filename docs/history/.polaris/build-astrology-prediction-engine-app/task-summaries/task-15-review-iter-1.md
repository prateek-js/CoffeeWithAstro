# Task 15 Review — Iteration 1

## Verdict
REQUEST_CHANGES

## Summary
Reviewed commit `633f67c` (React Flow canvas, Dagre layout, ConditionForm covering all 11 initial condition types, RuleMetaForm, useRuleBuilder, new/edit rule pages) against plan.md Task 15, plus the three auto-fixed proxy routes (`/api/rules`, `/api/rules/[id]`, `/api/condition-types`). All nine acceptance criteria are met, the `condition_tree` serialize/deserialize shape matches `evaluator.py` exactly, `ConditionForm`'s param keys were cross-checked field-by-field against all 11 Python checkers and match exactly (including the deliberately-camelCase `aspect`/`yoga` keys), and the proxy routes correctly follow the Task 11-locked `getBackendToken` pattern with verbatim status pass-through. Independently re-ran `npx jest` (78/78 pass), `npx tsc --noEmit` (clean), and `npm run build` (succeeds, all new routes appear) — all match the summary's claims exactly. I found one concrete, previously-flagged-but-now-materially-worsened security exposure (the new edit-rule UI actively decodes and visually renders an admin rule's full `condition_tree` to any non-admin user who can view it, not just leaks it as opaque JSON) and one real, untested data-integrity bug in `ConditionForm`'s numeric selects. Neither is catastrophic, but both are concrete and should be fixed before this ships, hence REQUEST_CHANGES rather than APPROVE.

## Verification
- Tests: PASS — independently re-ran `npx jest` in `frontend/`: **78 passed, 0 failed, 13 suites**, matching the summary's claimed count exactly.
- Typecheck: PASS — `npx tsc --noEmit` in `frontend/`: no errors.
- Build: PASS — `npm run build` in `frontend/`: compiles successfully; `/api/rules`, `/api/rules/[id]`, `/api/condition-types`, `/dashboard/rules/new`, `/dashboard/rules/[id]/edit` all appear in the route table.
- Lint: NOT_RUN — no ESLint config exists in `frontend/` (consistent with established precedent across prior tasks).

## Requirements Check
- [x] `@xyflow/react` and `@dagrejs/dagre` listed as dependencies — confirmed in `frontend/package.json` diff (`@dagrejs/dagre@^3.1.1`, `@xyflow/react@^12.11.3`).
- [x] Canvas renders a root AND/OR node on init; tree built by adding children to any operator node — `useRuleBuilder`'s `createRootNode()` seeds a single `andNode` at `ROOT_NODE_ID`; `ANDNode.tsx`/`ORNode.tsx` both render "+ AND"/"+ OR"/"+ Condition" buttons unconditionally (not just on root).
- [x] Adding a leaf opens `ConditionForm` inside the node, with a condition-type dropdown from `/api/condition-types` — `LeafConditionNode.tsx` renders `ConditionForm` inline; `RuleBuilderCanvas.tsx` fetches `/api/condition-types` on mount and passes `conditionTypes` down via context.
- [x] Selecting a type renders the right inputs (worked examples: "planet in house" → planet selector + house number; "aspect" → two planet selectors + aspect type + aspect system) — verified in `ConditionForm.tsx:149-283` and by the passing `ConditionForm.test.tsx` assertions.
- [x] Dagre relayout triggered on every add/remove, updating all positions — `useRuleBuilder.ts`'s `relayout()` is called from `addChild` and from `onBeforeDelete`'s confirmed-removal path; `updateLeafData` deliberately skips relayout (correct — editing a form shouldn't move nodes).
- [x] `onBeforeDelete` confirms before removing a non-leaf node with children — `useRuleBuilder.ts:213-223`; confirmed via `useRuleBuilder.test.ts`'s full delete-guard suite (refuses root, no-confirm leaf delete, cancel-on-decline, confirm-and-cascade).
- [x] `RuleMetaForm` captures name/category/sentiment/strength(1-10)/summary — `RuleMetaForm.tsx:31-106`, all five fields present with the right input types (text, select, select, range slider min=1 max=10, textarea).
- [x] Saving serializes to condition_tree JSON and `POST /api/rules`; redirects to rule list on success — `RuleEditorPage.tsx:101-135`; `serializeTree()`'s output shape verified against `evaluator.py` (see below); `router.push("/dashboard/rules")` on `response.ok`.
- [x] Loading an existing rule from `GET /api/rules/{id}` reconstructs canvas + applies Dagre layout — `RuleEditorPage.tsx:51-90` calls `builder.loadTree(rule.condition_tree)`, which internally calls `relayout()`.
- [x] Canvas wrapped in `next/dynamic({ ssr: false })` — `RuleEditorPage.tsx:14-17`, the only place `RuleBuilderCanvas` is imported/mounted.

All nine Task 15 acceptance criteria are met.

## `condition_tree` Shape Verification

`frontend/hooks/useRuleBuilder.ts`'s `buildConditionTreeNode` (serialize) and `flattenConditionTree` (deserialize) were read side-by-side against `backend/app/services/evaluator.py::evaluate_tree`. Shapes match field-for-field:
- Branch: `{"type": "AND"|"OR", "children": [...]}` — exact key names, `children` recurses correctly (`useRuleBuilder.ts:90-96`).
- Leaf: `{"type": "LEAF", "conditionType": ..., "params": {...}}` — exact key names (`useRuleBuilder.ts:82-88`).
- Round-trip is tested directly (`useRuleBuilder.test.ts:90-115`, an OR-root two-leaf tree survives `loadTree` → `serializeTree` unchanged) and passes.

## `ConditionForm.tsx` Param-Key Cross-Reference

Checked all 11 condition types' param keys against their Python checkers in `backend/app/services/conditions/`:

| Slug | Checker's keys | ConditionForm's keys | Match |
|---|---|---|---|
| planet_in_house | planet, house, house_type | same | yes |
| planet_in_sign | planet, sign\|sign_index | planet, sign | yes (sign_index variant not offered, not a bug — sign is sufficient) |
| planet_in_nakshatra | planet, nakshatra\|nakshatra_index | planet, nakshatra | yes |
| planet_in_pada | planet, pada | same | yes |
| planet_state | planet, state | same | yes |
| retrograde | planet, retrograde (bool) | same | yes |
| aspect | planet1, planet2, aspectSystem, aspectType (camelCase) | same, camelCase preserved deliberately | yes |
| house_lord | house, placed_in_house | same | yes |
| kp_sublord | lord, lord_type, house XOR planet | same | yes |
| kp_significator | house, planet | same | yes |
| yoga | yogaName | same | yes |

All 11 match exactly. `SIGNS`/`NAKSHATRAS`/`PLANETS` arrays were also cross-checked against `backend/app/astro/constants.py`'s `SIGN_NAMES`/`NAKSHATRA_NAMES`/`PLANET_NAMES_ORDERED` — identical order and spelling.

## Findings

### Critical
None.

### Important

- **`frontend/components/rule-builder/RuleEditorPage.tsx:80` + `backend/app/services/rule_service.py:154-157` (`_is_visible`)**: The new edit-rule UI actively renders an admin rule's full `condition_tree` to any authenticated non-admin user who navigates to `/dashboard/rules/{admin-rule-id}/edit`. `_is_visible` returns `true` for any admin rule regardless of caller — `GET /rules/{id}` (proxied verbatim by the new `/api/rules/[id]/route.ts`) returns 200 with the full tree for that case, not 403. `RuleEditorPage.tsx:80` unconditionally calls `builder.loadTree(rule.condition_tree)` on a successful load, which decodes the tree into the interactive AND/OR/LEAF canvas and renders every leaf's `ConditionForm` with its actual parameters populated. This is a materially different (and worse) exposure than the already-tracked `GET /rules`/`GET /rules/{id}` JSON leak (see `progress.md`/memory's "Security Follow-ups" and `task-14-summary.md`'s "Fix Iteration 1" note): before this task, that leak was raw JSON in a network response; after this task, it is a friendly, fully-decoded, human-readable visual editor showing an admin's proprietary rule logic to anyone who can guess or discover an admin rule's UUID. The PATCH would eventually 403 (`_assert_can_modify`), but by then the tree has already been rendered and is fully visible/copyable. The task-15-summary.md's Deviations section acknowledges the pre-existing leak but frames it only as "the proxy routes are pure pass-throughs and don't make it worse" — that framing is incomplete: the routes don't make the *data* leak worse, but the new UI built on top of them does materially increase the *practical* exposure by rendering it. Recommend: either the edit page should check `is_admin_rule` + caller role client-side and render a read-only/blocked view instead of the interactive canvas for admin rules the caller doesn't own, or (better) this should be folded into the already-tracked backend fix for the `GET /rules{,/{id}}` leak so the proxy never receives the tree in the first place for that case.

- **`frontend/components/rule-builder/ConditionForm.tsx:449-468` (`NumberSelect`)**: Re-selecting the blank `"Select…"` placeholder after a numeric param has already been set does not clear the param — it silently sets it to `0`. `onChange={(event) => onChange(Number(event.target.value))}` runs `Number("")`, which evaluates to `0` in JS, not `NaN`/`undefined`. For `house`/`placed_in_house`/`pada` (all 1-12 or 1-4 ranges), this produces a condition_tree leaf with e.g. `{"planet": "Mars", "house": 0}`, which is a value no chalit entry will ever match (`planet_in_house.check` compares `entry.get(field) == house`, and no real house is `0`) — so the rule silently and permanently evaluates to `False` for that leaf, with no error, no warning, and no test coverage of this reset-to-blank path. Low likelihood in normal single-pass usage, but a real correctness/data-integrity bug with no other validation layer catching it (`RuleCreate`/`RuleUpdate` on the backend only validate JSON-object-ness of `condition_tree`, not leaf param values). Recommend guarding `NumberSelect`'s `onChange` to pass `undefined` (or leave the param unset) when `event.target.value === ""`.

### Suggestions

- **`frontend/components/rule-builder/ConditionForm.tsx:346-351`**: The `kp_sublord` case's "Planet" target selector uses `data-testid="param-target_planet"` but writes to the actual params key `planet` (matching the checker correctly) — the test-id naming is inconsistent with the key it actually sets and could mislead a future maintainer skimming test-ids for the param shape. Purely cosmetic; no functional impact since no test or code reads that specific test-id string as a param key.
- **`frontend/hooks/useRuleBuilder.ts`**: There is no way to change an existing node's kind (e.g. convert a leaf into an AND node, or an AND root into an OR root) after creation — the only way to get a different root operator is to delete-and-recreate, but the root can never be deleted. This satisfies Task 15's literal acceptance criteria (which only require the root to be *some* AND/OR node on init, not that both be reachable via the UI), but is worth flagging as a UX limitation if requirements.md ever expects users to freely toggle operator type.
- **`frontend/components/rule-builder/RuleEditorPage.tsx:124-127`**: `handleSave`'s failure path always shows the generic "Something went wrong. Please check the form and try again." regardless of whether FastAPI returned 422 (validation, e.g. empty `name`/`summary`, out-of-range `strength`) or 403 (not permitted to edit this rule) or 500. Distinguishing at least the 403 case (as the load path already does) would give users a much clearer signal than a blanket retry prompt.
- **`frontend/components/rule-builder/RuleEditorPage.tsx`**: No client-side validation prevents saving a tree containing an unfinished leaf (`conditionType: ""`). The backend doesn't validate condition_tree structure either (by design, per Task 13's docstring), so this silently persists a rule with a no-op leaf that always fails to match (caught by `evaluate_tree`'s `ValueError` → treated as non-matched). Not a hard AC violation, but worth a pre-save check given how easy it is to leave a leaf half-configured on a large tree.

## Files Reviewed
- `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/hooks/useRuleBuilder.ts` (+ `.test.ts`)
- `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/lib/dagre-layout.ts` (+ `.test.ts`)
- `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/rule-builder/ConditionForm.tsx` (+ `.test.tsx`)
- `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/rule-builder/RuleMetaForm.tsx`
- `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/rule-builder/ANDNode.tsx`
- `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/rule-builder/ORNode.tsx`
- `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/rule-builder/LeafConditionNode.tsx`
- `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/rule-builder/RuleBuilderContext.tsx`
- `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/rule-builder/RuleBuilderCanvas.tsx`
- `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/components/rule-builder/RuleEditorPage.tsx`
- `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/dashboard/rules/new/page.tsx`
- `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/dashboard/rules/[id]/edit/page.tsx`
- `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/types/rule-builder.ts`
- `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/api/rules/route.ts` (+ `.test.ts`)
- `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/api/rules/[id]/route.ts` (+ `.test.ts`)
- `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/api/condition-types/route.ts` (+ `.test.ts`)
- `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/lib/backend-token.ts` (reference for the locked pattern)
- `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/app/api/chart/[id]/route.ts` (reference for the established proxy-route convention)
- `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/jest.config.ts`, `/Users/pdesai/Coding/Work/CoffeeWithAstro/frontend/jest.setup.ts`
- `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/services/evaluator.py`
- `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/services/conditions/*.py` (all 11 checker modules)
- `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/services/rule_service.py`
- `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/routers/rules.py`
- `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/schemas/rule.py`
- `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/routers/condition_types.py`, `/Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/schemas/condition_type.py`
- `/Users/pdesai/Coding/Work/CoffeeWithAstro/.polaris/build-astrology-prediction-engine-app/plan.md` (Task 15/16 sections)
- `/Users/pdesai/Coding/Work/CoffeeWithAstro/.polaris/build-astrology-prediction-engine-app/task-summaries/task-15-summary.md`
