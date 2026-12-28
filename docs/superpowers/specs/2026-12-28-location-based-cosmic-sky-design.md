# Location-based Cosmic Sky — physical sky overhead

**Date:** 2026-12-28
**Task:** TASK-076
**Status:** APPROVED BY PRATEEK ON 2026-12-28
**Decision already made by Prateek:** use the **physical sky overhead** approach, not a city-based Lagna/house chart. The full design, including the reviewer follow-ups resolved below, was approved on 2026-12-28.

## Intent

Let a signed-out visitor choose a city, state, country or free-form place and see which classical physical bodies are above that location's horizon at the same instant shown by the existing Live Sky section. The new result is observer-local astronomy. It must not pretend that geocentric zodiac positions change with the selected city.

The existing section already gives visitors date-scrubbable geocentric rashi/nakshatra positions and a Moon card. This addition answers a different question: "where are the physical bodies in the sky from this place right now?"

## Goals

- Preserve all current geocentric orrery, graha-list, Moon-card, scrubber and fallback behavior.
- Add manual place search and an explicit resolved-place choice; no geolocation permission or account is required.
- Use that place's coordinates and one shared UTC instant to return local true altitude, compass azimuth and above/below-horizon state for the Sun, Moon, Mercury, Venus, Mars, Jupiter and Saturn.
- Show an unambiguous place, instant and timezone alongside the observer-local results.
- Validate transformations and representative observer-local results independently and across timezone, hemisphere and high-latitude cases.
- Keep the public place-search/provider path bounded, understandable and compliant with its provider's policies before production.

## Non-goals and anti-goals

- No Lagna, house system, natal kundli or astrological interpretation is added by this task.
- No changes to the existing nine-graha geocentric orrery: Rahu and Ketu remain there, but are not physical bodies in the local-altitude table.
- No photographic sky, stars/constellation map, planetarium camera, weather integration, clouds, light-pollution model, twilight/visibility prediction, or claim that "above horizon" means observable.
- No browser GPS, saved birth location, account linkage, public location URL, analytics identifier or mobile-app work.
- No live request on each keystroke and no unrestricted public proxy to Nominatim.
- No apparent/refraction-adjusted altitude used as the horizon-state truth.
- No deploy, commit, push, provider replacement or creative redesign merely from this document's approval.

## Approaches considered

### 1. Observer-local horizontal coordinates — selected

Keep the geocentric astrology module and add a separate local-horizon panel. The backend uses Swiss Ephemeris for topocentric equatorial coordinates and horizontal conversion, returning true altitude and conventional compass direction. This provides genuine city-dependent physical astronomy while leaving existing rashi/nakshatra facts intact.

Trade-off: a small public place-search flow, an observer-local backend endpoint and timezone/reference verification are required. A numerical list is deliberately smaller than a full planetarium and fits the existing card layout.

### 2. City-based astrological chart — rejected for this task

Calculate a location-specific Lagna/houses and local-time astrology. The backend already has parts of this machinery, but this is chart interpretation, not the physical-sky experience Prateek selected. It could be a separately scoped task later.

### 3. Local place/clock label only — rejected

Display a selected place and local timestamps without new observer-local celestial calculations. This would personalize presentation while leaving the same global facts underneath, so it does not deliver the chosen physical-sky behavior.

## Experience

### Initial state

The current Live Sky module remains visible and usable without a location. Its heading/copy is adjusted so the existing orrery is described as **geocentric**, rather than implying that its zodiac wheel is literally overhead for every visitor.

A new compact card below the orrery/scrubber starts with an explanation and no invented location:

> **The sky over your chosen place**<br>
> Enter a city, state or country to see which physical planets are above its horizon. Global rashi and nakshatra positions do not change with place.

No place is guessed from an IP address, account, browser setting or marketing default.

### Find and choose a place

The form has a visible `City, state or country` label, free-text input and a verb-first button such as **Find places**. Submission is explicit, not per-keystroke autocomplete. A query is trimmed and bounded in length. Up to five validated candidates are shown with resolved labels; the visitor activates one to use it.

- Empty/too-short input has inline validation and no upstream call.
- Multiple candidates remain distinguishable instead of silently taking result zero.
- No results, provider unavailable, timeout and upstream throttling have separate recovery copy. The existing global sky remains usable throughout.
- Queries and candidate data are held in component state only. They are not placed in the public URL or saved as a kundli/account value.
- Helper text discloses that submitted place searches use OpenStreetMap Nominatim. Do not claim a query was never processed or remotely transmitted.
- Existing signed-in `LocationAutocomplete` and `/api/places` behavior remain unchanged; this task does not widen their authentication boundary.

### Selected local-sky card

After selection, the card shows:

```text
Sky at Bengaluru, Karnataka, India
Observer: 12.9716° N, 77.5946° E
28 Dec 2026 · 17:42 IST · Asia/Kolkata

Sun       18.2° above horizon · WSW (247.5°)
Moon      Below horizon · NE (52.1°)
Mercury    8.4° above horizon · WSW (244.0°)
…
```

The values above illustrate the information layout only; they are **not astronomical fixtures** and must not be copied as expected results.

Every selected result displays its rounded observer coordinates. The heading is **Sky at**, not a claim that administrative areas share one sky. For a state, country or other administrative-area match, add **Provider representative point; not representative of the entire region**. The provider's normalized place category (`locality`, `administrative-area` or a conservative `other`) is returned with the candidate; broad/unknown types must not be presented as a precise city center. The exact text layout is a builder choice, but the qualifier and coordinates are required.

Each of the seven physical-body rows includes a body name, text horizon state, one-decimal signed true altitude and compass bearing. A 16-point compass label accompanies the numeric bearing; direction never relies on color alone. Below the table:

> Geometric altitude with no weather/refraction adjustment. Above the horizon does not guarantee visibility in daylight, clouds or light pollution. Rahu and Ketu are orbital nodes, not physical objects in this view.

A later bullet/graphic refinement is a builder choice only if it remains readable at phone width and accessible without motion.

### Shared instant, updates and races

The observer-local card consumes the exact same `Date` as `buildLiveSky(date)`. Scrubbing therefore keeps the global orrery and local panel on the same UTC instant, while changing place never mutates the existing geocentric calculation.

- Live mode refreshes no more often than the existing 60-second clock, only after a place is chosen and while the section is visible/active. Background-tab behavior remains paused.
- A scrub pause/back-to-today retains the same contract as the existing date hook.
- Fetch local positions on a committed scrub value or a short builder-chosen debounce, never one backend request per animation frame. Slider visual updates must not wait on the network.
- Cancel or supersede older requests. A slower old response must never overwrite a newer instant or place.
- Loading labels identify the selected place/time being updated; no fabricated zero-altitude rows appear as loading placeholders.
- Keep prior displayed rows only with an explicit **Updating…** marker for the same place. Clear them when changing place until a valid response arrives rather than attributing one city's results to another.
- A failed calculation request leaves the global sky working, reports recovery and never substitutes client-side estimates as if they were verified backend results.

The observer-local card formats its explicit date/time in the selected place's timezone, not silently in the browser's zone. Existing global-card timestamps do not change merely because a local place was selected; a label must distinguish any deliberately common timestamp presentation.

## API and ownership boundary

New same-origin Next routes and dedicated FastAPI routes are proposed:

- `POST /api/sky/places/search` → backend `POST /sky/places/search`
  - Input: bounded trimmed `query` only.
  - Output: at most five `{label, latitude, longitude, placeKind}` candidates. `placeKind` is a small validated enum (`locality`, `administrative-area`, `other`), not arbitrary provider metadata.
- `POST /api/sky/overhead` → backend `POST /sky/overhead`
  - Input: an ISO timestamp with an explicit UTC offset, finite latitude in `[-90, 90]`, finite longitude in `[-180, 180]`.
  - Normalize the instant to UTC. Apply a reasonable supported date range covering current use and scrubbed one-year exploration; reject arbitrary years outside it.
  - Output: `asOf` in UTC, `timeZoneName` or `null`, `timeDisplayBasis` (`selected-place` or `utc-fallback`), `altitudeModel: geometric-sea-level`, and seven rows `{body, trueAltitudeDeg, azimuthDeg, aboveHorizon}`.

Names are illustrative interface labels to be finalized in the implementation plan, not a reason to support anonymous kundli/chart APIs. These calls carry no account identifiers, birth data, chart IDs, cookies forwarded to the backend or AI prompts. POST prevents selected coordinates from being placed in the request URL.

The proxy validates the small request shape, returns bounded stable errors and does not log the query, coordinates, body or arbitrary provider exception. Untrusted provider labels render only as escaped React text. Existing backend `/geocode` behavior remains backward compatible.

## Calculation contract

Use the backend's installed **pyswisseph 20230604** and a dedicated horizontal-sky module. Do not derive physical altitude from the browser's sidereal-only longitude approximation.

For each instant and selected observer:

1. Use sea-level observer altitude because Nominatim's selected candidate provides no elevation. Return that model explicitly.
2. Set Swiss Ephemeris topocentric parameters and calculate the seven supported physical bodies in equatorial coordinates, with topocentric and Swiss Ephemeris flags. Do not apply a sidereal ayanamsa to equatorial coordinates used for horizon conversion.
3. Convert equatorial coordinates with `swe.azalt`/`EQU2HOR`, using the input UTC Julian day and observer `(longitude east-positive, latitude north-positive, sea-level altitude)`. True altitude is the geometric value used in the response and for `trueAltitudeDeg > 0` vs below-horizon state.
4. Swiss Ephemeris's legacy azimuth convention is not presented directly as a compass bearing. Convert to **north 0°, clockwise through east 90°, south 180°, west 270°**, normalized to `[0, 360)`. An execution-time plan correction on 2026-12-28 verified the installed `azalt` cardinal sweep: raw south 0°, west 90°, north 180°, east 270°, so `swiss_azimuth_to_compass(raw) = (180 + raw) % 360`. Raw `-10 → 170°` and raw `361 → 181°`; the previously proposed `(180 - raw) % 360` incorrectly reflected east/west. Cardinal/hemisphere reference tests are mandatory.
5. `set_topo` is process-global state. Serialize the set-plus-topocentric-calculation sequence inside each backend process so concurrent requests for different cities cannot mix observers. Do not trust a module-level selected observer across requests without that guard.
6. Preserve sufficient numeric precision in calculations; round only at presentation. Use finite-number validation and normalize negative-zero presentation.
7. Pressure/temperature estimates may be supplied to the conversion API, but apparent altitude is not used for the status or headline altitude. No meteorological visibility interpretation is made.

Calculation failures produce a controlled server/client error; they never turn every row into zero degrees or default a different city.

## Timezone contract

Resolve coordinates to an IANA timezone with the existing `timezonefinder` approach and use standard `zoneinfo` rules. Sky geometry uses absolute UTC and does not depend on the political timezone.

If no IANA zone can be resolved, the geometric calculation may still succeed. Return `timeZoneName: null`, format the local card's absolute time in UTC and show an explicit **Local timezone unavailable; displaying UTC** notice. Do not silently substitute a longitude-derived civil clock or the visitor's zone. A timezone lookup failure must not be written with place/coordinate/raw exception payloads.

## Public place provider and abuse controls

Reuse the existing Nominatim integration rather than introducing a second map vendor. Extend behind a shared, tested backend helper to return bounded multi-candidate results for this feature; the current single-result `/geocode` API remains intact.

Minimum controls:

- Explicit form submission only; Nominatim's public-service policy prohibits client autocomplete.
- Upstream timeout, a fixed maximum of five results, no arbitrary upstream URL/options supplied by clients, and strict parsed-response limits.
- Uses the **existing shared PostgreSQL database** for an atomic outbound budget reservation and short-lived normalized-query result cache. A singleton budget row must reserve the next permitted provider time transactionally; independent processes cannot rely on in-memory clocks or counters. All new public-sky timestamps use timezone-bearing precision-3 UTC representation consistently across Prisma (`@db.Timestamptz(3)`), migration DDL and SQLAlchemy—not timezone-aware ORM metadata over timezone-naive storage. A real-Postgres migration/concurrency check is a required verification step.
- The repository has a one-process-per-container Uvicorn command, but Cloud Run allows multiple instances and no Railway replica guarantee is recorded. Do not assume a single backend instance. If the shared database is unavailable for an uncached query, fail closed with a temporary lookup-unavailable error rather than bypassing the provider gate.
- The shared reservation has bounded wait/fail-fast behavior rather than an unbounded queue. Provider errors never create tight retry loops. Cached results need expiry and must not allow stale coordinates to be represented as freshly verified.
- Add bounded per-client throttling for both public search and calculation routes, with a normal `429`/`Retry-After` path and accessible backoff copy. Exact small limits are decided in the plan and covered by abuse tests; fair-use global gating alone is not sufficient because one anonymous caller could monopolize unique searches.
- Trust forwarded client-IP headers only through a deployment-specific, documented proxy-hop rule verified against the actual host; otherwise use the trusted direct peer/global fallback and never an arbitrary spoofed `X-Forwarded-For`. Keep any abuse bucket short-lived, store/log no raw IP in application records and do not turn it into product analytics identity.
- Neither proxy reveals upstream credentials or turns into a general-purpose fetch endpoint. Rate/provider failures are not disguised as "place not found". CAPTCHA, a new WAF vendor or paid infrastructure is outside scope unless returned to Prateek for a separate decision.

Caching is operational public place data, not account storage or analytics. Use a short builder-selected TTL and a hash of the normalized query as its lookup key so raw search text is not written into the shared cache. The hash is not presented as anonymization. Ordinary success/failure records must not contain raw query text, coordinates or client IP.

## Accessibility and responsive behavior

- Real label, submit control and named candidate selection; full keyboard operation and visible focus.
- Announce search/error/loading results without stealing input focus.
- Table/list labels include units and text state. Direction/state never use only hue, opacity, glyph or elevation.
- The numerical list works at 375px with no horizontal page overflow and remains usable at 1280px.
- Existing reduced-motion/no-WebGL SVG fallback remains intact. This feature adds no required animation.

## Verification and acceptance criteria

### Independent numerical checks

- Pure conversion tests use independently hand-computable equatorial/hour-angle cases: known east/west horizon crossings, a south culmination away from the zenith, and azimuth wrap at north. These guard against accidentally displaying Swiss's raw south-west convention as a compass bearing.
- Fixture generation/checks must not invoke the production horizontal-sky function and write its own output back as proof. Record fixed reference inputs and expected values, their source/method, versions and tolerances.
- Use **Astropy as a verification-only independent reference**, in an isolated tooling environment, not as a production dependency or required normal-suite dependency. Read its installed-version documentation before writing the generator. Its documented `AltAz` observer location/time and `pressure=0` setting disable refraction; it uses azimuth eastward from north, matching the UI contract.
- Pin and record the exact verification-library version, UTC timestamps, observer coordinates/sea-level height, ephemeris/time-scale settings and the generated artifacts. Compare **body-center** positions with refraction disabled, not solar/lunar limbs, apparent refracted elevation or a generic horizon claim. If topocentric/body-center semantics cannot be matched for a body, stop and resolve the convention instead of inventing agreement.
- Compare Bengaluru, London and a high-latitude location at fixed UTC seconds for the Sun and Moon, at least one other planet and at least one below-horizon case. Initial numerical tolerance is **0.25° absolute altitude difference and 0.25° circular azimuth difference**. Do not compare azimuth when altitude magnitude is at least 89°, where a tiny position change can make bearing undefined/unstable. Convert and validate timestamps before comparison rather than widening tolerances for accidental UTC/local-time confusion.
- Record any discrepancy and investigate it. A tolerance may only be revised against a documented reference-convention/numerical reason, not to make unexamined output pass. Persist the independently generated fixed expected values for repeatable suite checks; normal tests remain offline.
- Same-instant/different-place results differ appropriately; same-place/same-instant repeat calls agree within tolerance. A same-place sidereal-mode change elsewhere in the app cannot affect physical horizontal output.
- Tests cover timezone fallback, concurrency isolation of the topocentric observer, date/latitude/longitude validation, zero/north wrapping and high-latitude behavior without requiring a sunrise/sunset event.

### Service and UI tests

- Backend tests mock upstream place responses; no real provider/network use in the normal suite. Verify bounded results, locality/administrative-area classification, no-result vs provider failure, cache/gate fail-closed behavior, per-client `Retry-After`, trusted-proxy/spoofed-header handling and no sensitive/raw response logging. A throwaway real-Postgres test proves two independent connections cannot reserve the same next-provider time.
- Next proxy tests cover success, validation, thrown fetch, bounded provider failures and preservation of existing authenticated `/api/places` behavior.
- Frontend tests cover empty/search/candidate/no-results/error states, resolved-place display, fetched seven rows, loading and no stale-response races, scrub/live behavior, timezone fallback and no global-position mutation.
- Run targeted suites and then the full backend and frontend Jest/TypeScript suites. Report pre-existing failures separately rather than declaring blanket green.
- Browser-check both themes and desktop/phone widths, keyboard place selection, error recovery, current/scrubbed instant, reduced-motion fallback and console/network cleanliness. Use a fixture/mock for reproducible verification, followed by a real local FastAPI calculation smoke test independent of the external place provider.

### Feature acceptance

- [ ] A signed-out visitor can explicitly find and choose a city/state/country without GPS or login.
- [ ] The resolved place, representative-point coordinates/qualifier, shared instant and timezone/time-display basis are unambiguous.
- [ ] All seven physical bodies have independently checked true altitude, compass bearing and text horizon state for the chosen observer/instant.
- [ ] No Rahu/Ketu physical visibility claim and no apparent/weather visibility claim is made.
- [ ] The existing global rashi/nakshatra orrery, Moon card and scrubber remain correct and consistent with the local panel's instant.
- [ ] Changing city cannot silently change global zodiac facts, reuse one city's results as another's, or mix observers in concurrent calls.
- [ ] Provider failures, no results, calculation failures, timezone fallback and stale responses have explicit tested behavior; the global sky keeps working.
- [ ] The shared PostgreSQL provider gate/caching migration and cross-connection reservation are verified, per-client throttling is exercised, and the actual deployment's trusted-proxy behavior is checked before declaring it production-ready.
- [ ] Numerical reference evidence, test counts and real-browser/local-backend verification are recorded in `docs/tasks.md` under TASK-076.

**Done when:** the above acceptance criteria and numerical/browser evidence are recorded in TASK-076, with remaining environment limits disclosed honestly. No publishing/deploy is included without separate explicit authorization.

## Builder latitude

The builder can settle internal module/component names, compact card composition, loading announcement wording, exact debounce/cache durations within these constraints, test organization and numerical response rounding. Changes to search-provider policy, the selected physical-sky scope, automatic geolocation, planetary body set, refraction/horizon definition, persistence or public API surface require revisiting this design.
