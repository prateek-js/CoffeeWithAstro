# Research Lab — Legal and Privacy Review Packet

**Status:** **REVIEW REQUIRED — NOT APPROVED FOR LAUNCH**
**Review date requested:** 2026-12-16
**Current launch control:** `research_lab` registry default is **HIDDEN**. It must remain hidden until this packet, the production caption and the retention decisions below have documented legal approval.
**Purpose of this document:** factual implementation summary and review questions. It is not legal advice and does not assert compliance with any law. Applicable law, jurisdictions, data-controller/processor roles and required notices must be decided with qualified counsel.

## 1. Intended use and audiences

Astrology research using chart patterns, not medical, financial, employment, credit or other automated eligibility decisions.

- An **ASTROLOGER** owner at either FREE or PREMIUM tier may publish a saved kundli, but only while Research Lab is launched in PREMIUM mode.
- Only a signed-in **ASTROLOGER with PREMIUM** subscription may list or open public charts.
- A FREE astrologer receives a count and an upgrade message, never chart data through that route.
- A GENERAL-profile user or signed-out visitor receives no public chart data.
- Independently guarded admins may list reduced public chart ids/labels, view admin-only audit identifiers, and un-publish for moderation. An ADMIN with GENERAL profile still cannot use the Premium research browser.
- Public charts contain no predictions, messaging, comments, ratings, life-event tags, export, download, bulk endpoint or follower graph.

`getUserTier` deliberately matches the existing backend semantics: ADMIN role means Premium; otherwise the subscription row's tier is used. **Subscription `expiresAt` is currently not checked. Counsel/product must decide whether this is acceptable and whether expired Premium access must be revoked before launch.**

## 2. Exact proposed caption and attestation (version 1)

> Making this chart public shares the birth year, city, calculated sign/house/nakshatra placements and the birth Mahadasha lord with Premium astrologers on CoffeeWithAstro for research. It does not share the person's name, exact birth date or time, street address, coordinates, account details, kundli id, or your identity.
>
> [ ] I confirm the person this chart belongs to has agreed to share these details for this purpose.

Before implementation creates a snapshot, the server requires `consent: true` and `captionVersion: 1`. The version, storage time and publish event are retained. Missing/false consent returns 422; an old/newer unsupported caption version returns 409; a repeated identical publish is idempotent and does not create another event.

**Legal review points:**

1. Is an astrologer's attestation sufficient when the kundli belongs to a client, family member or other third party, or is separate proof/notice needed?
2. Is the audience, purpose, every disclosed field and material re-identification risk clear enough for meaningful consent?
3. Should the caption additionally explain that birth year, city and calculated placements can still be matched to a known person and that public ids are pseudonymous, not guaranteed anonymous?
4. Should consent be separately time/date-stamped in a notice displayed to the data subject, rather than only recorded as an astrologer assertion?

## 3. Disclosure matrix

| Field | Original kundli/chart (private) | Public snapshot stored in `public_charts` | Premium list/detail response | Admin moderation response |
|---|---|---|---|---|
| Person/owner name, email, account/user id | Present/associated | **Not stored** | **Not returned** | Owner ids appear only in admin-only audit events |
| Original kundli id | Primary id | Internal relation only (`kundliId`) | **Not returned** | May appear in admin-only audit events |
| Exact birth date/time | Required for calculation | **Not stored; only `birthYear Int`** | Year only | Not included in item projection |
| Full `placeOfBirth`, street, postcode, lat/lon | Present | **Not stored** | **Not returned** | Not included in item projection |
| City/locality and country | Derived separately | `placeCity` only | City + country label | Not included in item projection |
| Ascendant | Exact longitude exists internally | `ascSignIndex` only | Sign index only | Not included in item projection |
| Planets | Longitudes, degree-in-sign, speed, nested metadata | Only name, sign index, natal house, nakshatra index, pada, retrograde | Same reduced field set | Not included in item projection |
| Dasha | Full dated nested tree exists internally | Immutable **birth Mahadasha lord** only | Same single lord only | Not included in item projection |
| Date balances, start/end dates, nested/antardashas | Present internally | **Not stored** | **Not returned** | Not included in item projection |
| House cusps, KP, divisional charts, transits, AI/rules text | May exist internally | **Not stored** | **Not returned** | Not included in item projection |
| Public chart id / neutral label | Does not exist initially | Random snapshot id; `Chart <4 hex>` derived label | Public snapshot id + label only | Same neutral projection |
| `mine` | Ownership relation exists | No owner field added for this purpose | Boolean only, computed internally | Not applicable |
| `captionVersion`, `publishedAt` | Consent metadata | Stored | **Not returned by research list/detail** | Available to admins |
| Publication time, action, actor id, kundli id | New audit event | Separate `public_chart_events` table | **Not returned publicly** | Admin-only audit records |

Response DTOs construct fields explicitly; they do not serialize the raw snapshot or raw chart. Stored planet JSON is revalidated and rebuilt before detail responses. Renderer-only sign-midpoint placeholders cannot be presented as degrees because both rich hover cards and SVG precision titles are suppressed in reduced mode.

**Important remaining risk:** removing direct identifiers and exact birth inputs does **not** guarantee anonymisation. A viewer may recognize a rare astrological configuration, year and city, or connect it with existing knowledge. An initial attacker could also incrementally page records despite daily limits. A legal and threat review must decide whether this is pseudonymous personal data, whether the use is compatible with the original astrologer/client relationship, and whether further generalisation or exclusion of small locations is required.

## 4. City derivation and third parties

Publishing calls **OpenStreetMap Nominatim** reverse geocoding with the saved coordinates (or coordinates transiently derived via the existing geocoding path when absent):

- `format=jsonv2`, `addressdetails=1`, `layer=address`, `zoom=10`, bounded timeout and generic `CoffeeWithAstro/1.0` user agent.
- The application reads only structured `address.city`, then `town`, then `municipality`, plus `country`.
- `placeOfBirth`, `display_name`, road, suburb, neighbourhood, postcode, house, raw provider response and owner-entered free-text city are never used as the public city.
- If no supported structured locality and country exists, publication fails with no snapshot or audit event. Village-only results are not silently accepted by this implementation.
- Exact coordinates are not added to the snapshot and transient geocoding coordinates are discarded after city derivation.

**Third-party review:** precise coordinates are sent to an external geocoding provider at publication time. Confirm provider/operator, processing regions, logs and retention, contractual terms/rate limits, disclosures and international transfer implications. Do not infer a legal basis from this technical description alone.

## 5. Purpose, transparency and future consent changes

Version 1 consent is limited to Premium astrologer research with the exact disclosure matrix above. Widening the audience, adding exact birth date/time/coordinates/precision, adding life events, enabling export/bulk access or reusing the data for training, marketing or product analytics requires a product and legal reassessment. The code must not expose or reprocess old-version snapshots under materially wider terms without a new consent version and an explicit migration/re-consent decision.

## 6. Revocation and lifecycle

Implemented behavior:

- Owner DELETE is intentionally immediate and needs no extra confirmation, **regardless of profile, subscription tier or research flag state**.
- A GENERAL owner still sees Make private on the saved-chart list and can revoke while Research Lab is HIDDEN or DISABLED. No new publish action is offered in that state.
- Birth date, time, place or changed/cleared coordinates remove publication and its cache and write `AUTO_UNPUBLISH` in the same serializable transaction. The current public chart is re-read in the transaction to close a publish/edit race.
- Name-only edit does not auto-unpublish. The edit form visibly confirms any automatic revocation instead of silently navigating away.
- Kundli deletion cascades to its public snapshot. User deletion cascades through the existing kundli relation.
- Admin moderation deletion writes `ADMIN_UNPUBLISH`, remains available when HIDDEN, and requires named-entity confirmation.
- Concurrent repeated publish produces one snapshot and one event through the unique relation plus serializable conflict handling. Repeat owner delete is idempotent and adds no event for an already private chart.

## 7. Audit logs, identifiers and retention — **UNRESOLVED LAUNCH GATE**

### Data actually retained

`public_chart_events`: random event id, **userId**, **kundliId**, action, optional captionVersion, createdAt. It has no relational cascade so it can outlive a kundli/account deletion.

`research_view_logs`: random log id, **viewer userId**, kind (`list` or `detail`), optional **publicChartId**, createdAt. Used for per-viewer UTC-day caps and also has no cascade relation.

These identifiers are not returned by public Research APIs. Admin audit responses can expose them only through the admin role + second password session chain.

### Decisions required before launch

No deletion/anonymisation schedule is implemented for audit/view logs yet. Counsel and the product owner must decide and then schedule implementation and tests for:

- Why each event/log is retained, its legal basis, and whether it is necessary for consent evidence, abuse investigation, security or rate limiting.
- Proposed starting point for review (not a legal conclusion): rate-view logs expire after **30 days**; publish/unpublish audit events are deleted or irreversibly pseudonymised **90 days** after snapshot revocation/account erasure unless a documented legal hold applies.
- Account-erasure behavior, backups, legal holds, cross-border retention, access controls, deletion verification, and what irreversible pseudonymisation means for these ids.
- Whether `expiresAt` must be honored and how expiration affects both browsing and audit rights.

**Until this schedule and its implementation are resolved, Research Lab remains HIDDEN. This packet does not claim the proposed periods are lawful or appropriate.**

## 8. Access and misuse controls

- Server-side ASTROLOGER/PREMIUM checks, not UI-only hiding, with deleted-user sessions denied.
- Separate allow-listed count versus detail routes. Original chart/kundli owner-only reads never become public paths.
- Page size clamped to 1–50 (default 20), validated filters, stable cursor pages and no export/bulk/all route.
- Successful list views are capped at **300/user/UTC day**; successful detail views at **200/user/UTC day**. Count and log insertion run in a serializable transaction with bounded retries.
- Denied callers and unknown detail ids do not receive chart data. A subsequent detail read after revocation returns 404.
- Research and admin operations emit bounded Vercel Custom Metrics: operation and outcome only, no user/chart ids, addresses, birth data or other payload values. Local metrics are no-ops; production aggregation availability has not been verified.
- The stateless Chart Lab moment endpoint has no new rate limiter by existing authenticated-chart parity; this broader abuse gap is separately recorded in TASK-057.

**Review scraping, deanonymisation, shared-account and scripted-access risks, including whether stronger verification, lower limits, contractual terms or human moderation is required.**

## 9. Relevant legal/policy questions for counsel

Jurisdiction-specific analysis is outside this implementation. At minimum, assess relevant consent, purpose limitation, data-subject rights, security, retention, transparency, children/sensitive categories, profiling, international transfers and processor/vendor duties under laws applicable to the operator and users. The design examples previously noted include India's DPDP Act 2023 and GDPR where applicable; that is not a conclusion that either applies or that any test is satisfied.

Additional questions:

- Are astrological charts/birth details sensitive in any target jurisdiction or use context?
- Is research compatible with the purpose for which an astrologer originally collected client data?
- Is a PREMIUM gate a meaningful audience restriction for consent language, and how are account status changes handled?
- What consent/notice is required for a data subject who is not the account owner?
- Do residents/minors require exclusion, age assurance or a different consent path?
- Are the shared calculated placements themselves personal data on the facts of this service?
- What incident, complaint, takedown and data-subject request workflows are required around admin moderation?

## 10. Verification status and launch sign-off

Automated unit/integration coverage includes schema structure, city failures, hostile snapshot/response leaks, full access matrix, consent and publication races, lifecycle revoke, output allowlisting, filter/cursor validation, UTC quotas and retry, consent and admin dialogs, navigation, Command Palette, focus trap/restore/Escape/Arrow tabs, blur validation and reduced hover/SVG precision.

**Not verified in this environment:** migration 0021 on a real PostgreSQL database (Docker is unavailable); four real account roles with real Google OAuth; live Nominatim/provider results; desktop/mobile authenticated screenshots; real Premium expiry; production Vercel metrics aggregation. These are **not** marked passed and no production migration or launch flag change has been performed.

### Required sign-off (to be completed by owner/counsel)

- Legal reviewer name: ______________________________
- Organization / jurisdiction(s) reviewed: ______________________________
- Approved caption version/date: ______________________________
- Approved disclosure matrix or required changes: ______________________________
- Audit/view-log retention and deletion decision: ______________________________
- Vendor and international-transfer decision: ______________________________
- Required account-erasure/expiry behavior: ______________________________
- Abuse/scraping decision and launch conditions: ______________________________
- Database/browser acceptance owner/date: ______________________________
- Decision: **REJECTED / CHANGES REQUIRED / APPROVED FOR CONTROLLED LAUNCH** (circle one after review)
- Signature/date and linked approval reference: ______________________________
