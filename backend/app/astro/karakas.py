"""
Jaimini chara karaka (movable significator) computation.

Atmakaraka and Amatyakaraka are ranked by degree_in_sign among the 7
classical planets in the D-1 (Rashi) chart — Rahu/Ketu are excluded, matching
the convention already used in dignity.py and house_lord.py.
"""
from __future__ import annotations

from typing import Dict, Sequence

CHARA_KARAKA_PLANETS = ("Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn")


def compute_chara_karakas(planets: Sequence) -> Dict[str, str]:
    """
    Return {planet_name: "Atmakaraka" | "Amatyakaraka"} for the two classical
    planets with the highest degree_in_sign in the D-1 chart.

    Ties are broken by the input list's original ordering (no classical
    tie-break rule is applied here).
    """
    eligible = [p for p in planets if p.name in CHARA_KARAKA_PLANETS]
    ranked = sorted(eligible, key=lambda p: p.degree_in_sign, reverse=True)

    result: Dict[str, str] = {}
    if len(ranked) >= 1:
        result[ranked[0].name] = "Atmakaraka"
    if len(ranked) >= 2:
        result[ranked[1].name] = "Amatyakaraka"
    return result
