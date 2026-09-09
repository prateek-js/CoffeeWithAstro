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
