"""
Astrology constants: planet IDs, sign names, nakshatra names,
and varga divisors for the D1–D60 classical divisional chart set.
"""
from __future__ import annotations

import swisseph as swe

# ---------------------------------------------------------------------------
# Planet body IDs (pyswisseph constants)
# ---------------------------------------------------------------------------
PLANET_IDS: dict[str, int] = {
    "Sun": swe.SUN,           # 0
    "Moon": swe.MOON,         # 1
    "Mercury": swe.MERCURY,   # 2
    "Venus": swe.VENUS,       # 3
    "Mars": swe.MARS,         # 4
    "Jupiter": swe.JUPITER,   # 5
    "Saturn": swe.SATURN,     # 6
    "Uranus": swe.URANUS,     # 7
    "Neptune": swe.NEPTUNE,   # 8
    "Pluto": swe.PLUTO,       # 9
    "Rahu": swe.TRUE_NODE,    # 11  (True Node)
    # Ketu is derived from Rahu + 180°, not a direct pyswisseph body
    # Ascendant is derived from swe.houses(), not a direct pyswisseph body
}

# Ordered list of the 13 standard bodies computed for a chart.
# "Ketu" and "Ascendant" are synthetic — computed from Rahu and houses().
PLANET_NAMES_ORDERED: list[str] = [
    "Sun",
    "Moon",
    "Mercury",
    "Venus",
    "Mars",
    "Jupiter",
    "Saturn",
    "Rahu",
    "Ketu",
    "Uranus",
    "Neptune",
    "Pluto",
    "Ascendant",
]

# ---------------------------------------------------------------------------
# Zodiac sign names (index 0–11, starting from Aries)
# ---------------------------------------------------------------------------
SIGN_NAMES: list[str] = [
    "Aries",        # 0
    "Taurus",       # 1
    "Gemini",       # 2
    "Cancer",       # 3
    "Leo",          # 4
    "Virgo",        # 5
    "Libra",        # 6
    "Scorpio",      # 7
    "Sagittarius",  # 8
    "Capricorn",    # 9
    "Aquarius",     # 10
    "Pisces",       # 11
]

# ---------------------------------------------------------------------------
# Nakshatra names (index 0–26)
# ---------------------------------------------------------------------------
NAKSHATRA_NAMES: list[str] = [
    "Ashwini",          # 0
    "Bharani",          # 1
    "Krittika",         # 2
    "Rohini",           # 3
    "Mrigashira",       # 4
    "Ardra",            # 5
    "Punarvasu",        # 6
    "Pushya",           # 7
    "Ashlesha",         # 8
    "Magha",            # 9
    "Purva Phalguni",   # 10
    "Uttara Phalguni",  # 11
    "Hasta",            # 12
    "Chitra",           # 13
    "Swati",            # 14
    "Vishakha",         # 15
    "Anuradha",         # 16
    "Jyeshtha",         # 17
    "Mula",             # 18
    "Purva Ashadha",    # 19
    "Uttara Ashadha",   # 20
    "Shravana",         # 21
    "Dhanishtha",       # 22
    "Shatabhisha",      # 23
    "Purva Bhadrapada", # 24
    "Uttara Bhadrapada",# 25
    "Revati",           # 26
]

# ---------------------------------------------------------------------------
# Varga divisors for the D1–D60 classical divisional chart set
# ---------------------------------------------------------------------------
VARGA_DIVISORS: dict[str, int] = {
    "D1": 1,
    "D2": 2,
    "D3": 3,
    "D4": 4,
    "D7": 7,
    "D9": 9,
    "D10": 10,
    "D12": 12,
    "D16": 16,
    "D20": 20,
    "D24": 24,
    "D30": 30,
    "D40": 40,
    "D45": 45,
    "D60": 60,
}
