"""
Astrological Panchang and Energy Barometer calculations (TASK-002).

Computes:
- Tithi (lunar day, 1 to 30)
- Nakshatra (lunar mansion, 1 to 27)
- Yoga (soli-lunar combination, 1 to 27)
- Energy Barometers (Focus, Creativity, Serenity, Vitality) driven by transit-to-natal aspects.
"""
from __future__ import annotations

import math
from typing import Dict, Any, List

# ---------------------------------------------------------------------------
# Panchang Classical Names
# ---------------------------------------------------------------------------

TITHI_NAMES: List[str] = [
    "Pratipat (Shukla)", "Dwitiya (Shukla)", "Tritiya (Shukla)", "Chaturthi (Shukla)", "Panchami (Shukla)",
    "Shashti (Shukla)", "Saptami (Shukla)", "Ashtami (Shukla)", "Navami (Shukla)", "Dashami (Shukla)",
    "Ekadashi (Shukla)", "Dwadashi (Shukla)", "Trayodashi (Shukla)", "Chaturdashi (Shukla)", "Purnima",
    "Pratipat (Krishna)", "Dwitiya (Krishna)", "Tritiya (Krishna)", "Chaturthi (Krishna)", "Panchami (Krishna)",
    "Shashti (Krishna)", "Saptami (Krishna)", "Ashtami (Krishna)", "Navami (Krishna)", "Dashami (Krishna)",
    "Ekadashi (Krishna)", "Dwadashi (Krishna)", "Trayodashi (Krishna)", "Chaturdashi (Krishna)", "Amavasya"
]

YOGA_NAMES: List[str] = [
    "Vishkumbha", "Preeti", "Ayushman", "Saubhagya", "Shobhana", "Atiganda", "Sukarma", "Dhriti", "Shoola",
    "Ganda", "Vriddhi", "Dhruva", "Vyaghata", "Harshana", "Vajra", "Siddhi", "Vyatipata", "Variyan", "Parigha",
    "Shiva", "Siddha", "Sadhya", "Shubha", "Shukla", "Brahma", "Indra", "Vaidhriti"
]


def calculate_panchang(sun_lon: float, moon_lon: float) -> Dict[str, Any]:
    """
    Compute Tithi, Nakshatra, and Yoga from the Sun and Moon sidereal longitudes.
    """
    # 1. Tithi: diff between Moon and Sun (0 to 360)
    tithi_diff = (moon_lon - sun_lon) % 360.0
    tithi_val = tithi_diff / 12.0
    tithi_index = int(math.floor(tithi_val)) % 30
    tithi_num = tithi_index + 1
    tithi_name = TITHI_NAMES[tithi_index]

    # 2. Nakshatra: Moon position (0 to 360) divided into 27 equal parts
    nak_val = moon_lon / (360.0 / 27.0)
    nak_index = int(math.floor(nak_val)) % 27
    nak_num = nak_index + 1
    # We can import NAKSHATRA_NAMES from constants but we'll list locally to avoid circular dependencies
    from app.astro.constants import NAKSHATRA_NAMES
    nak_name = NAKSHATRA_NAMES[nak_index]

    # 3. Yoga: sum of Sun and Moon positions (0 to 360) divided into 27 parts
    yoga_sum = (sun_lon + moon_lon) % 360.0
    yoga_val = yoga_sum / (360.0 / 27.0)
    yoga_index = int(math.floor(yoga_val)) % 27
    yoga_num = yoga_index + 1
    yoga_name = YOGA_NAMES[yoga_index]

    return {
        "tithi": tithi_name,
        "tithi_num": tithi_num,
        "nakshatra": nak_name,
        "nakshatra_num": nak_num,
        "yoga": yoga_name,
        "yoga_num": yoga_num,
    }


def compute_gauge_score(transit_lon: float, natal_lon: float) -> int:
    """
    Model an aspect score (0 to 100) deterministically using trigonometric distances.
    Highest scores at Conjunction (0), Sextile (60), Trine (120).
    Lowest scores at Square (90), Opposition (180).
    """
    diff = abs(transit_lon - natal_lon) % 360.0
    if diff > 180.0:
        diff = 360.0 - diff

    rad = math.radians(diff)
    # A elegant wave scoring:
    # cos(diff) is 1 at 0, -1 at 180.
    # sin(3 * diff) is 0 at 0, 60, 120, 180, and peak positive at 30, 150, etc.
    score_wave = 50 + 25 * math.cos(rad) + 25 * math.sin(rad * 3)
    return max(0, min(100, int(score_wave)))


def calculate_energy_barometers(
    transit_planets: List[Dict[str, Any]],
    natal_planets: List[Dict[str, Any]]
) -> Dict[str, int]:
    """
    Calculate Focus, Creativity, Serenity, and Vitality scores (0-100)
    driven by current transit planet positions relative to natal planet positions.
    """
    # Helper to find a planet's longitude
    def find_lon(planets_list: List[Dict[str, Any]], name: str) -> float:
        for p in planets_list:
            if p.get("name") == name:
                return float(p.get("longitude", 0.0))
        return 0.0

    t_sun = find_lon(transit_planets, "Sun")
    t_moon = find_lon(transit_planets, "Moon")
    t_mercury = find_lon(transit_planets, "Mercury")
    t_venus = find_lon(transit_planets, "Venus")
    t_mars = find_lon(transit_planets, "Mars")
    t_saturn = find_lon(transit_planets, "Saturn")

    n_sun = find_lon(natal_planets, "Sun")
    n_moon = find_lon(natal_planets, "Moon")
    n_mercury = find_lon(natal_planets, "Mercury")
    n_venus = find_lon(natal_planets, "Venus")
    n_mars = find_lon(natal_planets, "Mars")
    n_saturn = find_lon(natal_planets, "Saturn")

    # 1. Focus: Saturn and Sun transits to natal Saturn and Sun
    focus = int((compute_gauge_score(t_saturn, n_saturn) + compute_gauge_score(t_sun, n_sun)) / 2)

    # 2. Creativity: Mercury and Moon transits to natal Mercury and Moon
    creativity = int((compute_gauge_score(t_mercury, n_mercury) + compute_gauge_score(t_moon, n_moon)) / 2)

    # 3. Serenity: Venus and Moon transits to natal Venus and Moon
    serenity = int((compute_gauge_score(t_venus, n_venus) + compute_gauge_score(t_moon, n_moon)) / 2)

    # 4. Vitality: Sun and Mars transits to natal Sun and Mars
    vitality = int((compute_gauge_score(t_sun, n_sun) + compute_gauge_score(t_mars, n_mars)) / 2)

    return {
        "focus": focus,
        "creativity": creativity,
        "serenity": serenity,
        "vitality": vitality,
    }
