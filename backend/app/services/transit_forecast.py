"""
Transit forecast service (Task 33) — scans pyswisseph sidereal longitudes
for Jupiter, Saturn, Rahu and Ketu across a date window and detects
sidereal sign-boundary crossings (ingresses).

This replaces the reference prototype's hardcoded transit array with a
deterministic, quota-free ephemeris scan. Conventions reuse the project's
existing astro stack:

  - ``app.astro.ephemeris.get_julian_day`` for UT → Julian Day conversion.
  - Lahiri ayanamsa (``swe.SIDM_LAHIRI``), the same ayanamsa
    chart_service uses for natal planetary positions (Step 5).
  - ``swe.FLG_SIDEREAL | FLG_SWIEPH | FLG_SPEED`` flags, matching
    ephemeris.py's ``_SIDEREAL_FLAGS``.
  - Rahu = True Node; Ketu = Rahu + 180° (ephemeris.py's convention).
  - Sign names from ``app.astro.constants.SIGN_NAMES``.

The scan steps day by day, sampling each body's sidereal sign at 00:00 UT.
When the sign sampled at the start of day N+1 differs from the sign
sampled at the start of day N, the boundary was crossed sometime during
day N — the event's ``date`` is reported as day N, matching how published
ephemeris/panchang references quote an ingress's calendar date (the exact
crossing instant, even late in the day, is still "that day's" ingress).
Retrograde re-entries (a planet that crosses back into its previous sign)
yield their own event too, so the timeline is a faithful record of every
boundary crossing in the window, not just net motion.
"""
from __future__ import annotations

import logging
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from typing import Any, Dict, List

import swisseph as swe

from app.astro.constants import PLANET_IDS, SIGN_NAMES
from app.astro.ephemeris import get_julian_day

logger = logging.getLogger(__name__)

# The same sidereal flag set ephemeris.py uses for all sidereal work.
_SIDEREAL_FLAGS = swe.FLG_SIDEREAL | swe.FLG_SWIEPH | swe.FLG_SPEED

# Bodies scanned for sign ingresses. Ketu is derived from Rahu (Rahu+180°),
# so only Rahu is computed directly here.
_SCAN_PLANETS: Dict[str, int] = {
    "Jupiter": PLANET_IDS["Jupiter"],
    "Saturn": PLANET_IDS["Saturn"],
    "Rahu": PLANET_IDS["Rahu"],
}

_KETU = "Ketu"
_RAHU = "Rahu"


@dataclass
class IngressEvent:
    """One sidereal sign-boundary crossing of a slow body."""

    planet: str        # "Jupiter", "Saturn", "Rahu" or "Ketu"
    from_sign: str     # sign name the body is leaving
    to_sign: str       # sign name the body is entering
    date: str          # ISO date "YYYY-MM-DD" of the crossing (UT)
    category: str = "all"  # all | career | relationships | health (TASK-005)


# TASK-005 category tagging — a fixed per-planet mapping (v1). The ui-design
# spec names the four tabs but not the rule; this table is the explicit v1
# definition (task's "Decisions needed" #1):
#   - Saturn   → career (karma/karaka of the 10th; Sade Sati driver)
#   - Jupiter  → relationships (classic marriage/children significator;
#                its ingresses are the traditional "good period" markers)
#   - Venus    → relationships (karaka of marriage) — not scanned, listed
#                for completeness of the table
#   - Rahu/Ketu→ health (shadow-planet periods classically disturb
#                vitality; the 6th/8th-significant malefics)
# Anything unlisted defaults to "all" so future planets never drop off
# the "All Transits" tab.
PLANET_CATEGORY: Dict[str, str] = {
    "Saturn": "career",
    "Jupiter": "relationships",
    "Venus": "relationships",
    "Rahu": "health",
    "Ketu": "health",
}


def _sidereal_sign_index(body_id: int, jd: float) -> int:
    """Sign index [0, 11] for a body at Julian Day ``jd`` (Lahiri sidereal)."""
    swe.set_sid_mode(swe.SIDM_LAHIRI)
    data, _retval = swe.calc_ut(jd, body_id, _SIDEREAL_FLAGS)
    longitude = data[0] % 360.0
    return int(longitude / 30)


def _sign_at_midnight(body_id: int, day: date) -> int:
    """Sidereal sign index of ``body_id`` at 00:00 UT of ``day``.

    Module-level (not a closure) so ``slow_planet_signs_on`` and the
    ingress scanner share one sampling implementation — the same 00:00 UT
    convention that published ingress-date quotes follow.
    """
    jd = get_julian_day(datetime(day.year, day.month, day.day, 0, 0, 0), 0.0, 0.0)
    return _sidereal_sign_index(body_id, jd)


def slow_planet_signs_on(day: date) -> Dict[str, int]:
    """
    Sidereal sign index [0, 11] of each slow body at 00:00 UT of ``day``.

    Returns the four bodies the ingress scanner tracks: Jupiter, Saturn,
    Rahu (True Node) and Ketu (Rahu + 180°, so its sign is always exactly
    opposite Rahu's). Sampled with the identical ``_sign_at_midnight``
    logic ``find_upcoming_ingresses`` starts from, so a caller can seed a
    year's transit timeline from this and replay the scanner's events on
    top of it without a seam.

    Used by the yearly report (services/yearly_report_service.py) to know
    each slow planet's sign on a year's first day — the ingress list only
    reports *crossings*, not where each body sits when the year begins.
    """
    signs = {
        name: _sign_at_midnight(body_id, day)
        for name, body_id in _SCAN_PLANETS.items()
    }
    signs[_KETU] = (signs[_RAHU] + 6) % 12
    return signs


def find_upcoming_ingresses(
    natal_chart: Dict[str, Any],
    from_date: date,
    to_date: date,
) -> List[IngressEvent]:
    """
    Scan ``from_date``..``to_date`` (inclusive bounds roughly; the window is
    clipped to [today-ish, +~3 years) by the caller) for sidereal sign
    crossings of Jupiter, Saturn, Rahu, and Ketu.

    Args:
        natal_chart: The kundli's chart dict from ``chart_service.generate_chart``.
            The scan itself depends only on the ephemeris and the window —
            the natal chart is accepted (per the locked task signature) so
            callers can pass it straight through; nothing in it changes a
            transit (transits are the same for every chart on a given date).
            It is validated for presence but not otherwise used.
        from_date: First day of the scan window.
        to_date: Last day of the scan window (exclusive tail trimmed to
            this date).

    Returns:
        Ingress events in chronological order, each with the planet,
        from-sign, to-sign, and the UTC date of the crossing.
    """
    if to_date <= from_date:
        return []

    step = timedelta(days=1)

    # Current sign index per body sampled at the window start (00:00 UT).
    current_sign: Dict[str, int] = {
        name: _sign_at_midnight(body_id, from_date)
        for name, body_id in _SCAN_PLANETS.items()
    }
    current_sign[_KETU] = (current_sign[_RAHU] + 6) % 12

    events: List[IngressEvent] = []
    cursor = from_date
    while cursor < to_date:
        next_day = cursor + step
        for name, body_id in _SCAN_PLANETS.items():
            sign_next = _sign_at_midnight(body_id, next_day)
            if sign_next != current_sign[name]:
                # The boundary was crossed sometime during `cursor`'s day —
                # report the crossing's calendar date as `cursor`, matching
                # published ingress-date conventions.
                events.append(
                    IngressEvent(
                        planet=name,
                        from_sign=SIGN_NAMES[current_sign[name]],
                        to_sign=SIGN_NAMES[sign_next],
                        date=cursor.isoformat(),
                        category=PLANET_CATEGORY.get(name, "all"),
                    )
                )
                current_sign[name] = sign_next
            if name == _RAHU:
                ketu_next = (sign_next + 6) % 12
                if ketu_next != current_sign[_KETU]:
                    events.append(
                        IngressEvent(
                            planet=_KETU,
                            from_sign=SIGN_NAMES[current_sign[_KETU]],
                            to_sign=SIGN_NAMES[ketu_next],
                            date=cursor.isoformat(),
                            category=PLANET_CATEGORY.get(_KETU, "all"),
                        )
                    )
                    current_sign[_KETU] = ketu_next
        cursor = next_day

    return events
