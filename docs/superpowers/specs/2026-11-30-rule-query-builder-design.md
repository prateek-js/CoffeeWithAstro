# Rule query builder, chart selection and a multi-chart test panel

Date: 2026-11-30. Status: **Approved by Prateek 2026-11-30** (defaults accepted). Implementation plan: `docs/superpowers/plans/2026-11-30-rule-query-builder.md`. Planning corrections: chart "D1" is evaluated on the unmodified natal chart (the divisional D1 entry has synthetic zeroed degrees); no API path sets a rule's `tier` today, so this task adds it (admin only); saved rules have no tree-shape validation today, so the preview endpoint brings its own `validate_condition_tree`. Design review done and its gaps settled below as "my call" (admin rules only, admin-only chart settings, one operator per group with precedence, all callers move to the new evaluator). Ledger entry: TASK-065 in `docs/tasks.md`.

## Intent
Admins write rules (the condition logic behind predictions) today on a flowchart canvas. Prateek wants an easier, query-style way to write them for the admin site:

1. type the rule's plain text (what users read when it matches),
2. add several conditions joined by AND and OR,
3. see the finished rule as a readable sentence that starts with **WHEN**,
4. say **in which chart or charts it is evaluated** (one or several divisional charts, such as D1 and D9),
5. and **test it on one or more saved charts** before saving, seeing for each chart whether it matched and which conditions matched.

Prateek confirmed the chart wording covers both a property of the rule (the divisional charts it is evaluated in) and a test panel (trying it on saved charts).

## Goals
- A **Query view** of the rule editor: rows of conditions with AND/OR connectors and nested groups, using the same condition types and parameter forms as the canvas.
- A **generated sentence** shown live and copyable, built from the rule, never typed by hand.
- A per-rule setting for **which divisional charts it is evaluated in** and whether it must match in **all** of them or **any** of them.
- A **test panel**: pick one or more saved charts, run the unsaved draft, and see per chart and per condition what matched.
- An admin can write, edit and test **admin rules** (the global rules that apply to every user and whose logic is hidden from non-admins) from the admin site.

## Non-goals
- No change to the saved condition tree format (AND, OR and leaf nodes stay exactly as they are).
- No different chart per condition inside one rule (for example "Moon in house 4 in D1 and Jupiter in house 9 in D9"). Possible later; the rule's chart setting applies to the whole rule.
- No free-text-to-conditions parsing (typing a sentence that becomes conditions). The conditions are chosen from the existing condition types.
- No change for non-admin users' rule creation, and no mobile work.
- No NOT operator and no new condition types.
- **No change to who may edit which rule.** The backend lets an admin edit and delete admin rules only; other users' rules stay read-only for admins. The admin-site "Edit" therefore appears only on admin rules (my call, from the design review). Widening that is a security-sensitive permission change and a separate decision.
- **The Query tab and the chart settings are admin-only in this task** (my call). Astrologers keep the editor exactly as it is today.

## Anti-goals
- **Existing rules and existing callers behave exactly as today.** A rule without chart settings is evaluated in whatever chart the caller picks, as now. Results for every existing rule on every existing screen are unchanged.
- **The sentence never lies.** It is produced from the tree and settings on the fly, never stored separately, so it cannot drift from the real logic.
- **Switching between the canvas and the query view never loses or changes the logic.** A tree already in tidy form comes out identical. A tree that is not (a group with one child, or the same operator nested inside itself) is only rewritten if the admin edits it in the Query view, and the rewrite is logically equivalent (it gives the same result on every chart). Merely opening a rule in the Query view changes nothing that is saved.
- **The test panel never writes anything** and never saves the draft.
- A rule is never saved with no conditions, an empty group, or a chart name that does not exist.

## Constraints
- Rules are stored as a condition tree (`rules.conditionTree`, a JSON of `AND`/`OR` nodes with `children` and `LEAF` nodes with `conditionType` and `params`), evaluated by `backend/app/services/evaluator.py`. Condition types are admin-defined data (`/admin/condition-types`) with a parameter schema; the existing `ConditionForm` renders their parameters.
- Divisional charts come from `chart_data["divisional_charts"]` and are applied by `apply_divisional_chart` (planets replaced, chalit rebuilt whole-sign). Valid chart names are the keys the backend computes (D1 to D60 set used by `DIVISIONAL_CHART_NAMES`).
- Admin routes follow the existing layering (same-origin, session, ADMIN role, admin-UI password session; 401 before 403), and admin pages proxy to FastAPI where the data is backend-owned.
- Repo rules: Tailwind and tokens only, no `any`, no new `console.log`, `/pre-check` before pushing. Nothing is built until this document is approved.

## What exists today (relevant facts)
- **The editor:** `components/rule-builder/RuleEditorPage.tsx` with `RuleBuilderCanvas` (React Flow nodes `ANDNode`, `ORNode`, `LeafConditionNode`), `ConditionForm` (condition type plus parameters), `RuleMetaForm` (name, category, sentiment, strength 1 to 10, summary), and the `useRuleBuilder` hook (`loadTree`, `buildConditionTree`). It lives at `/dashboard/rules/new` and `/dashboard/rules/[id]/edit`, which are astrologer-profile pages. The admin rules page (`app/admin/(panel)/rules/page.tsx`) is a deliberately read-only list with no create or edit.
- **The Rule record** has no chart field. `Rule` has `name`, `categoryId`, `conditionTree`, `sentiment`, `strength`, `summary`, `isAdminRule`, `tier`, `description`.
- **Evaluation:** `POST /evaluate` takes one `kundli_id` and an optional single `divisional_chart` that is applied to the chart before **all** rules are evaluated. `evaluate_tree` and `evaluate_rules` return only true or false, with short-circuiting, so they cannot say which conditions matched. A malformed rule is treated as not matched.
- **Other callers** of `evaluate_rules` (prediction and chat context building, agent tools) evaluate against the natal chart.
- **KP conditions** (`kp_sublord`, `kp_significator`) read the KP data in the chart, which `apply_divisional_chart` does not change. So today they silently use birth-chart KP data even when a divisional chart is applied.
- **Admin access:** admins may evaluate any kundli (the ownership check allows admins).

## Approaches considered
1. **A second view over the same tree (chosen).** The query view reads and writes the same condition tree as the canvas. Nothing about storage changes, existing rules open in it, and the canvas stays for visual people.
2. **Replace the canvas with the query builder.** Simpler to maintain, but removes something Prateek already has and may like for large rules. Rejected for now.
3. **A text language** ("WHEN moon.house = 4 AND ..." typed and parsed). Powerful, but invites syntax errors and needs a parser and error messages. Rejected; the sentence is output only.

For the chart setting: **a per-rule list of charts plus an all/any mode (chosen)**, against a single chart per rule (too limiting, since "one or multiple" was asked for) and a chart per condition (a bigger change to the tree, deferred).

## Design

### The query view
- A new **Query** tab beside the existing canvas in `RuleEditorPage`. The rule's name, category, sentiment, strength and the free-text **summary** stay in `RuleMetaForm` above it.
- **Rows:** each row is a condition (`ConditionForm`: type plus parameters) with a remove button. Between two rows is an AND/OR selector. **Add condition** appends a row; **Add group** adds a bracketed group (its own rows and connectors), indented. At least one condition is required, and an empty group cannot be saved.
- **How mixed connectors become a tree (my call, from the design review):** a tree node has one operator for all of its children, so a row list such as "A AND B OR C" is read with the usual precedence, **AND binds tighter than OR**, and means "(A AND B) OR C". The sentence always shows that bracket so the reading is never hidden. A group the admin adds explicitly overrides precedence. Going the other way, a tree is shown as a flat row list only when that list means exactly the same thing under precedence; anything else is shown with explicit groups.
- **Odd trees from the canvas** (an empty group, a group with a single child, the same operator nested inside itself): an empty group opens with an error row that must be fixed before saving; a single-child group and same-operator nesting open as the equivalent flat rows, and are only saved in that tidied form if the admin changes the rule in the Query view.
- **Charts selector:** a multi-select of divisional charts (default D1) with an all/any toggle when more than one is chosen, and an option "Let the caller choose (as today)" which stores no charts.
- **Generated sentence (my call on the format):**
  `WHEN <condition> AND (<condition> OR <condition>) IN D1 AND D9 THEN "<summary>"`.
  The WHEN part is the conditions in order, with brackets only where a group needs them; `IN` lists the charts joined by AND for "all" or OR for "any", and reads "IN the chart chosen when it is run" when none is set; THEN quotes the rule's free-text summary (omitted while empty). It is shown live under the rows with a Copy button.
- **Phrases:** each condition type has a phrase template keyed by its slug (for example "Moon is in house 4", "Jupiter aspects Moon"). Condition types added by admins later have no template and use a generic phrase ("<type name>: planet = Moon, house = 4"), so a new type is never blank.
- **Round trip:** switching tabs converts the tree to rows and back (using `loadTree` and `buildConditionTree` for the canvas side). A tidy tree comes out identical; any tree comes out logically equivalent, proven in tests by evaluating both on fixture charts.

### The chart setting on the rule
- Two new fields on the rule: `charts` (a list of chart names; **empty means the caller chooses, which is today's behaviour**) and `chartsMatch` (`all` or `any`, default `all`). A Prisma migration adds them; the backend model, create, update and response schemas carry them; validation rejects unknown chart names, duplicates, and more than 5 charts. **Only an admin may set them** (my call): a non-admin request that includes `charts` or `charts_match` is refused with 403, and the Query tab and the chart selector are not shown to non-admins. The chart names are not secret (a result may say "evaluated in D1 and D9"); the condition tree of an admin rule stays redacted for non-admins as today.
- **Evaluation:** a new `evaluate_rules_multichart(rules, base_chart_data, default_chart)` evaluates each rule in its own charts (substituting each divisional chart in turn, cached per request) and combines by `chartsMatch`; a rule with no charts is evaluated in `default_chart` (the caller's pick) or the natal chart, exactly as now. **Every caller of `evaluate_rules` moves to it** (my call, from the design review): `POST /evaluate`, `prediction_service.py`, the Thinking-mode rules context in `chat_service.py`, `routers/yearly_report.py`, and any other caller a repository search finds (agent tools included if they call it). Each passes the base chart; with no rule using the new setting their results are identical to today's.
- **Stored results and caches:** stored per-chart results and cache keys already depend on the rules: the chart essence and other stored results hash the newest rule update time, and cached AI answers are keyed on a prompt that contains the matched rules text. Saving a rule with new chart settings must therefore change the rule's update time (a test checks this for the new fields), after which stale content misses by itself and no backfill is needed. Each stored kind that uses rules is checked in the plan.
- **Admin rules need a tier:** admin-created rules carry a tier (FREE or PREMIUM, default FREE) that the shared meta form does not show. The admin-hosted editor adds a tier selector; the dashboard editor is unchanged.
- **Run Rules screen:** a rule with its own charts is evaluated in those charts whatever chart the user picks; the screen says so next to such a rule's result ("evaluated in D1 and D9").

### The test panel
- A new admin-only endpoint `POST /rules/preview` takes an unsaved draft (`condition_tree`, `charts`, `charts_match`), 1 to 10 `kundli_ids` and a house system, and returns, per kundli: its name, whether the rule matched overall, and for each chart whether it matched and an **explanation tree** (every node with a matched flag, leaf nodes with their phrase). It stores nothing.
- A new `explain_tree(node, chart_data)` in the evaluator walks the whole tree **without short-circuiting** and returns a matched flag per node; an unknown or malformed node returns an error on that node instead of raising, so one bad condition shows as an error, not as a blank result.
- The tree is validated with the same checks as a saved rule before any chart work, and returns 422 with the same messages.
- **UI:** the panel lists the admin's own saved charts with checkboxes (up to 10), a Run test button, and a result table with one row per chart and a tick or cross per chart name, expandable into the condition tree with a tick or cross on every condition. Choosing which charts to pick from is limited to the admin's own kundlis in the first version (open decision).

### Where it lives
- **My call:** the admin site gets the authoring pages, so rule writing no longer depends on the astrologer profile gate: new admin pages `/admin/rules/new` and `/admin/rules/[id]` render the shared editor. Rules an admin creates there are admin rules (global, with a tier). The admin rules list gains a "New rule" button and an "Edit" link **only on admin rules**; other users' rules in the list stay view-only, because the backend does not let an admin change them.
- The editor loads and saves through the existing rules API (`/api/rules`, `GET /api/rules/{id}`), because the admin list route strips the condition tree. The admin pages use the admin guard chain for access to the page; the data calls stay on the existing session-based routes.

## Risks
- **Semantic surprise:** a rule with its own charts ignores the chart a user picks on the Run Rules screen. Mitigated by the label there and by the sentence.
- **KP conditions in divisional charts are silently wrong** (see above). The editor warns when a rule uses a KP condition together with a chart other than D1, the sentence notes "(KP conditions always use the birth chart)", and the preview marks those leaves. Fixing the evaluator itself is a separate decision.
- **Evaluator change risk:** every rule-using feature goes through the evaluator. A characterization test over a fixed rule set and chart, run before and after, proves existing results are identical.
- **Admin sees other people's charts:** the first version lists only the admin's own kundlis, and the endpoint's output contains the kundli's name and match results only.
- **Phrase drift** when new built-in condition types appear without a template; the fallback phrase covers it and a test lists any built-in slug without a template.
- **The editor behind the astrologer gate:** solved by hosting it in the admin site.

## Testing and verification (outline)
- **Sentence:** exact output for AND only, OR only, nested groups, a single condition, one chart, several charts with all and with any, no charts, empty summary; every built-in slug has a phrase; an unknown type uses the fallback.
- **Round trip:** a set of trees (flat, nested, deep, mixed AND/OR, a single-child group, same-operator nesting, an empty group) goes tree to rows to tree: tidy trees come out identical, every tree comes out logically equivalent on fixture charts, and merely opening a rule does not change it.
- **Precedence:** "A AND B OR C" becomes (A AND B) OR C, "A OR B AND C" becomes A OR (B AND C), and the sentence shows exactly those brackets.
- **Permissions:** a non-admin cannot set `charts` or `charts_match` (403), cannot see the Query tab, and cannot reach the preview endpoint; an admin cannot edit another user's rule from the admin list.
- **Evaluator:** characterization test of current results before the change and after; rules with no charts unchanged; a rule in D1 and D9 with all and with any against fixture charts; unknown chart name rejected; `explain_tree` matches `evaluate_tree` on every fixture and reports an error node for an unknown condition type.
- **Preview endpoint:** non-admin 403 and signed-out 401, 404 for an unknown kundli, 422 for a bad tree or chart name, more than 10 kundlis rejected, nothing written.
- **Editor:** the canvas and query views agree after edits in either; saving sends `charts` and `chartsMatch`; an empty group or no conditions cannot be saved.
- Browser check at 1360 px and 390 px, both themes. `/pre-check`, `tsc`, full frontend jest and backend pytest.

## Open decisions
1. **All or any as the default** when several charts are chosen. Default: **all** (a rule only matches when every chosen chart agrees, which gives fewer false matches).
2. **Which charts the test panel offers.** Default: the admin's own saved charts only.
3. **What "free text" is.** Default: the rule's existing `summary` (the text users see when it matches), shown after THEN. If you meant a free-text note on each condition, say so.
4. **Hosting.** Default: new pages in the admin site, plus the existing dashboard editor.
5. **KP conditions in divisional charts.** Default: warn, do not block.
6. **Maximum charts per rule.** Default: 5.
7. **Which rules the admin can edit.** Default: admin rules only, as the backend allows today. Letting an admin edit other users' rules would change the permission model and needs its own decision.
8. **Who gets the Query tab and chart settings.** Default: admins only in this task; astrologers could get them later.
9. **AND/OR reading.** Default: one operator per group, with AND binding tighter than OR when connectors are mixed in a flat list, and explicit groups to override.

## Left to the builder
- Exact phrase wording per condition type, and how brackets are decided in the sentence.
- Layout and styling of rows, groups and the result table.
- Whether the explanation tree reuses the canvas node components or a lighter tree view.
- Naming of the new routes and the migration number.
