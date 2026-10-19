"""
Tests for backend/app/astro/vedic.py

Reference birth chart: Jawaharlal Nehru
  Born: 1889-11-14 23:36 civil (clock) time, Allahabad, India
  Lat: 25.4358°N, Lon: 81.8463°E
  UT: 1889-11-14 18:14:50 UTC  (Asia/Kolkata — Calcutta Time +5:53:28 in 1889)

Verified sidereal longitudes (Lahiri ayanamsa ~22.15° in 1889):
  Sun:       210.2915° → Scorpio (7), deg_in_sign 0.2915
  Moon:      108.2030° → Cancer  (3), deg_in_sign 18.2030
  Neptune:    41.1351° → Taurus  (1), deg_in_sign 11.1351

Classical varga values for these positions (Parashari rules — see the
_varga_d* functions in app/astro/vedic.py; hand-verified, also reproduced in
TestClassicalVargaReferenceValues below):
  Sun       D2=Cancer D3=Scorpio D4=Scorpio D7=Taurus  D9=Cancer
            D10=Cancer D12=Scorpio D16=Leo D20=Sagittarius D24=Cancer
            D30=Libra  D40=Libra   D45=Leo     D60=Scorpio
  Moon      D2=Leo     D3=Scorpio D4=Capricorn D7=Taurus  D9=Sagittarius
            D10=Virgo  D12=Aquarius D16=Capricorn D20=Aries
            D24=Virgo  D30=Sagittarius D40=Libra D45=Cancer D60=Cancer
  Neptune   D2=Cancer  D3=Virgo D4=Leo D7=Capricorn D9=Aries
            D10=Aries  D12=Virgo D16=Capricorn D20=Cancer
            D24=Pisces D30=Gemini D40=Sagittarius D45=Sagittarius D60=Pisces
"""
from __future__ import annotations

import pytest
from datetime import datetime, timezone

import swisseph as swe

from app.astro.ephemeris import (
    get_julian_day,
    get_planet_positions,
    get_planet_positions_with_location,
    get_house_cusps,
    get_house_cusps_sidereal,
)
from app.astro.vedic import (
    DASHA_YEARS,
    TOTAL_DASHA_YEARS,
    VIMSHOTTARI_ORDER,
    compute_chalit_chart,
    compute_divisional_charts,
    compute_vimshottari_dasha,
)


# ---------------------------------------------------------------------------
# Test fixtures — Nehru birth data
# ---------------------------------------------------------------------------

LAT = 25.4358
LON = 81.8463
BIRTH_DT = datetime(1889, 11, 14, 18, 14, 50, tzinfo=timezone.utc)


@pytest.fixture(scope="module")
def jd_nehru() -> float:
    swe.set_ephe_path("./ephe")
    return get_julian_day(BIRTH_DT, LAT, LON)


@pytest.fixture(scope="module")
def planets_nehru(jd_nehru: float):
    swe.set_ephe_path("./ephe")
    return get_planet_positions_with_location(jd_nehru, swe.SIDM_LAHIRI, LAT, LON)


@pytest.fixture(scope="module")
def house_cusps_nehru(jd_nehru: float):
    swe.set_ephe_path("./ephe")
    # Use sidereal (Lahiri) cusps to match the sidereal planet positions in
    # planets_nehru.  Chalit chart computation compares planet longitudes
    # against house boundaries — both must be on the same coordinate system.
    return get_house_cusps_sidereal(jd_nehru, LAT, LON, "P", swe.SIDM_LAHIRI)


@pytest.fixture(scope="module")
def divisional_charts_nehru(planets_nehru):
    return compute_divisional_charts(planets_nehru, 0.0)


@pytest.fixture(scope="module")
def chalit_nehru(house_cusps_nehru, planets_nehru):
    return compute_chalit_chart(house_cusps_nehru, planets_nehru)


@pytest.fixture(scope="module")
def dasha_nehru():
    # Moon longitude for Nehru's chart (Ashlesha, Cancer)
    moon_lon = 108.2030
    return compute_vimshottari_dasha(moon_lon, BIRTH_DT)


# ---------------------------------------------------------------------------
# Tests: compute_divisional_charts — structure
# ---------------------------------------------------------------------------

class TestDivisionalChartsStructure:
    def test_returns_15_charts(self, divisional_charts_nehru):
        """All 15 divisional charts must be present."""
        assert len(divisional_charts_nehru) == 15

    def test_all_chart_keys_present(self, divisional_charts_nehru):
        """All expected chart keys must be in the result."""
        expected = {"D1", "D2", "D3", "D4", "D7", "D9", "D10", "D12",
                    "D16", "D20", "D24", "D30", "D40", "D45", "D60"}
        assert set(divisional_charts_nehru.keys()) == expected

    def test_each_chart_has_13_planets(self, divisional_charts_nehru):
        """Each divisional chart must contain 13 planet entries."""
        for chart_name, planets in divisional_charts_nehru.items():
            assert len(planets) == 13, (
                f"{chart_name} has {len(planets)} entries, expected 13"
            )

    def test_all_sign_indexes_valid(self, divisional_charts_nehru):
        """All sign_index values in every varga must be 0–11."""
        for chart_name, planets in divisional_charts_nehru.items():
            for p in planets:
                assert 0 <= p.sign_index <= 11, (
                    f"{chart_name}/{p.name}: sign_index={p.sign_index}"
                )

    def test_d1_sign_matches_input(self, planets_nehru, divisional_charts_nehru):
        """D1 sign must equal the planet's original sign (formula is identity for D1)."""
        d1 = divisional_charts_nehru["D1"]
        for orig, d1p in zip(planets_nehru, d1):
            assert orig.sign_index == d1p.sign_index, (
                f"D1/{orig.name}: got {d1p.sign_index}, expected {orig.sign_index}"
            )

    def test_planet_names_preserved(self, planets_nehru, divisional_charts_nehru):
        """Planet names must be preserved in every divisional chart."""
        orig_names = [p.name for p in planets_nehru]
        for chart_name, varga_planets in divisional_charts_nehru.items():
            varga_names = [p.name for p in varga_planets]
            assert varga_names == orig_names, (
                f"{chart_name}: name order mismatch"
            )


# ---------------------------------------------------------------------------
# Tests: D9 Navamsa reference positions
#
# These are verified manually against the classical D9 formula:
#   D9_sign = (sign_d1 * 9 + floor(deg_in_sign / 3.3333)) % 12
# ---------------------------------------------------------------------------

class TestD9NavamsaReferencePositions:
    def test_sun_d9_cancer(self, divisional_charts_nehru):
        """
        Sun at lon=210.29° (Scorpio 0.29°):
        (7*9 + floor(0.29/3.33)) % 12 = (63 + 0) % 12 = 3 = Cancer
        """
        d9 = divisional_charts_nehru["D9"]
        sun = next(p for p in d9 if p.name == "Sun")
        assert sun.sign_index == 3, (
            f"Expected Sun D9=Cancer (3), got {sun.sign_index} ({sun.sign_name})"
        )
        assert sun.sign_name == "Cancer"

    def test_moon_d9_sagittarius(self, divisional_charts_nehru):
        """
        Moon at lon=108.20° (Cancer 18.20°):
        (3*9 + floor(18.20/3.33)) % 12 = (27 + 5) % 12 = 8 = Sagittarius
        """
        d9 = divisional_charts_nehru["D9"]
        moon = next(p for p in d9 if p.name == "Moon")
        assert moon.sign_index == 8, (
            f"Expected Moon D9=Sagittarius (8), got {moon.sign_index} ({moon.sign_name})"
        )
        assert moon.sign_name == "Sagittarius"

    def test_neptune_d9_aries(self, divisional_charts_nehru):
        """
        Neptune at lon=41.14° (Taurus 11.14°):
        (1*9 + floor(11.14/3.33)) % 12 = (9 + 3) % 12 = 0 = Aries
        """
        d9 = divisional_charts_nehru["D9"]
        neptune = next(p for p in d9 if p.name == "Neptune")
        assert neptune.sign_index == 0, (
            f"Expected Neptune D9=Aries (0), got {neptune.sign_index} ({neptune.sign_name})"
        )
        assert neptune.sign_name == "Aries"

    def test_d9_boundary_0_aries_stays_aries(self):
        """Planet at 0°00' Aries (lon=0) in D9 must be Aries (0)."""
        from app.astro.ephemeris import _build_planet_data
        planet = _build_planet_data(-1, "Test", 0.0, 0.0)
        charts = compute_divisional_charts([planet], 0.0)
        d9_sign = charts["D9"][0].sign_index
        assert d9_sign == 0, f"Expected Aries (0) at 0°, got {d9_sign}"

    def test_d9_boundary_3deg20min_aries_is_taurus(self):
        """Planet at 3°20' Aries (lon=10/3°) in D9 must be Taurus (1)."""
        from app.astro.ephemeris import _build_planet_data
        lon = 10.0 / 3.0  # exactly 3°20'
        planet = _build_planet_data(-1, "Test", lon, 0.0)
        charts = compute_divisional_charts([planet], 0.0)
        d9_sign = charts["D9"][0].sign_index
        assert d9_sign == 1, f"Expected Taurus (1) at 3°20', got {d9_sign}"


# ---------------------------------------------------------------------------
# Tests: classical varga rules — D9 boundary cases and full reference table
# ---------------------------------------------------------------------------

class TestClassicalVargaReferenceValues:
    """
    Hand-computed varga signs for three reference longitudes (see module
    docstring).  Guards each classical rule against silent regression to the
    generic (sign*divisor) formula, which disagrees with the Parashari rules
    for every chart except D1/D9.
    """

    _EXPECTED = {
        "Sun": {
            "D1": 7, "D2": 3, "D3": 7, "D4": 7, "D7": 1, "D9": 3,
            "D10": 3, "D12": 7, "D16": 4, "D20": 8, "D24": 3,
            "D30": 6, "D40": 6, "D45": 4, "D60": 7,
        },
        "Moon": {
            "D1": 3, "D2": 4, "D3": 7, "D4": 9, "D7": 1, "D9": 8,
            "D10": 5, "D12": 10, "D16": 9, "D20": 0, "D24": 5,
            "D30": 8, "D40": 6, "D45": 3, "D60": 3,
        },
        "Neptune": {
            "D1": 1, "D2": 3, "D3": 5, "D4": 4, "D7": 9, "D9": 0,
            "D10": 0, "D12": 5, "D16": 9, "D20": 3, "D24": 11,
            "D30": 2, "D40": 8, "D45": 8, "D60": 11,
        },
    }

    @pytest.fixture(scope="class")
    def charts_for_reference(self):
        from app.astro.ephemeris import _build_planet_data

        planets = [
            _build_planet_data(0, "Sun", 210.2915, 1.0),
            _build_planet_data(1, "Moon", 108.2030, 13.0),
            _build_planet_data(8, "Neptune", 41.1351, 0.0),
        ]
        return compute_divisional_charts(planets, 0.0)

    def test_all_reference_positions(self, charts_for_reference):
        for planet_name, expected in self._REFERENCE_EXPECTED.items():
            for chart_name, expected_sign in expected.items():
                actual = next(
                    p.sign_index
                    for p in charts_for_reference[chart_name]
                    if p.name == planet_name
                )
                assert actual == expected_sign, (
                    f"{planet_name} in {chart_name}: expected sign "
                    f"{expected_sign}, got {actual}"
                )

    # Alias kept separate so the dict literal above stays readable in diffs.
    _REFERENCE_EXPECTED = {
        "Sun": {
            "D1": 7, "D2": 3, "D3": 7, "D4": 7, "D7": 1, "D9": 3,
            "D10": 3, "D12": 7, "D16": 4, "D20": 8, "D24": 3,
            "D30": 6, "D40": 6, "D45": 4, "D60": 7,
        },
        "Moon": {
            "D1": 3, "D2": 4, "D3": 7, "D4": 9, "D7": 1, "D9": 8,
            "D10": 5, "D12": 10, "D16": 9, "D20": 0, "D24": 5,
            "D30": 8, "D40": 6, "D45": 3, "D60": 3,
        },
        "Neptune": {
            "D1": 1, "D2": 3, "D3": 5, "D4": 4, "D7": 9, "D9": 0,
            "D10": 0, "D12": 5, "D16": 9, "D20": 3, "D24": 11,
            "D30": 2, "D40": 8, "D45": 8, "D60": 11,
        },
    }


# ---------------------------------------------------------------------------
# Tests: D9 Navamsa reference positions
#
# These are verified manually against the classical D9 formula:
#   D9_sign = (sign_d1 * 9 + floor(deg_in_sign / 3.3333)) % 12
# ---------------------------------------------------------------------------

class TestVimshottariDashaStructure:
    def test_returns_dict_with_dashas_key(self, dasha_nehru):
        """Result must be a dict with a 'dashas' key."""
        assert isinstance(dasha_nehru, dict)
        assert "dashas" in dasha_nehru

    def test_returns_9_mahadashas(self, dasha_nehru):
        """There must be exactly 9 Mahadasha periods."""
        assert len(dasha_nehru["dashas"]) == 9

    def test_each_dasha_has_required_keys(self, dasha_nehru):
        """Each Mahadasha entry must have lord, start_date, end_date, antardashas."""
        for d in dasha_nehru["dashas"]:
            assert "lord" in d
            assert "start_date" in d
            assert "end_date" in d
            assert "antardashas" in d

    def test_each_antardasha_has_pratyantars(self, dasha_nehru):
        """Antardashas must have pratyantars."""
        for md in dasha_nehru["dashas"]:
            for ad in md["antardashas"]:
                assert "pratyantars" in ad, (
                    f"Antardasha {ad['lord']} missing pratyantars"
                )

    def test_pratyantars_have_suksmas(self, dasha_nehru):
        """Pratyantars must have suksmas."""
        md = dasha_nehru["dashas"][0]
        ad = md["antardashas"][0]
        for prat in ad["pratyantars"]:
            assert "suksmas" in prat, (
                f"Pratyantar {prat['lord']} missing suksmas"
            )

    def test_suksmas_have_pranas(self, dasha_nehru):
        """Suksmas must have pranas (level 5)."""
        md = dasha_nehru["dashas"][0]
        ad = md["antardashas"][0]
        prat = ad["pratyantars"][0]
        for suk in prat["suksmas"]:
            assert "pranas" in suk, (
                f"Suksma {suk['lord']} missing pranas"
            )

    def test_pranas_are_leaf_nodes(self, dasha_nehru):
        """Pranas (level 5) must NOT have further sub-periods."""
        md = dasha_nehru["dashas"][0]
        ad = md["antardashas"][0]
        prat = ad["pratyantars"][0]
        suk = prat["suksmas"][0]
        for prana in suk["pranas"]:
            for sub_key in ("antardashas", "pratyantars", "suksmas", "pranas"):
                assert sub_key not in prana, (
                    f"Prana {prana['lord']} should be a leaf but has '{sub_key}'"
                )

    def test_dasha_dates_are_iso_strings(self, dasha_nehru):
        """start_date and end_date must be ISO format strings (YYYY-MM-DD)."""
        from datetime import date
        for d in dasha_nehru["dashas"]:
            # Should parse without exception
            date.fromisoformat(d["start_date"])
            date.fromisoformat(d["end_date"])

    def test_each_dasha_has_9_antardashas(self, dasha_nehru):
        """Every full Mahadasha has 9 Antardashas; the birth (balance) one may have fewer."""
        for d in dasha_nehru["dashas"][1:]:
            assert len(d["antardashas"]) == 9, (
                f"{d['lord']} Mahadasha has {len(d['antardashas'])} antardashas"
            )
        assert 1 <= len(dasha_nehru["dashas"][0]["antardashas"]) <= 9

    def test_nehru_first_mahadasha_is_mercury(self, dasha_nehru):
        """
        Nehru's Moon is in Ashlesha (nakshatra 8 = Mercury dasha).
        First Mahadasha must be Mercury.
        """
        assert dasha_nehru["dashas"][0]["lord"] == "Mercury"

    def test_nehru_mercury_mahadasha_ends_circa_1904(self, dasha_nehru):
        """
        Mercury dasha balance for Nehru's chart should end around late 1904.
        Balance fraction ≈ 0.889 × 17 years ≈ 15.1 years after 1889-11-14.
        """
        from datetime import date
        end_date = date.fromisoformat(dasha_nehru["dashas"][0]["end_date"])
        assert end_date.year == 1904, (
            f"Mercury mahadasha expected to end in 1904, got {end_date.year}"
        )


class TestVimshottariDashaYearSum:
    def test_full_cycle_sums_to_120_years(self):
        """
        Starting from an exact nakshatra boundary (no balance fraction),
        the sum of 9 Mahadasha periods must equal exactly 120 years (43830 days).
        """
        from datetime import date

        # Moon at 0° = exact start of Ashwini = start of Ketu dasha, full period
        moon_lon = 0.0
        birth_dt = datetime(2000, 1, 1, 0, 0, 0)
        result = compute_vimshottari_dasha(moon_lon, birth_dt)

        dashas = result["dashas"]
        assert len(dashas) == 9

        first_start = date.fromisoformat(dashas[0]["start_date"])
        last_end = date.fromisoformat(dashas[-1]["end_date"])
        total_days = (last_end - first_start).days

        # 120 years × 365.25 days = 43830 days exactly
        expected_days = int(120 * 365.25)
        assert total_days == expected_days, (
            f"Full cycle is {total_days} days, expected {expected_days}"
        )

    def test_full_cycle_lord_order(self):
        """
        Starting at nakshatra 0 (Ashwini = Ketu), Mahadasha lords must follow
        the standard Vimshottari order: Ketu, Venus, Sun, Moon, Mars, Rahu,
        Jupiter, Saturn, Mercury.
        """
        moon_lon = 0.0
        birth_dt = datetime(2000, 1, 1, 0, 0, 0)
        result = compute_vimshottari_dasha(moon_lon, birth_dt)

        lords = [d["lord"] for d in result["dashas"]]
        assert lords == VIMSHOTTARI_ORDER, (
            f"Lord order mismatch.\n  Got:      {lords}\n  Expected: {VIMSHOTTARI_ORDER}"
        )

    def test_antardasha_sum_equals_mahadasha(self):
        """
        The sum of all antardasha durations within a Mahadasha must equal
        the Mahadasha duration (within a 1-day tolerance due to date truncation).
        """
        from datetime import date

        moon_lon = 0.0  # Ketu mahadasha, full period
        birth_dt = datetime(2000, 1, 1, 0, 0, 0)
        result = compute_vimshottari_dasha(moon_lon, birth_dt)

        md = result["dashas"][0]  # Ketu Mahadasha
        md_days = (
            date.fromisoformat(md["end_date"]) - date.fromisoformat(md["start_date"])
        ).days

        ad_total = sum(
            (date.fromisoformat(ad["end_date"]) - date.fromisoformat(ad["start_date"])).days
            for ad in md["antardashas"]
        )

        # Allow ±1 day tolerance due to ISO date truncation (time component lost)
        assert abs(md_days - ad_total) <= 1, (
            f"Ketu Mahadasha={md_days}d but antardasha sum={ad_total}d"
        )


# ---------------------------------------------------------------------------
# Tests: compute_chalit_chart
# ---------------------------------------------------------------------------

class TestChaliChart:
    def test_returns_13_entries(self, chalit_nehru):
        """Chalit chart must return one entry per planet including Ascendant (13 total)."""
        assert len(chalit_nehru) == 13

    def test_each_entry_has_required_keys(self, chalit_nehru):
        """Each entry must have 'planet', 'natal_house', 'chalit_house'."""
        for entry in chalit_nehru:
            assert "planet" in entry
            assert "natal_house" in entry
            assert "chalit_house" in entry

    def test_house_numbers_are_valid(self, chalit_nehru):
        """Both natal_house and chalit_house must be integers in [1, 12]."""
        for entry in chalit_nehru:
            assert 1 <= entry["natal_house"] <= 12, (
                f"{entry['planet']}: natal_house={entry['natal_house']}"
            )
            assert 1 <= entry["chalit_house"] <= 12, (
                f"{entry['planet']}: chalit_house={entry['chalit_house']}"
            )

    def test_ascendant_natal_house_is_1(self, chalit_nehru):
        """Ascendant must always be in natal house 1 (by definition)."""
        asc = next(e for e in chalit_nehru if e["planet"] == "Ascendant")
        assert asc["natal_house"] == 1, (
            f"Ascendant natal house should be 1, got {asc['natal_house']}"
        )

    def test_all_13_planets_present(self, chalit_nehru, planets_nehru):
        """All 13 planets from the input must appear in the Chalit chart output."""
        chalit_names = {e["planet"] for e in chalit_nehru}
        input_names = {p.name for p in planets_nehru}
        assert chalit_names == input_names

    def test_planet_order_matches_input(self, chalit_nehru, planets_nehru):
        """Chalit output order must match input planet order."""
        chalit_names = [e["planet"] for e in chalit_nehru]
        input_names = [p.name for p in planets_nehru]
        assert chalit_names == input_names

    def test_ascendant_chalit_house_is_1(self, chalit_nehru):
        """
        Ascendant longitude equals house cusp 1 (Bhava Madhya method),
        so it should be in Chalit house 1.
        """
        asc = next(e for e in chalit_nehru if e["planet"] == "Ascendant")
        assert asc["chalit_house"] == 1, (
            f"Ascendant chalit_house should be 1, got {asc['chalit_house']}"
        )


class TestVimshottariBalanceDasha:
    """The birth Mahadasha keeps true sub-period lengths and is clipped at birth."""

    MOON_LON = 108.2030  # Ashlesha → Mercury dasha, ~11.5% of nakshatra elapsed
    BIRTH = datetime(1889, 11, 14, 23, 0, 0)

    def _tree(self, **kw):
        return compute_vimshottari_dasha(self.MOON_LON, self.BIRTH, **kw)["dashas"]

    def test_balance_antardashas_have_full_length_and_first_is_truncated(self):
        from datetime import date, timedelta as td

        md = self._tree()[0]
        span = 360.0 / 27
        elapsed = (self.MOON_LON % span) / span * 17 * 365.25
        theoretical_start = self.BIRTH - td(days=elapsed)

        # Mercury–Mercury is the first AD: 17*17/120 yrs from the THEORETICAL start.
        mm_end = (theoretical_start + td(days=17 * 17 / 120 * 365.25)).date()
        ads = md["antardashas"]
        assert ads[0]["lord"] == "Mercury"
        assert date.fromisoformat(ads[0]["start_date"]) == self.BIRTH.date()
        assert date.fromisoformat(ads[0]["end_date"]) == mm_end

        # Every later AD has its full proportional length (±1 day for date rounding).
        for ad in ads[1:]:
            days = (
                date.fromisoformat(ad["end_date"]) - date.fromisoformat(ad["start_date"])
            ).days
            expected = DASHA_YEARS[ad["lord"]] * 17 / 120 * 365.25
            assert abs(days - expected) <= 1, (ad["lord"], days, expected)

        # Antardashas still tile the Mahadasha end exactly.
        assert ads[-1]["end_date"] == md["end_date"]

    def test_balance_subperiods_are_clipped_at_every_level(self):
        md = self._tree()[0]
        birth = self.BIRTH.date().isoformat()
        node = md
        for key in ("antardashas", "pratyantars", "suksmas", "pranas"):
            node = node[key][0]
            assert node["start_date"] == birth

    def test_dates_use_birth_local_calendar_date(self):
        from datetime import timedelta as td

        utc = self._tree()
        ist = self._tree(utc_offset=td(hours=5, minutes=30))
        # Birth 23:00 UTC → next calendar day in IST.
        assert utc[0]["start_date"] == "1889-11-14"
        assert ist[0]["start_date"] == "1889-11-15"
