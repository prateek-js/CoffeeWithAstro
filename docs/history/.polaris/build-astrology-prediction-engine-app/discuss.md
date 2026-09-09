
# Discussion Output

## Understanding
A full-stack astrology prediction engine where admins and users define rules (structured as visual AND/OR condition trees) and run them against saved kundlis (birth charts) to produce categorized, strength-ranked predictions. Supports both Vedic and KP systems with comprehensive chart generation. Stack: Next.js + FastAPI + PostgreSQL, deployed on Vercel + Railway.

## Jira Quality Assessment
Prompt-based entry. Requirements were highly detailed and specific — all major areas (auth, data model, rules engine, chart output, permissions, deployment) were already scoped in the prompt. A few chart-rendering and KP-specific details were clarified in discussion.

## Locked Decisions

1. **Chart style**: Both North Indian and South Indian visual styles supported — user can switch between them.
2. **Divisional charts**: Full D1–D60 extended set (D1, D2, D3, D4, D7, D9, D10, D12, D16, D20, D24, D30, D40, D45, D60).
3. **Rule evaluation target**: Natal (D1) by default; user can select any divisional chart to run rules against.
4. **House system**: Not stored on the kundli — user selects it at chart-viewing time (Placidus for KP, Whole Sign for Vedic are defaults but user can override). This allows the user to re-analyse the same kundli under a different house system without re-saving.
5. **Yoga detection**: Manual assertion only — the rule creator specifies a yoga condition; the engine does not auto-detect yogas. Keeps the engine simple for now.
6. **Auth**: Google OAuth only via NextAuth.js. Two roles: Admin and User.
7. **Kundli fields**: name, date of birth, time of birth, place of birth. No additional fields.
8. **Rule permissions**: Admin rules are visible to all and editable/deletable only by admin. User rules are private, displayed above admin rules. Admin sees all rules globally.
9. **Prediction output**: positive/negative/neutral flag + strength (1–10 numeric) + free text summary.
10. **Rule results display**: Matched rules only, grouped by optional category, sorted by strength descending. Admin + user rules mixed.
11. **No sharing/export**: All kundli readings are private for now.
12. **Condition types are extensible**: Admin can add new condition types from a control panel. Initial set: planet in house, planet in sign, planet in nakshatra, planet in nakshatra pada, planet state, retrograde planet, aspect between two planets, house lord placement, KP sublord of house cusp, KP significators, specific yoga present.
13. **Visual rule builder**: React Flow-based AND/OR tree builder.
14. **Deployment**: Vercel (Next.js frontend), Railway (FastAPI backend + PostgreSQL).

## Constraints

1. **Python for astrology calculations**: pyswisseph + flatlib are the only mature open-source libraries for Swiss Ephemeris, KP sublords, Vimshottari dashas. Go/Node alternatives would require reimplementing from scratch.
2. **Separate microservice**: Astrology calculation runs as a separate FastAPI service. Frontend Next.js API routes proxy to it.
3. **No PDF/sharing for now**: Readings are private and non-exportable in this phase.
4. **No auto-yoga detection**: Yoga conditions are manual assertions only — no computation engine for named yogas.
5. **Google OAuth only**: No email/password, no other social providers.
6. **D1–D60 divisional charts**: Full classical set required — this is significant computation load on the Python service.

## Research Directives

1. **pyswisseph capabilities**: Confirm pyswisseph supports all required outputs: planetary positions, nakshatras, nakshatras padas, divisional charts D1–D60, Vimshottari dashas, Chalit chart, transit chart, KP sublord tables and significators. Identify any gaps that need supplementary libraries.
2. **flatlib vs kerykeion**: Assess which library best complements pyswisseph for Vedic + KP — especially for KP sublord/significator calculation and divisional charts.
3. **React Flow for rule tree builder**: Confirm React Flow v11/v12 capabilities for building an interactive AND/OR boolean tree editor with add/remove/edit node operations.
4. **NextAuth.js v5 + Next.js 14/15 compatibility**: Confirm the current stable approach for Google OAuth with NextAuth.js in a Next.js App Router project.
5. **PostgreSQL JSONB for condition trees**: Confirm JSONB is the right storage approach for nested AND/OR condition trees, and identify indexing strategies for rule evaluation queries.
6. **Railway deployment**: Confirm Railway supports both a FastAPI Python service and a PostgreSQL instance on the same project, with environment variable sharing between services.
7. **Birth chart chakra rendering**: Identify the best approach for rendering North/South Indian chart grids in React — SVG custom component vs an existing JS astrology chart library.
8. **KP house system in pyswisseph**: Confirm Placidus cusp calculation is available in pyswisseph and that KP sublord table derivation from Placidus cusps is implementable.

## Confidence

| Dimension | Level | Rationale |
|-----------|-------|-----------|
| Requirements sufficiency | High | All major features, permissions, data model, and deployment are clearly scoped. Discussion resolved the remaining chart/KP ambiguities. |
| Technical feasibility | Medium | pyswisseph is proven for Swiss Ephemeris but KP sublord + D1-D60 full set needs verification — research phase will confirm. |
| Scope clarity | High | Clear boundaries: no sharing, no email auth, no yoga auto-detection, no real-time features. |
