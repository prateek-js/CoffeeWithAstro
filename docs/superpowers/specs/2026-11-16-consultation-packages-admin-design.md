# Admin-configurable consultation packages

Date: 2026-11-16. Status: approved by Prateek in conversation.

## Intent
The consultation cards on `/contact-us` and the home page are hardcoded in `frontend/lib/contact-config.ts`. Prateek wants to change prices (e.g. 250 to 275), edit any card text, and add or remove cards from the admin portal without a redeploy.

## Goals
- Admin can edit every field of a card: title, price (INR), duration, scope, summary, included bullet points.
- Admin can add a new card and delete a card (with a confirm step) and reorder cards.
- The 01..05 index numbers follow the order automatically.
- Today's five cards are seeded as the defaults, so the public pages look identical on day one.
- WhatsApp/email inquiry text picks up the edited title and price automatically.

## Non-goals
- Contact email/phone/WhatsApp stay in env config (`getContactInfo`).
- No hide/unpublish toggle (delete only).
- No mobile app changes (mobile does not use `contact-config`).

## Anti-goals
- Deleting every card must not silently bring the defaults back.
- Existing `?plan=<id>` links must keep working.

## Approaches considered
1. **New `consultation_packages` table + FastAPI admin CRUD + Next proxy routes + admin page, mirroring credit packs** (chosen): structured rows suit add/remove/reorder, and it reuses a proven pattern in this repo.
2. Key-value JSON blob in an existing settings/feature-flag table: less code, but weak validation and awkward per-card editing. Rejected.

## Design
- **Data**: `consultation_packages` (Prisma model + SQL migration + SQLAlchemy model): `id` (string slug, PK), `title`, `priceInr` (int), `duration`, `scope`, `summary`, `includes` (string array), `sortOrder` (int), `createdAt`, `updatedAt`. The migration seeds the five current cards with their current ids (`general-phone`, `deep-dive`, `marriage-compatibility`, `couple-analysis`, `family-analysis`). New cards get a generated id.
- **Backend**: admin-only `GET` list (ordered by `sortOrder`), `POST`, `PATCH /{id}`, `DELETE /{id}`, and a reorder endpoint, all behind `require_admin`. Validate non-negative integer price and non-empty title. No public backend GET: public pages read the table through Prisma in server components, like `loadFeatureModes` (builder's call, simpler than a second hop).
- **Frontend API**: Next proxy routes under `app/api/admin/consultation-packages/` using `requireAdminBackendToken`, plus a public read.
- **Admin UI**: "Consultations" nav entry in `app/admin/(panel)/layout.tsx` and a page modelled on `credit-packs/page.tsx`.
- **Public pages**: `contact-us/page.tsx` and `app/page.tsx` load packages server-side and pass them to `ContactConsultations` as a prop (no more direct `CONSULTATION_PACKAGES` import in the component). The hardcoded array in `contact-config.ts` becomes the fallback used only when the fetch fails (error/unreachable), not when the list is empty. An empty list renders an empty state.
- `index` is derived from position at read time, not stored.

## Left to the builder
Exact endpoint paths and response shapes (follow credit packs), reorder mechanism (up/down buttons vs drag), empty-state copy, and test coverage following existing credit-pack tests.
