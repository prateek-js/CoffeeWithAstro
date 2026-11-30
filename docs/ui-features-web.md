# Web UI Feature Inventory (Next.js — `frontend/`)

> **Purpose:** a designer-ready, brief-by-brief list of every surface the
> Next.js web app ships today. Written so a designer (or any agent) can plan
> UI work without reading the codebase.
>
> - **Companion file:** `docs/ui-features-mobile.md` (Expo app).
> - **Design tokens:** two themes — **Midnight Roast** (dark) and
>   **Stardust Latte** (light) — defined in `frontend/lib/design-tokens.ts`
>   + `frontend/app/globals.css`; serif headings (Lora); live reference at
>   `/design-system` (unauthenticated, static token sheet).
> - **Key invariants for any new UI:** theme tokens only (never hardcode
>   hex), z-50+ for overlays without intercepting background clicks,
>   every mutating route self-guards (no middleware dependency).
> - Last updated: 2026-11-30 (TASK-066 admin panel UI cleanup — grouped
>   navigation, shared admin kit, style guard).

## App shell & chrome

| Surface | Route | What it does |
|---|---|---|
| Landing page | `/` | Marketing entry; sign-in / pricing CTAs |
| Sign-in | `/signin` (in `(auth)`) | Google OAuth only |
| Pricing | `/pricing` | Tier comparison; upgrade CTA |
| Dashboard home | `/dashboard` | Greeting, kundli overview, nav to all features |
| Command palette | header button or Cmd/Ctrl+K (all dashboard pages) | Replaces the old row of dashboard tabs. Jump to a page, open one of your charts, create a chart, make the current page your landing page; on the Birth Chart page also switch view, Parashari/Jaimini, house system, or any divisional chart by name (`components/command/`) |
| Theme switcher | nav (all pages) | Midnight Roast ↔ Stardust Latte |
| Fidelity toggle | nav | Developer/inspection overlay control (`FidelityToggle`) |
| Design system sheet | `/design-system` + nav modal | Live token/typography reference |
| Export dossier modal | nav + kundli detail | Markdown/PDF report download (`ExportDossierModal`) |
| Notification center | bell in nav | "Cosmic alerts" — transit-event toasts + notification center (TASK-001) |
| Spec inspector overlay | dev aid | `SpecInspectorOverlay` |

## Dashboard (authed) — per-kundli feature pages

All under `/dashboard/kundlis/[id]/…`, sharing a kundli picker. Each is a
distinct design surface:

| Screen | Route | Features |
|---|---|---|
| Kundli detail | `/dashboard/kundlis/[id]` | Birth-data card, edit/delete, links to all sub-screens |
| Birth chart | `…/chart` | North/South Indian SVG charts (tap house → **Bhava inspector**: karakas, occupants w/ dignity badges, **drishti planetary-aspect badges**), Divisional (D1–D60) tab, Dasha timeline (5-level drill-down, active period highlighted), **Sade Sati tab** (current Saturn status, every lifetime Sade Sati cycle + Dhaiya window, coffee remedy), KP sublord table, planet ephemeris table w/ dignity |
| Daily Brew | `…/daily-brew` | Panchang card (tithi/nakshatra/yoga/hora clock), roast profile pairing, 4 energy barometers (Focus/Creativity/Serenity/Vitality), interactive Brew Ritual timer w/ confetti+steam FX (reduced-motion honored) |
| Run rules | `…/run-rules` | Runs the rules engine; matched rules grouped by category, sorted by strength |
| Results | `…/results` | Rule-run output: sentiment, strength 1–10, summary per rule |
| Predictions | `…/predictions` | Tier-personalized transit prediction (FREE/PREMIUM engine badge), transit category filter tabs (All/Career/Relationships/Health), Sade Sati/Dhaiya card w/ severity meter + coffee remedy, ingress timeline |
| Yearly report | `…/yearly-report` (flag `yearly_report`, Free by default; linked from the Birth Chart page by a **Yearly Report** button and a highlighted callout above the chart tabs) | Plain-language report for one calendar year, for users who do not read charts. Year picker (birth year to current year + 5, labelled looking back / this year / looking ahead; each new year uses one AI credit, revisiting one is free); **Year at a Glance** cards (up to 5: strong / moderate / watchful tag, date, one-line driver, AI paragraph); **Parashari lens** (dasha periods, Jupiter/Saturn/Rahu/Ketu sign changes with houses, Sade Sati status) and **Jaimini lens** (Chara Dasha periods, rashi-drishti contacts on the karakas), each with AI sections; **Why did this happen?** synthesis reading both lenses together; chart findings from the rules engine. If the AI is unavailable a banner says so and the user is not charged, but the factual timeline and cards still show. **Regenerate (1 credit)** refetches; **Download PDF** opens the browser print dialog (Save as PDF; cover, highlights, each lens on its own page, synthesis, disclaimer) |
| Synastry | `…/synastry` | Ashta Koota 36-point matrix (8 factors), partner selector, **Dual Blend** coffee synthesis card (bean + roast + combined note) |
| Coffee cup reader | `…/coffee-reader` | Cup grounds scanner, Rim/Body/Base zone grouping, symbol list w/ interpretations, AI oracle synthesis w/ current transits |
| AI chat | *(removed)* | **No web chat** — removed per Amendment 7; mobile-only |
| Dream interpreter | `/dashboard/dream` (top-level) | Swapna Prasna: dream text + date/time + location + context toggles → interpretation + collapsible "Vedic calculation details" (Yama, planets) |
| Family charts | `/dashboard/family` (top-level, Premium by default via the `family_charts` flag) | Pick up to 4 saved charts from a Members dropdown (remembered per browser), see them side by side as North or South Indian; a "Show all as" select switches every chart through D1-D60 at once and each card has its own Chart select; palette commands add/remove members and set the chart; per-card **Analyse** opens the large chart with a planets table (D1) or sign/house placements (other vargas), and **Full chart** links to the full chart page |

## Kundli management

- `/dashboard/kundlis` — card grid (`KundliCard`), free-tier cap 5.
- `/dashboard/kundlis/new` + `…/edit` — KundliForm: name, DOB, TOB, place
  w/ **location autocomplete** (Nominatim via `/api/places`, debounced,
  keyboard-navigable).

## Rules engine (user-facing)

- `/dashboard/rules` — rule list (own rules; admin rules visible too).
- `/dashboard/rules/new` + `…/[id]/edit` — visual AND/OR condition-tree
  builder (React Flow), category tags, sentiment/strength metadata.

## Admin panel (ADMIN role + second password layer)

All under `/admin`, login at `/admin/login`, guarded pages in
`app/admin/(panel)/` route group. Every page — home, rules, condition
types, categories, users, rule verification, deployment hub, and the
pricing/money/configuration pages — hangs off one shell: a grouped
desktop sidebar and a fixed top bar on phones whose menu button opens a
drawer (Escape and backdrop-click close it, focus returns to the
button). The admin pages render on an opaque surface so the animated
sky never shows behind admin data.

Navigation is one list, `frontend/lib/admin-nav.ts`: groups (Overview,
Rules, People and access, Pricing and money, Configuration, Operations)
feeding the sidebar, the phone drawer and the admin home's cards, with
the current page highlighted (`aria-current`). A test fails if a page
exists under `(panel)` without a nav entry, or the reverse — so a new
admin page cannot ship half-wired.

Pages are built from a shared kit in `frontend/components/admin/ui/` —
page header (with breadcrumbs), titled section, data table, form field,
notice, empty state, loading skeleton, confirm dialog and status badge
— plus the regular `components/ui` primitives, all on theme tokens.
New admin pages must use the kit and tokens:
`frontend/app/admin/admin-style-guard.test.ts` scans every admin file
for the old off-system styles (`border-black/`, `bg-black/`, `bg-white`,
`dark:` colour variants, `text-red-`, local `inputClass`/`buttonClass`)
and fails the build when one appears; its allowlist is now empty, so
nothing is exempt.

Notices are announced to assistive tech by tone (`role="alert"` for
danger/warning, `role="status"` for info/success); per-row selects and
toggles carry accessible names tied to their row (aria-labels on the
users-page selects, an sr-only label on the feature-flag toggle, a
wrapping visible label on the discount-code Active checkbox).

- **Users** carries the live experience-profile switcher (TASK-055):
  per-row ASTROLOGER/GENERAL dropdown + a legend of every dashboard page
  and the profile(s) it serves, sourced from `lib/user-profile.ts`.
  New sign-ups join as GENERAL; flipping to ASTROLOGER applies on the
  user's next navigation.
- Ops restrictions + exposure patterns: see `docs/admin-runbook.md`.

## Experience profiles (TASK-055)

Every dashboard page serves one of two experiences, classified in
`frontend/lib/user-profile.ts` (`PROFILE_PAGES`): **ASTROLOGER** (the full
practitioner UI — charts, divisionals, rules engine; everything shipped
before TASK-055), **GENERAL** (plain-language astrology; surfaces still
being built), or **both**. Enforcement is server-side per page
(`lib/profile-guard.ts` → redirect to `/dashboard` when blocked), with the
dashboard nav and command palette filtering their entries through the same
registry. Profile is independent of the ADMIN role. Today: `/dashboard`,
`/dashboard/daily-brew`, `/dashboard/kundlis`, `/dashboard/dream`,
`/dashboard/upgrade`, `/dashboard/connected-apps` and the per-kundli
`edit` / `daily-brew` / `yearly-report` / `predictions` tools are
**both**; `/dashboard/chart`, `/dashboard/family`, `/dashboard/rules`(+new
/edit), `/dashboard/transit` and the per-kundli `chart` / `coffee-reader` /
`synastry` / `run-rules` / `results` tools are **astrologer**-only.

## Subscription surface

- `/dashboard/upgrade` — subscribe flow.
- Credit-pack purchase lives in mobile chat only (web packs sheet not built).
