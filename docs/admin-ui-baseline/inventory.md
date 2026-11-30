# Admin portal baseline inventory

Behaviour of every admin page before the UI cleanup. Source of truth is the code at the start of the cleanup branch. The smoke tests (`page.smoke.test.tsx` next to each page, plus the older tests listed below) pin this behaviour.

No screenshots were taken: the baseline walkthrough needs an admin login that was not available when this was written.

## How to read this

- Every page sits under `frontend/app/admin/(panel)/<segment>/page.tsx` and renders inside the shared panel layout (`layout.tsx`), unless noted.
- Titles use `SectionHeading`, which renders an `h1` (ARIA role `heading`).
- **Loading**, **Empty** and **Error** are the messages the page shows. None of them has a `data-testid`, so tests find them by visible text.
- "Row error" means a message shown above the list after a failed per-row action. Also no test id.
- Test ids are listed exactly as in the code. `${...}` marks a dynamic part.

## Test coverage today

| Page | Test file | Added by |
| --- | --- | --- |
| categories | `page.smoke.test.tsx` | this task |
| condition-types | `page.smoke.test.tsx` | this task |
| discount-codes | `page.smoke.test.tsx` | this task |
| rules | `page.smoke.test.tsx` | this task |
| settings | `page.smoke.test.tsx` | this task |
| subscription-plans | `page.smoke.test.tsx` | this task |
| transit-timeline | `page.smoke.test.tsx` | this task |
| consultation-packages | `page.test.tsx` | already existed |
| credit-packs | `page.test.tsx` | already existed |
| feature-flags | `page.test.tsx` | already existed |
| three-d-chart | `page.test.tsx` | already existed |
| users | `page.test.tsx` | already existed |
| verify, deployment, admin home, login | none | later tasks |

`layout-structure.test.ts` also exists under `app/admin`.

## Shared panel layout (`(panel)/layout.tsx`)

- Server component. Redirects to `/signin` without a session, `/dashboard` for non-admins, `/admin/login` without a valid admin-UI session.
- Sidebar with an "Admin" `h2`, a nav of 14 links, a "Log out of admin" submit button (server action) and a "Back to dashboard" link.
- Nav links, in order: Condition Types, Categories, All Rules, Users, Subscription Plans, Credit Packs, Consultations, Discount Codes, Settings, Feature Flags, 3D Chart Pricing, Transit Timeline Pricing, Rule Verification, Deployment Hub.
- Test ids: none.

## Admin home (`(panel)/page.tsx`)

- Title: "Admin control panel", with a subtitle.
- Actions: eight links only (Condition Types, Categories, All Rules, Users, Credit Packs, Settings, Rule Verification, Deployment Hub). The sidebar has six more that the home page does not link to: Subscription Plans, Consultations, Discount Codes, Feature Flags, 3D Chart Pricing, Transit Timeline Pricing.
- States: static page, none.
- Test ids: none.

## Login (`/admin/login`, outside the panel layout)

- Title: "Admin sign-in" (`h1`). Server page plus client form (`login-form.tsx`).
- Actions: username and password fields (labelled, role `textbox` and a password input), "Sign in" submit. Posts to `/api/admin/login`; success goes to `/admin`.
- States: submitting ("Signing in…", button disabled). Error shown in an element with `role="alert"`: locked, unauthorized, not configured, 401, 403, other, network failure.
- Test ids: none. The error uses `role="alert"`.

## Pages

### categories

- Title: "Categories".
- Actions: "Add New" toggles an inline form (name only). Submit POSTs `{ name, slug }` where slug is derived from the name. Cancel closes the form. No edit, no delete.
- States: Loading "Loading..."; Empty "No categories yet."; Error "Failed to load categories."; form error "Failed to create category. Please try again."; submit button reads "Creating..." while in flight and is disabled while the name is blank.
- Test ids: `add-category-button`, `category-form`, `category-name-input`, `category-submit`, `categories-list`.
- Tests: `page.smoke.test.tsx`.

### condition-types

- Title: "Condition Types".
- Actions: "Add New" toggles `ConditionTypeForm` (name plus JSON param-schema textarea, validated by `SchemaEditor`). Submit POSTs `{ name, slug, param_schema }`. Cancel closes it. List rows show name, slug and the schema as pretty-printed JSON. No edit, no delete.
- States: Loading "Loading..."; Empty "No condition types yet."; Error "Failed to load condition types."; form error "Failed to create condition type. Please try again."; schema errors from `SchemaEditor` ("Invalid JSON.", "Parameter schema must be a JSON object.", "Parameter schema is required."). Submit is disabled while the name is blank or the schema is invalid.
- Test ids: `add-condition-type-button`, `condition-types-list`, plus from `components/admin`: `condition-type-form`, `condition-type-name-input`, `condition-type-submit`, `schema-editor-textarea`, `schema-editor-error`.
- Tests: `page.smoke.test.tsx`.

### rules (All Rules)

- Title: "All Rules" with a subtitle saying the view is read-only.
- Actions: none. Read-only table: Name, Category (looked up from `/api/admin/categories`, "—" when missing), Sentiment, Strength, Owner (email, else raw user id), Type ("Admin" or "User").
- States: Loading "Loading..."; Empty "No rules yet."; Error "Failed to load rules." (shown if either of the two requests fails or rejects). The table is not rendered in any of those states.
- Test ids: `admin-rules-table`.
- Tests: `page.smoke.test.tsx`. No action to exercise.

### users

- Title: "Users".
- Actions: per row, a "Experience profile" select (ASTROLOGER or GENERAL) and a "Subscription tier" select (FREE or PREMIUM); each PATCHes immediately. A second block, "Page profiles (live)", lists registered pages and chart tools, each with an audience select (astrologer, general, both) that PATCHes `/api/admin/profile-pages`, and a "Reset" button on overridden rows (DELETE).
- States: Loading "Loading..."; Empty "No users yet."; Error "Failed to load users."; row error "Failed to update subscription tier." or "Failed to update experience profile."; legend Loading "Loading page profiles..."; legend errors "Failed to load page profiles.", "Failed to update the page profile.", "Failed to reset the page profile.". On a failed save the rows keep their last good value.
- ARIA names: selects are labelled `Experience profile for ${email}`, `Subscription tier for ${email}` and `Audience for ${href}`.
- Test ids: `admin-users-table`, `profile-select-${email}`, `profile-pages-legend`, `legend-select-${key}`, `legend-reset-${key}`.
- Tests: `page.test.tsx` (existing).

### subscription-plans

- Title: "Subscription Plans".
- Actions: "Add New" opens an inline form (name, cadence select MONTHLY/QUARTERLY/YEARLY, price in INR). A slug preview appears once a name is typed. Submit POSTs `{ slug, name, cadence, price_in_rupees }`. Per row, an "Active" checkbox PATCHes `{ active }` straight away. Cancel closes the form. No edit, no delete.
- States: Loading "Loading..."; Empty "No plans yet."; Error "Failed to load subscription plans."; form error "Failed to create plan. Please try again."; row error "Failed to update plan."; submit shows "Creating..." and is disabled until name and a positive price are set; the row checkbox is disabled while its PATCH is in flight.
- Test ids: `add-plan-button`, `plan-form`, `plan-name-input`, `plan-slug-input` (this is the slug preview paragraph, not an input), `plan-cadence-select`, `plan-price-input`, `plan-submit`, `plans-list`, `plan-active-toggle-${slug}`.
- Tests: `page.smoke.test.tsx`.

### credit-packs

- Title: "Credit Packs", with a subtitle.
- Actions: "Add New" opens an inline form (id, label, credits, bonus, price). Submit POSTs; a 409 shows a duplicate-id message. Per row, an active checkbox PATCHes `{ active }`. Cancel closes the form.
- States: Loading "Loading..."; Empty "No packs yet."; Error "Failed to load credit packs."; form errors "That pack id is already taken." and "Failed to create pack. Please try again."; row error "Failed to update pack.".
- Test ids: `add-pack-button`, `pack-form`, `pack-id-input`, `pack-label-input`, `pack-credits-input`, `pack-bonus-input`, `pack-price-input`, `pack-submit`, `packs-list`, `pack-active-toggle-${id}`.
- Tests: `page.test.tsx` (existing).

### consultation-packages

- Title: "Consultations", with a subtitle.
- Actions: "Add New" opens an inline panel (not a `<form>`) with fields title, price, duration, scope, summary, includes (one per line); "Add package" POSTs. Each existing row has the same fields plus "Save changes" (PATCH), move up and move down (PUT `/order`), and "Delete", which asks for a second confirmation click ("Delete "<title>" permanently") with a cancel link.
- States: Loading "Loading..."; Empty "No consultation packages yet. Add one to show it on the Contact Us page."; Error "Failed to load consultation packages."; list error "Failed to reorder packages. Please try again."; add error "Failed to add package. Please try again."; per-row errors "Failed to save package. Please try again." and "Failed to delete package. Please try again.". Buttons are disabled while any request is in flight (`busy`) or while the draft is invalid.
- ARIA names: move buttons are labelled `Move ${title} up` and `Move ${title} down`.
- Test ids: `package-add-toggle`, `package-new-submit`, `package-new-${field}`, `package-${field}-${id}` (fields: title, price, duration, scope, summary, includes), `package-row-${id}`, `package-move-up-${id}`, `package-move-down-${id}`, `package-save-${id}`, `package-delete-${id}`, `package-delete-confirm-${id}`.
- Tests: `page.test.tsx` (existing).

### discount-codes

- Title: "Discount Codes", with a subtitle.
- Actions: "Add New" opens an inline form (code, type PERCENT/FIXED_AMOUNT, value, optional max redemptions). The code is upper-cased on submit; empty max redemptions is sent as `null`. Submit POSTs. Per row, an "Active" checkbox PATCHes `{ active }`. Cancel closes the form. No edit, no delete.
- States: Loading "Loading..."; Empty "No discount codes yet."; Error "Failed to load discount codes."; form error "Failed to create discount code. Please try again."; row error "Failed to update discount code."; submit is disabled until a code and a positive value are set. The value label changes with the type ("Percent off (1-100)" or "Amount off (INR)").
- Test ids: `add-discount-code-button`, `discount-code-form`, `discount-code-input`, `discount-code-type-select`, `discount-code-value-input`, `discount-code-max-redemptions-input`, `discount-code-submit`, `discount-codes-list`, `discount-code-active-toggle-${code}`.
- Tests: `page.smoke.test.tsx`.

### settings

- Title: "Settings", with a subtitle.
- Actions: one number field, "Max saved charts on the free plan" (1 to 1000), and a Save button that PATCHes `{ maxFreeKundlis }`. Editing the value hides the "Saved." confirmation again.
- States: Loading "Loading..."; Error "Failed to load settings."; save error is the server's `fields.maxFreeKundlis` message, else "Failed to save settings."; success "Saved."; the button reads "Saving..." and the input is disabled while saving. No empty state.
- Test ids: `max-free-kundlis-input`, `settings-save-button`, `settings-save-success`.
- Tests: `page.smoke.test.tsx`.

### feature-flags

- Title: "Feature flags", with a subtitle.
- Actions: per flag, a mode select (PATCHes `{ key, mode }` straight away) and a "Reset to default" button on overridden flags (PATCHes `mode: null`). Flags are grouped under `h2` group headings, each group a `section` labelled with the group name.
- States: Loading "Loading..."; Empty "No feature flags are registered."; Error "Failed to load feature flags."; per-flag error from the server's `fields.mode` or `fields.key`, else "Failed to save."; "Saving..." and "Saved." markers per flag.
- ARIA names: each mode select has an accessible name `Mode for ${label}` (screen-reader-only label).
- Test ids: `feature-flag-${key}`, `feature-flag-platform-${key}`, `feature-flag-mode-${key}`, `feature-flag-reset-${key}`, `feature-flag-saved-${key}`.
- Tests: `page.test.tsx` (existing).
- Note: this page uses `text-danger` for errors, while most other pages use `text-red-600`.

### three-d-chart

- Title: "3D Chart Pricing", with a subtitle.
- Actions: price and access-duration number fields and a Save button that PATCHes both. Editing a field hides the "Saved." confirmation.
- States: Loading "Loading..."; Error "Failed to load pricing config."; save error is the server's first `detail[0].msg`, else "Failed to save pricing config."; success "Saved."; the button reads "Saving..." while in flight. No empty state.
- Test ids: `three-d-chart-price-input`, `three-d-chart-duration-input`, `three-d-chart-save-button`, `three-d-chart-save-success`.
- Tests: `page.test.tsx` (existing).

### transit-timeline

- Title: "Transit Timeline Pricing", with a subtitle. A deliberate clone of the 3D chart page, pointed at `/api/admin/transit-timeline-config`.
- Actions: price and access-duration number fields and a Save button that PATCHes `{ price_in_rupees, duration_days }`.
- States: same as three-d-chart (Loading "Loading..."; Error "Failed to load pricing config."; save error from `detail[0].msg` else "Failed to save pricing config."; success "Saved."; "Saving..." on the button).
- Test ids: `transit-timeline-price-input`, `transit-timeline-duration-input`, `transit-timeline-save-button`, `transit-timeline-save-success`.
- Tests: `page.smoke.test.tsx`.

### verify (Rule Verification)

- Title: "Rule Verification", with a subtitle. Page is a thin wrapper around `components/admin/RuleVerifier.tsx` and sets page metadata.
- Actions: a "Rule to verify" select, a checkbox per saved kundli (`Verify against ${name}`), and a "Verify rule" button that POSTs once per selected kundli, in order, to `/api/admin/verify`. Results list each kundli as MATCHED (with category, strength and summary), "not matched" or an error ("HTTP <status>" or "Request failed").
- States: Loading "Loading..."; Error "Failed to load rules and kundlis."; kundli Empty "No saved kundlis yet."; button reads "Verifying…" and is disabled until a rule and at least one kundli are picked. A "Results" `h2` appears once results exist.
- Test ids: `verify-results`.
- Tests: none yet.

### deployment (Deployment Hub)

- Title: "Deployment Hub", with a subtitle. Page is a thin wrapper around the server component `components/admin/DeploymentHub.tsx` and sets page metadata.
- Actions: one external "Open <target> dashboard" link per deploy target (opens in a new tab). Everything else is read-only runbook text: an "Environment variables" `h2` section and a "Migrations & health checks" `h2` section.
- States: static, none.
- Test ids: `deploy-card` (one per target).
- Tests: none yet.

## Things worth knowing before restyling

- Almost every state message is plain text with no test id, so smoke tests find them by text. A restyle that rewords them will break the tests on purpose; keep the wording or update the tests in the same commit.
- `plan-slug-input` is not an input; it is a paragraph that previews the slug.
- Error colour is `text-red-600` on every page except feature-flags (`text-danger`) and login (`text-danger`).
- Success confirmation colour is `text-green-700` on settings, three-d-chart and transit-timeline, `text-success` on feature-flags.
- Add forms are `<form>` elements on categories, subscription-plans, credit-packs, discount-codes and condition-types; consultation-packages uses plain buttons with no `<form>`, so pressing Enter does not submit there.
- On the settings page, clearing the number field sets the value to null, which unmounts the whole editor (including the field the admin is typing in) because the block only renders while the value is non-null. The duration field on the 3D chart and transit-timeline pages behaves the same way (empty or non-positive becomes null and hides the editor). This is current behaviour and is not covered by tests.
