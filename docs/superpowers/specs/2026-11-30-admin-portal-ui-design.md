# Admin portal UI cleanup

Date: 2026-11-30. Status: **Approved by Prateek 2026-11-30**, with the defaults under Open decisions accepted (navigation grouping, home page without live numbers, conversion order, login page visual treatment only). Implementation plan: `docs/superpowers/plans/2026-11-30-admin-portal-ui.md`. Ledger entry: TASK-066 in `docs/tasks.md`. Findings below come from reading the code; a browser walkthrough with before-screenshots is the first task of the plan.

## Intent
Prateek finds the admin portal UI "very bad". The goal is a cleaner, more intuitive and more usable admin: easy to find things, consistent on every page, usable on a laptop and on a phone, and quick to extend as new admin pages arrive (knowledge, AI usage, rule authoring, research moderation). No behaviour change: same data, same actions, same permissions.

## What is wrong today (from the code)
- **Navigation:** the sidebar is one flat, unsorted list of 14 plain underlined text links with no grouping, no icons, no highlight for the current page and a fixed 224 px width with no small-screen layout. Names are inconsistent ("All Rules", "Consultations", "3D Chart Pricing", "Rule Verification").
- **Admin home** (`app/admin/(panel)/page.tsx`) is a second, shorter list of the same links: 8 of the 14 pages, so 6 are missing, with no overview of anything.
- **No shared admin components.** Each of the ~15 pages (100 to 450 lines) repeats its own header, "Add New" button, form fields, error text and list. Pages declare their own `inputClass` and `buttonClass` strings.
- **Off-system styling:** pages use `border-black/15 dark:border-white/20`, `border-black/10 dark:border-white/15`, `bg-foreground text-background` and `text-red-600` instead of the theme tokens and the existing UI components (`Button`, `Input`, `Card`, `Badge`, `Tabs`, `Toast`), so admin looks different from the rest of the app and in each theme. The feature-flags page already uses tokens, so the pages are also inconsistent with each other.
- **Weak feedback and states:** plain "Loading..." text, plain "No ... yet." text, inline red errors, no success confirmation, no empty-state guidance, and tabular data (users, rules) shown as stacked rows.
- **Over a moving background.** The admin renders on top of the animated sky canvas from the root layout, which hurts readability for dense data screens.
- **Thin safety net:** only 5 of ~15 pages have tests (72 `data-testid` attributes exist, and tests use them), and `app/admin/layout-structure.test.ts` pins the layout's structure and guard.

## Goals
- A **grouped sidebar** with the current page highlighted, section labels and a collapsible mobile drawer, driven by a single navigation list so new pages are one entry.
- An **admin home** that is a useful overview: every section and page, each with a one-line description, from the same list.
- A small **shared admin kit** (page header, section card, data table, form field, notice, empty and loading states, confirm dialog, status badge) built on the existing UI primitives and theme tokens only.
- **Every page converted** to the kit with identical behaviour and the same `data-testid` values.
- **Readable on a phone** (390 px) and on a laptop, in both themes, keyboard-friendly.
- A calm, opaque working surface for admin pages.

## Non-goals
- No new features, no changed permissions, no changed API or data.
- No redesign of the public site, the dashboard or the login flow's logic (the login page only gets the same visual treatment).
- No new dependency (a table or UI library); the kit uses what is installed.
- No admin analytics or live statistics on the home page in this task.
- No change to how the rule editor, rule builder canvas or other embedded tools work internally (they sit inside the new page frame).

## Anti-goals
- **No behaviour change.** Every existing admin test passes unmodified, and every `data-testid` is preserved.
- **The guard stays exactly as it is:** the layout remains a server component inside the `(panel)` route group with the session and admin-UI-session checks, so `layout-structure.test.ts` and the redirect protections keep working.
- **No page becomes harder to use** on the way: for each page the before and after screenshots are compared and the page's actions are walked through.
- No hardcoded colours, `dark:` colour variants or one-off class strings in pages; tokens and the kit only.
- The navigation list must never drift from the real pages: a test fails if a page exists without a nav entry or the reverse.

## Constraints
- Next.js 15 App Router, React 19, Tailwind v4 tokens (`bg-background`, `bg-surface`, `border-border`, `text-foreground`, `text-danger`, `bg-primary` and so on), existing primitives in `components/ui/`.
- The nav needs the current path, so it becomes a small client component; the layout itself stays a server component.
- The Living Sky motion layer (TASK-060) must treat admin as calm: the admin surface is opaque, and motion is off there.
- Repo rules: no inline styles, no `any`, no new `console.log`, `/pre-check` before pushing.
- Plans that add admin pages (TASK-058 Research Lab moderation, TASK-061 Knowledge, TASK-062 AI Usage, TASK-065 rule pages) add their nav entry to the new list; until this task lands they edit the old list, and this task moves whatever it finds.

## Approaches considered
1. **Shell first, then a shared kit applied page by page (chosen).** Fixes navigation and consistency, gives every later admin page a head start, and each step is independently shippable.
2. **Shell only** (sidebar, home, background). Quick, but the pages stay inconsistent and hard to read, which is most of the complaint.
3. **Full redesign into a new dashboard application** (a separate admin app or UI framework). Highest cost, new dependency, and a risk of breaking working admin flows. Rejected.

## Design

### Navigation and structure (my proposal for the grouping)
- **Overview:** Home.
- **Rules:** All Rules, Condition Types, Categories, Rule Verification.
- **People and access:** Users.
- **Pricing and money:** Subscription Plans, Credit Packs, Discount Codes, Consultation Packages, 3D Chart Pricing, Transit Timeline Pricing.
- **Configuration:** Feature Flags, Settings.
- **Operations:** Deployment Hub.
- One list in `frontend/lib/admin-nav.ts` (group, label, href, one-line description) feeds the sidebar, the admin home and the nav test. Names are made consistent (nouns, sentence case).

### The shell
- Desktop: a fixed-height sidebar with section labels, links with `aria-current` and a visible highlight on the current page and on its parent when on a subpage, the "Log out of admin" and "Back to dashboard" actions pinned at the bottom.
- Phone: a top bar with the section title and a menu button that opens the nav as a drawer; the drawer closes on navigation and on Escape.
- Content area: a centred container with a sensible maximum width, page padding and an opaque `bg-background` surface that hides the animated sky.

### The admin kit (`frontend/components/admin/ui/`)
`AdminPageHeader` (title, description, primary action slot, breadcrumbs for subpages), `AdminSection` (titled card), `AdminTable` (real table on desktop, stacked rows under a small width, optional empty state), `FormField` (label, hint, error, required marker, wraps the existing `Input`), `Notice` (info, success, error), `EmptyState` (message and a call to action), `PageLoading` (skeleton instead of "Loading..."), `ConfirmDialog` (for destructive actions), `StatusBadge` (active, hidden, premium and similar, using `Badge`). Saves report success through the existing `ToastProvider`.

### Converting pages
Pages convert one group at a time. Each conversion keeps the page's state logic and every `data-testid`, swaps the markup for the kit, and replaces local style strings with the kit and tokens. Pages with no tests get a minimal render and action smoke test first, so the conversion has a safety net.

### Admin home
Cards per section, each listing its pages with the one-line description, built from the nav list. No data fetching in this task.

## Risks
- **Regressions with thin tests.** Mitigated by smoke tests before conversion for the ten pages without tests, preserved test ids, a browser walkthrough of each page's actions, and converting in small batches.
- **Large diff.** About 15 pages. Mitigated by one commit per page group and a stable kit built first.
- **Layout guard.** The layout must stay a server component with the guard; the nav moves into a client child. `layout-structure.test.ts` stays untouched and passing.
- **Subjectivity.** "Better" is a judgement. Mitigated by before and after screenshots at two widths and both themes for each batch, reviewed by Prateek.
- **Competing edits:** other plans that touch admin pages or the nav list may be built in parallel; the conflict surface is the nav list and the pages they add, which the single list reduces.

## Testing and verification (outline)
- Nav list: every guarded admin page has an entry and every entry has a page; grouped order; labels unique.
- Shell: the current link carries `aria-current="page"`; the mobile drawer opens, closes on navigation and on Escape; the layout source still contains the redirect guard.
- Kit: each component renders its states (empty, loading, error, success) and is keyboard operable.
- Each converted page: the existing page tests pass unmodified; new smoke tests cover render, add, edit and delete paths where the page has them.
- Browser walkthrough at 1360 px and 390 px, both themes, comparing before and after for every page, plus keyboard-only navigation and a contrast check on the sidebar and tables.
- Run `/pre-check`, `tsc` and the full frontend jest suite (6 known pre-existing failures only).

## Open decisions
1. **Navigation grouping and names.** Default: the grouping above.
2. **Home page content.** Default: section cards with descriptions only, no live numbers.
3. **Order of page conversion.** Default: shell, kit, then simple pages (categories, condition types, settings), the money pages, users, feature flags, then rules, verify and deployment.
4. **Login page.** Default: same visual treatment only.

## Left to the builder
- Exact visual styling within the tokens and the existing primitives.
- Icons (if any) from what is already used in the app.
- How the table collapses on narrow screens.
