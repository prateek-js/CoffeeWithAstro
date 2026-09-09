"""
Classical Vedic planetary dignity (exaltation, debilitation, moolatrikona, own sign) calculations (TASK-003).
"""
from __future__ import annotations

from typing import Literal

# Planetary relationships / dignity rules
# 0 = Aries, 1 = Taurus, ..., 11 = Pisces

def compute_dignity(
    planet_name: str,
    sign_index: int,
    degree_in_sign: float
) -> Literal["exalted", "debilitated", "moolatrikona", "own", "neutral"]:
    """
    Return the classical Vedic dignity for a planet.
    """
    if planet_name == "Sun":
        if sign_index == 0:  # Aries
            return "exalted" if degree_in_sign <= 10.0 else "neutral"
        if sign_index == 6:  # Libra
            return "debilitated" if degree_in_sign <= 10.0 else "neutral"
        if sign_index == 4:  # Leo
            return "moolatrikona" if degree_in_sign <= 20.0 else "own"
        return "neutral"

    elif planet_name == "Moon":
        if sign_index == 1:  # Taurus
            return "exalted" if degree_in_sign <= 3.0 else "moolatrikona"
        if sign_index == 7:  # Scorpio
            return "debilitated" if degree_in_sign <= 3.0 else "neutral"
        if sign_index == 3:  # Cancer
            return "own"
        return "neutral"

    elif planet_name == "Mars":
        if sign_index == 9:  # Capricorn
            return "exalted" if degree_in_sign <= 28.0 else "neutral"
        if sign_index == 3:  # Cancer
            return "debilitated" if degree_in_sign <= 28.0 else "neutral"
        if sign_index == 0:  # Aries
            return "moolatrikona" if degree_in_sign <= 12.0 else "own"
        if sign_index == 7:  # Scorpio
            return "own"
        return "neutral"

    elif planet_name == "Mercury":
        if sign_index == 5:  # Virgo
            if degree_in_sign <= 15.0:
                return "exalted"
            elif degree_in_sign <= 20.0:
                return "moolatrikona"
            else:
                return "own"
        if sign_index == 11:  # Pisces
            return "debilitated" if degree_in_sign <= 15.0 else "neutral"
        if sign_index == 2:  # Gemini
            return "own"
        return "neutral"

    elif planet_name == "Jupiter":
        if sign_index == 3:  # Cancer
            return "exalted" if degree_in_sign <= 5.0 else "neutral"
        if sign_index == 9:  # Capricorn
            return "debilitated" if degree_in_sign <= 5.0 else "neutral"
        if sign_index == 8:  # Sagittarius
            return "moolatrikona" if degree_in_sign <= 10.0 else "own"
        if sign_index == 11:  # Pisces
            return "own"
        return "neutral"

    elif planet_name == "Venus":
        if sign_index == 11:  # Pisces
            return "exalted" if degree_in_sign <= 27.0 else "neutral"
        if sign_index == 5:  # Virgo
            return "debilitated" if degree_in_sign <= 27.0 else "neutral"
        if sign_index == 6:  # Libra
            return "moolatrikona" if degree_in_sign <= 15.0 else "own"
        if sign_index == 1:  # Taurus
            return "own"
        return "neutral"

    elif planet_name == "Saturn":
        if sign_index == 6:  # Libra
            return "exalted" if degree_in_sign <= 20.0 else "neutral"
        if sign_index == 0:  # Aries
            return "debilitated" if degree_in_sign <= 20.0 else "neutral"
        if sign_index == 10:  # Aquarius
            return "moolatrikona" if degree_in_sign <= 20.0 else "own"
        if sign_index == 9:  # Capricorn
            return "own"
        return "neutral"

    return "neutral"
