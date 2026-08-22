# Requirements

## Summary

A full-stack astrology prediction engine where admins and users define structured AND/OR condition trees (built visually with React Flow v12) and run them against saved kundlis (birth charts) to produce categorized, strength-ranked predictions. The backend is a Python FastAPI microservice that uses pyswisseph as the core ephemeris engine — supplemented by custom Python logic for Vedic-specific outputs (Vimshottari dashas, divisional charts, KP sublord tables) that pyswisseph does not provide natively — deployed on Railway alongside PostgreSQL, with a Next.js 15 App Router frontend on Vercel and an Expo (React Native) mobile app authenticating via Auth.js v5 / Expo Auth Session with Google OAuth. The platform has Free and Premium tiers, a 5-kundli limit for free users, tiered admin rules (free vs premium), and an AI chart assistant (placeholder — provider TBD) with a token-based consumption model.

---

## Functional Requirements

### Authentication & Roles
1. Users authenticate via Google OAuth only — no email/password, no other social providers. — Source: locked decision #6
2. Two roles exist: Admin and User. Role is stored in the database on the User record and surfaced in the session JWT. — Source: locked decision #6; Auth.js v5 RBAC docs (authjs.dev/guides/role-based-access-control)
3. On first sign-in, a new user account is created with role = User. Admin role is assigned out-of-band (direct DB update or a one-time seed). — Source: Auth.js v5 docs; project scope

### Subscription & Tiers
4a. Every user has a subscription tier: `FREE` or `PREMIUM`. Tier is stored in a `Subscription` table (userId, tier, startedAt, expiresAt?) linked to the User record.
4b. Free tier limits: maximum 5 kundlis. Attempting to create a 6th returns a 403 with an upgrade prompt.
4c. Admin rules have a `tier` field: `FREE` or `PREMIUM`. Free-tier rules are visible to all authenticated users. Premium-tier rules are visible only to users with `PREMIUM` subscription.
4d. Subscription management in this phase is a placeholder — no real payment gateway. Admin can manually set a user's tier in the admin panel. A pricing/upgrade page exists with placeholder UI (plans displayed, CTA buttons non-functional).
4e. On first sign-in, a `Subscription` record is created with tier = `FREE`.

### Kundli Management
4. Authenticated users can create, read, update, and delete kundlis. Each kundli stores: name, date of birth, time of birth, place of birth. No additional fields. — Source: locked decision #7
5. Place of birth resolves to geographic coordinates (latitude/longitude) for ephemeris calculations. A geocoding step (e.g., Google Geocoding API or a free alternative) must convert the place string to lat/lng at save time or chart-view time. — Source: pyswisseph `swe_houses` requires lat/lng (astro.com/swisseph/swephprg.htm)
6. A single user may hold multiple kundlis. — Source: context.md

### Birth Chart Generation
7. For each kundli the backend computes and returns: planetary positions (planet, ecliptic longitude, sign, degree-within-sign, nakshatra, nakshatra pada, retrograde flag) for Sun, Moon, Mercury, Venus, Mars, Jupiter, Saturn, Rahu, Ketu, Uranus, Neptune, Pluto, Ascendant. — Source: pyswisseph `swe_calc_ut` + `swe_get_ayanamsa_ex_ut` for sidereal offset; `swe_split_deg` for sign/nakshatra decomposition (astro.com/swisseph/swephprg.htm)
8. House cusps are computed using the user-selected house system (Placidus default for KP; Whole Sign default for Vedic); house system selection is not persisted on the kundli — it is a per-session parameter at chart-view time. — Source: locked decision #4; `swe_houses` supports 'P' (Placidus) and 'W' (Whole Sign) character codes (astro.com/swisseph)
9. Nakshatra padas are derived mathematically: each of the 27 nakshatras spans 13°20′; each pada is 3°20′. After `swe_split_deg` returns the nakshatra index and residual degree, pada = floor(residual / (13.333/4)) + 1. No dedicated pyswisseph function exists for pada — this is custom logic. — Source: research finding; pyswisseph gap identified
10. Divisional chart positions for the full D1–D60 classical set (D1, D2, D3, D4, D7, D9, D10, D12, D16, D20, D24, D30, D40, D45, D60) are computed by applying each varga divisor formula to the sidereal longitude. pyswisseph does not provide divisional chart functions natively — all varga arithmetic must be implemented in custom Python. — Source: locked decision #2; pyswisseph gap (no varga API confirmed); reference implementation pattern in `gayas91/vedic-astrology-node-python-api` and `adarshj322/dashaflow`
11. Vimshottari Dasha periods (Mahadasha, Antardasha, Pratyantar, Sukshma, Prana — five levels) are computed from the Moon's nakshatra at birth. pyswisseph does not provide dasha functions — this is custom Python implementing the standard 120-year cycle. Reference implementations exist in `adarshj322/dashaflow` and `samarth1106/vedic-astrology-skill`. — Source: pyswisseph gap identified; GitHub topic:vedic-astrology search findings
12. The KP sublord table is derived by: (a) computing Placidus house cusps via `swe_houses` with flag 'P'; (b) mapping each cusp's sidereal longitude into the KP nakshatra sub-division table (27 nakshatras × Vimshottari sub-divisions totalling 249 sub-lords); (c) the sub-lord is the Vimshottari planet whose arc segment covers that cusp degree. This is standard KP methodology and must be implemented in custom Python. The `RoxyAPI/kp-astrology-api` repository demonstrates the expected output structure (star lord, sub-lord, sub-sub-lord per cusp and per planet). — Source: RoxyAPI kp-astrology-api README (github.com/RoxyAPI/kp-astrology-api); astro.com swephprg.htm (swe_houses Placidus)
13. KP significators for each house are derived from: occupants' star lords, occupants, owners' star lords, and owners — ranked in that priority order. This is custom Python logic operating on the KP sublord table output. — Source: RoxyAPI kp-astrology-api response structure; KP methodology
14. The Chalit chart (equal house chart using Sripati or Bhava Madhya method) is computed from the house cusp midpoints derived from `swe_houses`. pyswisseph does not provide a dedicated Chalit function — custom Python. — Source: pyswisseph gap; Swiss Ephemeris provides house cusps from which Chalit midpoints are derived
15. The transit chart shows current (or a user-specified date) planetary positions against the natal chart. Uses the same `swe_calc_ut` call with a different Julian Day Number. — Source: pyswisseph `swe_calc_ut` (astro.com/swisseph/swephprg.htm)
16. Two visual chart styles are supported: North Indian and South Indian. The user can switch between them in the UI without re-fetching chart data. — Source: locked decision #1

### Visual Chart Rendering
17. North and South Indian chart grids are rendered as custom React SVG components. No existing open-source JS library supports these grid styles. AstroChart (github.com/Kibo/AstroChart) and kerykeion render Western wheel charts only. The SVG grid is data-driven: planets are placed in house/sign cells based on chart data from the backend. — Source: AstroChart GitHub (confirms Western-only); kerykeion PyPI (SVG chart generation, no Indian styles); research finding
18. For the Western-style chakra/wheel diagram (optional supplementary view), AstroChart (`@astrodraw/astrochart`) or kerykeion's SVG output can be used — both render Western natal wheel charts from positional data. — Source: AstroChart GitHub; kerykeion PyPI v5.12.9

### Rules Engine
19. Each rule has: name, optional category tag (career, marriage, health, finance, children, spirituality, and admin-defined others), a condition tree (nested AND/OR nodes), and a prediction output (positive/negative/neutral flag + strength 1–10 + free text summary). — Source: locked decision #9; context.md
19a. Admin rules additionally have: a `description` field (what the rule checks — shown to users; distinct from `summary` which is the interpretation text shown on match) and a `tier` field (FREE or PREMIUM). The condition tree of admin rules is never exposed to end users — only name, description, tier, sentiment, strength, and summary are visible.
19b. User-created rules have no tier field — they are always private to the owner.
20. Condition tree nodes are one of: AND node, OR node, or leaf condition node. Leaf condition types include (initial set): planet in house, planet in sign, planet in nakshatra, planet in nakshatra pada, planet state (exalted/debilitated/combust/own sign), retrograde planet, aspect between two planets, house lord placement, KP sublord of house cusp, KP significators, specific yoga present. — Source: locked decision #12; context.md
21. Condition types are extensible: admins can add new condition type definitions from the control panel. New types are stored in the database and surfaced in the rule builder UI. — Source: locked decision #12
22. Yoga conditions are manual assertions only. The rule creator specifies that a yoga is present as a condition; the engine does not auto-detect or validate named yogas. — Source: locked decision #5
23. Rules are evaluated against a kundli's computed chart data. The evaluation target defaults to D1 (natal) but the user can select any divisional chart as the evaluation context. — Source: locked decision #3
24. Running rules against a kundli returns only matched rules, grouped by optional category, sorted by strength descending. Admin rules and user rules are mixed in the results. — Source: locked decision #10
25. Admin rules are visible to all users and are editable/deletable only by admins. User rules are private to their creator and are displayed above admin rules in results. Admins can see all rules globally. — Source: locked decision #8

### Visual Rule Builder
26. The rule builder uses React Flow v12 (`@xyflow/react`, current version 12.11.3) to render an interactive AND/OR tree. — Source: reactflow.dev (React Flow v12 whats-new); locked decision #13
27. The tree editor supports: adding AND/OR operator nodes, adding leaf condition nodes (with a form to select condition type + parameters), editing existing nodes, and deleting nodes. — Source: React Flow v12 custom nodes docs (reactflow.dev/learn/customization/custom-nodes); programmatic add/remove via `useNodesState` / `setNodes`
28. Tree layout uses the Dagre algorithm (`@dagrejs/dagre`) for automatic top-to-bottom positioning. Static relayout is triggered when nodes are added or removed. — Source: reactflow.dev/learn/layouting/layouting (Dagre tree layout)

### Admin Control Panel
29. Admins can view all rules across all users. — Source: locked decision #8
30. Admins can manage condition types: view the list, add new types, and define their parameter schema. — Source: locked decision #12; context.md
30a. Admins can manage user subscriptions: view all users and manually set their tier (FREE / PREMIUM) from the admin panel.
30b. Admins can set the `tier` field on admin rules (FREE or PREMIUM) when creating or editing them.

### Mobile App (Expo / React Native)
31. An Expo (React Native) mobile app is provided for iOS and Android with a focused feature set: kundli list, chart viewing (North/South Indian SVG, Dasha, KP), run rules + results, and AI chart assistant.
32. The rule builder (React Flow canvas) is web-only — not available on mobile. Users build rules on the web and view results on mobile.
33. Google OAuth on mobile is handled via Expo Auth Session + Google OAuth. The same backend JWT validation (shared `AUTH_SECRET`) applies.
34. Mobile app enforces the same Free/Premium tier logic: 5-kundli limit for free users, premium rules gated by subscription.
35. The mobile app communicates with the same FastAPI backend and Next.js API proxy as the web app.

### AI Chart Assistant (Placeholder)
36. An AI chart assistant feature is available on both web and mobile: a chat interface where users can ask natural-language questions about their birth chart, planet placements, and rule results.
37. Free tier: 10 AI questions included at no cost (tracked as `freeQuestionsUsed` on the Subscription record).
38. After free quota is exhausted, users consume tokens. Tokens are purchased in packs (placeholder: 100 tokens = ₹1000). One question consumes 1 token.
39. Token balance is stored on the Subscription record (`tokenBalance: Int`). Deducted on each AI question beyond the free quota.
40. In this phase, the AI assistant UI and token system are implemented as placeholders: the chat UI exists, token balance is displayed, token purchase flow shows a pricing page with non-functional CTAs. Actual AI API integration (provider TBD) and real payment processing are future phases.
41. The AI assistant can only be used in the context of a selected kundli — it has access to that kundli's chart data as context.

### Data & Storage
31. Condition trees are stored as PostgreSQL JSONB. GIN indexes with the `jsonb_path_ops` operator class are applied to support efficient containment queries (`@>`). Expression indexes on frequently filtered JSONB keys (e.g., `condition_tree -> 'type'`) support targeted queries. — Source: postgresql.org JSONB docs (postgresql.org/docs/current/datatype-json.html)
32. All kundli readings (chart outputs) are private. There is no sharing or export functionality in this phase. — Source: locked decision #11
33. A `Subscription` table tracks each user's tier (FREE/PREMIUM), token balance, free AI questions used, and optional expiry date. Created automatically on first sign-in with tier=FREE, tokenBalance=0, freeQuestionsUsed=0.

---

## Non-Functional Requirements

1. The astrology calculation service is a separate FastAPI microservice, distinct from the Next.js frontend. Next.js API routes proxy requests to it. — Source: locked decision / discuss.md constraint #2
2. Ephemeris data files (Swiss Ephemeris `.se1` files) must be bundled with or accessible to the FastAPI service. pyswisseph requires `swe.set_ephe_path()` to point to ephemeris file location. — Source: pyswisseph README (github.com/astrorigin/pyswisseph); `swe_set_ephe_path` requirement
3. Full D1–D60 divisional chart computation is a significant CPU load per request. The FastAPI service should compute all 15 vargas in a single call and cache results where appropriate. — Source: discuss.md constraint #6
4. Placidus cusps fail for extreme latitudes (above ~66° N/S). The service must detect this case and fall back to Whole Sign or return an error. — Source: Swiss Ephemeris documentation noting Placidus limitations at polar latitudes (astro.com/swisseph)
5. The application targets deployment on Vercel (frontend) + Railway (backend + DB). Railway supports multiple services per project with automatic environment variable sharing: the PostgreSQL service exposes `DATABASE_URL` which FastAPI reads directly. Cross-service references use `${{SERVICE_NAME.VAR}}` syntax. — Source: docs.railway.com/guides/variables; docs.railway.com/databases/postgresql
6. NextAuth.js v5 (Auth.js v5) is used for Google OAuth. As of research date (August 2026), v5 is stable and the canonical setup uses `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` env vars with the `next-auth` package (the `@beta` tag applies to the v5 line on npm). — Source: authjs.dev/getting-started/providers/google
7. No email/password authentication, no sharing, no PDF export, no real-time features in this phase. — Source: locked decisions #6, #11; discuss.md constraints #3, #5

---

## Technical Context

### Existing Codebase
The repository (`/Users/pdesai/Coding/Work/CoffeeWithAstro`) contains only a Go placeholder (`main.go`, `go.mod` with module `CoffeeWithAstro`). There is no existing frontend, backend, or database code to integrate with. This is a greenfield build.

### pyswisseph — What It Provides Natively
- `swe_calc_ut(jd, planet, flags)` — ecliptic positions (longitude, latitude, distance, speed) for all planets, lunar nodes, asteroids. Sidereal positions via `SEFLG_SIDEREAL` flag. (Source: astro.com/swisseph/swephprg.htm)
- `swe_get_ayanamsa_ex_ut(jd, flags)` — Lahiri (and 46 other) ayanamsa values for sidereal conversion. (Source: astro.com/swisseph/swephprg.htm)
- `swe_houses(jd, lat, lon, hsys)` — all 12 house cusps + Ascendant + MC for any supported house system. Character 'P' = Placidus. Includes improvements to Placidus accuracy since SE 2.09. (Source: astro.com/swisseph)
- `swe_house_pos(armc, geolat, eps, hsys, lon, lat)` — house position of a planet. (Source: astro.com/swisseph/swephprg.htm)
- `swe_split_deg(deg, roundflag)` — splits a degree value into sign (or nakshatra) index + degrees + minutes + seconds. The `SE_SPLIT_DEG_NAKSHATRA` flag causes it to return nakshatra index (0–26) instead of sign index. (Source: astro.com/swisseph/swephprg.htm — section 18.6.6)

### pyswisseph — Confirmed Gaps (Require Custom Python)
| Feature | Gap | Approach |
|---------|-----|----------|
| Nakshatra pada | No built-in function | Derive from `swe_split_deg` residual: pada = floor(deg_in_nakshatra / 3.3333) + 1 |
| Divisional charts D1–D60 | No varga functions | Custom varga arithmetic per classical formulas (e.g., D9: multiply sign position by 9, take modulo 12) |
| Vimshottari Dasha | No dasha engine | Custom Python: Moon's nakshatra → dasha lord → 120-year cycle periods |
| KP sublord table | No KP module | Custom Python: map degree to KP 249-division table derived from Vimshottari sub-arcs |
| KP significators | No KP module | Custom Python: occupant/owner/star-lord hierarchy post-sublord computation |
| Chalit chart | No Chalit function | Custom Python: Bhava Madhya from `swe_houses` cusp midpoints |

### flatlib vs kerykeion Assessment
**flatlib** (last release v0.2.1, June 2016): Traditional Western astrology only (Solar Returns, Primary Directions, Arabic Parts). No Vedic, no KP, no nakshatras, no divisional charts, no dashas. Unmaintained. Not suitable. (Source: flatlib README via GitHub; flatlib.readthedocs.io)

**kerykeion** (v5.12.9, May 2026, actively maintained; v6.0.0 alpha in progress): Supports all Swiss Ephemeris house systems, 47+ ayanamsa modes (including Lahiri/sidereal), transit and synastry charts, SVG chart output. Does NOT natively support nakshatras, divisional charts, Vimshottari dashas, or KP sublords. Its value is SVG Western wheel rendering and clean object model wrapping pyswisseph. (Source: kerykeion PyPI v5.12.9 description)

**Conclusion**: Neither library provides Vedic or KP functionality. All Vedic/KP computation must be custom Python on top of pyswisseph directly. kerykeion is optionally useful only for Western wheel SVG rendering; flatlib is not useful at all. The discuss.md listing of "flatlib" as a complementary library should be understood as a placeholder — pyswisseph + custom Vedic logic is the actual implementation path.

### React Flow v12
Package name changed to `@xyflow/react` in v12 (v12.11.3 as of research date). Capabilities confirmed:
- Custom node components (standard React components with embedded forms, dropdowns, buttons) via `nodeTypes` prop. (Source: reactflow.dev/learn/customization/custom-nodes)
- Programmatic add/remove via `useNodesState` → `setNodes`. (Source: reactflow.dev/docs/getting-started)
- `onBeforeDelete` hook for guarded node deletion (new in v12). (Source: reactflow.dev whats-new)
- Dagre tree layout via `@dagrejs/dagre` — top-to-bottom hierarchical positioning suitable for AND/OR trees. Note: static layout; must trigger relayout on structural change. (Source: reactflow.dev/learn/layouting/layouting)
- SSR support added in v12 (relevant for Next.js App Router). (Source: reactflow.dev whats-new)

### Auth.js v5 + Next.js 15 App Router
- Install: `npm install next-auth` (v5 is the current release line, published under `next-auth` on npm).
- Config file: `auth.ts` exporting `{ handlers, auth, signIn, signOut }` from `NextAuth({ providers: [Google] })`.
- Route handler: `app/api/auth/[...nextauth]/route.ts` re-exports `{ GET, POST }` from handlers.
- Env vars: `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `AUTH_SECRET`.
- Session access server-side: `const session = await auth()` in Server Components.
- Session access client-side: `useSession()` hook inside `<SessionProvider>` wrapper.
- Role stored in DB (Prisma adapter + `role` column on User model) and propagated through `jwt()` → `session()` callbacks to `session.user.role`. (Source: authjs.dev/getting-started/providers/google; authjs.dev/guides/role-based-access-control; authjs.dev/getting-started/session-management/get-session; authjs.dev/getting-started/adapters/prisma)

### PostgreSQL JSONB for Condition Trees
- JSONB is confirmed suitable for storing nested AND/OR condition trees. (Source: postgresql.org/docs/current/datatype-json.html)
- GIN index with `jsonb_path_ops`: `CREATE INDEX ON rules USING GIN (condition_tree jsonb_path_ops)` — smaller index, faster `@>` containment queries, best for "rules containing condition of type X".
- GIN index with default `jsonb_ops`: larger but supports key-existence (`?`) queries.
- Expression index for targeted key access: `CREATE INDEX ON rules USING GIN ((condition_tree -> 'nodes'))` for querying specific sub-arrays.
- For rule evaluation (checking whether a condition type is used), `@>` with `jsonb_path_ops` GIN is the recommended strategy. (Source: postgresql.org/docs/current/datatype-json.html)

### Railway Deployment
- FastAPI + PostgreSQL on the same Railway project: confirmed. Each service is a separate container; add PostgreSQL via the `+ New` button on the project canvas. (Source: docs.railway.com/guides/services; docs.railway.com/databases/postgresql)
- FastAPI deployment supports GitHub auto-deploy, CLI (`railway up`), or Dockerfile. Served via Hypercorn by default. (Source: docs.railway.com/guides/fastapi)
- Database URL auto-injected as `DATABASE_URL` into the project. FastAPI service references it directly. Cross-service reference syntax: `DATABASE_URL=${{Postgres.DATABASE_URL}}`. (Source: docs.railway.com/guides/variables; docs.railway.com/guides/postgresql)
- Shared variables at project level available via `${{shared.VAR_KEY}}`. (Source: docs.railway.com/guides/variables)

### Birth Chart Rendering — North/South Indian Grids
No existing JavaScript/npm library renders North Indian (diamond grid) or South Indian (fixed-sign square grid) chart styles. Libraries surveyed:
- AstroChart (`github.com/Kibo/AstroChart`): Western wheel SVG only, no Indian grid styles.
- kerykeion: Western SVG wheel only.
- horoscope.js: 404 (not found / defunct).
- astro-charts, astrochart2, astro-chart-react: inaccessible or Western-only.

**Conclusion**: North Indian and South Indian chart grids must be built as custom React SVG components. The grid geometry is fixed (North Indian: 12-cell diamond; South Indian: 4×4 grid with fixed sign positions). Planet placement is data-driven from the backend's house/sign output. This is a one-time implementation, not requiring a library. (Source: research across all JS astrology chart libraries)

---

## Constraints

1. Python is mandatory for astrology calculations. pyswisseph is the ephemeris foundation; all Vedic/KP logic is custom Python on top. Go/Node alternatives would require reimplementing from scratch. — Source: discuss.md constraint #1
2. flatlib is not viable. kerykeion is optionally useful for Western SVG wheel only. The discuss.md mention of "flatlib" should be treated as "custom Python Vedic layer". — Source: research finding (directive #2)
3. North and South Indian chart grids require custom React SVG components — no library covers this. — Source: research finding (directive #7)
4. D1–D60 divisional chart computation is CPU-intensive; all 15 vargas are computed per chart request. Consider background computation or caching computed chart data in the DB. — Source: discuss.md constraint #6
5. Placidus house system fails at extreme latitudes (>66°). A fallback must handle polar-latitude birth places. — Source: Swiss Ephemeris documentation
6. Auth.js v5 role management requires extending the default Prisma schema with a `role` field on the User model. The role is not in the default Auth.js schema. — Source: authjs.dev/getting-started/adapters/prisma; authjs.dev/guides/role-based-access-control
7. React Flow v12 tree layout (Dagre) is static — layout must be manually recalculated when nodes are added or removed. For production UX, the auto-layout pro example pattern should be referenced. — Source: reactflow.dev/learn/layouting/layouting
8. No PDF export, no sharing, no email auth, no other OAuth providers, no real-time features, no auto-yoga detection. — Source: discuss.md constraints #3, #4, #5

---

## Acceptance Criteria

### Authentication
1. A user can sign in with their Google account and is redirected to the dashboard. Signing in for the first time creates a User record with role = User.
2. An Admin user can access the admin control panel. A User role cannot access admin routes (middleware enforces role check).
3. Signing out clears the session cookie and redirects to the sign-in page.

### Kundli Management
4. A user can create a kundli by entering name, date of birth, time of birth, and place of birth. The kundli is saved to PostgreSQL and appears in their kundli list.
5. A user can edit and delete their own kundlis. They cannot access other users' kundlis.
6. The kundli list shows all kundlis belonging to the authenticated user.

### Birth Chart
7. Selecting a kundli and clicking "Generate Chart" returns planetary positions (sign, degree, nakshatra, nakshatra pada, retrograde) for all 9 Vedic planets + Ascendant within 5 seconds.
8. House cusps are computed using the user-selected house system (Placidus or Whole Sign). Switching house system re-computes cusps without re-saving the kundli.
9. Nakshatra padas are returned as integers 1–4 for each planet.
10. All 15 divisional charts (D1–D60 classical set) are returned in the chart response.
11. Vimshottari dasha periods (Mahadasha + Antardasha minimum) are returned with start and end dates.
12. The KP sublord table returns star lord, sub-lord, and sub-sub-lord for each of the 12 Placidus cusps and for each planet.
13. KP significators table returns house-wise and planet-wise significators in the standard KP priority order.
14. The Chalit chart (Bhava Madhya positions) is returned in the chart response.
15. The transit chart for the current date is returned alongside the natal chart.
16. The North Indian and South Indian chart grids render correctly in the browser with planets placed in the correct house cells.
17. The user can toggle between North Indian and South Indian chart styles without re-fetching data.

### Rules Engine
18. A user can open the rule builder and create a rule with a name, category, AND/OR condition tree, and prediction output fields.
19. The rule builder canvas renders AND/OR operator nodes and leaf condition nodes. A user can add a child node to any operator node and remove any node from the tree.
20. Editing a leaf condition node opens a form showing available condition types (including admin-defined custom types) and parameter inputs appropriate to the type.
21. Saving a rule persists the condition tree as JSONB in PostgreSQL.
22. Running rules against a kundli returns only matched rules, sorted by strength descending, grouped by category. Admin and user rules appear in the same list.
23. Admin rules are visible to all users on the results page. User rules are visible only to their owner.

### Admin Control Panel
24. An admin can add a new condition type with a name and parameter schema. The new type appears immediately in the rule builder's condition type dropdown for all users.
25. An admin can view all rules across all users.
26. An admin can view all users and change their subscription tier (FREE / PREMIUM).
27. Admin rules have a tier field (FREE/PREMIUM) set by the admin at creation time.

### Subscription & Limits
28. A free user who already has 5 kundlis receives an error with upgrade prompt when attempting to create a 6th.
29. Free-tier admin rules are visible to all users in rule results. Premium-tier admin rules are only visible when the user has a PREMIUM subscription.
30. The pricing page displays plan tiers with placeholder CTAs (non-functional payment flow).
31. Token balance is displayed in the UI; attempting to use AI questions beyond the free quota shows the token purchase prompt.

### Mobile App
32. The Expo mobile app builds for iOS and Android. Users can sign in with Google, view their kundlis, view birth charts (North/South Indian, Dasha, KP), run rules, and view results.
33. The mobile app respects the same free/premium tier rules as the web app.
34. The AI assistant chat interface is available on mobile.

### AI Chart Assistant
35. The AI chat UI is present on both web and mobile. Sending a message shows a placeholder response (e.g. "AI integration coming soon") until the provider is wired up.
36. Free question counter increments on each message sent. After 10, the token balance is checked.
37. Token balance is displayed; token purchase CTA is shown when balance is 0.

### Deployment
38. The FastAPI service deploys to Railway and responds to `/health` with 200 OK.
39. The PostgreSQL instance on Railway is reachable from the FastAPI service via `DATABASE_URL`.
40. The Next.js frontend deploys to Vercel and can authenticate users and proxy chart requests to the Railway FastAPI service.

---

## Open Questions

All open questions resolved during discussion:

1. **Geocoding**: OpenStreetMap Nominatim (free). Resolved coordinates (lat/lng) stored on the kundli after first resolution to avoid repeated calls.
2. **KP sublord table**: Hardcoded 249-division Python lookup table (standard approach) — acceptable.
3. **Chalit method**: Bhava Madhya (midpoint between consecutive cusps).
4. **D60 precision**: No warning required — birth time is entered as provided, no precision caveats needed.
5. **Ayanamsa**: Lahiri for Vedic, Krishnamurti (KP ayanamsa) for KP outputs — auto-selected per system. No user-selectable ayanamsa in this phase.
6. **KP ayanamsa**: Krishnamurti ayanamsa automatically used for all KP calculations (`swe_set_sid_mode` with Krishnamurti constant).
7. **Admin seeding**: Single admin (app creator). `ADMIN_EMAIL` environment variable in Railway — any user signing in with that email is automatically assigned Admin role.
8. **React Flow SSR**: `"use client"` + dynamic import `ssr: false` for the rule builder canvas — acceptable pattern.
9. **Aspects**: Both Vedic (graha drishti) and Western (degree-based orbs) — rule creator selects which aspect system applies per condition.
10. **Category tags**: Admin-manageable — admins can add/edit categories from the control panel (same extensibility pattern as condition types).
