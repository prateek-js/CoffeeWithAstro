"""
KP (Krishnamurti Paddhati) sublord lookup table.

The 360° zodiac is divided into 243 sub-divisions (27 nakshatras × 9 sub-lords
each) based on the Vimshottari Dasha proportional arcs.

Construction:
- 27 nakshatras, each spanning 13°20' (13.3333...°)
- Each nakshatra is subdivided into 9 sub-lords in Vimshottari order, cycling
  starting from the nakshatra's own lord
- Sub-lord arc length = (sub_lord_years / 120) × 13.3333°

The sub-sub-lord field records the first lord of the *next* level (i.e. the
sub-lord of the sub-lord's first sub-division) for display / convenience.

Total entries = 27 × 9 = 243, covering 0–360° with no gaps.
"""
from __future__ import annotations

from typing import List

# ---------------------------------------------------------------------------
# Vimshottari constants
# ---------------------------------------------------------------------------

#: Cyclic lord order — nakshatra index % 9 maps to this list.
NAKSHATRA_LORDS: List[str] = [
    "Ketu",     # 0
    "Venus",    # 1
    "Sun",      # 2
    "Moon",     # 3
    "Mars",     # 4
    "Rahu",     # 5
    "Jupiter",  # 6
    "Saturn",   # 7
    "Mercury",  # 8
]

#: Vimshottari period lengths in years (total = 120).
VIMSHOTTARI_YEARS: dict[str, int] = {
    "Ketu": 7,
    "Venus": 20,
    "Sun": 6,
    "Moon": 10,
    "Mars": 7,
    "Rahu": 18,
    "Jupiter": 16,
    "Saturn": 19,
    "Mercury": 17,
}

_TOTAL_YEARS: int = 120
_NAKSHATRA_SPAN: float = 360.0 / 27  # 13.3333...°


# ---------------------------------------------------------------------------
# Build the KP subdivision table
# ---------------------------------------------------------------------------

def _build_kp_subdivisions() -> List[dict]:
    """
    Build the 243-entry KP sublord table.

    Each entry is a dict:
    {
        "nakshatra_index": int,   # 0–26
        "star_lord":       str,   # nakshatra lord
        "sub_lord":        str,   # sub-division lord
        "sub_sub_lord":    str,   # first lord of next level (sub-lord of sub-lord)
        "start_deg":       float, # absolute sidereal longitude [0, 360)
        "end_deg":         float,
    }
    """
    entries: List[dict] = []

    for nak_idx in range(27):
        nak_start = nak_idx * _NAKSHATRA_SPAN
        star_lord = NAKSHATRA_LORDS[nak_idx % 9]

        # Sub-lords cycle starting from the star lord's position in NAKSHATRA_LORDS
        star_lord_pos = NAKSHATRA_LORDS.index(star_lord)
        current_deg = nak_start

        for sub_i in range(9):
            sub_lord = NAKSHATRA_LORDS[(star_lord_pos + sub_i) % 9]
            sub_lord_years = VIMSHOTTARI_YEARS[sub_lord]
            arc = (sub_lord_years / _TOTAL_YEARS) * _NAKSHATRA_SPAN

            start_deg = current_deg
            end_deg = current_deg + arc

            # sub_sub_lord: first sub-lord of the sub-lord's own cycle
            # (the lord at the start of sub_lord's sub-division sequence)
            sub_sub_lord = sub_lord  # same as sub_lord's first sub-division lord

            entries.append({
                "nakshatra_index": nak_idx,
                "star_lord": star_lord,
                "sub_lord": sub_lord,
                "sub_sub_lord": sub_sub_lord,
                "start_deg": round(start_deg, 10),
                "end_deg": round(end_deg, 10),
            })

            current_deg = end_deg

    return entries


#: The 243-entry KP sublord table covering 0–360° sidereal longitude.
KP_SUBDIVISIONS: List[dict] = _build_kp_subdivisions()
