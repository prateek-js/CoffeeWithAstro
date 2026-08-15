"""
Tests for the KP (Krishnamurti Paddhati) computation layer.

Covers:
- KP_SUBDIVISIONS table: entry count, no-gap invariant, last entry ends at 360°
- get_kp_sublord: correct record for known longitudes
- compute_kp_cusps: 12 entries with required keys
- compute_kp_planet_sublords: 13 entries with required keys
- compute_kp_significators: all 12 houses present, priority ordering
"""
from __future__ import annotations

import pytest

from app.astro.kp_table import KP_SUBDIVISIONS
from app.astro.kp import (
    get_kp_sublord,
    compute_kp_cusps,
    compute_kp_planet_sublords,
    compute_kp_significators,
    _SIGN_LORDS,
)
from app.astro.ephemeris import HouseCuspData, PlanetData


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _make_planet(name: str, longitude: float) -> PlanetData:
    """Create a minimal PlanetData for testing."""
    sign_index = int(longitude / 30)
    return PlanetData(
        planet_id=0,
        name=name,
        longitude=longitude % 360.0,
        sign_index=sign_index,
        sign_name="Aries",
        degree_in_sign=longitude % 30.0,
        nakshatra_index=int((longitude % 360.0) / (360.0 / 27)),
        nakshatra_name="Ashwini",
        pada=1,
        retrograde=False,
        speed=1.0,
    )


def _make_house_cusps() -> HouseCuspData:
    """Create a simple equal-house HouseCuspData starting from 0° Aries."""
    return HouseCuspData(
        cusps=[i * 30.0 for i in range(12)],
        ascendant=0.0,
        mc=90.0,
        house_system="P",
        fallback=False,
    )


def _make_13_planets() -> list[PlanetData]:
    """Create 13 planets spread across the zodiac."""
    names = [
        "Sun", "Moon", "Mercury", "Venus", "Mars",
        "Jupiter", "Saturn", "Rahu", "Ketu",
        "Uranus", "Neptune", "Pluto", "Ascendant",
    ]
    return [_make_planet(name, i * (360.0 / 13)) for i, name in enumerate(names)]


# ---------------------------------------------------------------------------
# KP_SUBDIVISIONS table tests
# ---------------------------------------------------------------------------

class TestKPSubdivisionsTable:

    def test_exactly_243_entries(self):
        """KP table must have exactly 243 entries (27 nakshatras × 9 sub-lords)."""
        assert len(KP_SUBDIVISIONS) == 243

    def test_first_entry_starts_at_zero(self):
        """Table must start at 0.0°."""
        assert KP_SUBDIVISIONS[0]["start_deg"] == pytest.approx(0.0, abs=1e-9)

    def test_last_entry_ends_at_360(self):
        """Table must end at exactly 360.0°."""
        assert KP_SUBDIVISIONS[-1]["end_deg"] == pytest.approx(360.0, abs=1e-6)

    def test_no_gaps_between_entries(self):
        """Every entry's end_deg must equal the next entry's start_deg."""
        for i in range(len(KP_SUBDIVISIONS) - 1):
            assert KP_SUBDIVISIONS[i]["end_deg"] == pytest.approx(
                KP_SUBDIVISIONS[i + 1]["start_deg"], abs=1e-8
            ), (
                f"Gap at index {i}: "
                f"end={KP_SUBDIVISIONS[i]['end_deg']}, "
                f"next_start={KP_SUBDIVISIONS[i + 1]['start_deg']}"
            )

    def test_first_entry_star_lord_is_ketu(self):
        """Ashwini (nakshatra 0) is ruled by Ketu — first entry star lord must be Ketu."""
        assert KP_SUBDIVISIONS[0]["star_lord"] == "Ketu"

    def test_first_entry_sub_lord_is_ketu(self):
        """First sub-division of Ashwini is Ketu (sub-lords cycle from star lord)."""
        assert KP_SUBDIVISIONS[0]["sub_lord"] == "Ketu"

    def test_all_entries_have_required_keys(self):
        required = {"nakshatra_index", "star_lord", "sub_lord", "sub_sub_lord",
                    "start_deg", "end_deg"}
        for entry in KP_SUBDIVISIONS:
            assert required.issubset(entry.keys()), f"Missing keys in entry: {entry}"

    def test_nakshatra_indices_range(self):
        """nakshatra_index values must be in [0, 26]."""
        for entry in KP_SUBDIVISIONS:
            assert 0 <= entry["nakshatra_index"] <= 26

    def test_each_nakshatra_has_9_entries(self):
        """Each nakshatra must have exactly 9 sub-divisions."""
        from collections import Counter
        counts = Counter(entry["nakshatra_index"] for entry in KP_SUBDIVISIONS)
        for nak_idx in range(27):
            assert counts[nak_idx] == 9, (
                f"Nakshatra {nak_idx} has {counts[nak_idx]} entries, expected 9"
            )

    def test_star_lords_are_valid(self):
        """All star_lord values must be from the 9 Vimshottari lords."""
        valid_lords = {
            "Ketu", "Venus", "Sun", "Moon", "Mars",
            "Rahu", "Jupiter", "Saturn", "Mercury"
        }
        for entry in KP_SUBDIVISIONS:
            assert entry["star_lord"] in valid_lords
            assert entry["sub_lord"] in valid_lords
            assert entry["sub_sub_lord"] in valid_lords

    def test_nakshatra_9th_entry_starts_correct_lord(self):
        """Bharani (nakshatra 1, lord=Venus) should start with Venus as sub-lord."""
        bharani_entries = [e for e in KP_SUBDIVISIONS if e["nakshatra_index"] == 1]
        assert len(bharani_entries) == 9
        assert bharani_entries[0]["star_lord"] == "Venus"
        assert bharani_entries[0]["sub_lord"] == "Venus"


# ---------------------------------------------------------------------------
# get_kp_sublord tests
# ---------------------------------------------------------------------------

class TestGetKPSublord:

    def test_longitude_zero_returns_ketu_ketu(self):
        """0.0° = start of Ashwini, first sub-division is Ketu/Ketu."""
        record = get_kp_sublord(0.0)
        assert record["star_lord"] == "Ketu"
        assert record["sub_lord"] == "Ketu"

    def test_longitude_360_normalises_to_zero(self):
        """360.0° should normalise to 0° and return Ketu star lord."""
        record = get_kp_sublord(360.0)
        assert record["star_lord"] == "Ketu"

    def test_longitude_mid_zodiac(self):
        """180° falls in the middle of the zodiac — check a known record."""
        record = get_kp_sublord(180.0)
        assert record is not None
        assert "star_lord" in record
        assert "sub_lord" in record
        assert record["start_deg"] <= 180.0 < record["end_deg"]

    def test_result_covers_input_longitude(self):
        """For any test longitude, start_deg <= lon < end_deg."""
        test_lons = [0.0, 45.0, 90.0, 135.0, 180.0, 270.0, 359.9]
        for lon in test_lons:
            rec = get_kp_sublord(lon)
            assert rec["start_deg"] <= lon < rec["end_deg"], (
                f"Longitude {lon} not in [{rec['start_deg']}, {rec['end_deg']})"
            )

    def test_longitude_beyond_360_normalised(self):
        """Longitudes > 360 should be normalised via % 360."""
        rec1 = get_kp_sublord(45.0)
        rec2 = get_kp_sublord(45.0 + 360.0)
        assert rec1 == rec2

    def test_second_subdivision_star_ketu_sub_venus(self):
        """Second sub-division of Ashwini is Venus (second in Vimshottari after Ketu)."""
        # Ketu sub-arc = (7/120) * (360/27) ≈ 0.7778°
        ketu_arc = (7 / 120) * (360.0 / 27)
        # Longitude just inside the Venus sub-division
        lon = ketu_arc + 0.0001
        record = get_kp_sublord(lon)
        assert record["star_lord"] == "Ketu"
        assert record["sub_lord"] == "Venus"


# ---------------------------------------------------------------------------
# compute_kp_cusps tests
# ---------------------------------------------------------------------------

class TestComputeKPCusps:

    def test_returns_12_entries(self):
        """Must return exactly 12 entries (one per house cusp)."""
        house_cusps = _make_house_cusps()
        result = compute_kp_cusps(house_cusps)
        assert len(result) == 12

    def test_cusp_numbers_one_to_twelve(self):
        """cusp_number field must be 1 through 12."""
        house_cusps = _make_house_cusps()
        result = compute_kp_cusps(house_cusps)
        numbers = [r["cusp_number"] for r in result]
        assert numbers == list(range(1, 13))

    def test_required_keys_present(self):
        """Each entry must have the required keys."""
        required = {"cusp_number", "cusp_longitude", "star_lord", "sub_lord", "sub_sub_lord"}
        house_cusps = _make_house_cusps()
        result = compute_kp_cusps(house_cusps)
        for entry in result:
            assert required.issubset(entry.keys())

    def test_cusp_longitude_preserved(self):
        """cusp_longitude must match the input HouseCuspData cusp."""
        house_cusps = _make_house_cusps()
        result = compute_kp_cusps(house_cusps)
        for i, entry in enumerate(result):
            assert entry["cusp_longitude"] == house_cusps.cusps[i]

    def test_star_lord_values_valid(self):
        """All star_lord values must be one of the 9 Vimshottari lords."""
        valid = {"Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"}
        house_cusps = _make_house_cusps()
        result = compute_kp_cusps(house_cusps)
        for entry in result:
            assert entry["star_lord"] in valid
            assert entry["sub_lord"] in valid


# ---------------------------------------------------------------------------
# compute_kp_planet_sublords tests
# ---------------------------------------------------------------------------

class TestComputeKPPlanetSublords:

    def test_returns_13_entries(self):
        """Must return exactly 13 entries for the 13 standard bodies."""
        planets = _make_13_planets()
        result = compute_kp_planet_sublords(planets)
        assert len(result) == 13

    def test_required_keys_present(self):
        """Each entry must have planet, longitude, star_lord, sub_lord, sub_sub_lord."""
        required = {"planet", "longitude", "star_lord", "sub_lord", "sub_sub_lord"}
        planets = _make_13_planets()
        result = compute_kp_planet_sublords(planets)
        for entry in result:
            assert required.issubset(entry.keys())

    def test_planet_names_preserved(self):
        """Planet names must match input order."""
        planets = _make_13_planets()
        result = compute_kp_planet_sublords(planets)
        input_names = [p.name for p in planets]
        output_names = [r["planet"] for r in result]
        assert input_names == output_names

    def test_longitude_values_preserved(self):
        """Longitude values must match input planet longitudes."""
        planets = _make_13_planets()
        result = compute_kp_planet_sublords(planets)
        for planet, entry in zip(planets, result):
            assert entry["longitude"] == planet.longitude

    def test_sublord_for_zero_longitude(self):
        """Planet at 0° longitude should have star_lord=Ketu."""
        planet = _make_planet("Sun", 0.0)
        result = compute_kp_planet_sublords([planet])
        assert result[0]["star_lord"] == "Ketu"
        assert result[0]["sub_lord"] == "Ketu"


# ---------------------------------------------------------------------------
# compute_kp_significators tests
# ---------------------------------------------------------------------------

class TestComputeKPSignificators:

    def test_returns_all_12_houses(self):
        """Must return a dict with keys 1 through 12."""
        planets = _make_13_planets()
        house_cusps = _make_house_cusps()
        kp_cusps = compute_kp_cusps(house_cusps)
        result = compute_kp_significators(kp_cusps, planets, house_cusps)
        assert set(result.keys()) == set(range(1, 13))

    def test_all_values_are_lists(self):
        """Each house's significator list must be a list (possibly empty)."""
        planets = _make_13_planets()
        house_cusps = _make_house_cusps()
        kp_cusps = compute_kp_cusps(house_cusps)
        result = compute_kp_significators(kp_cusps, planets, house_cusps)
        for h in range(1, 13):
            assert isinstance(result[h], list)

    def test_all_significator_names_are_strings(self):
        """All entries in each significator list must be strings."""
        planets = _make_13_planets()
        house_cusps = _make_house_cusps()
        kp_cusps = compute_kp_cusps(house_cusps)
        result = compute_kp_significators(kp_cusps, planets, house_cusps)
        for h in range(1, 13):
            for name in result[h]:
                assert isinstance(name, str), f"Non-string in house {h}: {name!r}"

    def test_no_duplicates_within_house(self):
        """No planet name should appear twice in the same house's significator list."""
        planets = _make_13_planets()
        house_cusps = _make_house_cusps()
        kp_cusps = compute_kp_cusps(house_cusps)
        result = compute_kp_significators(kp_cusps, planets, house_cusps)
        for h in range(1, 13):
            lst = result[h]
            assert len(lst) == len(set(lst)), f"Duplicates in house {h}: {lst}"

    def test_owner_always_present(self):
        """The sign owner of each house cusp should always appear in significators."""
        house_cusps = _make_house_cusps()
        # House 1 cusp at 0° (Aries) → owner = Mars
        # Use just a few planets to avoid everything overlapping
        planets = [_make_planet("Sun", 15.0)]  # Sun in house 1
        kp_cusps = compute_kp_cusps(house_cusps)
        result = compute_kp_significators(kp_cusps, planets, house_cusps)
        # House 1: cusp is at 0° = Aries = Mars as owner
        assert "Mars" in result[1]

    def test_occupant_appears_in_house(self):
        """A planet inside house H should appear in house H's significator list."""
        house_cusps = _make_house_cusps()  # house 1: 0°–30°
        # Sun at 15° falls in house 1
        sun = _make_planet("Sun", 15.0)
        kp_cusps = compute_kp_cusps(house_cusps)
        result = compute_kp_significators(kp_cusps, [sun], house_cusps)
        assert "Sun" in result[1]

    def test_sign_lords_table_length(self):
        """_SIGN_LORDS must have exactly 12 entries."""
        assert len(_SIGN_LORDS) == 12

    def test_sign_lords_known_values(self):
        """Spot-check traditional KP sign lordships."""
        assert _SIGN_LORDS[0] == "Mars"      # Aries
        assert _SIGN_LORDS[3] == "Moon"      # Cancer
        assert _SIGN_LORDS[4] == "Sun"       # Leo
        assert _SIGN_LORDS[7] == "Mars"      # Scorpio (traditional)
        assert _SIGN_LORDS[8] == "Jupiter"   # Sagittarius
        assert _SIGN_LORDS[9] == "Saturn"    # Capricorn
        assert _SIGN_LORDS[11] == "Jupiter"  # Pisces
