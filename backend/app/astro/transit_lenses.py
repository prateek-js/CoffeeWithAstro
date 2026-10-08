"""
Pure helpers for the dual-lens (Lagna + Moon) transit snapshot.

No DB, IO or ephemeris access: everything here is a function of sign numbers,
house numbers and the stored Vimshottari tree, so it is trivially testable.

Conventions and assumptions
---------------------------
* Sign ids are 1-based (1 = Aries ... 12 = Pisces) at this module's boundary.
  The house formula is base-agnostic (only the difference matters), so
  0-based callers get identical houses as long as both arguments share a base.
* Gochara (transit) favourable houses are classically counted from the natal
  Moon. The same sets are reused for the Lagna lens - that is an assumption of
  this feature, not classical doctrine.
* Rahu/Ketu favourable houses are likewise an assumption (sources differ);
  they have no Ashtakavarga (no BAV) and no Vedha rules here.
* Vedha blockers: any OTHER planet (nodes included) sitting in the paired
  obstruction house from the Moon, except the classical exception pairs
  Sun<->Saturn and Moon<->Mercury, which never obstruct each other.
* Dasha dates are stored as ISO dates (no time of day); a period covers
  ``start_date <= day < end_date`` so a boundary day belongs to the new period.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Dict, FrozenSet, List, Literal, Mapping, Optional, Tuple

TRANSIT_PLANETS: Tuple[str, ...] = (
    "sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn", "rahu", "ketu",
)

# The seven grahas that have a Bhinnashtakavarga chart (nodes do not).
BAV_PLANETS: Tuple[str, ...] = (
    "sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn",
)
BAV_CONTRIBUTORS: Tuple[str, ...] = BAV_PLANETS + ("lagna",)

ConflictCode = Literal["bittersweet", "resilience"]

# ---------------------------------------------------------------------------
# Gochara favourable houses (counted from the reference point)
# ---------------------------------------------------------------------------

FAVORABLE_HOUSES: Dict[str, FrozenSet[int]] = {
    "sun": frozenset({3, 6, 10, 11}),
    "moon": frozenset({1, 3, 6, 7, 10, 11}),
    "mars": frozenset({3, 6, 11}),
    "mercury": frozenset({2, 4, 6, 8, 10, 11}),
    "jupiter": frozenset({2, 5, 7, 9, 11}),
    "venus": frozenset({1, 2, 3, 4, 5, 8, 9, 11, 12}),
    "saturn": frozenset({3, 6, 11}),
    "rahu": frozenset({3, 6, 10, 11}),
    "ketu": frozenset({3, 6, 11}),
}

# favourable house -> obstruction (vedha) house
VEDHA_HOUSES: Dict[str, Dict[int, int]] = {
    "sun": {3: 9, 6: 12, 10: 4, 11: 5},
    "moon": {1: 5, 3: 9, 6: 12, 7: 2, 10: 4, 11: 8},
    "mars": {3: 12, 6: 9, 11: 5},
    "mercury": {2: 5, 4: 3, 6: 9, 8: 1, 10: 7, 11: 12},
    "jupiter": {2: 12, 5: 4, 7: 3, 9: 10, 11: 8},
    "venus": {1: 8, 2: 7, 3: 1, 4: 10, 5: 9, 8: 5, 9: 11, 11: 6, 12: 6},
    "saturn": {3: 12, 6: 9, 11: 5},
}

# Pairs that never obstruct one another.
VEDHA_EXCEPTIONS: FrozenSet[FrozenSet[str]] = frozenset(
    {frozenset({"sun", "saturn"}), frozenset({"moon", "mercury"})}
)

# ---------------------------------------------------------------------------
# Bhinnashtakavarga benefic-house tables (BPHS): BAV_TABLE[planet][contributor]
# = houses, counted from the contributor's natal sign, that earn a point.
# ---------------------------------------------------------------------------


def _h(*houses: int) -> FrozenSet[int]:
    return frozenset(houses)


BAV_TABLE: Dict[str, Dict[str, FrozenSet[int]]] = {
    "sun": {
        "sun": _h(1, 2, 4, 7, 8, 9, 10, 11),
        "moon": _h(3, 6, 10, 11),
        "mars": _h(1, 2, 4, 7, 8, 9, 10, 11),
        "mercury": _h(3, 5, 6, 9, 10, 11, 12),
        "jupiter": _h(5, 6, 9, 11),
        "venus": _h(6, 7, 12),
        "saturn": _h(1, 2, 4, 7, 8, 9, 10, 11),
        "lagna": _h(3, 4, 6, 10, 11, 12),
    },
    "moon": {
        "sun": _h(3, 6, 7, 8, 10, 11),
        "moon": _h(1, 3, 6, 7, 10, 11),
        "mars": _h(2, 3, 5, 6, 9, 10, 11),
        "mercury": _h(1, 3, 4, 5, 7, 8, 10, 11),
        "jupiter": _h(1, 4, 7, 8, 10, 11, 12),
        "venus": _h(3, 4, 5, 7, 9, 10, 11),
        "saturn": _h(3, 5, 6, 11),
        "lagna": _h(3, 6, 10, 11),
    },
    "mars": {
        "sun": _h(3, 5, 6, 10, 11),
        "moon": _h(3, 6, 11),
        "mars": _h(1, 2, 4, 7, 8, 10, 11),
        "mercury": _h(3, 5, 6, 11),
        "jupiter": _h(6, 10, 11, 12),
        "venus": _h(6, 8, 11, 12),
        "saturn": _h(1, 4, 7, 8, 9, 10, 11),
        "lagna": _h(1, 3, 6, 10, 11),
    },
    "mercury": {
        "sun": _h(5, 6, 9, 11, 12),
        "moon": _h(2, 4, 6, 8, 10, 11),
        "mars": _h(1, 2, 4, 7, 8, 9, 10, 11),
        "mercury": _h(1, 3, 5, 6, 9, 10, 11, 12),
        "jupiter": _h(6, 8, 11, 12),
        "venus": _h(1, 2, 3, 4, 5, 8, 9, 11),
        "saturn": _h(1, 2, 4, 7, 8, 9, 10, 11),
        "lagna": _h(1, 2, 4, 6, 8, 10, 11),
    },
    "jupiter": {
        "sun": _h(1, 2, 3, 4, 7, 8, 9, 10, 11),
        "moon": _h(2, 5, 7, 9, 11),
        "mars": _h(1, 2, 4, 7, 8, 10, 11),
        "mercury": _h(1, 2, 4, 5, 6, 9, 10, 11),
        "jupiter": _h(1, 2, 3, 4, 7, 8, 10, 11),
        "venus": _h(2, 5, 6, 9, 10, 11),
        "saturn": _h(3, 5, 6, 12),
        "lagna": _h(1, 2, 4, 5, 6, 7, 9, 10, 11),
    },
    "venus": {
        "sun": _h(8, 11, 12),
        "moon": _h(1, 2, 3, 4, 5, 8, 9, 11, 12),
        "mars": _h(3, 5, 6, 9, 11, 12),
        "mercury": _h(3, 5, 6, 9, 11),
        "jupiter": _h(5, 8, 9, 10, 11),
        "venus": _h(1, 2, 3, 4, 5, 8, 9, 10, 11),
        "saturn": _h(3, 4, 5, 8, 9, 10, 11),
        "lagna": _h(1, 2, 3, 4, 5, 8, 9, 11),
    },
    "saturn": {
        "sun": _h(1, 2, 4, 7, 8, 10, 11),
        "moon": _h(3, 6, 11),
        "mars": _h(3, 5, 6, 10, 11, 12),
        "mercury": _h(6, 8, 9, 10, 11, 12),
        "jupiter": _h(5, 6, 11, 12),
        "venus": _h(6, 11, 12),
        "saturn": _h(3, 5, 6, 11),
        "lagna": _h(1, 3, 4, 6, 10, 11),
    },
}


# ---------------------------------------------------------------------------
# House offsets
# ---------------------------------------------------------------------------


def _house_offset(transit_sign: int, reference_sign: int) -> int:
    return (transit_sign - reference_sign + 12) % 12 + 1


def get_house_from_lagna(transit_sign: int, lagna_sign: int) -> int:
    """House (1-12) a transiting sign occupies counted from the natal Lagna."""
    return _house_offset(transit_sign, lagna_sign)


def get_house_from_moon(transit_sign: int, moon_sign: int) -> int:
    """House (1-12) a transiting sign occupies counted from the natal Moon."""
    return _house_offset(transit_sign, moon_sign)


# ---------------------------------------------------------------------------
# Ashtakavarga
# ---------------------------------------------------------------------------


def compute_natal_bav(natal_signs: Mapping[str, int]) -> Dict[str, List[int]]:
    """
    Bhinnashtakavarga for the seven grahas.

    ``natal_signs`` maps each of ``BAV_CONTRIBUTORS`` (lowercase planet names
    plus ``"lagna"``) to its natal sign id (1-12). Returns, per planet, a list
    of 12 scores (0-8) indexed by ``sign_id - 1``.
    """
    missing = [c for c in BAV_CONTRIBUTORS if c not in natal_signs]
    if missing:
        raise ValueError(f"natal_signs is missing contributors: {missing}")

    result: Dict[str, List[int]] = {}
    for planet in BAV_PLANETS:
        scores: List[int] = []
        for sign in range(1, 13):
            score = 0
            for contributor in BAV_CONTRIBUTORS:
                house = _house_offset(sign, natal_signs[contributor])
                if house in BAV_TABLE[planet][contributor]:
                    score += 1
            scores.append(score)
        result[planet] = scores
    return result


def bav_score(bav: Mapping[str, List[int]], planet: str, sign_id: int) -> Optional[int]:
    """BAV points of ``planet`` in ``sign_id``; None for planets without a BAV."""
    scores = bav.get(planet)
    if scores is None:
        return None
    return scores[sign_id - 1]


# ---------------------------------------------------------------------------
# Favourability, Vedha, conflict
# ---------------------------------------------------------------------------


def is_favorable(planet: str, house: int) -> bool:
    return house in FAVORABLE_HOUSES.get(planet, frozenset())


@dataclass(frozen=True)
class VedhaResult:
    is_blocked: bool = False
    vedha_house: Optional[int] = None
    blocked_by: List[str] = field(default_factory=list)


def check_vedha(
    planet: str,
    house_from_moon: int,
    houses_from_moon: Mapping[str, int],
) -> VedhaResult:
    """
    Vedha (obstruction) check for ``planet`` transiting ``house_from_moon``.

    Only a planet in a favourable house can be obstructed. ``houses_from_moon``
    holds every planet's current house from the natal Moon (the planet itself
    is ignored).
    """
    vedha_house = VEDHA_HOUSES.get(planet, {}).get(house_from_moon)
    if vedha_house is None:
        return VedhaResult()

    blocked_by = [
        other
        for other, house in houses_from_moon.items()
        if other != planet
        and house == vedha_house
        and frozenset({planet, other}) not in VEDHA_EXCEPTIONS
    ]
    return VedhaResult(
        is_blocked=bool(blocked_by), vedha_house=vedha_house, blocked_by=blocked_by
    )


def classify_conflict(lagna_favorable: bool, moon_favorable: bool) -> Optional[ConflictCode]:
    """Lens disagreement code; the display text lives in the frontend."""
    if lagna_favorable and not moon_favorable:
        return "bittersweet"
    if moon_favorable and not lagna_favorable:
        return "resilience"
    return None


# ---------------------------------------------------------------------------
# Vimshottari
# ---------------------------------------------------------------------------


def _node_covers(node: Mapping[str, Any], day: str) -> bool:
    return str(node["start_date"]) <= day < str(node["end_date"])


def active_dasha_lords(
    dashas: Optional[Mapping[str, Any]], at: datetime
) -> Tuple[Optional[str], Optional[str]]:
    """
    (maha_lord, antar_lord) active at ``at``, lowercase, from the stored tree.

    Returns ``(None, None)`` when ``at`` falls outside the tree, and
    ``(maha, None)`` in the (rounding-only) case that no antardasha covers it.
    """
    if not dashas:
        return None, None
    if at.tzinfo is not None:
        at = at.astimezone(timezone.utc)
    day = at.date().isoformat()

    for maha in dashas.get("dashas", []):
        if not _node_covers(maha, day):
            continue
        antar_lord: Optional[str] = None
        for antar in maha.get("antardashas", []):
            if _node_covers(antar, day):
                antar_lord = str(antar["lord"]).lower()
                break
        return str(maha["lord"]).lower(), antar_lord
    return None, None
