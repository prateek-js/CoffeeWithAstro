# Admin portal UI cleanup, Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Steps marked **[Prateek]** are review steps and must not be done by an agent.

**Goal:** Replace the flat, unstyled admin sidebar and the per-page hand-rolled markup with a grouped, responsive navigation shell and a small shared admin kit built on the app's own tokens and UI primitives, then convert every admin page to it with no behaviour change.

**Architecture:** One navigation list (`lib/admin-nav.ts`) feeds the sidebar, the admin home and a parity test. The guarded server layout keeps its checks unchanged and renders a client shell (desktop sidebar, phone drawer). A kit under `components/admin/ui/` wraps `Button`, `Input`, `Badge`, `Card` and the toast provider. Pages convert in small batches, each protected by a smoke test written first and a shrinking style-guard allowlist.

**Tech Stack:** Next.js 15 App Router, React 19, Tailwind v4 tokens, the existing `components/ui/*` primitives, jest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-11-30-admin-portal-ui-design.md`. Ledger: TASK-066 in `docs/tasks.md`.

**Branch:** implement on a new branch from `main` (suggest `feat/admin-portal-ui`), not on `docs/feature-designs`.

## Global Constraints

- Work in `Coding/Self/CoffeeWithAstro` (personal git identity). Never touch global git config.
- **No behaviour change.** Same data, same API calls, same permissions. Every existing test passes **unmodified**, and every existing `data-testid` is preserved exactly (there are 72 in `app/admin`).
- **The guard is untouched.** `app/admin/(panel)/layout.tsx` stays a server component inside the `(panel)` route group, still performs the `auth()` role check, the admin-UI session check and the redirects, and still contains the text `isAdminUiSessionValid` and `redirect("/admin/login")` that `app/admin/layout-structure.test.ts` looks for. The navigation moves into a client child; the logout server action stays in the layout and is passed down as a prop.
- **Tokens and kit only.** In admin files: no `border-black/`, `border-white/`, `dark:` colour variants, `bg-black/`, `text-red-`, `bg-foreground text-background` buttons, or local `inputClass`/`buttonClass` strings. Use `bg-background`, `bg-surface`, `border-border`, `text-foreground`, `text-danger`, `bg-primary` and the existing `Button`, `Input`, `Badge`, `Card`.
- The admin content area is an opaque surface (`bg-background`) so the animated sky canvas never shows behind admin data, and admin has no motion (no reveal animations, no card glow).
- Navigation groups (order fixed): Overview; Rules (All Rules, Condition Types, Categories, Rule Verification); People and access (Users); Pricing and money (Subscription Plans, Credit Packs, Discount Codes, Consultation Packages, 3D Chart Pricing, Transit Timeline Pricing); Configuration (Feature Flags, Settings); Operations (Deployment Hub). Labels are nouns in sentence case. When this plan runs, **read the current `NAV_LINKS` in the layout and keep any entries added since** (for example AI Usage, Knowledge, Research Lab) in the right group.
- Accessibility: the nav is a `<nav aria-label="Admin">`, the current page has `aria-current="page"`, every control is keyboard reachable with a visible focus ring, the drawer traps focus while open and closes on Escape and on navigation, and error and success messages are announced (`role="alert"` / `role="status"`).
- No new dependency. No inline styles, no `any`, no new `console.log`. Run `/pre-check` and `tsc` before pushing; frontend jest has 6 known pre-existing failures (`plans` and `credit-packs` route tests); no new failures.

## Review Focus

- Admin signed out, signed in as a non-admin, and admin without the admin-UI session: still redirected exactly as before (layout test plus a manual check).
- A subpage such as `/admin/rules/new` or `/admin/rules/<id>`: its parent nav item stays highlighted and the breadcrumb shows the way back; an unknown admin path highlights nothing and does not crash.
- The phone drawer: opens from the menu button, closes on Escape, on link click and on route change, returns focus to the menu button, and does not scroll the page behind it.
- Long tables (users with many columns, rules) at 390 px: no horizontal page overflow; the table collapses to stacked rows or scrolls inside its own container.
- A page that shows an error, an empty list and a slow load in turn: each state is distinct, announced, and offers the way forward (retry or add).

---

### Task 1: Baseline walkthrough and smoke tests (no production code changes)

**Files:**
- Create: `docs/admin-ui-baseline/` (screenshots and `inventory.md`), smoke tests `page.smoke.test.tsx` next to each admin page that has no test today: `condition-types`, `categories`, `consultation-packages`, `credit-packs`, `discount-codes`, `settings`, `subscription-plans`, `three-d-chart`, `transit-timeline`, `feature-flags`

**Interfaces:** none produced.

- [ ] **Step 1: Walk the admin** at 1360 px and 390 px in both themes (`cosmic-dark`, `latte-light`), one screenshot per page per size and theme (use the browser tooling; log in as an admin). Save them under `docs/admin-ui-baseline/`.
- [ ] **Step 2: Write `inventory.md`:** for each page, its actions (add, edit, delete, toggle), its states (loading, empty, error) and its `data-testid` values (`grep -rn data-testid app/admin`).
- [ ] **Step 3: Write the smoke tests** for the ten untested pages against the **current** code: each renders with mocked `fetch` and asserts the heading, the list from a fixture, the loading state, the error state, and its main action (open the add form, submit it, toggle or delete) using the existing test ids. Follow the style of `app/admin/(panel)/users/page.test.tsx`.
- [ ] **Step 4: Run them.** `cd frontend && npx jest "app/admin"`; expected PASS (no source file changed). If any fails, the test is wrong or the page has a bug: fix the test, and list real bugs in the ledger rather than fixing them here.
- [ ] **Step 5: Commit.** `git add docs/admin-ui-baseline frontend/app/admin && git commit -m "test(admin): baseline screenshots, inventory and smoke tests before the UI cleanup"`

### Task 2: Navigation list and parity test

**Files:**
- Create: `frontend/lib/admin-nav.ts`
- Test: `frontend/lib/admin-nav.test.ts`

**Interfaces:**
- Produces:
```ts
export interface AdminNavItem { href: string; label: string; description: string }
export interface AdminNavGroup { id: string; label: string; items: AdminNavItem[] }
export const ADMIN_NAV: AdminNavGroup[]
export function adminNavFlat(): AdminNavItem[]
export function activeNavItem(pathname: string): AdminNavItem | null     // the item whose href is the longest prefix of the path ("/admin/rules/abc" -> All Rules); the home path matches only "/admin" exactly
export function activeNavGroup(pathname: string): AdminNavGroup | null
export function adminSlug(href: string): string                           // "/admin/credit-packs" -> "credit-packs"
```

- [ ] **Step 1: Write failing tests:** every `app/admin/(panel)/<segment>/page.tsx` has a nav item and every item's page exists (scan the directory with `node:fs`; the home page is the Overview group's only item); labels are unique; hrefs are unique and start with `/admin`; `activeNavItem("/admin/rules/new")` is All Rules and `activeNavItem("/admin/unknown")` is null and `activeNavItem("/admin")` is Home; `adminSlug` works; each item has a non-empty description.
- [ ] **Step 2: Run to confirm failure.** `cd frontend && npx jest lib/admin-nav.test.ts`; expected FAIL.
- [ ] **Step 3: Implement the list** with the groups and labels in Global Constraints, including entries found in the layout at implementation time. Descriptions are one line each (for example Condition Types: "The kinds of checks a rule can use.").
- [ ] **Step 4: Run to confirm pass; commit.** `git add frontend/lib && git commit -m "feat(admin-ui): single navigation list with a parity test"`

### Task 3: Shell: grouped sidebar, phone drawer, opaque surface

**Files:**
- Create: `frontend/components/admin/shell/AdminShell.tsx`, `AdminSidebar.tsx`, `AdminMobileBar.tsx`
- Modify: `frontend/app/admin/(panel)/layout.tsx`
- Test: `frontend/components/admin/shell/AdminShell.test.tsx`; `app/admin/layout-structure.test.ts` must pass unmodified

**Interfaces:**
- Consumes: `ADMIN_NAV`, `activeNavItem`, `activeNavGroup`, `usePathname` from `next/navigation`.
- Produces:
```ts
export function AdminShell(props: { logoutAction: () => Promise<void>; children: ReactNode }): JSX.Element   // client component
export function AdminSidebar(props: { onNavigate?: () => void }): JSX.Element
```
  Test ids: `admin-nav` (the nav), `admin-nav-link-<slug>`, `admin-mobile-menu-button`, `admin-mobile-drawer`.

- [ ] **Step 1: Write failing tests** (mock `usePathname`): the nav lists each group label and every link, in order; the link for the current path has `aria-current="page"` and others do not; a subpage path highlights its parent; at a phone width the menu button is shown and the sidebar is hidden, the button opens the drawer, Escape closes it and returns focus to the button, clicking a link closes it; the logout button calls the passed action; the content region renders children inside an element with the opaque surface class.
- [ ] **Step 2: Run to confirm failure.** `cd frontend && npx jest components/admin/shell`; expected FAIL.
- [ ] **Step 3: Implement the shell,** then change the layout to render `<AdminShell logoutAction={adminUiLogoutAction}>{children}</AdminShell>` while leaving every guard line and the server action definition where they are.
- [ ] **Step 4: Run the shell tests and `npx jest app/admin`** (all page tests and `layout-structure.test.ts` must pass untouched); `npx tsc --noEmit`.
- [ ] **Step 5: Commit.** `git add frontend && git commit -m "feat(admin-ui): grouped sidebar, phone drawer and opaque content surface"`

### Task 4: The admin kit and the style guard

**Files:**
- Create: `frontend/components/admin/ui/AdminPageHeader.tsx`, `AdminSection.tsx`, `AdminTable.tsx`, `FormField.tsx`, `Notice.tsx`, `EmptyState.tsx`, `PageLoading.tsx`, `ConfirmDialog.tsx`, `StatusBadge.tsx`, `index.ts`
- Create: `frontend/app/admin/admin-style-guard.test.ts`
- Test: one `*.test.tsx` beside each component

**Interfaces:**
- Consumes: `Button`, `Input`, `Badge`, `Card`, `SectionHeading` from `components/ui/`, `useToast` from `components/ui/ToastProvider.tsx`.
- Produces:
```ts
export function AdminPageHeader(props: { title: string; description?: string; action?: ReactNode; breadcrumbs?: { label: string; href?: string }[] }): JSX.Element   // renders the page's h1
export function AdminSection(props: { title?: string; description?: string; actions?: ReactNode; children: ReactNode; "data-testid"?: string }): JSX.Element
export interface AdminColumn<T> { key: string; header: string; render(row: T): ReactNode; className?: string }
export function AdminTable<T>(props: { columns: AdminColumn<T>[]; rows: T[]; rowKey(row: T): string; rowTestId?(row: T): string | undefined; empty?: ReactNode; "data-testid"?: string }): JSX.Element
export function FormField(props: { label: string; htmlFor: string; hint?: string; error?: string; required?: boolean; children: ReactNode }): JSX.Element
export function Notice(props: { tone: "info" | "success" | "warning" | "danger"; children: ReactNode; "data-testid"?: string }): JSX.Element   // role="alert" for warning and danger, role="status" otherwise
export function EmptyState(props: { title: string; description?: string; action?: ReactNode; "data-testid"?: string }): JSX.Element
export function PageLoading(props: { label?: string }): JSX.Element                     // skeleton with role="status" and the label for screen readers
export function ConfirmDialog(props: { open: boolean; title: string; description?: string; confirmLabel: string; tone?: "danger" | "primary"; busy?: boolean; onConfirm(): void; onCancel(): void }): JSX.Element   // focus trap, Escape cancels
export function StatusBadge(props: { status: "active" | "inactive" | "premium" | "free" | "hidden" | "disabled" | "pending"; label?: string }): JSX.Element
// admin-style-guard.test.ts exports nothing; it holds STYLE_GUARD_ALLOWLIST: string[] of page files still allowed to contain banned patterns
```

- [ ] **Step 1: Write failing component tests:** header renders the h1, description, action and breadcrumbs with links; the table renders a header row and one row per item with `rowTestId` applied, shows `empty` for no rows, and collapses to labelled stacked rows under the narrow breakpoint (assert the `data-label` attributes); `FormField` ties label to control and shows hint and error with `aria-describedby`; `Notice` roles per tone; `ConfirmDialog` is closed when `open` is false, traps focus, cancels on Escape and calls `onConfirm` once even on a double click while `busy`; `StatusBadge` maps each status to a `Badge` variant and its default label; none of the component sources contain a banned pattern.
- [ ] **Step 2: Write the style-guard test:** scan every `.tsx` file under `app/admin` and `components/admin` (excluding `*.test.*`) for the banned patterns in Global Constraints and fail naming the file and line, **except** files listed in `STYLE_GUARD_ALLOWLIST`, which starts as every existing admin page (the list that exists today). It also fails if an allowlisted file no longer contains a banned pattern (so entries are removed as pages convert).
- [ ] **Step 3: Run to confirm failure; implement the kit** using the primitives and tokens; run `cd frontend && npx jest components/admin app/admin/admin-style-guard.test.ts && npx tsc --noEmit`; expected PASS.
- [ ] **Step 4: Commit.** `git add frontend && git commit -m "feat(admin-ui): shared admin kit and a style guard with a shrinking allowlist"`

### Task 5: Admin home from the navigation list

**Files:**
- Modify: `frontend/app/admin/(panel)/page.tsx`
- Test: `frontend/app/admin/(panel)/page.test.tsx`

**Interfaces:**
- Consumes: `ADMIN_NAV`, `AdminPageHeader`, `AdminSection`, `Card`.

- [ ] **Step 1: Write failing tests:** the page shows the title "Admin control panel", one card per group except Overview, each listing every item of that group as a link with its description; all items in `ADMIN_NAV` appear exactly once (this fixes the six pages the old list omitted); no network call is made.
- [ ] **Step 2: Run to confirm failure; implement; run to confirm pass.** `cd frontend && npx jest "app/admin/(panel)/page.test.tsx"`.
- [ ] **Step 3: Commit.** `git add frontend && git commit -m "feat(admin-ui): admin home built from the navigation list"`

### Task 6: Convert batch A (categories, condition types, settings)

**Files:**
- Modify: `frontend/app/admin/(panel)/categories/page.tsx`, `condition-types/page.tsx`, `settings/page.tsx`, `frontend/components/admin/ConditionTypeForm.tsx`, `SchemaEditor.tsx` if they use banned styles; `frontend/app/admin/admin-style-guard.test.ts` (remove these files from the allowlist)

**Interfaces:** consumes the kit from Task 4; produces no new interfaces.

- [ ] **Step 1: Confirm the safety net:** the Task 1 smoke tests for these pages pass on the current code.
- [ ] **Step 2: Convert each page:** replace the heading block with `AdminPageHeader` (the old `SectionHeading` action becomes its `action`), forms with `FormField` plus `Input`, error text with `Notice`, "Loading..." with `PageLoading`, "No ... yet." with `EmptyState` (carrying the add action), the list with `AdminTable` or `AdminSection` rows, buttons with `Button`; delete the local `inputClass`/`buttonClass` constants. Keep every `data-testid`, handler and request exactly as they are; a destructive action that used no confirmation keeps its current behaviour (do not add a prompt), and one that used `window.confirm` may move to `ConfirmDialog` only if its test is updated by the same commit and the behaviour is the same.
- [ ] **Step 3: Remove the three files from `STYLE_GUARD_ALLOWLIST`** and run `cd frontend && npx jest app/admin components/admin && npx tsc --noEmit`; expected PASS with no existing test edited.
- [ ] **Step 4: Browser compare** at 1360 px and 390 px in both themes against the baseline screenshots; walk every action on each page.
- [ ] **Step 5: Commit.** `git add frontend && git commit -m "refactor(admin-ui): convert categories, condition types and settings to the admin kit"`

### Task 7: Convert batch B (pricing and money pages)

**Files:**
- Modify: `frontend/app/admin/(panel)/subscription-plans/page.tsx`, `credit-packs/page.tsx`, `discount-codes/page.tsx`, `consultation-packages/page.tsx`, `three-d-chart/page.tsx`, `transit-timeline/page.tsx`, the style-guard allowlist

- [ ] **Step 1:** Confirm the smoke tests for all six pass on current code.
- [ ] **Step 2:** Convert as in Task 6. Use `StatusBadge` for active, inactive and premium markers (replacing the "Active" checkbox labels only where the test ids and behaviour stay identical), and `AdminTable` where a page shows records with several fields (discount codes, subscription plans). Keep consultation-packages' reorder controls and inline editing exactly as they behave now.
- [ ] **Step 3:** Remove the six files from the allowlist; run `cd frontend && npx jest app/admin components/admin && npx tsc --noEmit`; expected PASS.
- [ ] **Step 4:** Browser compare and walk every action (create, edit, toggle, delete, reorder) on each page in both themes and at both widths; confirm prices and money amounts are unchanged on screen.
- [ ] **Step 5: Commit.** `git add frontend && git commit -m "refactor(admin-ui): convert pricing and money pages to the admin kit"`

### Task 8: Convert batch C (users, feature flags)

**Files:**
- Modify: `frontend/app/admin/(panel)/users/page.tsx`, `feature-flags/page.tsx`, the style-guard allowlist

- [ ] **Step 1:** Run the existing `users/page.test.tsx` (it must stay untouched) and the smoke test for feature flags on current code.
- [ ] **Step 2:** Convert. Users becomes an `AdminTable` (name, email, role, tier, profile, joined) with the profile and tier selects kept as they are, and the profile-pages legend (TASK-055) kept as its own `AdminSection`; feature flags keeps its grouped layout and uses `StatusBadge` for modes.
- [ ] **Step 3:** Remove both files from the allowlist; run `cd frontend && npx jest app/admin components/admin && npx tsc --noEmit`; expected PASS.
- [ ] **Step 4:** Browser compare; confirm at 390 px the users table is usable (stacked rows or an inner scroll, no page-level horizontal scroll) and that flipping a profile or a flag still saves and shows confirmation.
- [ ] **Step 5: Commit.** `git add frontend && git commit -m "refactor(admin-ui): convert users and feature flags to the admin kit"`

### Task 9: Convert batch D (rules, verify, deployment, login)

**Files:**
- Modify: `frontend/app/admin/(panel)/rules/page.tsx`, `verify/page.tsx`, `deployment/page.tsx`, `frontend/components/admin/RuleVerifier.tsx`, `DeploymentHub.tsx`, `frontend/app/admin/login/page.tsx`, `login-form.tsx`, the style-guard allowlist

- [ ] **Step 1:** Run the existing tests for these (`rules` page test if present) and add a smoke test for `verify` and `deployment` on current code.
- [ ] **Step 2:** Convert. The rules list becomes an `AdminTable` (name, category, sentiment, strength, tier, owner kind) with the same data; if TASK-065 has already landed, keep its "New rule" button and admin-rules-only "Edit" links. Verify and deployment keep their internal tools and only get the new page frame. The login page gets the same tokens, field and notice components, still outside the guarded layout.
- [ ] **Step 3:** The allowlist must now be **empty**: replace it with an empty array in the style-guard test so any later banned style fails the build. Run `cd frontend && npx jest app/admin components/admin && npx tsc --noEmit`; expected PASS.
- [ ] **Step 4:** Browser compare as before; confirm `/admin/login` still works with the redirect guard and the admin password flow.
- [ ] **Step 5: Commit.** `git add frontend && git commit -m "refactor(admin-ui): convert rules, verify, deployment and login; empty the style allowlist"`

### Task 10: Polish, review and ledger

**Files:**
- Modify: `docs/tasks.md`, `docs/ui-features-web.md`; fixes found during the pass

- [ ] **Step 1: Accessibility pass.** Keyboard-only walk through the shell and three representative pages (focus order, visible focus, drawer trap, dialog trap); check text contrast on the sidebar, table headers and badges in both themes; confirm screen-reader names for icon-only controls.
- [ ] **Step 2: Full gates.** `/pre-check`, `cd frontend && npx tsc --noEmit && npx jest` (only the 6 known failures), and the style guard passing with an empty allowlist.
- [ ] **Step 3: After screenshots** into `docs/admin-ui-baseline/after/` at the same widths and themes for side-by-side review.
- [ ] **Step 4: [Prateek] review** the before and after screenshots and the walkthrough; list any page that feels worse or any name or grouping to change, as follow-up fixes on this branch.
- [ ] **Step 5: Ledger and docs.** Update TASK-066 with what shipped and the screenshots' location, and update `docs/ui-features-web.md`'s admin section to describe the nav list, the kit and the rule that new admin pages must use them.
- [ ] **Step 6: Commit and push the branch.**
```bash
git add frontend docs/tasks.md docs/ui-features-web.md docs/admin-ui-baseline
git commit -m "feat(admin-ui): accessibility pass, after screenshots, docs and ledger"
git push -u origin HEAD
```
