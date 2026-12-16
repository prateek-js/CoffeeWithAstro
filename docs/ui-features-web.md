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
> - Last updated: 2026-12-16 (TASK-057 Chart Lab and TASK-058 Research Lab, currently HIDDEN pending legal review). Previously 2026-12-01 (TASK-059 landing Live Sky + Get started band). Previously 2026-11-18 (TASK-055 experience profiles).

## App shell & chrome

| Surface | Route | What it does |
|---|---|---|
| Landing page | `/` | Marketing entry; **Live Sky** real-sky section (below), **Get started** band (below), sign-in / pricing CTAs |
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

## Landing page surfaces (public, unauthenticated)

Two sections sit between the Daily Brew hero and the footer on `/`:

### Live Sky — "The Sky as It Stands This Minute" (`#live-sky`)

Everything is computed in the browser, verified against Swiss Ephemeris
(`lib/live-sky.ts` over the existing transit engine) — no API call, no
login, nothing server-rendered (a skeleton shows until mount, so there are
no hydration mismatches). One engine pass per instant feeds every pane:

- **Moon card** ("The Moon Right Now"): phase graphic + name, paksha ·
  tithi · % lit, rashi, nakshatra + pada, and "Moves into ⟨sign⟩ ⟨tonight
  | tomorrow | on ⟨date⟩⟩ at ⟨HH:MM⟩" in the visitor's own time zone.
- **The Grahas list**: 8 rows in Chaldean order (Sun, Mars, Mercury,
  Jupiter, Venus, Saturn, Rahu, Ketu), each with glyph, rashi,
  nakshatra · pada, and a motion column. ℞ Retrograde badges appear as
  computed (Saturn et al.; Rahu and Ketu always) and the two nodes carry a
  subtle "mean node" note — the browser engine uses the mean lunar node,
  so their positions can differ from Swiss Ephemeris' true node by up to
  ~2°.
- **Orrery** (`data-testid="sky-orrery"`): geocentric wheel — Earth at the
  centre, a 12-rashi ring with 27 nakshatra ticks, one orbit ring per
  Chaldean orbit, each graha as an orb at its real sidereal longitude.
  Renders as a lazily-loaded React-Three-Fiber scene when WebGL is
  available and the section has scrolled into view; orbs ease to their new
  positions when the data changes (never spin; only the starfield drifts).
  **Fallbacks:** reduced-motion or missing WebGL render a static SVG wheel
  with the same geometry and accessible per-orb labels ("Saturn, Pisces,
  Uttara Bhadrapada pada 3"); a WebGL context lost mid-session
  (`webglcontextlost`, preventDefault'ed per spec) degrades to the same
  SVG wheel; offscreen renders a labelled skeleton, never invented
  positions.
- **Time scrubber** ("Sky time"): three marked stops — Today, +1 month,
  +1 year — plus a "Back to today" button while scrubbed. Stops are
  computed from the last live instant with month-end clamping (+1 month
  from Jan 31 lands on Feb 28). While scrubbed the live refresh pauses,
  the "As of" stamp switches to an absolute date + time with a
  "· scrubbed" marker (the stops keep time-of-day, so the clock alone
  cannot distinguish a pin), and the Moon card, list and orrery all move
  together; "Back to today" (or the Today stop)
  resumes the 60 s live refresh. While live the stamp refreshes every 60 s,
  paused while the tab is hidden.

### Get started band ("Start Your First Reading", `#get-started`)

The former Consultations section folded into one tabbed block:
**Plans** and **1-on-1 Consults** tabs (shared `Tabs` primitive) opening
on Consults so today's plan links stay in the first paint. The Consults
pane keeps the exact row markup the old section shipped — one
`/contact-us?plan=<id>` link per admin-managed package with its formatted
price, plus the Connect Directly card (email, phone, WhatsApp digits and a
WhatsApp Connect button pre-filled from the first package). The Plans pane
is static teaser copy plus a View Plans → link to `/pricing`. When the
`pricing_page` flag is `HIDDEN` the tab bar, the Plans pane and the plans
wording in the intro all disappear — only the consults list and contact
card remain. Zero packages shows the existing "No consultation sessions
are available right now" empty state.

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
| Chart Lab | `/dashboard/chart-lab` (top-level, both profiles, `chart_lab` FREE flag) | **Practice:** rule-based plain-text chart input with live understood/conflict feedback, Sanskrit aliases, whole-sign houses, Rahu/Ketu mirroring and Fill the rest; no predictions, network calls or saving, with Copy text/link and a 500-character link cap. **Moment:** arbitrary date/time/place via stateless encrypted `/api/chart-lab/moment`, read-only resolved IANA timezone and explicit optional saving under the existing kundli cap. Both tabs share North/South charts, ascendant/Moon summary, sign/house/nakshatra/pada table, retrograde markers and Vimshottari summary; GENERAL gets plain-language labels, ASTROLOGER classical labels. |
| Dream interpreter | `/dashboard/dream` (top-level) | Swapna Prasna: dream text + date/time + location + context toggles → interpretation + collapsible "Vedic calculation details" (Yama, planets) |
| Research Lab | `/dashboard/research-lab` (top-level, ASTROLOGER, `research_lab` **HIDDEN pending legal review**) | FREE astrologers see only a count/upgrade teaser. After an explicit PREMIUM launch, Premium astrologers can page/filter consented public snapshots by ascendant, Moon sign/nakshatra, placement and immutable birth Mahadasha. Read-only North/South chart, birth year + city and reduced sign/house/nakshatra/pada/retrograde placements only; no exact birth date/time, longitude/dated dasha, export, download, owner identity or raw kundli id. Owners at any tier publish via saved-chart card buttons with versioned consent; Make private always remains available. |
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
`app/admin/(panel)/` route group:

- Dashboard, Rules (all users'), Condition types, Categories, Users,
  **Rule Verification**, **Deployment Hub**.
- **Research Lab** (`/admin/research-lab`) — neutral public-snapshot count/items, admin-only publication audit identifiers, named-entity Unpublish, legal-review notice and Feature Flags launch/kill-switch link. Moderation remains available while Research Lab is hidden.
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
`/dashboard/daily-brew`, `/dashboard/chart-lab`, `/dashboard/kundlis`, `/dashboard/dream`,
`/dashboard/upgrade`, `/dashboard/connected-apps` and the per-kundli
`edit` / `daily-brew` / `yearly-report` / `predictions` tools are
**both**; `/dashboard/chart`, `/dashboard/family`, `/dashboard/rules`(+new
/edit), `/dashboard/transit`, `/dashboard/research-lab` and the per-kundli `chart` / `coffee-reader` /
`synastry` / `run-rules` / `results` tools are **astrologer**-only.

## Subscription surface

- `/dashboard/upgrade` — subscribe flow.
- Credit-pack purchase lives in mobile chat only (web packs sheet not built).
