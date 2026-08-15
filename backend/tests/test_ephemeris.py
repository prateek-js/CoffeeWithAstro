"""
Tests for backend/app/astro/ephemeris.py

Reference birth chart: Jawaharlal Nehru
  Born: 1889-11-14 23:36 LMT, Allahabad, India
  Lat: 25.4358°N, Lon: 81.8463°E

LMT offset for Allahabad (81.8463°E):
  LMT = UT + (lon / 15)  => UT = LMT - (lon / 15)
  lon_hours = 81.8463 / 15 = 5.4564...h = 5h 27m 22s
  23:36 LMT => 23:36 - 5:27:22 ≈ 18:08:38 UT on 1889-11-14

Verified planet positions at this JD (Lahiri ayanamsa ~22.15° in 1889):
  Sun sidereal longitude ≈ 210.5° => Scorpio (sign index 7)
"""
from __future__ import annotations

import pytest
from datetime import datetime, timezone

import swisseph as swe

from app.astro.ephemeris import (
    HouseCuspData,
    PlanetData,
    get_house_cusps,
    get_house_cusps_sidereal,
    get_julian_day,
    get_planet_positions,
    get_planet_positions_with_location,
)
from app.astro.constants import SIGN_NAMES, NAKSHATRA_NAMES, PLANET_NAMES_ORDERED


# ---------------------------------------------------------------------------
# Test fixtures — Nehru birth data
# ---------------------------------------------------------------------------
LAT = 25.4358
LON = 81.8463

# 1889-11-14 23:36 LMT  →  convert to UT
# LMT offset = 81.8463 / 15 = 5.4564 hours
# UT = 23.6 - 5.4564 = 18.1436 hours  ≈ 18:08:37 UT
LMT_HOUR = 23.0 + 36.0 / 60.0          # 23.6
LON_OFFSET_HOURS = LON / 15.0           # ~5.4564
UT_HOUR = LMT_HOUR - LON_OFFSET_HOURS  # ~18.1436

BIRTH_DT_UTC = datetime(1889, 11, 14, 18, 8, 37, tzinfo=timezone.utc)


@pytest.fixture(scope="module")
def jd_nehru() -> float:
    """Julian Day Number for Nehru's birth (UT)."""
    swe.set_ephe_path("./ephe")
    return get_julian_day(BIRTH_DT_UTC, LAT, LON)


@pytest.fixture(scope="module")
def planet_positions_nehru(jd_nehru: float):
    """Planet positions for Nehru's chart using Lahiri ayanamsa."""
    swe.set_ephe_path("./ephe")
    return get_planet_positions(jd_nehru, swe.SIDM_LAHIRI)


@pytest.fixture(scope="module")
def house_cusps_placidus_nehru(jd_nehru: float):
    """Placidus house cusps for Nehru's birth location."""
    swe.set_ephe_path("./ephe")
    return get_house_cusps(jd_nehru, LAT, LON, "P")


# ---------------------------------------------------------------------------
# Tests: get_julian_day
# ---------------------------------------------------------------------------

class TestGetJulianDay:
    def test_returns_float(self, jd_nehru: float):
        assert isinstance(jd_nehru, float)

    def test_reasonable_jd_range(self, jd_nehru: float):
        # 1889-11-14 should fall between JD 2411000 and 2412000
        assert 2_411_000 < jd_nehru < 2_412_000

    def test_timezone_aware_and_naive_match(self):
        """Timezone-aware UTC datetime should produce same JD as equivalent naive."""
        swe.set_ephe_path("./ephe")
        aware_dt = datetime(2000, 1, 1, 12, 0, 0, tzinfo=timezone.utc)
        naive_dt = datetime(2000, 1, 1, 12, 0, 0)
        jd_aware = get_julian_day(aware_dt, 0.0, 0.0)
        jd_naive = get_julian_day(naive_dt, 0.0, 0.0)
        assert abs(jd_aware - jd_naive) < 1e-6


# ---------------------------------------------------------------------------
# Tests: get_planet_positions — structural requirements
# ---------------------------------------------------------------------------

class TestGetPlanetPositionsStructure:
    def test_returns_13_entries(self, planet_positions_nehru):
        """(1) Planet positions list must have exactly 13 entries."""
        assert len(planet_positions_nehru) == 13

    def test_all_sign_indexes_valid(self, planet_positions_nehru):
        """(2) All sign_index values must be 0–11."""
        for p in planet_positions_nehru:
            assert 0 <= p.sign_index <= 11, (
                f"{p.name} has sign_index={p.sign_index}"
            )

    def test_all_nakshatra_indexes_valid(self, planet_positions_nehru):
        """(3) All nakshatra_index values must be 0–26."""
        for p in planet_positions_nehru:
            assert 0 <= p.nakshatra_index <= 26, (
                f"{p.name} has nakshatra_index={p.nakshatra_index}"
            )

    def test_all_pada_values_valid(self, planet_positions_nehru):
        """(4) All pada values must be 1–4."""
        for p in planet_positions_nehru:
            assert 1 <= p.pada <= 4, (
                f"{p.name} has pada={p.pada}"
            )

    def test_all_longitudes_in_range(self, planet_positions_nehru):
        """All longitudes must be in [0, 360)."""
        for p in planet_positions_nehru:
            assert 0.0 <= p.longitude < 360.0, (
                f"{p.name} has longitude={p.longitude}"
            )

    def test_all_degree_in_sign_in_range(self, planet_positions_nehru):
        """degree_in_sign must be in [0, 30)."""
        for p in planet_positions_nehru:
            assert 0.0 <= p.degree_in_sign < 30.0, (
                f"{p.name} has degree_in_sign={p.degree_in_sign}"
            )

    def test_sign_name_consistent_with_sign_index(self, planet_positions_nehru):
        """sign_name must match SIGN_NAMES[sign_index]."""
        for p in planet_positions_nehru:
            assert p.sign_name == SIGN_NAMES[p.sign_index], (
                f"{p.name}: sign_name={p.sign_name!r} but sign_index={p.sign_index}"
            )

    def test_nakshatra_name_consistent_with_nakshatra_index(self, planet_positions_nehru):
        """nakshatra_name must match NAKSHATRA_NAMES[nakshatra_index]."""
        for p in planet_positions_nehru:
            assert p.nakshatra_name == NAKSHATRA_NAMES[p.nakshatra_index], (
                f"{p.name}: nakshatra_name={p.nakshatra_name!r} "
                f"but nakshatra_index={p.nakshatra_index}"
            )

    def test_all_13_planet_names_present(self, planet_positions_nehru):
        """All 13 bodies from PLANET_NAMES_ORDERED must be in the result."""
        names = {p.name for p in planet_positions_nehru}
        for expected_name in PLANET_NAMES_ORDERED:
            assert expected_name in names, f"{expected_name} missing from results"

    def test_planet_output_order_matches_planet_names_ordered(self, planet_positions_nehru):
        """Output list order must exactly match PLANET_NAMES_ORDERED (index-based contract)."""
        returned_names = [p.name for p in planet_positions_nehru]
        assert returned_names == PLANET_NAMES_ORDERED, (
            f"Order mismatch.\n  Got:      {returned_names}\n  Expected: {PLANET_NAMES_ORDERED}"
        )

    def test_retrograde_is_bool(self, planet_positions_nehru):
        """retrograde field must be a bool."""
        for p in planet_positions_nehru:
            assert isinstance(p.retrograde, bool), (
                f"{p.name}.retrograde is {type(p.retrograde)}"
            )

    def test_speed_is_float(self, planet_positions_nehru):
        """speed field must be a float."""
        for p in planet_positions_nehru:
            assert isinstance(p.speed, float), (
                f"{p.name}.speed is {type(p.speed)}"
            )


# ---------------------------------------------------------------------------
# Tests: get_planet_positions — known values for Nehru's chart
# ---------------------------------------------------------------------------

class TestGetPlanetPositionsKnownValues:
    def test_sun_in_scorpio(self, planet_positions_nehru):
        """Sun should be in Scorpio (sign index 7) for Nehru's chart."""
        sun = next(p for p in planet_positions_nehru if p.name == "Sun")
        assert sun.sign_index == 7, (
            f"Expected Sun in Scorpio (7), got sign_index={sun.sign_index} ({sun.sign_name})"
        )

    def test_moon_in_cancer_ashlesha(self, planet_positions_nehru):
        """
        Moon should be in Cancer (sign_index=3) in nakshatra Ashlesha (nakshatra_index=8)
        for Nehru's chart.  Reference: sidereal longitude ~108.15° (Lahiri ayanamsa).
        """
        moon = next(p for p in planet_positions_nehru if p.name == "Moon")
        assert moon.sign_index == 3, (
            f"Expected Moon in Cancer (sign_index=3), "
            f"got sign_index={moon.sign_index} ({moon.sign_name})"
        )
        assert moon.sign_name == "Cancer", (
            f"Expected Moon sign_name='Cancer', got {moon.sign_name!r}"
        )
        assert moon.nakshatra_index == 8, (
            f"Expected Moon in Ashlesha (nakshatra_index=8), "
            f"got nakshatra_index={moon.nakshatra_index} ({moon.nakshatra_name})"
        )
        assert moon.nakshatra_name == "Ashlesha", (
            f"Expected Moon nakshatra_name='Ashlesha', got {moon.nakshatra_name!r}"
        )

    def test_ketu_is_rahu_plus_180(self, planet_positions_nehru):
        """Ketu longitude must equal (Rahu longitude + 180) mod 360."""
        rahu = next(p for p in planet_positions_nehru if p.name == "Rahu")
        ketu = next(p for p in planet_positions_nehru if p.name == "Ketu")
        expected_ketu = (rahu.longitude + 180.0) % 360.0
        assert abs(ketu.longitude - expected_ketu) < 1e-6, (
            f"Ketu={ketu.longitude:.4f}°, expected={expected_ketu:.4f}°"
        )

    def test_rahu_ketu_in_opposite_signs(self, planet_positions_nehru):
        """Rahu and Ketu must be in opposite signs (sign indices differ by 6)."""
        rahu = next(p for p in planet_positions_nehru if p.name == "Rahu")
        ketu = next(p for p in planet_positions_nehru if p.name == "Ketu")
        diff = abs(rahu.sign_index - ketu.sign_index)
        assert diff == 6, (
            f"Rahu sign={rahu.sign_index}, Ketu sign={ketu.sign_index}, diff={diff}"
        )

    def test_sun_not_retrograde(self, planet_positions_nehru):
        """Sun is never retrograde."""
        sun = next(p for p in planet_positions_nehru if p.name == "Sun")
        assert sun.retrograde is False

    def test_ascendant_placeholder_in_base_function(self, planet_positions_nehru):
        """
        The base get_planet_positions() sets Ascendant longitude to 0° (placeholder).
        Callers requiring a real Ascendant should use get_planet_positions_with_location().
        """
        asc = next(p for p in planet_positions_nehru if p.name == "Ascendant")
        assert asc.planet_id == -1
        # Placeholder longitude is 0; sign is Aries (0)
        assert asc.longitude == 0.0


# ---------------------------------------------------------------------------
# Tests: get_planet_positions_with_location
# ---------------------------------------------------------------------------

class TestGetPlanetPositionsWithLocation:
    def test_ascendant_is_realistic(self, jd_nehru: float):
        """Ascendant should be a real sidereal longitude in [0, 360) when location is given."""
        swe.set_ephe_path("./ephe")
        planets = get_planet_positions_with_location(
            jd_nehru, swe.SIDM_LAHIRI, LAT, LON
        )
        asc = next(p for p in planets if p.name == "Ascendant")
        assert 0.0 <= asc.longitude < 360.0
        # Should match the sidereal Ascendant from get_house_cusps_sidereal
        sidereal_house_data = get_house_cusps_sidereal(jd_nehru, LAT, LON, "P", swe.SIDM_LAHIRI)
        assert abs(asc.longitude - sidereal_house_data.ascendant) < 1e-6

    def test_ascendant_differs_from_tropical_by_ayanamsa(self, jd_nehru: float):
        """Sidereal Ascendant should differ from tropical Ascendant by approximately the ayanamsa."""
        swe.set_ephe_path("./ephe")
        planets = get_planet_positions_with_location(
            jd_nehru, swe.SIDM_LAHIRI, LAT, LON
        )
        asc = next(p for p in planets if p.name == "Ascendant")
        tropical_house_data = get_house_cusps(jd_nehru, LAT, LON, "P")
        # Sidereal = Tropical - Ayanamsa; ayanamsa for Lahiri ~22° in 1889
        diff = (tropical_house_data.ascendant - asc.longitude) % 360.0
        # The ayanamsa in 1889 for Lahiri is approximately 22°; allow some tolerance
        assert 20.0 < diff < 25.0, (
            f"Expected ayanamsa offset ~22°, got {diff:.3f}° "
            f"(tropical={tropical_house_data.ascendant:.3f}, sidereal={asc.longitude:.3f})"
        )

    def test_still_returns_13_entries(self, jd_nehru: float):
        swe.set_ephe_path("./ephe")
        planets = get_planet_positions_with_location(
            jd_nehru, swe.SIDM_LAHIRI, LAT, LON
        )
        assert len(planets) == 13


# ---------------------------------------------------------------------------
# Tests: get_house_cusps — structural requirements
# ---------------------------------------------------------------------------

class TestGetHouseCuspsStructure:
    def test_placidus_cusps_has_12_entries(self, house_cusps_placidus_nehru: HouseCuspData):
        """(5) House cusps list must have exactly 12 entries."""
        assert len(house_cusps_placidus_nehru.cusps) == 12

    def test_whole_sign_cusps_has_12_entries(self, jd_nehru: float):
        """Whole Sign also returns 12 cusps."""
        swe.set_ephe_path("./ephe")
        data = get_house_cusps(jd_nehru, LAT, LON, "W")
        assert len(data.cusps) == 12

    def test_placidus_no_fallback_at_normal_lat(self, house_cusps_placidus_nehru: HouseCuspData):
        """No fallback at Allahabad latitude (25.4°)."""
        assert house_cusps_placidus_nehru.fallback is False
        assert house_cusps_placidus_nehru.house_system == "P"

    def test_polar_latitude_falls_back_to_whole_sign(self, jd_nehru: float):
        """Placidus requested at polar lat > 66° must fall back to Whole Sign."""
        swe.set_ephe_path("./ephe")
        data = get_house_cusps(jd_nehru, 70.0, 25.0, "P")
        assert data.fallback is True
        assert data.house_system == "W"

    def test_whole_sign_requested_stays_whole_sign(self, jd_nehru: float):
        """Requesting Whole Sign explicitly should never trigger fallback."""
        swe.set_ephe_path("./ephe")
        data = get_house_cusps(jd_nehru, LAT, LON, "W")
        assert data.fallback is False
        assert data.house_system == "W"

    def test_ascendant_is_float_in_range(self, house_cusps_placidus_nehru: HouseCuspData):
        """Ascendant must be in [0, 360)."""
        asc = house_cusps_placidus_nehru.ascendant
        assert 0.0 <= asc < 360.0

    def test_mc_is_float_in_range(self, house_cusps_placidus_nehru: HouseCuspData):
        """MC must be in [0, 360)."""
        mc = house_cusps_placidus_nehru.mc
        assert 0.0 <= mc < 360.0

    def test_all_cusps_in_range(self, house_cusps_placidus_nehru: HouseCuspData):
        """Each cusp longitude must be in [0, 360)."""
        for i, cusp in enumerate(house_cusps_placidus_nehru.cusps):
            assert 0.0 <= cusp < 360.0, f"Cusp {i + 1} = {cusp}"

    def test_ascendant_equals_cusp_1(self, house_cusps_placidus_nehru: HouseCuspData):
        """Ascendant must match the first house cusp."""
        assert abs(
            house_cusps_placidus_nehru.ascendant - house_cusps_placidus_nehru.cusps[0]
        ) < 1e-6

    def test_polar_cusps_still_12(self, jd_nehru: float):
        """Fallback at polar latitude must still return 12 cusps."""
        swe.set_ephe_path("./ephe")
        data = get_house_cusps(jd_nehru, 70.0, 25.0, "P")
        assert len(data.cusps) == 12


# ---------------------------------------------------------------------------
# Tests: get_house_cusps_sidereal
# ---------------------------------------------------------------------------

class TestGetHouseCuspsSidereal:
    def test_sidereal_placidus_has_12_entries(self, jd_nehru: float):
        """get_house_cusps_sidereal returns 12 cusp entries."""
        swe.set_ephe_path("./ephe")
        data = get_house_cusps_sidereal(jd_nehru, LAT, LON, "P", swe.SIDM_KRISHNAMURTI)
        assert len(data.cusps) == 12

    def test_sidereal_cusps_differ_from_tropical(self, jd_nehru: float):
        """Sidereal cusps must differ from tropical cusps by approximately the ayanamsa."""
        swe.set_ephe_path("./ephe")
        tropical = get_house_cusps(jd_nehru, LAT, LON, "P")
        sidereal = get_house_cusps_sidereal(jd_nehru, LAT, LON, "P", swe.SIDM_LAHIRI)
        # For each cusp the sidereal value should be less than tropical by ~ayanamsa
        for i, (t_cusp, s_cusp) in enumerate(zip(tropical.cusps, sidereal.cusps)):
            diff = (t_cusp - s_cusp) % 360.0
            # Lahiri ayanamsa ~22° in 1889; allow generous tolerance
            assert 20.0 < diff < 25.0, (
                f"Cusp {i + 1}: tropical={t_cusp:.3f}, sidereal={s_cusp:.3f}, diff={diff:.3f}"
            )

    def test_sidereal_ascendant_differs_from_tropical(self, jd_nehru: float):
        """Sidereal Ascendant must differ from tropical Ascendant by the ayanamsa."""
        swe.set_ephe_path("./ephe")
        tropical = get_house_cusps(jd_nehru, LAT, LON, "P")
        sidereal = get_house_cusps_sidereal(jd_nehru, LAT, LON, "P", swe.SIDM_LAHIRI)
        diff = (tropical.ascendant - sidereal.ascendant) % 360.0
        assert 20.0 < diff < 25.0, (
            f"tropical asc={tropical.ascendant:.3f}, sidereal asc={sidereal.ascendant:.3f}, diff={diff:.3f}"
        )

    def test_sidereal_no_fallback_at_normal_lat(self, jd_nehru: float):
        """No fallback at Allahabad latitude for sidereal cusps."""
        swe.set_ephe_path("./ephe")
        data = get_house_cusps_sidereal(jd_nehru, LAT, LON, "P", swe.SIDM_KRISHNAMURTI)
        assert data.fallback is False
        assert data.house_system == "P"

    def test_sidereal_polar_latitude_falls_back(self, jd_nehru: float):
        """get_house_cusps_sidereal falls back to Whole Sign at polar latitudes."""
        swe.set_ephe_path("./ephe")
        data = get_house_cusps_sidereal(jd_nehru, 70.0, 25.0, "P", swe.SIDM_KRISHNAMURTI)
        assert data.fallback is True
        assert data.house_system == "W"
        assert len(data.cusps) == 12

    def test_sidereal_all_cusps_in_range(self, jd_nehru: float):
        """Each sidereal cusp longitude must be in [0, 360)."""
        swe.set_ephe_path("./ephe")
        data = get_house_cusps_sidereal(jd_nehru, LAT, LON, "P", swe.SIDM_KRISHNAMURTI)
        for i, cusp in enumerate(data.cusps):
            assert 0.0 <= cusp < 360.0, f"Cusp {i + 1} = {cusp}"

    def test_sidereal_kp_mode_differs_from_lahiri(self, jd_nehru: float):
        """Krishnamurti and Lahiri ayanamsas produce slightly different sidereal cusps."""
        swe.set_ephe_path("./ephe")
        lahiri = get_house_cusps_sidereal(jd_nehru, LAT, LON, "P", swe.SIDM_LAHIRI)
        kp = get_house_cusps_sidereal(jd_nehru, LAT, LON, "P", swe.SIDM_KRISHNAMURTI)
        # The two ayanamsas differ by a small fraction of a degree; cusps won't be identical
        any_diff = any(abs(l - k) > 1e-6 for l, k in zip(lahiri.cusps, kp.cusps))
        assert any_diff, "Lahiri and KP sidereal cusps should differ due to ayanamsa difference"


# ---------------------------------------------------------------------------
# Tests: constants
# ---------------------------------------------------------------------------

class TestConstants:
    def test_sign_names_count(self):
        assert len(SIGN_NAMES) == 12

    def test_nakshatra_names_count(self):
        assert len(NAKSHATRA_NAMES) == 27

    def test_planet_names_ordered_count(self):
        assert len(PLANET_NAMES_ORDERED) == 13

    def test_varga_divisors(self):
        from app.astro.constants import VARGA_DIVISORS
        assert len(VARGA_DIVISORS) == 15
        assert VARGA_DIVISORS["D1"] == 1
        assert VARGA_DIVISORS["D9"] == 9
        assert VARGA_DIVISORS["D60"] == 60

    def test_known_nakshatra_names(self):
        assert NAKSHATRA_NAMES[0] == "Ashwini"
        assert NAKSHATRA_NAMES[26] == "Revati"
        assert NAKSHATRA_NAMES[8] == "Ashlesha"

    def test_known_sign_names(self):
        assert SIGN_NAMES[0] == "Aries"
        assert SIGN_NAMES[6] == "Libra"
        assert SIGN_NAMES[11] == "Pisces"
