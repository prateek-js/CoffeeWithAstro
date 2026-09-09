"""
Sade Sati / Dhaiya (Saturn transit weather) detection (TASK-005).

Classical Parashari Saturn-period logic, keyed off the **natal Moon sign**
(Sade Sati is always measured from the Moon, never the Ascendant):

  - Sade Sati  — Saturn transiting the 12th, 1st, or 2nd sign from the natal
    Moon sign (the ~7.5-year cycle). Phases:
      * Rising  (phase 1) — Saturn in the 12th from Moon.
      * Peak    (phase 2) — Saturn conjunct the natal Moon sign (1st).
      * Setting (phase 3) — Saturn in the 2nd from Moon.
  - Dhaiya (lesser malefic window, ~2.5 years) — Saturn in the 4th
    (Ardh-Ashtama Shani / Kantaka Shani) or 8th (Ashtama Shani) from the
    natal Moon sign.

The module serves both the live "am I in it right now?" reading (used by
the prediction endpoint's dedicated card) and an optional window scan that
derives start/end dates by walking Saturn's ephemeris positions until the
sign changes — so the card can show *when* the current phase ends without
hardcoding any ephemeris data.

Conventions match the rest of the astro stack:
  - Lahiri ayanamsa (``swe.SIDM_LAHIRI``).
  - Saturn sampled at 00:00 UT on the evaluation date (same sampling
    convention ``transit_forecast.find_upcoming_ingresses`` uses, so the
    module's dates are consistent with the ingress timeline's).
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date as Date, datetime, timedelta, timezone
from typing import Any, Dict, Optional

import swisseph as swe

from app.astro.constants import SIGN_NAMES
from app.astro.ephemeris import get_julian_day

# The same sidereal flag set ephemeris.py / transit_forecast.py use.
_SIDEREAL_FLAGS = swe.FLG_SIDEREAL | swe.FLG_SWIEPH | swe.FLG_SPEED

# Saturn's mean daily motion is ~0.05-0.13°/day; a generous scan cap keeps
# the end-date walk bounded even for pathological inputs.
_MAX_SCAN_YEARS = 30
_SCAN_CAP_DAYS = _MAX_SCAN_YEARS * 366

# ---------------------------------------------------------------------------
# Coffee remedies (TASK-005: "Artisanal Coffee Remedies" for challenging
# malefic transits). One recipe per active phase; a disciplined, grounding
# ritual per classical Saturn themes (slow brews, mineral balancing,
# earth-origin beans). Deliberately fixed data — same discipline as
# daily_brew_service's tables.
# ---------------------------------------------------------------------------
REMEDIES: Dict[str, Dict[str, str]] = {
    "sade_sati_rising": {
        "brew_method": "Slow French press (4 min steep)",
        "bean_origin": "Coorg, India — monsooned Malabar beans",
        "mineral_note": "Pinch of pink salt to balance electrolytes on low days",
    },
    "sade_sati_peak": {
        "brew_method": "Traditional South Indian filter kaapi, frothed slow",
        "bean_origin": "Chikmagalur, India — washed Arabica",
        "mineral_note": "Jaggery instead of refined sugar for steadier energy",
    },
    "sade_sati_setting": {
        "brew_method": "Gentle pour-over, 1:16 ratio",
        "bean_origin": "Chikmagalur, India — honey-process Arabica",
        "mineral_note": "Cardamom pod in the grounds to settle the nerves",
    },
    "dhaiya_4th": {
        "brew_method": "Warm milk-based flat white, taken seated",
        "bean_origin": "Wayanad, India — shade-grown Robusta-Arabica blend",
        "mineral_note": "A spoon of ghee in the cup for domestic warmth",
    },
    "dhaiya_8th": {
        "brew_method": "Dark moka-pot shot, mornings only",
        "bean_origin": "Baba Budangiri, India — aged Arabica",
        "mineral_note": "Ashwagandha churna alongside the cup, never in it",
    },
}

_PHASE_SEVERITY: Dict[str, int] = {
    "sade_sati_rising": 2,
    "sade_sati_peak": 3,
    "sade_sati_setting": 2,
    "dhaiya_4th": 1,
    "dhaiya_8th": 1,
}

_PHASE_LABELS: Dict[str, str] = {
    "sade_sati_rising": "First Phase (Rising — 12th from Moon)",
    "sade_sati_peak": "Peak Phase (1st from Moon)",
    "sade_sati_setting": "Final Phase (Setting — 2nd from Moon)",
    "dhaiya_4th": "Ardh-Ashtama Shani (4th from Moon)",
    "dhaiya_8th": "Ashtama Shani (8th from Moon)",
}

_PHASE_NARRATIVES: Dict[str, str] = {
    "sade_sati_rising": (
        "Saturn is transiting the 12th from your natal Moon — the first phase of the "
        "7.5-year Sade Sati cycle, initiating financial restructuring, psychological "
        "contemplation, and an inward pull."
    ),
    "sade_sati_peak": (
        "Saturn is transiting over your natal Moon sign — the peak phase of Sade Sati, "
        "bringing high mental pressure, structural responsibilities, and profound "
        "personal transformation."
    ),
    "sade_sati_setting": (
        "Saturn is transiting the 2nd from your natal Moon — the final phase of Sade "
        "Sati, centering focus on finances, speech, family, and the closing of Saturn's "
        "karmic test."
    ),
    "dhaiya_4th": (
        "Saturn is transiting the 4th from your natal Moon — the 2.5-year Dhaiya "
        "(Kantaka Shani), calling you to restructure domestic peace, maternal health, "
        "or settle assets."
    ),
    "dhaiya_8th": (
        "Saturn is transiting the 8th from your natal Moon — the 2.5-year Dhaiya "
        "(Ashtama Shani), bringing sudden life changes, occult exploration, or deep "
        "spiritual detox."
    ),
}


@dataclass
class SadeSatiAnalysis:
    """Saturn-transit status for one kundli at one instant."""

    status: str                     # "sade_sati" | "dhaiya" | "neutral"
    phase_key: Optional[str]        # REMEDIES key, None when neutral
    phase: str                      # human-readable label ("Inactive" when neutral)
    phase_number: int               # 1/2/3 for Sade Sati, 1 for Dhaiya, 0 neutral
    house_from_moon: int            # 1-12
    severity: int                   # 0 (neutral) .. 3 (peak)
    moon_sign: str
    saturn_sign: str
    narrative: str
    start_date: Optional[str]       # ISO date Saturn entered the current phase's sign
    end_date: Optional[str]         # ISO date Saturn leaves it (window end)
    remedy: Optional[Dict[str, str]]  # brew_method / bean_origin / mineral_note

    def to_dict(self) -> Dict[str, Any]:
        return {
            "status": self.status,
            "phase_key": self.phase_key,
            "phase": self.phase,
            "phase_number": self.phase_number,
            "house_from_moon": self.house_from_moon,
            "severity": self.severity,
            "moon_sign": self.moon_sign,
            "saturn_sign": self.saturn_sign,
            "narrative": self.narrative,
            "start_date": self.start_date,
            "end_date": self.end_date,
            "remedy": self.remedy,
        }


def _saturn_sign_index(jd: float) -> int:
    """Saturn's Lahiri sidereal sign index [0, 11] at Julian Day ``jd``."""
    swe.set_sid_mode(swe.SIDM_LAHIRI)
    data, _retval = swe.calc_ut(jd, swe.SATURN, _SIDEREAL_FLAGS)
    return int((data[0] % 360.0) / 30)


def _jd_for_date(day: Date) -> float:
    return get_julian_day(datetime(day.year, day.month, day.day, 0, 0, 0), 0.0, 0.0)


def _find_window(
    current_sign: int,
    on_date: Date,
) -> tuple[Date, Date]:
    """
    Walk Saturn's daily sidereal sign backward from ``on_date`` to the day it
    entered ``current_sign`` (the phase's start date), then forward to the
    day it leaves it (the window's end date = next ingress date).

    Sampling at 00:00 UT matches transit_forecast's convention, so these
    dates are consistent with the ingress timeline. The walk is bounded by
    _SCAN_CAP_DAYS in each direction.
    """
    # Backward walk: last day Saturn's sign differed from the current one.
    start = on_date
    step_back = timedelta(days=1)
    for _ in range(_SCAN_CAP_DAYS):
        previous = start - step_back
        if _saturn_sign_index(_jd_for_date(previous)) != current_sign:
            break
        start = previous
    # Forward walk: first day Saturn's sign differs (the next ingress).
    end = on_date
    step_fwd = timedelta(days=1)
    for _ in range(_SCAN_CAP_DAYS):
        nxt = end + step_fwd
        if _saturn_sign_index(_jd_for_date(nxt)) != current_sign:
            end = nxt
            break
        end = nxt
    return start, end


def analyze_saturn_period(
    natal_moon_sign_index: int,
    now: datetime,
) -> SadeSatiAnalysis:
    """
    Determine the Saturn transit weather for a person whose natal Moon sits
    in ``natal_moon_sign_index`` (0-11, Lahiri sidereal), evaluated at
    ``now``.
    """
    # Normalise to UTC (naive datetimes are treated as UTC) so the sampled
    # date matches transit_forecast's UT-day convention.
    utc_now = now.astimezone(timezone.utc) if now.tzinfo is not None else now
    on_date = utc_now.date()
    # Sample Saturn at 00:00 UT of the evaluation date (transit_forecast
    # convention) so card dates line up with the ingress timeline.
    saturn_sign = _saturn_sign_index(_jd_for_date(on_date))

    # Houses counted from the natal Moon sign (Moon sign itself = house 1).
    house_from_moon = (saturn_sign - natal_moon_sign_index) % 12 + 1

    phase_key: Optional[str] = None
    if house_from_moon == 12:
        phase_key = "sade_sati_rising"
    elif house_from_moon == 1:
        phase_key = "sade_sati_peak"
    elif house_from_moon == 2:
        phase_key = "sade_sati_setting"
    elif house_from_moon == 4:
        phase_key = "dhaiya_4th"
    elif house_from_moon == 8:
        phase_key = "dhaiya_8th"

    moon_sign = SIGN_NAMES[natal_moon_sign_index]
    saturn_sign_name = SIGN_NAMES[saturn_sign]

    if phase_key is None:
        ordinal = (
            "1st" if house_from_moon == 1
            else "2nd" if house_from_moon == 2
            else "3rd" if house_from_moon == 3
            else f"{house_from_moon}th"
        )
        return SadeSatiAnalysis(
            status="neutral",
            phase_key=None,
            phase="Inactive",
            phase_number=0,
            house_from_moon=house_from_moon,
            severity=0,
            moon_sign=moon_sign,
            saturn_sign=saturn_sign_name,
            narrative=(
                f"Saturn is in {saturn_sign_name}, the {ordinal} from your natal Moon "
                f"in {moon_sign}. You are free from both Sade Sati and Dhaiya — "
                "steady, structural growth."
            ),
            start_date=None,
            end_date=None,
            remedy=None,
        )

    status = "sade_sati" if phase_key.startswith("sade_sati") else "dhaiya"
    phase_number = (
        {"sade_sati_rising": 1, "sade_sati_peak": 2, "sade_sati_setting": 3}[phase_key]
        if status == "sade_sati"
        else 1
    )
    start, end = _find_window(saturn_sign, on_date)
    return SadeSatiAnalysis(
        status=status,
        phase_key=phase_key,
        phase=_PHASE_LABELS[phase_key],
        phase_number=phase_number,
        house_from_moon=house_from_moon,
        severity=_PHASE_SEVERITY[phase_key],
        moon_sign=moon_sign,
        saturn_sign=saturn_sign_name,
        narrative=_PHASE_NARRATIVES[phase_key],
        start_date=start.isoformat(),
        end_date=end.isoformat(),
        remedy=dict(REMEDIES[phase_key]),
    )


def compute_sade_sati_analysis(chart: Dict[str, Any], now: datetime) -> SadeSatiAnalysis:
    """
    Entry point for the prediction pipeline: reads the natal Moon's sign
    from the chart dict (``chart["planets"]``, chart_service's shape) and
    returns the Saturn transit weather at ``now``.

    A missing natal Moon degrades to a neutral analysis rather than raising
    — the transit card just stays hidden.
    """
    def _neutral_no_moon() -> SadeSatiAnalysis:
        return SadeSatiAnalysis(
            status="neutral",
            phase_key=None,
            phase="Inactive",
            phase_number=0,
            house_from_moon=0,
            severity=0,
            moon_sign="",
            saturn_sign="",
            narrative="Natal Moon position not found — Sade Sati cannot be calculated.",
            start_date=None,
            end_date=None,
            remedy=None,
        )
    natal_moon = next(
        (p for p in chart.get("planets", []) if p.get("name") == "Moon"), None
    )
    if natal_moon is None:
        return _neutral_no_moon()

    # Real chart payloads carry sign_index; test fixtures and older cached
    # charts may only carry sign_name — resolve via the SIGN_NAMES table.
    if "sign_index" in natal_moon:
        moon_sign_index = int(natal_moon["sign_index"])
    else:
        sign_name = natal_moon.get("sign_name")
        if sign_name not in SIGN_NAMES:
            return _neutral_no_moon()
        moon_sign_index = SIGN_NAMES.index(sign_name)
    return analyze_saturn_period(moon_sign_index, now)
