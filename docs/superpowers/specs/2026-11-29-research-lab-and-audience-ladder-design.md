# Research Lab (public charts) and the audience ladder

Date: 2026-11-29; privacy amendment 2026-12-16. Status: **Original design approved by Prateek 2026-11-29; full amended design approved by Prateek 2026-12-16.** Implementation plan: `docs/superpowers/plans/2026-11-29-research-lab.md`. One adjustment made while planning (see Design, Research Lab page): the `research_lab` flag ships `HIDDEN` and is set to PREMIUM only after the caption wording and disclosed fields have been legally reviewed. Decided by Prateek 2026-11-29: any astrologer can publish, only Premium astrologers can browse. Amended 2026-12-16: viewers receive birth year and city, not exact birth date or time; the consent caption explicitly enumerates shared and withheld fields. Ledger entry: TASK-058 in `docs/tasks.md`. Related: TASK-055 (experience profiles), TASK-056 (GENERAL screens, not yet written up in the ledger), TASK-057 (Chart Lab).

## Intent
Two things, one of them a build and one a map.

1. **Research Lab (the build).** An astrologer can mark a saved kundli as a **public chart**. When they do, a short caption tells them it will be visible to Premium astrologers for research. Premium astrologers can then browse and filter these public charts in a Research Lab, to look for patterns across many real charts.
2. **The audience ladder (the map).** Prateek's picture of how the product grows and is marketed to different people. This is a vision, not a build: it shows where Research Lab fits and what to build next, so today's decisions do not box it in.

## The audience ladder (vision, nothing here is built by this task)

| Audience | Profile | Tier | What they see, now or later |
|---|---|---|---|
| General, free | `GENERAL` | FREE | Plain-language pages: Daily Brew, prediction pages for the public, Dream Oracle. Free allowance only. |
| General, premium | `GENERAL` | PREMIUM | Same pages with the premium readings and higher allowances. |
| Astrologer | `ASTROLOGER` | FREE | Practitioner pages: full chart reader, divisionals, rules, transit, Chart Lab. Can publish charts to the Research Lab. |
| Premium astrologer | `ASTROLOGER` | PREMIUM | Everything above plus the extra pages of the future: Research Lab browsing, public charts, more saved charts, and whatever is added later. |

- **No new profile value is needed.** The data model already has both axes: `User.profileType` (`ASTROLOGER` or `GENERAL`, TASK-055) and the subscription tier (`FREE` or `PREMIUM`). The four audiences are the four combinations. `lib/user-profile.ts` already classifies every page as `astrologer`, `general` or `both`, and the feature flags already have a `PREMIUM` mode, so "an astrologer-only page that needs Premium" is a page registered as `astrologer` plus a flag set to `PREMIUM`. (The earlier schema comment already notes that a third profile would be a normal additive migration, if one is ever wanted.)
- **What the ladder would need later (outside this task):**
  - **Audience-aware flags.** A flag's `PREMIUM` mode today means "any Premium user". A Premium astrologer page and a Premium general page might later need different rules.
  - **Pricing per audience.** One Premium plan today. Whether a Premium astrologer pays for a separate plan is an open product question (decision 2 below).
  - **Marketing per audience.** The landing page speaks to the public; astrologers are a second pitch.
- This table is the shared language for later tasks. Nothing in it changes the code today.

## Research Lab: goals
- **Any astrologer, free or Premium,** can turn a kundli of theirs into a public chart, and turn it back, with one control on the kundli. Publishing is free so the data set grows.
- Publishing shows the caption and asks for confirmation. Un-publishing is immediate.
- **Only Premium astrologers** can browse. The Research Lab page lets them browse public charts and filter them (ascendant, Moon sign, Moon nakshatra, a planet in a sign or house, **birth Mahadasha lord**), then open one in the existing North/South chart view, read-only.
- A free astrologer who opens the Research Lab sees only how many public charts exist, with an upgrade prompt, and cannot see any chart.
- A public chart never reveals who owns it or who it is about.

## Non-goals
- No export, download, bulk API or "copy all" of public charts. Browsing only.
- No comments, ratings, messaging or following between astrologers.
- No life-event tagging or outcome data in the first version (see Open decisions: this is what makes research useful, so it is a likely phase 2).
- No mobile app (follow-up).
- General-profile users never see public charts or the publish control.

## Anti-goals
- **No identifying data in a public chart:** no name, email, user id, or kundli id in anything a viewer can receive.
- **No loosening of existing ownership checks.** Chart and kundli endpoints stay owner-only exactly as hardened in the earlier BOLA work. Public charts are a separate read path, never a flag the old endpoints respect.
- **No silent publishing.** Nothing is public unless the owner confirmed it, and nothing stays public after the owner un-publishes, edits the birth data, or deletes the kundli.
- **No client-trust.** Who may see public charts is enforced on the server, not just hidden in the UI (see Enforcement).

## Privacy: the part that decides the design
A kundli is a name, a date, time and place of birth. Date, time and place together can identify a real person, and an astrologer's saved kundlis are very often **other people's** (clients, family). Two consequences:

1. **The astrologer is not always the person whose data it is.** The caption must make them confirm they are allowed to share it, and itemize exactly what will be disclosed. Proposed caption (final wording left to Prateek and legal review):
   > Making this chart public shares the birth year, city, calculated sign/house/nakshatra placements and the birth Mahadasha lord with Premium astrologers on CoffeeWithAstro for research. It does not share the person's name, exact birth date or time, street address, coordinates, account details, kundli id, or your identity. [ ] I confirm the person this chart belongs to has agreed to share these details for this purpose.
   The caption states who really sees the chart, because the caption is the consent. If the viewing rule or disclosed fields ever widen (for example to all astrologers, or to exact birth date/time), charts published under the old caption must not become visible under the wider terms without asking their owners again; the stored caption version is what makes that possible.
   The confirmation is stored with the publish time and a version number for the caption text.
2. **Consent must be revocable and honoured.** Un-publish, edit of birth data, kundli deletion and account deletion all remove the public chart. This should be reviewed against the privacy laws that apply to your users (for example India's DPDP Act 2023, and GDPR if you have users in Europe) before launch. This document is a design, not legal advice.

**What viewers see (decided 2026-12-16; precision clarified during builder review):** ascendant sign, Moon sign and nakshatra, reduced-precision calculated planet placements, running Mahadasha lord, **birth year**, and the place at **city level** only. Viewers and public API responses receive no exact birth date, exact birth time, coordinates, street, name, account details, kundli id, or owner identity. The snapshot does not store those exact or identifying fields in the first place. A neutral label such as "Chart A7F3" identifies the public snapshot.

**Exact public representation (my call, 2026-12-16):**
- Each public planet contains only `name`, `signIndex`, `house`, `nakshatraIndex`, `pada`, and `retrograde`. No longitude, degree-in-sign, speed, cusps, divisional charts, KP data, transit data, raw backend chart payload, or exact ascendant longitude is stored or returned.
- Dasha disclosure is only the immutable **birth Mahadasha lord**, the first lord in the computed birth dasha sequence, used by the filter and detail view. No start/end dates, balance, duration, nested dasha levels, current/running dasha, or dated dasha tree is stored or returned, because those can reveal the exact birth date/time and a stored running dasha would become stale without recalculation.
- The chart view renders signs, houses, nakshatras/padas and retrograde state from this reduced DTO; it does not attempt to reconstruct missing precise fields.

**City derivation (my call, 2026-12-16):** publishing resolves city-level place from the saved coordinates with the existing OpenStreetMap Nominatim provider, using its reverse endpoint with `format=jsonv2`, `addressdetails=1`, `layer=address`, and city-level `zoom=10`. Read only the structured `address` object; select `city`, then `town`, then `municipality`, and pair it with `country`. Never store or return `display_name`, saved `placeOfBirth`, postcode, road, neighbourhood, suburb, village, house fields, raw provider output, or an owner-editable free-text city. If saved coordinates are absent, resolve them transiently through the existing geocoding path, without persisting them as part of publication. If no supported city-level field can be resolved, publication fails cleanly with no snapshot or audit event; the owner must first change the saved location to an unambiguous city and retry. This fail-closed rule prevents an arbitrary address from being exposed as a "city".

## Approaches considered

**How to store a public chart**
1. **Separate snapshot table (my call).** Publishing copies only the anonymized fields into a `public_charts` table. Viewers read only that table, so no bug in the Research Lab can reach the kundli's name or owner. Un-publish is deleting a row. It is easy to index for filters. The cost is a copy, which must be removed when the kundli is edited or deleted.
2. **A `isPublic` flag on the kundli, with a new endpoint that returns an anonymized projection.** Simpler, always in sync. But every future public query joins the personal table, and one forgotten field leaks a name. Given how much work went into closing the earlier BOLA gaps, I would not make that trade.

**Who can browse (decided):** only signed-in ASTROLOGER profiles with the existing PREMIUM subscription. Free astrologers can publish and receive only a public-chart count. This uses the current subscription model; no separate astrologer plan is introduced. The alternative—allowing every astrologer to browse—would invalidate the audience restriction stated in version 1 consent.

## Design

### Publish and un-publish
- On a kundli the user owns, ASTROLOGER profile only (GENERAL never sees it; enforced on the server too): a "Make public for research" control. Turning it on opens the caption and confirmation; confirming creates the snapshot. Turning it off deletes it.
- A kundli that is public shows a small "Public" badge in the kundli list and a "Make private" action.
- **Editing birth data on a public kundli un-publishes it**, with a message saying so (so changed data never stays public silently). The user can re-publish after the edit.
- Deleting the kundli deletes the public chart (database cascade). Deleting the account does the same.
- Snapshot content comes from the same chart computation the app already uses, so it matches what the owner sees.

### Research Lab page (astrologer area)
- New dashboard page `/dashboard/research-lab`, registered in `PROFILE_PAGES` as `astrologer`, behind a feature flag `research_lab`. It ships `HIDDEN` (changed while planning, so nothing goes live before the legal review of the caption) and an admin sets it to PREMIUM afterwards. When the flag is `HIDDEN` or `DISABLED`, the research browse/count API and new-publish route refuse too, so it is a real kill switch for personal data and not only a UI switch. Allowed launch modes are PREMIUM, DISABLED and HIDDEN; FREE would falsely imply free-user browsing.
- **Un-publishing is deliberately exempt from the flag and tier gates.** An owner can always delete their public snapshot, including after being switched to GENERAL or while the feature is HIDDEN/DISABLED. Admin moderation deletion likewise remains available. Blocking new publication or reads must never block consent revocation.
- Free astrologers see the count-and-upgrade view described in Goals; Premium astrologers see the list below.
- A list of public charts with filters (ascendant sign, Moon sign, Moon nakshatra, "planet X in sign Y" or "in house N", birth Mahadasha lord), paged. Opening one shows the chart with the existing renderers, read-only, plus the reduced-precision planet table and birth Mahadasha lord. Own charts appear too, with a marker.
- Rate limited. No bulk or export routes.

### Enforcement
- The Research Lab API checks, on the server, that the caller is signed in with the ASTROLOGER profile **and** a PREMIUM subscription. A GENERAL user, a signed-out visitor or a free astrologer calling the API directly gets no chart data. The free astrologer's count is a separate endpoint that returns a number only.
- Publishing is checked separately: the ASTROLOGER profile and ownership of the kundli, with no tier requirement.
- **Note on an earlier decision:** feature flags in this app are UI-only on purpose, so APIs staying reachable is accepted. Research Lab is the exception, because the data is personal and the promise made in the caption is "astrologers only". The flag still controls the UI; the audience check is separate and enforced in the API.

### Admin
- Admins can see how many public charts exist, un-publish any chart (for example after a complaint), and switch the whole feature off. Publish and un-publish events are logged with time and user.

## Risks
- **Consent and legal exposure** from other people's birth data. Mitigated by the attestation, anonymization and revocation, but the wording and the data shown need legal review before launch.
- **Re-identification.** Even with only birth year, city and calculated positions, a chart might be matched to someone a viewer already knows. Removing exact birth date/time and all direct identifiers reduces this risk; it does not eliminate it. Caption wording and the reduced disclosure set require legal review.
- **Scraping and misuse.** Without rate limits and no export, someone could still page through everything. Rate limits, a per-viewer daily cap and audit logging are part of the first version.
- **Little to research without outcomes.** Charts alone show positions, not what happened in the person's life. Adoption may stall until optional event tags exist.
- **Chicken and egg.** The Research Lab is empty until astrologers publish. Letting every astrologer publish (free) and charging only to browse is the usual way through that.
- **Stale snapshots.** Handled by un-publishing on edit; must be tested.

## Testing and verification (outline)
- Publish and un-publish: caption required, confirmation required, snapshot and every public response contain no name, owner identity, kundli id, exact birth date/time or coordinates, a second publish does not duplicate.
- Disclosure: public snapshots and list/detail responses contain only birth year and city-level place alongside allow-listed calculated chart data; tests include dates, times, names and coordinates that would fail if they leaked into JSON.
- Edit of birth data, kundli delete, and account delete each remove the public chart.
- Enforcement: GENERAL user, signed-out visitor, and a free ASTROLOGER are each refused chart data by the API, not just hidden in the UI; the free astrologer's count endpoint returns only a number; a free astrologer can still publish.
- A user cannot publish, un-publish or read someone else's kundli through the publish route.
- Filters return correct matches on a fixture of charts; paging and rate limits work.
- Browser check at 1360 px and 390 px in both themes.

## Open decisions
**Decided by Prateek (2026-11-29):** any astrologer can publish a chart; only Premium astrologers can browse; the caption therefore says "visible to Premium astrologers"; free astrologers see only a count with an upgrade prompt.

**Decided by Prateek (2026-12-16):** public viewers see birth year and city, not exact birth date/time. Calculated positions and dasha are retained, and the caption explicitly lists shared and withheld fields. Legal review remains a launch gate, not an implementation substitute.

**My calls**
1. **Premium astrologer uses the existing Premium subscription** on an astrologer profile; no separate plan or pricing is added.
2. **Life-event tags remain phase 2.** The publish dialog does not collect them in this version.
3. **Precise positions and dated dashas stay private.** Public planets are sign/house/nakshatra/pada/retrograde only; the immutable birth Mahadasha lord replaces running dasha in v1.
4. **City derivation fails closed.** Only structured Nominatim city/town/municipality plus country is accepted; free-text addresses are never used as public city labels.
5. **Revocation outranks the launch flag.** Owners and admins can remove public snapshots while the feature is hidden or disabled.

**Still open for launch, not implementation**
- Legal approval of the final consent caption and reduced disclosure set. The flag remains `HIDDEN` until that approval is recorded outside the code.

## Left to the builder
- The exact snapshot columns, indexes for the filters, and the paging style.
- Rate-limit and daily-cap numbers.
- Wording of the un-publish message and the badge styling.
- Where the publish control sits on the kundli page.

## Concurrency clarification after independent review (2026-12-16)
A private `Kundli.publicationGeneration` integer persists the source birth/publication generation used at publish start. Birth edits and every owner/admin revoke advance it, including an already private revoke. Final snapshot creation, its source-generation comparison and its event write are one serializable transaction; a mismatch returns 409 with no snapshot/event. Unique conflicts also recheck the generation before replaying. Original kundli/account deletion removes the source and therefore fails this check and the relation, so earlier external calls cannot recreate data or reverse consent. The generation and Moment idempotency keys are private implementation fields, never public snapshot fields. Real-PostgreSQL interleaving verification remains a launch requirement.
