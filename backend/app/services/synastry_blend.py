"""
Dual Blend: the synastry coffee-pairing synthesis (TASK-006).

Partners A's Sun sign selects a bean archetype (reusing Task 21's
:class:`~app.services.daily_brew_service.SUN_SIGN_ROAST_PROFILES` table);
partner B's Moon sign selects a roast style (its own table below — the
Moon governs the emotional "mouthfeel" of the relationship, so the roast
descriptor speaks to body, warmth, and finish rather than origin). The two
are combined into a single deterministic recipe with one combined flavor
note, keyed off the relationship between the two signs (same sign, trine,
or everything else) — no AI call, no quota consumption, mirroring the
Daily Brew's zero-AI philosophy.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, List

from app.astro.synastry import SIGN_NAMES
from app.services.daily_brew_service import SUN_SIGN_ROAST_PROFILES

# ---------------------------------------------------------------------------
# Moon sign -> roast style ("roast" side of the Dual Blend).
#
# Deliberately a parallel, smaller vocabulary than the Sun table: the Sun
# side names a bean archetype (origin + character), the Moon side names a
# roast style (how that character is expressed — body, warmth, finish).
# ---------------------------------------------------------------------------
MOON_SIGN_ROAST_PROFILES: Dict[str, Dict[str, str]] = {
    "Aries": {
        "roast_style": "Quick-Fire Medium",
        "mouthfeel": "a bright, immediate cup that lands fast and lingers warmly",
    },
    "Taurus": {
        "roast_style": "Slow Comfort City",
        "mouthfeel": "a plush, unhurried cup that rewards a second sip",
    },
    "Gemini": {
        "roast_style": "Airy Light Blend",
        "mouthfeel": "a nimble, talkative cup that shifts in the glass",
    },
    "Cancer": {
        "roast_style": "Hearthside Soft",
        "mouthfeel": "a gentle, homecoming cup best shared at close range",
    },
    "Leo": {
        "roast_style": "Grand Golden",
        "mouthfeel": "a generous, radiant cup made for the center of the table",
    },
    "Virgo": {
        "roast_style": "Refined Pourover",
        "mouthfeel": "a precise, clean-edged cup with nothing out of place",
    },
    "Libra": {
        "roast_style": "Even-Balanced Medium",
        "mouthfeel": "a poised, sociable cup that never tips too far either way",
    },
    "Scorpio": {
        "roast_style": "Deep Midnight Dark",
        "mouthfeel": "an intense, hidden-depths cup that opens slowly",
    },
    "Sagittarius": {
        "roast_style": "Open-Road Medium-Dark",
        "mouthfeel": "an easygoing, wide-horizon cup that travels well",
    },
    "Capricorn": {
        "roast_style": "Patient Full-French",
        "mouthfeel": "a disciplined, long-finish cup built to last",
    },
    "Aquarius": {
        "roast_style": "Off-Grid Experimental",
        "mouthfeel": "an unconventional cup that keeps surprising on the finish",
    },
    "Pisces": {
        "roast_style": "Misty Filter Soft",
        "mouthfeel": "a dreamy, dissolving cup that blurs the edges",
    },
}

# Sign -> combined flavor-note fragment, keyed by the classical aspect
# between the two partner signs (distance counted around the zodiac).


def _relation_kind(sign_a_index: int, sign_b_index: int) -> str:
    delta = (sign_b_index - sign_a_index) % 12
    if delta == 0:
        return "same"
    if delta in (4, 8) or delta in (2, 10):
        # Trine (5th/9th from each other) and 3rd/11th friendships harmonize
        return "harmonious"
    if delta == 6 or delta in (3, 9):
        # 7th (opposites) and kendra placements (4th/10th) work together
        return "complementary"
    # 6th/8th (shad-ashtaka) and 2nd/12th pairings need a slower pour
    return "nuanced"


_RELATION_NOTES: Dict[str, str] = {
    "same": "Two cups, one character — the blend amplifies what you both already love.",
    "harmonious": "The bean and the roast agree — this blend comes together with little bitterness.",
    "complementary": "Each side supplies what the other brews without — a blend that works when you work at it.",
    "nuanced": "An acquired-taste blend — let it steep; the flavors reveal themselves with time.",
}


@dataclass
class DualBlend:
    """One blended coffee recipe for a synastry pair (TASK-006)."""

    bean_archetype: str
    bean_flavor_notes: List[str]
    roast_style: str
    combined_note: str


def compute_dual_blend(sun_sign_a: str, moon_sign_b: str) -> DualBlend:
    """
    Blend partner A's solar bean profile with partner B's lunar roast style
    into one deterministic recipe.

    Args:
        sun_sign_a:  Partner A's Sun sign (from the already-computed chart).
        moon_sign_b: Partner B's Moon sign.

    Returns:
        A :class:`DualBlend` with the bean archetype (A), the roast style
        (B), and a combined tasting note keyed off the aspect between the
        two signs.

    Raises:
        KeyError: if either sign is not one of the 12 classical signs
                  (should not happen for chart-produced positions).
    """
    bean = SUN_SIGN_ROAST_PROFILES[sun_sign_a]
    roast = MOON_SIGN_ROAST_PROFILES[moon_sign_b]

    note = _RELATION_NOTES[_relation_kind(
        SIGN_NAMES.index(sun_sign_a), SIGN_NAMES.index(moon_sign_b)
    )]

    return DualBlend(
        bean_archetype=bean["roast_archetype"],
        bean_flavor_notes=list(bean["flavor_notes"]),
        roast_style=roast["roast_style"],
        combined_note=note,
    )
