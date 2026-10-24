"""
Jaimini astrology layer (always Whole Sign / sidereal Lahiri, D-1 based):

- Seven Chara Karakas (AK, AmK, BK, MK, PK, GK, DK) ranked by degree in sign
- Rashi drishti (sign-based aspects) and the planets each karaka aspects
- Karakamsa (the Atmakaraka's Navamsa sign)
- Chara Dasha (K.N. Rao method): Mahadasha -> Antardasha

Conventions chosen (documented because schools differ):
- 7-karaka scheme: Rahu/Ketu are never karakas. Equal degrees keep input order.
- Rahu/Ketu cast and receive rashi drishti like any other graha.
- Chara Dasha: the first Mahadasha is the Lagna sign, starts at birth and runs
  its full length (no birth balance). Two 12-sign cycles (144 years); in the
  second cycle each sign runs 12 minus its first-cycle years (0-year signs are
  omitted).
- Scorpio (Mars/Ketu) and Aquarius (Saturn/Rahu): the lord placed in the sign
  itself is stronger; otherwise the lord with more conjunct grahas; otherwise
  the lord at the higher degree.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Sequence

from app.astro.constants import SIGN_NAMES
from app.astro.karakas import CHARA_KARAKA_PLANETS
from app.astro.vedic import _DAYS_PER_YEAR, _varga_d9

CHARA_KARAKA_ROLES = (
    ("Atmakaraka", "AK", "Self, soul and overall destiny"),
    ("Amatyakaraka", "AmK", "Career, advisers and profession"),
    ("Bhratrikaraka", "BK", "Siblings, courage and mentors"),
    ("Matrikaraka", "MK", "Mother, education and home"),
    ("Putrakaraka", "PK", "Children, creativity and intellect"),
    ("Gnatikaraka", "GK", "Relatives, rivals, disease and obstacles"),
    ("Darakaraka", "DK", "Spouse and partnerships"),
)

_GRAHAS = (*CHARA_KARAKA_PLANETS, "Rahu", "Ketu")

_SIGN_LORDS: Dict[int, tuple] = {
    0: ("Mars",), 1: ("Venus",), 2: ("Mercury",), 3: ("Moon",),
    4: ("Sun",), 5: ("Mercury",), 6: ("Venus",), 7: ("Mars", "Ketu"),
    8: ("Jupiter",), 9: ("Saturn",), 10: ("Saturn", "Rahu"), 11: ("Jupiter",),
}

# Signs whose Chara Dasha sequence (when Lagna) / Antardasha sequence (when the
# Mahadasha sign) runs zodiacally; the other six run in reverse.
_FORWARD_SEQUENCE_SIGNS = frozenset({0, 4, 5, 6, 10, 11})
# Signs from which the count to the sign lord runs zodiacally; the other six
# count backwards.
_FORWARD_COUNT_SIGNS = frozenset({0, 1, 2, 6, 7, 8})

_CYCLES = 2


# ---------------------------------------------------------------------------
# Rashi drishti
# ---------------------------------------------------------------------------

def rashi_drishti_signs(sign_index: int) -> List[int]:
    """
    Signs aspected by ``sign_index`` under Jaimini rashi drishti.

    Movable signs aspect every fixed sign except the adjacent one; fixed signs
    aspect every movable sign except the adjacent one; dual signs aspect the
    other dual signs. The relation is symmetric.
    """
    kind = sign_index % 3  # 0 movable, 1 fixed, 2 dual
    if kind == 0:
        skip = (sign_index + 1) % 12
        return [s for s in range(12) if s % 3 == 1 and s != skip]
    if kind == 1:
        skip = (sign_index - 1) % 12
        return [s for s in range(12) if s % 3 == 0 and s != skip]
    return [s for s in range(12) if s % 3 == 2 and s != sign_index]


# ---------------------------------------------------------------------------
# Chara Dasha
# ---------------------------------------------------------------------------

def _stronger_lord(sign_index: int, candidates: Sequence[str], by_name: Dict[str, Any]) -> str:
    present = [c for c in candidates if c in by_name]
    if len(present) == 1:
        return present[0]
    in_sign = [c for c in present if by_name[c].sign_index == sign_index]
    if len(in_sign) == 1:
        return in_sign[0]

    def conjunct(name: str) -> int:
        sign = by_name[name].sign_index
        return sum(1 for g in _GRAHAS if g != name and g in by_name and by_name[g].sign_index == sign)

    a, b = present
    if conjunct(a) != conjunct(b):
        return a if conjunct(a) > conjunct(b) else b
    return a if by_name[a].degree_in_sign >= by_name[b].degree_in_sign else b


def _sign_lord(sign_index: int, by_name: Dict[str, Any]) -> str:
    lords = _SIGN_LORDS[sign_index]
    return lords[0] if len(lords) == 1 else _stronger_lord(sign_index, lords, by_name)


def _chara_dasha_years(sign_index: int, by_name: Dict[str, Any]) -> int:
    lord_sign = by_name[_sign_lord(sign_index, by_name)].sign_index
    if sign_index in _FORWARD_COUNT_SIGNS:
        distance = (lord_sign - sign_index) % 12
    else:
        distance = (sign_index - lord_sign) % 12
    return distance if distance > 0 else 12


def _sign_sequence(start_sign: int) -> List[int]:
    step = 1 if start_sign in _FORWARD_SEQUENCE_SIGNS else -1
    return [(start_sign + step * i) % 12 for i in range(12)]


def _antardasha_sequence(dasha_sign: int) -> List[int]:
    return _sign_sequence(dasha_sign)[1:] + [dasha_sign]


def _fmt(dt: datetime, utc_offset: timedelta) -> str:
    return (dt + utc_offset).date().isoformat()


def compute_chara_dasha(
    planets: Sequence,
    lagna_sign_index: int,
    birth_dt: datetime,
    utc_offset: timedelta = timedelta(0),
) -> Dict[str, Any]:
    """
    Chara Dasha tree (Mahadasha -> Antardasha), K.N. Rao method.

    ``planets`` are the D-1 sidereal PlanetData entries; ``birth_dt`` the birth
    instant in UTC; dates are reported in the birth place's local calendar date
    (via ``utc_offset``), matching the Vimshottari output.
    """
    if birth_dt.tzinfo is not None:
        birth_dt = birth_dt.astimezone(timezone.utc).replace(tzinfo=None)

    by_name = {p.name: p for p in planets if p.name in _GRAHAS}
    sequence = _sign_sequence(lagna_sign_index)
    first_cycle_years = {s: _chara_dasha_years(s, by_name) for s in sequence}

    dashas: List[Dict[str, Any]] = []
    cursor = birth_dt
    for cycle in range(1, _CYCLES + 1):
        for sign in sequence:
            years = first_cycle_years[sign] if cycle == 1 else 12 - first_cycle_years[sign]
            if years == 0:
                continue
            end = cursor + timedelta(days=years * _DAYS_PER_YEAR)
            sub_days = years * _DAYS_PER_YEAR / 12
            sub_cursor = cursor
            antardashas = []
            for i, sub_sign in enumerate(_antardasha_sequence(sign)):
                sub_end = end if i == 11 else sub_cursor + timedelta(days=sub_days)
                antardashas.append({
                    "sign_index": sub_sign,
                    "sign": SIGN_NAMES[sub_sign],
                    "start_date": _fmt(sub_cursor, utc_offset),
                    "end_date": _fmt(sub_end, utc_offset),
                })
                sub_cursor = sub_end
            dashas.append({
                "sign_index": sign,
                "sign": SIGN_NAMES[sign],
                "cycle": cycle,
                "years": years,
                "start_date": _fmt(cursor, utc_offset),
                "end_date": _fmt(end, utc_offset),
                "antardashas": antardashas,
            })
            cursor = end

    return {
        "direction": "forward" if lagna_sign_index in _FORWARD_SEQUENCE_SIGNS else "reverse",
        "dashas": dashas,
    }


# ---------------------------------------------------------------------------
# Top-level computation
# ---------------------------------------------------------------------------

def _aspected_planets(sign_index: int, exclude: str, signs_to_planets: Dict[int, List[str]]) -> List[str]:
    return [
        name
        for s in rashi_drishti_signs(sign_index)
        for name in signs_to_planets.get(s, [])
        if name != exclude
    ]


def compute_jaimini(
    planets: Sequence,
    birth_dt: datetime,
    utc_offset: timedelta = timedelta(0),
    lagna_sign_index: Optional[int] = None,
) -> Dict[str, Any]:
    """Compute the full Jaimini payload from D-1 sidereal PlanetData entries."""
    if lagna_sign_index is None:
        lagna = next(p for p in planets if p.name == "Ascendant")
        lagna_sign_index = lagna.sign_index

    grahas = [p for p in planets if p.name in _GRAHAS]
    # Lagna can be aspected but never aspects.
    signs_to_planets: Dict[int, List[str]] = {}
    for p in grahas:
        signs_to_planets.setdefault(p.sign_index, []).append(p.name)
    signs_to_planets.setdefault(lagna_sign_index, []).append("Ascendant")

    eligible = [p for p in planets if p.name in CHARA_KARAKA_PLANETS]
    ranked = sorted(eligible, key=lambda p: p.degree_in_sign, reverse=True)

    karakas = []
    for (role, abbr, signifies), planet in zip(CHARA_KARAKA_ROLES, ranked):
        karakas.append({
            "role": role,
            "abbr": abbr,
            "planet": planet.name,
            "sign_index": planet.sign_index,
            "sign_name": planet.sign_name,
            "degree_in_sign": planet.degree_in_sign,
            "signifies": signifies,
            "aspects_signs": rashi_drishti_signs(planet.sign_index),
            "aspects_planets": _aspected_planets(planet.sign_index, planet.name, signs_to_planets),
        })

    drishti_planets = [
        {
            "name": p.name,
            "sign_index": p.sign_index,
            "sign_name": p.sign_name,
            "aspects_signs": rashi_drishti_signs(p.sign_index),
            "aspects_planets": _aspected_planets(p.sign_index, p.name, signs_to_planets),
        }
        for p in grahas
    ]

    karakamsa = None
    if karakas:
        ak = ranked[0]
        karakamsa_sign = _varga_d9(ak.sign_index, ak.degree_in_sign)
        karakamsa = {
            "sign_index": karakamsa_sign,
            "sign_name": SIGN_NAMES[karakamsa_sign],
            "planets": [
                p.name for p in grahas if _varga_d9(p.sign_index, p.degree_in_sign) == karakamsa_sign
            ],
        }

    return {
        "karaka_scheme": 7,
        "lagna_sign_index": lagna_sign_index,
        "lagna_sign_name": SIGN_NAMES[lagna_sign_index],
        "karakas": karakas,
        "rashi_drishti": {
            "sign_aspects": [rashi_drishti_signs(s) for s in range(12)],
            "planets": drishti_planets,
        },
        "karakamsa": karakamsa,
        "chara_dasha": compute_chara_dasha(planets, lagna_sign_index, birth_dt, utc_offset),
    }
