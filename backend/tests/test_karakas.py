from __future__ import annotations
from collections import namedtuple

from app.astro.karakas import compute_chara_karakas

FakePlanet = namedtuple("FakePlanet", ["name", "degree_in_sign"])


def test_highest_degree_is_atmakaraka():
    planets = [
        FakePlanet("Sun", 10.0),
        FakePlanet("Moon", 25.0),
        FakePlanet("Mars", 5.0),
    ]
    result = compute_chara_karakas(planets)
    assert result["Moon"] == "Atmakaraka"


def test_second_highest_degree_is_amatyakaraka():
    planets = [
        FakePlanet("Sun", 10.0),
        FakePlanet("Moon", 25.0),
        FakePlanet("Mars", 5.0),
    ]
    result = compute_chara_karakas(planets)
    assert result["Sun"] == "Amatyakaraka"


def test_remaining_planets_have_no_entry():
    planets = [
        FakePlanet("Sun", 10.0),
        FakePlanet("Moon", 25.0),
        FakePlanet("Mars", 5.0),
    ]
    result = compute_chara_karakas(planets)
    assert "Mars" not in result
    assert len(result) == 2


def test_rahu_ketu_and_ascendant_excluded_even_with_high_degree():
    planets = [
        FakePlanet("Rahu", 29.9),
        FakePlanet("Ketu", 29.9),
        FakePlanet("Ascendant", 29.9),
        FakePlanet("Sun", 10.0),
        FakePlanet("Moon", 5.0),
    ]
    result = compute_chara_karakas(planets)
    assert result["Sun"] == "Atmakaraka"
    assert result["Moon"] == "Amatyakaraka"
    assert "Rahu" not in result
    assert "Ketu" not in result
    assert "Ascendant" not in result


def test_all_seven_classical_planets_ranked():
    planets = [
        FakePlanet("Sun", 1.0),
        FakePlanet("Moon", 2.0),
        FakePlanet("Mars", 3.0),
        FakePlanet("Mercury", 4.0),
        FakePlanet("Jupiter", 29.0),
        FakePlanet("Venus", 28.0),
        FakePlanet("Saturn", 6.0),
    ]
    result = compute_chara_karakas(planets)
    assert result["Jupiter"] == "Atmakaraka"
    assert result["Venus"] == "Amatyakaraka"
    assert len(result) == 2


def test_empty_or_single_planet_lists():
    assert compute_chara_karakas([]) == {}
    single = [FakePlanet("Sun", 10.0)]
    result = compute_chara_karakas(single)
    assert result == {"Sun": "Atmakaraka"}
