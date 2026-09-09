from __future__ import annotations
import pytest
from app.astro.dignity import compute_dignity

def test_sun_dignity():
    # Sun exalted in Aries (0) <= 10 deg
    assert compute_dignity("Sun", 0, 5.0) == "exalted"
    assert compute_dignity("Sun", 0, 15.0) == "neutral"
    # Sun debilitated in Libra (6) <= 10 deg
    assert compute_dignity("Sun", 6, 8.0) == "debilitated"
    # Sun in Leo (4) moolatrikona <= 20, own otherwise
    assert compute_dignity("Sun", 4, 15.0) == "moolatrikona"
    assert compute_dignity("Sun", 4, 25.0) == "own"
    # Sun in other signs
    assert compute_dignity("Sun", 1, 10.0) == "neutral"

def test_moon_dignity():
    # Moon exalted in Taurus (1) <= 3 deg, moolatrikona otherwise
    assert compute_dignity("Moon", 1, 2.0) == "exalted"
    assert compute_dignity("Moon", 1, 10.0) == "moolatrikona"
    # Moon debilitated in Scorpio (7) <= 3 deg
    assert compute_dignity("Moon", 7, 2.0) == "debilitated"
    assert compute_dignity("Moon", 7, 10.0) == "neutral"
    # Moon in Cancer (3) is own sign
    assert compute_dignity("Moon", 3, 10.0) == "own"

def test_saturn_dignity():
    # Saturn exalted in Libra (6) <= 20 deg
    assert compute_dignity("Saturn", 6, 15.0) == "exalted"
    # Saturn in Aquarius (10) moolatrikona <= 20, own otherwise
    assert compute_dignity("Saturn", 10, 10.0) == "moolatrikona"
    assert compute_dignity("Saturn", 10, 25.0) == "own"

def test_mars_dignity():
    # Mars exalted in Capricorn (9) <= 28 deg (upper boundary inclusive)
    assert compute_dignity("Mars", 9, 27.0) == "exalted"
    assert compute_dignity("Mars", 9, 28.0) == "exalted"
    assert compute_dignity("Mars", 9, 29.0) == "neutral"
    # Mars debilitated in Cancer (3) <= 28 deg
    assert compute_dignity("Mars", 3, 28.0) == "debilitated"
    # Mars moolatrikona in Aries (0) <= 12 deg (boundary inclusive), own after
    assert compute_dignity("Mars", 0, 11.9) == "moolatrikona"
    assert compute_dignity("Mars", 0, 12.0) == "moolatrikona"
    assert compute_dignity("Mars", 0, 12.1) == "own"
    # Mars own Scorpio (7)
    assert compute_dignity("Mars", 7, 20.0) == "own"

def test_mercury_dignity():
    # Mercury Virgo (5): exalted 0-15 (inclusive), moolatrikona 15-20, own 20+
    assert compute_dignity("Mercury", 5, 14.9) == "exalted"
    assert compute_dignity("Mercury", 5, 15.0) == "exalted"
    assert compute_dignity("Mercury", 5, 15.1) == "moolatrikona"
    assert compute_dignity("Mercury", 5, 20.0) == "moolatrikona"
    assert compute_dignity("Mercury", 5, 20.1) == "own"
    # Mercury debilitated in Pisces (11) <= 15 deg
    assert compute_dignity("Mercury", 11, 15.0) == "debilitated"
    # Mercury own Gemini (2)
    assert compute_dignity("Mercury", 2, 25.0) == "own"

def test_jupiter_dignity():
    # Jupiter exalted in Cancer (3) <= 5 deg (inclusive)
    assert compute_dignity("Jupiter", 3, 4.9) == "exalted"
    assert compute_dignity("Jupiter", 3, 5.0) == "exalted"
    assert compute_dignity("Jupiter", 3, 5.1) == "neutral"
    # Jupiter debilitated in Capricorn (9) <= 5 deg
    assert compute_dignity("Jupiter", 9, 5.0) == "debilitated"
    # Jupiter moolatrikona in Sagittarius (8) <= 10 deg (inclusive), own after
    assert compute_dignity("Jupiter", 8, 9.9) == "moolatrikona"
    assert compute_dignity("Jupiter", 8, 10.0) == "moolatrikona"
    assert compute_dignity("Jupiter", 8, 10.1) == "own"
    # Jupiter own Pisces (11)
    assert compute_dignity("Jupiter", 11, 20.0) == "own"

def test_venus_dignity():
    # Venus exalted in Pisces (11) through 27 deg (classical full range,
    # deep exaltation 27 deg); 27-30 deg is neutral.
    assert compute_dignity("Venus", 11, 26.9) == "exalted"
    assert compute_dignity("Venus", 11, 27.0) == "exalted"
    assert compute_dignity("Venus", 11, 28.0) == "neutral"
    # Venus debilitated in Virgo (5) through 27 deg
    assert compute_dignity("Venus", 5, 27.0) == "debilitated"
    assert compute_dignity("Venus", 5, 28.0) == "neutral"
    # Venus moolatrikona in Libra (6) <= 15 deg (inclusive), own after
    assert compute_dignity("Venus", 6, 14.9) == "moolatrikona"
    assert compute_dignity("Venus", 6, 15.0) == "moolatrikona"
    assert compute_dignity("Venus", 6, 15.1) == "own"
    # Venus own Taurus (1)
    assert compute_dignity("Venus", 1, 20.0) == "own"

def test_unknown_planet_is_neutral():
    # Outer planets / nodes have no classical dignity assignment here.
    assert compute_dignity("Rahu", 0, 5.0) == "neutral"
    assert compute_dignity("Ketu", 7, 5.0) == "neutral"
    assert compute_dignity("Uranus", 4, 5.0) == "neutral"

def test_boundary_inclusive_at_exactly_zero():
    # Every planet at 0 deg in its exaltation sign is exalted.
    assert compute_dignity("Sun", 0, 0.0) == "exalted"
    assert compute_dignity("Moon", 1, 0.0) == "exalted"
    assert compute_dignity("Mars", 9, 0.0) == "exalted"
    assert compute_dignity("Mercury", 5, 0.0) == "exalted"
    assert compute_dignity("Jupiter", 3, 0.0) == "exalted"
    assert compute_dignity("Venus", 11, 0.0) == "exalted"
    assert compute_dignity("Saturn", 6, 0.0) == "exalted"
