# Chart Lab: practice chart (typed in plain text) and chart for any moment

Date: 2026-11-29. Status: DRAFT, revised after Prateek's clarification the same day. Not yet approved. Ledger entry: TASK-057 in `docs/tasks.md`.

## Intent
Every chart in the app is tied to a saved birth kundli. Prateek wants two new ways to see a chart, for both GENERAL and ASTROLOGER users. Neither gives predictions. They are for looking at where things sit.

1. **Practice chart, typed as a sentence.** The user writes what they want in plain text, for example "Aries ascendant, Moon in 2nd house, Rahu in 4th house", and gets the chart. No tedious pickers or dropdowns for every planet.
2. **Moment chart.** The user gives a date, time and place and gets the chart for that moment: planets by zodiac sign, house and nakshatra, and which dasha it is. Uses Prashna charts and simulating a past or future moment.

Both show the same summary: ascendant, Moon sign, the planets, and the dasha.

## Goals
- Practice chart from one text box. Understands normal phrasing and shows what it understood, live, as the user types.
- Moment chart from date, time and place, using the same Swiss Ephemeris engine as normal charts.
- One shared result view for both: chart (North or South Indian), ascendant, Moon sign and nakshatra, planet table (sign, house, nakshatra and pada, retrograde), and the dasha.
- Available to GENERAL and ASTROLOGER profiles. GENERAL sees plain-language labels, ASTROLOGER sees classical terms.
- Reuse the existing North/South chart renderers.

## Non-goals
- **No predictions, interpretations, rules-engine runs or AI readings** on either chart (decided by Prateek).
- No saving as a kundli in this task; the moment chart is a stateless view.
- Mobile app (follow-up task).
- Divisional charts, KP, and aspects in the first version.
- Grading a practice chart against a "right answer".

## Anti-goals
- The text box must never silently guess. If a phrase is not understood, or two phrases conflict, the user sees exactly which part and why, and the chart does not pretend otherwise.
- A practice or moment chart must not appear in Saved Charts or look like the user's birth chart.
- A wrong time zone silently moves the ascendant, so the moment chart always shows the place and the time zone it used.
- Two charts with the same inputs must give the same planets in the same signs (practice renderer, moment chart and a normal chart of the same data).
- No redirect loops: `/dashboard/chart` is astrologer-only today and Chart Lab must not depend on it.

## What exists today
- `POST /chart` takes a `kundli_id`; `generate_chart` reads the kundli row, geocodes, computes everything and caches it (`backend/app/services/chart_service.py`). There is no path from raw date, time and place.
- Charts render from `ChartData` / `ChartPlanet[]` (`frontend/types/chart.ts`) through `NorthIndianChart` and `SouthIndianChart`, which only display. House numbers come from the backend's chalit data, never re-derived on the client.
- The Vimshottari dasha is computed only in the backend (`compute_vimshottari_dasha(moon_longitude, birth_dt, utc_offset)` in `backend/app/astro/vedic.py`). The frontend only displays the tree (`DashaTimeline`). There is no frontend dasha calculation.
- `lib/moon-transit-engine.ts` has planet positions for any date in the browser but no ascendant and is an approximation, so the moment chart uses the backend.
- Profiles and flags: `lib/user-profile.ts` `PROFILE_PAGES` classifies pages `astrologer` / `general` / `both`; `lib/feature-flags.ts` gates UI only (modes FREE / PREMIUM / DISABLED / HIDDEN).
- `POST /geocode` and `/api/places` resolve a place name to coordinates.

## Approaches considered

**Practice chart: how plain text becomes a chart**
1. **Rule-based parser in the browser (chosen as recommendation, awaiting Prateek's pick).** A small grammar over a fixed vocabulary: signs (English and Sanskrit), planets (including Surya, Chandra, Mangal, Budh, Guru, Shukra, Shani), ascendant words (ascendant, lagna, rising, asc), house phrases (2nd house, house 2, second), nakshatra names, optional degrees and "retrograde". Instant, free, works offline, gives the same answer every time, and is unit-testable. The cost is that it only understands phrasing we have planned for. This is mitigated by a live "what I understood" preview, highlighted unrecognised text, and clickable example sentences.
2. **AI parsing through the existing assistant.** Understands anything, but costs credits, adds latency, can be different on each run, and can mishear a placement without telling anyone. Not recommended for the main path.
3. **Rule-based first, AI as a fallback** for text the parser cannot read. Possible later upgrade; not part of this task.

**Moment chart**
Stateless backend entry point that takes date, time and place and returns a chart in the existing `ChartResponse` shape. Chosen because Prateek ruled out predictions, so nothing needs a saved kundli. (Saving as a flagged kundli, to unlock predictions, was considered and dropped from this task.)

## Design

### Page and navigation
- New dashboard page `/dashboard/chart-lab` with two tabs, **Practice** and **Moment**. Registered in `PROFILE_PAGES` as `both`, and added to the nav and command palette through the same registry. The name "Chart Lab" is a working title.
- Optional feature flag `chart_lab`, default FREE.

### Practice tab (client-side)
- One multi-line text box, with 3 or 4 clickable example sentences underneath. The chart updates as the user types (debounced).
- **Sentences it should understand** (examples, not an exhaustive list):
  - "Aries ascendant, Moon in 2nd house, Rahu in 4th house"
  - "Leo lagna. Sun and Mercury in 10th. Saturn in Libra, retrograde"
  - "Moon in Rohini", "Jupiter 15 degrees Cancer", "Mangal in 7th, Shani in 3rd"
  - Word order is free ("4th house Rahu"), several planets can share a clause ("Sun and Mercury in 10th"), and clauses are split on commas, "and", "with", semicolons and new lines.
- **Rules:**
  - Houses are whole-sign, counted from the ascendant. "Aries ascendant, Moon in 2nd house" means Moon in Taurus.
  - Placing by house needs an ascendant. If it is missing, the preview says "Tell me the ascendant (for example 'Aries ascendant')" instead of guessing. Placing by sign works without one.
  - Rahu and Ketu are always opposite. Naming one places the other; naming both inconsistently is flagged as a conflict.
  - A planet named twice with different places is a conflict, shown to the user, not resolved silently.
  - **Planets not mentioned stay unplaced** and are listed under the chart ("Not placed yet: Sun, Mars..."). The user can add them by typing more, or type "fill the rest" to place them in a typical, valid arrangement. (Awaiting Prateek's confirmation, see Open decisions.)
  - Optional extras the parser accepts: a degree ("15 degrees"), a nakshatra and pada, "retrograde". A planet without a degree is shown at sign level.
- **"What I understood" panel:** one chip per recognised placement (for example "Moon, Taurus, house 2"), with a red note on anything not understood, quoting the exact words.
- **Dasha for a practice chart:** the dasha needs the Moon's nakshatra. If the text gives the Moon a nakshatra, or a degree, the panel shows the first Mahadasha lord, its balance and the order of the following Mahadashas with their lengths. If it gives only a sign or house, the panel says "Add the Moon's nakshatra (for example 'Moon in Rohini') to see the dasha". With a nakshatra but no degree, it assumes the middle of the nakshatra and labels the balance "approximate". A practice chart has no birth date, so the dasha is shown as an order and lengths without calendar dates. How the dasha math gets into the browser (a small TypeScript port checked against backend fixtures, or a pure backend helper) is left to the builder.
- Implementation shape: a pure parser module in `frontend/lib/` returning `{ placements, conflicts, unrecognised, missing }`, and a second pure helper that turns placements into `ChartPlanet[]` for the existing renderers. No network call for the chart itself.

### Moment tab (backend)
- Inputs: date, time, place (existing search), and a visible time-zone line showing what was resolved from the place and the date (editable). A "Now, here" shortcut.
- New stateless endpoint (name left to the builder, for example `POST /chart/moment`), authentication required. It refactors the compute core of `generate_chart` so it takes date, time and coordinates instead of a kundli row, then returns the existing `ChartResponse` shape with the Vimshottari tree, so the frontend renderers and `DashaTimeline` work unchanged. It reuses `_civil_to_utc` for historical daylight-saving handling. Nothing is stored in Saved Charts.
- **"Which dasha it is":** the chart is read as if someone were born at that moment, so the dasha is the one the Moon's nakshatra at that moment implies (first Mahadasha lord, balance, and the sequence after). Whether Prateek instead wants the dasha running on that date for an existing saved kundli is an open decision.

### Shared result view
- A North/South toggle with the chart, then a summary: ascendant sign, Moon sign and nakshatra, a planet table (sign, house, nakshatra and pada, retrograde), and the dasha block. Practice and Moment use the same component.

### GENERAL vs ASTROLOGER
- Same page and data. GENERAL gets plain labels with short tooltips ("Rising sign (Ascendant)", "House 7: partnerships"); ASTROLOGER gets Lagna, Bhava, nakshatra and pada. The label set comes from the profile in `ProfileProvider`. This is a deliberate exception to GENERAL users not seeing deep charts today, and the plain wording is what makes it safe.

## Risks
- **Time zone and daylight saving** for historical or far-future dates are the most likely cause of a wrong ascendant. The moment path must reuse the existing conversion and show its result.
- **Refactoring `generate_chart`** touches the core chart path used by everything. Existing backend chart tests must keep passing unchanged.
- **Parser coverage:** people will type things we did not plan for. The preview and highlighting are the safety net; the first release should be tried on a list of real sentences from Prateek before it ships.
- **Ephemeris range:** the files in `backend/ephe` may not cover very distant years; the moment tab should say so instead of failing.
- **Abuse and cost:** a stateless backend endpoint is easy to hammer. It needs the same rate limiting as other authenticated chart calls (to be checked).

## Testing and verification (outline)
- Parser unit tests: every example sentence above, Sanskrit names, word order, "and"/"with" lists, missing ascendant, Rahu/Ketu conflicts, duplicate planets, nakshatra and degree, unrecognised words, empty input.
- Placement helper: houses from the ascendant for all 12 ascendants, wrap-around (for example 10th house from Sagittarius).
- Dasha: practice dasha agrees with the backend's `compute_vimshottari_dasha` on fixtures for several nakshatras and degrees.
- Backend: the moment endpoint returns the same D1 and dasha as a saved kundli with identical data, DST edge cases, invalid input, auth required.
- Browser check at 1360 px and 390 px in both themes, for both profiles.

## Open decisions
1. **Plain-text parsing approach.** Rule-based in the browser (recommended) versus AI-assisted. See Approaches.
2. **Planets you do not mention.** Default is to leave them unplaced, with a "fill the rest" phrase that places them in a typical valid arrangement. Prateek's note ended mid-sentence ("such that other planets"), so this needs his confirmation.
3. **Meaning of "which dasha" for a moment chart.** Default is the birth-style dasha implied by the Moon at that moment. The alternative is the running dasha of a chosen saved kundli on that date.
4. **Saving and sharing.** Can a practice chart be saved or shared as a link? Default for now: neither.
5. **Tier gating.** Free behind the `chart_lab` flag, or Premium for the moment chart. Default: free.

## Left to the builder
- The exact parser grammar and word lists, and how errors are phrased.
- Where the dasha math lives for the practice chart.
- Endpoint naming and the exact refactor of `generate_chart`.
- Layout of the result view on phones.
