# Chart Lab: practice chart (typed in plain text) and chart for any moment

Date: 2026-11-29. Status: DRAFT, revised twice after Prateek's clarifications the same day (no predictions; "fill the rest"; dasha from the Moon; saving through the existing kundli rules; only moment charts are savable, practice charts are shared by copying). No open questions remain. **Approved by Prateek 2026-11-29.** Implementation plan: `docs/superpowers/plans/2026-11-29-chart-lab.md`. Ledger entry: TASK-057 in `docs/tasks.md`.

## Intent
Every chart in the app is tied to a saved birth kundli. Prateek wants two new ways to see a chart, for both GENERAL and ASTROLOGER users. Neither gives predictions. They are for looking at where things sit.

1. **Practice chart, typed as a sentence.** The user writes what they want in plain text, for example "Aries ascendant, Moon in 2nd house, Rahu in 4th house", and gets the chart. No tedious pickers or dropdowns for every planet.
2. **Moment chart.** The user gives a date, time and place and gets the chart for that moment: planets by zodiac sign, house and nakshatra, and which dasha it is. Uses Prashna charts and simulating a past or future moment.

Both show the same summary: ascendant, Moon sign, the planets, and the dasha.

Once a chart is made, the user can **save it**. This is the reason Chart Lab lives inside the login area. Saving follows the existing kundli rules, including the free versus Premium limit.

## Goals
- Practice chart from one text box. Understands normal phrasing and shows what it understood, live, as the user types.
- Moment chart from date, time and place, using the same Swiss Ephemeris engine as normal charts.
- One shared result view for both: chart (North or South Indian), ascendant, Moon sign and nakshatra, planet table (sign, house, nakshatra and pada, retrograde), and the dasha.
- Available to GENERAL and ASTROLOGER profiles. GENERAL sees plain-language labels, ASTROLOGER sees classical terms.
- Reuse the existing North/South chart renderers.
- A **Save** option on a finished chart, using the existing kundli save path and its existing free-tier limit. No new limit, no new rule.

## Non-goals
- **No predictions, interpretations, rules-engine runs or AI readings inside Chart Lab** on either chart (decided by Prateek). A moment chart that the user saves becomes an ordinary kundli, and whatever the app already offers for kundlis applies to it there, unchanged.
- No new database table or schema change for saving a moment chart.
- No saving of practice charts (decided by Prateek); they can be copied or shared as a link only.
- No new tier rules. Chart Lab has no limit of its own; only saving is limited, by the existing kundli rule.
- Mobile app (follow-up task).
- Divisional charts, KP, and aspects in the first version.
- Grading a practice chart against a "right answer".

## Anti-goals
- The text box must never silently guess. If a phrase is not understood, or two phrases conflict, the user sees exactly which part and why, and the chart does not pretend otherwise.
- Nothing reaches Saved Charts unless the user clicks Save. Opening, editing or leaving a chart saves nothing.
- Saving must never bypass or double-count the kundli limit: one click makes one kundli, and the free-tier cap applies exactly as it does on the normal "new kundli" form.
- A wrong time zone silently moves the ascendant, so the moment chart always shows the place and the time zone it used.
- Two charts with the same inputs must give the same planets in the same signs (practice renderer, moment chart and a normal chart of the same data).
- No redirect loops: `/dashboard/chart` is astrologer-only today and Chart Lab must not depend on it.

## What exists today
- A `Kundli` row requires a name, date of birth, time of birth and place of birth (`frontend/prisma/schema.prisma`). `POST /api/kundli` creates one, and caps free-tier users at the admin-configurable `maxFreeKundlis` (default 5), answering `403 kundli_limit_reached` when the cap is hit. The kundli form and list pages already show the "n / limit free charts used" counter and the upgrade prompt.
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
Chosen: view first, save on request. A stateless backend entry point takes date, time and place and returns a chart in the existing `ChartResponse` shape. A **Save** button then creates an ordinary kundli with those same birth details through the existing `POST /api/kundli`, so the existing limit applies with no new code for it. Rejected: saving automatically (clutters Saved Charts and burns the free limit on every look), and a separate "saved moments" table (a second place for charts to live, with its own limit to define).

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
  - **Planets not mentioned stay unplaced** and are listed under the chart ("Not placed yet: Sun, Mars..."). The user can add them by typing more, or type **"fill the rest"** (confirmed by Prateek) to place every unplaced planet in a valid arrangement. Also available as a button next to the list.
  - **What "valid" means for fill the rest:** it never moves a planet the user placed; Rahu and Ketu are opposite; Mercury lands in the Sun's sign or one sign either side; Venus lands within two signs of the Sun; everything else is free. Each use gives a different arrangement, and "fill the rest" again reshuffles only the planets it filled. Whether the arrangement is random or seeded is left to the builder.
  - Optional extras the parser accepts: a degree ("15 degrees"), a nakshatra and pada, "retrograde". A planet without a degree is shown at sign level.
- **"What I understood" panel:** one chip per recognised placement (for example "Moon, Taurus, house 2"), with a red note on anything not understood, quoting the exact words.
- **Dasha for a practice chart:** the dasha needs the Moon's nakshatra. If the text gives the Moon a nakshatra, or a degree, the panel shows the first Mahadasha lord, its balance and the order of the following Mahadashas with their lengths. If it gives only a sign or house, the panel says "Add the Moon's nakshatra (for example 'Moon in Rohini') to see the dasha". With a nakshatra but no degree, it assumes the middle of the nakshatra and labels the balance "approximate". A practice chart has no birth date, so the dasha is shown as an order and lengths without calendar dates. How the dasha math gets into the browser (a small TypeScript port checked against backend fixtures, or a pure backend helper) is left to the builder.
- Implementation shape: a pure parser module in `frontend/lib/` returning `{ placements, conflicts, unrecognised, missing }`, and a second pure helper that turns placements into `ChartPlanet[]` for the existing renderers. No network call for the chart itself.

### Moment tab (backend)
- Inputs: date, time, place (existing search), and a visible **read-only** time-zone line showing the IANA zone resolved from the coordinates and date (`ChartResponse.birth_timezone`). A "Now, here" shortcut. There is no time-zone override in version 1: the stateless moment endpoint and the existing kundli-save path both resolve the same zone from coordinates, so overriding only the preview could make the saved chart differ. A future override needs one shared input contract for both paths rather than an editable display.
- New stateless endpoint (name left to the builder, for example `POST /chart/moment`), authentication required. It refactors the compute core of `generate_chart` so it takes date, time and coordinates instead of a kundli row, then returns the existing `ChartResponse` shape with the Vimshottari tree, so the frontend renderers and `DashaTimeline` work unchanged. It reuses `_civil_to_utc` for historical daylight-saving handling. The endpoint stores nothing; saving is a separate, explicit step (see Saving).
- **"Which dasha it is" (decided by Prateek):** the chart is read as if someone were born at that moment, so the dasha is the one the Moon's nakshatra at that moment implies: first Mahadasha lord, its balance, and the sequence after. It has nothing to do with any saved kundli, and no kundli is asked for or read.

### Saving (new, decided by Prateek)
- After a chart is made, a **Save** button appears. Chart Lab sits inside the login area for this reason.
- **Moment chart:** Save opens a small name field, prefilled with something like "Moment: 12 Mar 2031, 06:30, Mumbai" and editable, then calls the existing `POST /api/kundli` with the moment's date, time and place (the coordinates already resolved for the chart are reused, no second geocode). The result is an ordinary kundli. After saving, the button becomes "Open saved chart", which stops double saves.
- **Existing rule, unchanged:** a free user is capped at the admin-configured `maxFreeKundlis` and gets `kundli_limit_reached`; a Premium user is not. When the cap is hit, the same upgrade prompt as the normal new-kundli form is shown. The "n / limit free charts used" counter is shown next to the Save button for free users so the limit is not a surprise.
- No schema change, no new column and no flag: a saved moment chart looks like any other kundli. Because a saved kundli is a normal kundli, the rest of the app treats it as one (including what GENERAL and ASTROLOGER users can open for a kundli today).
- **Practice chart (decided by Prateek): not savable.** A kundli needs a real date, time and place of birth, and a practice chart has none, so the Practice tab has no Save button. Instead it has **Copy text** and **Copy link**. The link carries only the typed sentence in the address (for example `/dashboard/chart-lab?practice=...`), and opening it, while signed in, fills the text box and draws the chart. Nothing is stored on the server, and the sentence contains no personal data. A signed-out visitor who opens the link is sent to sign in first and then returned to it.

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
- **Saved moment charts look like birth charts.** The kundli list will show them next to real people's charts, and a kundli has no "kind" field. The prefilled "Moment: ..." name is the only marker; if that proves confusing, a kind field is a separate change, not part of this task.
- **Existing limit is checked on save, not before.** `POST /api/kundli` decides at the moment of saving, so the user can build a chart and then be blocked. The counter and prompt beside the Save button are there to soften that.

## Testing and verification (outline)
- Parser unit tests: every example sentence above, Sanskrit names, word order, "and"/"with" lists, missing ascendant, Rahu/Ketu conflicts, duplicate planets, nakshatra and degree, unrecognised words, empty input.
- Placement helper: houses from the ascendant for all 12 ascendants, wrap-around (for example 10th house from Sagittarius).
- Dasha: practice dasha agrees with the backend's `compute_vimshottari_dasha` on fixtures for several nakshatras and degrees.
- Backend: the moment endpoint returns the same D1 and dasha as a saved kundli with identical data, DST edge cases, invalid input, auth required.
- Fill the rest: never moves placed planets, Rahu/Ketu opposite, Mercury and Venus within their limits, repeat use reshuffles only filled planets.
- Practice sharing: the Practice tab shows no Save button; Copy link produces a link that, once opened while signed in, reproduces the same chart from the sentence; a sentence with odd characters or a very long sentence survives the round trip or is refused with a message.
- Saving: a free user under the limit saves and the kundli exists with the right date, time and place; at the limit the existing `kundli_limit_reached` prompt appears and nothing is created; a Premium user is not blocked; a second click does not create a second kundli.
- Browser check at 1360 px and 390 px in both themes, for both profiles.

## Open decisions
**Decided by Prateek (2026-11-29):** no predictions in Chart Lab; unmentioned planets stay unplaced with a "fill the rest" option; the moment chart's dasha is the one the Moon implies at that moment, with nothing tied to saved kundlis; a finished chart can be saved, under the existing free versus Premium kundli rule.

Also decided (2026-11-29): **only moment charts are savable.** A practice chart has no birth data, so it cannot be a kundli; it is shared by copying its text or a link containing the sentence. No new storage.

**Still open:** nothing.

**My calls (not yet objected to)**
- Plain-text parsing is rule-based in the browser, not AI-assisted. See Approaches.
- Chart Lab itself is free behind the `chart_lab` flag, adjustable in the admin panel. Only saving has a limit, from the existing rule.
- One page with two tabs, called "Chart Lab" as a working title.
- The resolved moment time zone is display-only in version 1 (builder clarification, 2026-12-16), so preview and save use the existing coordinate-derived behavior and no schema change is introduced.

## Left to the builder
- The exact parser grammar and word lists, and how errors are phrased.
- Where the dasha math lives for the practice chart.
- Endpoint naming and the exact refactor of `generate_chart`.
- Layout of the result view on phones.

## Implementation clarifications after independent review (2026-12-16)
- Retry-safe Moment saving needs one user-scoped `momentOperationKey` stored optionally on an ordinary kundli. Chart Lab generates a fresh key per displayed result and reuses it only for retries of that same Save intent. This revises the earlier literal "no schema change": no new chart kind or second chart store was introduced, and normal kundlis without the field are unaffected.
- Practice chart precision is explicit metadata. Sign-only values do not imply degree, nakshatra/pada, a natal house or Aries ascendant. Sign-qualified straddling nakshatras use the midpoint of the stated segment only when the output is labelled approximate. Contradictory or invalid modifiers block rendering rather than producing coherent-looking false output.
- Existing save semantics retain their house-system limitation: a saved ordinary kundli has no house-system selection field; a Whole-Sign Moment save therefore remains a known difference to reevaluate separately rather than silently storing a false setting.
