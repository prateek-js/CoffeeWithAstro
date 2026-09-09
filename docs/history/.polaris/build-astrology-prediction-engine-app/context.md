# Context

## Source
- Type: prompt

## Description
Build the astrology prediction engine app.

Full requirements summary:
- Next.js (TypeScript + Tailwind) frontend, Python FastAPI backend, PostgreSQL DB
- Google OAuth via NextAuth.js
- Two roles: Admin and User
- Kundli management: users store multiple kundlis (name, DOB, TOB, place), can add/edit/delete
- Birth chart generation via pyswisseph + flatlib: planetary positions, visual chakra wheel, divisional charts (D1/D9/D10), Vimshottari dashas, KP sublord table + significators, transit chart, chalit chart
- Rules engine: visual AND/OR tree builder (React Flow), extensible condition types (admin-managed), prediction output (positive/negative/neutral + strength 1-10 + summary text), optional category tags
- Admin rules visible to all, user rules private (shown above admin rules), admin sees all rules
- Running rules against a kundli: matched rules only, grouped by category, sorted by strength desc, admin + user rules mixed
- Admin control panel: manage condition types, view all rules
- Deploy: Vercel (frontend) + Railway (backend + DB)

## Astrological Systems
- Vedic and KP both supported

## Auth
- Google social login only (NextAuth.js)

## Kundli Fields
- name, date of birth, time of birth, place of birth

## Birth Chart Output
- Planetary positions (planet, sign, house, nakshatra, degree)
- Visual chakra/wheel diagram
- Divisional charts (D1, D9, D10, etc.)
- Vimshottari Dasha periods
- KP: sublord table + significators
- Transit chart
- Chalit chart

## Rule Structure
- Name + optional category tag (career, marriage, health, finance, children, spirituality, etc.)
- Visual tree builder (React Flow) for AND/OR condition combinations
- Condition types: planet in house, planet in sign, planet in nakshatra, planet in nakshatra pada, planet state (exalted/debilitated/combust/own sign), retrograde planet, aspect between two planets, house lord placement, KP sublord of house cusp, KP significators, specific yoga present, admin-managed extensible types
- Prediction output: positive/negative/neutral flag + strength (1-10) + free text summary

## Rules Visibility
- Admin rules: visible to all, editable/deletable by admin only
- User rules: private, displayed above admin rules
- Admin sees all rules across all users

## Running Rules Output
- Only matched rules
- Grouped by category
- Sorted by strength (highest first)
- Admin + user rules mixed together

## Admin Control Panel
- Manage condition types (add new types)
- View all rules across all users

## Deployment
- Frontend: Vercel
- Backend + DB: Railway
