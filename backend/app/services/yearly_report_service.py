"""
Yearly Report service — deterministic facts, highlight skeleton, prompt
and parser (YR-04).

Three layers, all pure (no I/O — the router owns ownership checks, quota,
chart resolution and the AI call):

1. ``build_yearly_facts`` (YR-04a) — shapes a chart into every fact the
   report needs for one calendar year: Vimshottari dasha windows, the
   slow-planet transit timeline (segments, not just crossings), Sade Sati
   at the year's two ends, Chara Dasha windows, Jaimini rashi-drishti
   gochar triggers, and the rules-engine matches. Everything the model
   will later interpret is computed here in Python — the model never
   counts houses or derives aspects (the ``computed_layers`` discipline
   from jaimini_reading_service).

2. ``build_highlights`` (YR-04b) — the deterministic "Year at a Glance"
   cards. Same facts in, same cards out; the AI only adds a body per
   stable id.

3. ``YEARLY_REPORT_SYSTEM_PROMPT`` / ``build_user_payload`` /
   ``parse_report`` (YR-04c) — the two-lens prompt and the lenient parser
   that degrades to facts-only when the provider is unavailable.
"""
from __future__ import annotations

import json
import logging
from datetime import date, datetime, timedelta
from typing import Any, Dict, List, Optional, Tuple

from app.astro.constants import SIGN_NAMES
from app.astro.sade_sati import analyze_saturn_period
from app.services.ai_provider import FALLBACK_MARKER
from app.services.jaimini_reading_service import (
    FRICTION_TRANSITERS,
    SUCCESS_TRANSITERS,
    _house_from,
    _relation,
)
from app.services.transit_forecast import (
    find_upcoming_ingresses,
    slow_planet_signs_on,
)

logger = logging.getLogger(__name__)

_SLOW_PLANETS = ("Jupiter", "Saturn", "Rahu", "Ketu")

# Pratyantar windows are per-antardasha sub-periods; a year can touch many.
# The report keeps at most this many (the earliest overlapping ones).
_PRATYANTAR_CAP = 30

# Highlight cap: the "Year at a Glance" section never shows more cards.
_HIGHLIGHT_CAP = 5


# ---------------------------------------------------------------------------
# Small date helpers
# ---------------------------------------------------------------------------


def _iso(d: date) -> str:
    return d.isoformat()


def _parse_day(value: str) -> date:
    return date.fromisoformat(value)


def _overlaps(node: Dict[str, Any], window_start: date, window_end: date) -> bool:
    """ISO date-string node vs the report window: any day in common."""
    return node["start_date"] <= _iso(window_end) and node["end_date"] > _iso(window_start)


def _clip(node: Dict[str, Any], window_start: date, window_end: date) -> Tuple[str, str]:
    """Clip a node's display dates to the report window."""
    start = max(_parse_day(node["start_date"]), window_start)
    end = min(_parse_day(node["end_date"]) - timedelta(days=1), window_end)
    return _iso(start), _iso(max(end, start))


# ---------------------------------------------------------------------------
# YR-04a — deterministic facts builder
# ---------------------------------------------------------------------------


def _planet_by_name(chart: Dict[str, Any], name: str) -> Optional[Dict[str, Any]]:
    return next(
        (p for p in chart.get("planets") or [] if p.get("name") == name),
        None,
    )


def _lagna_sign_index(chart: Dict[str, Any]) -> int:
    lagna = _planet_by_name(chart, "Ascendant")
    if not lagna or not lagna.get("sign_name"):
        raise ValueError("This chart has no Ascendant, which the report needs")
    return SIGN_NAMES.index(lagna["sign_name"])


def _moon_sign_index(chart: Dict[str, Any]) -> int:
    """Moon's sidereal sign index — from the cached baselines when present,
    else the planets list."""
    baselines = chart.get("natal_baselines") or {}
    if baselines.get("moon_sign_id"):
        return int(baselines["moon_sign_id"]) - 1
    moon = _planet_by_name(chart, "Moon")
    if not moon or not moon.get("sign_name"):
        raise ValueError("This chart has no Moon position, which the report needs")
    return SIGN_NAMES.index(moon["sign_name"])


def _identity(chart: Dict[str, Any]) -> Dict[str, Any]:
    moon = _planet_by_name(chart, "Moon")
    if not moon or not moon.get("sign_name") or not moon.get("nakshatra_name"):
        raise ValueError("This chart has no Moon position, which the report needs")
    lagna = _planet_by_name(chart, "Ascendant")
    if not lagna or not lagna.get("sign_name"):
        raise ValueError("This chart has no Ascendant, which the report needs")
    karakas = (chart.get("jaimini") or {}).get("karakas") or []
    ak = next((k for k in karakas if k.get("abbr") == "AK"), None)
    if not ak:
        raise ValueError("This chart has no Atmakaraka, which the report needs")
    return {
        "rashi": moon["sign_name"],
        "nakshatra": moon["nakshatra_name"],
        "pada": int(moon.get("pada") or 1),
        "lagna": lagna["sign_name"],
        "atmakaraka_planet": ak["planet"],
        "atmakaraka_sign": ak["sign_name"],
    }


def _vimshottari_periods(
    chart: Dict[str, Any], window_start: date, window_end: date
) -> List[Dict[str, Any]]:
    """Every Vimshottari Mahadasha/Antardasha/Pratyantar window overlapping
    the report year, dates clipped to the year for display.

    Mahadashas and Antardashas are always kept when they overlap (the
    year's backbone); Pratyantars are capped at ``_PRATYANTAR_CAP`` so a
    dasha-dense year cannot flood the payload.
    """
    mahadashas = (chart.get("dashas") or {}).get("dashas") or []
    if not mahadashas:
        raise ValueError("This chart has no Vimshottari dasha tree, which the report needs")

    periods: List[Dict[str, Any]] = []
    for maha in mahadashas:
        if not _overlaps(maha, window_start, window_end):
            continue
        start, end = _clip(maha, window_start, window_end)
        periods.append({"level": "maha", "lord": maha["lord"], "start": start, "end": end})
        for antar in maha.get("antardashas") or []:
            if not _overlaps(antar, window_start, window_end):
                continue
            start, end = _clip(antar, window_start, window_end)
            periods.append(
                {"level": "antar", "lord": antar["lord"], "start": start, "end": end}
            )
            for praty in antar.get("pratyantars") or []:
                if not _overlaps(praty, window_start, window_end):
                    continue
                start, end = _clip(praty, window_start, window_end)
                periods.append(
                    {"level": "pratyantar", "lord": praty["lord"], "start": start, "end": end}
                )

    if not periods:
        raise ValueError(
            f"The Vimshottari dasha tree does not cover {window_start.year}"
        )

    # Enforce the pratyantar cap on the earliest overlapping windows.
    pratyantars = [p for p in periods if p["level"] == "pratyantar"]
    if len(pratyantars) > _PRATYANTAR_CAP:
        dropped = set(map(json.dumps, pratyantars[_PRATYANTAR_CAP:]))
        periods = [p for p in periods if p["level"] != "pratyantar" or json.dumps(p) not in dropped]

    return periods


def _transit_events(
    chart: Dict[str, Any], window_start: date, window_end: date
) -> List[Dict[str, Any]]:
    """The year's slow-planet ingresses with sign-based houses attached.

    The scan runs from the year's first day through the day *after* its
    last (the scanner dates a crossing on the day before the sampled
    change), so a Dec 31 crossing is still reported inside the year.
    Houses are inclusive and zodiacal (same sign = house 1) — independent
    of the house system.
    """
    lagna_index = _lagna_sign_index(chart)
    moon_index = _moon_sign_index(chart)
    events = find_upcoming_ingresses(chart, window_start, window_end + timedelta(days=1))
    shaped: List[Dict[str, Any]] = []
    for event in events:
        if not (window_start.isoformat() <= event.date <= window_end.isoformat()):
            continue
        to_index = SIGN_NAMES.index(event.to_sign)
        shaped.append(
            {
                "planet": event.planet,
                "date": event.date,
                "from_sign": event.from_sign,
                "to_sign": event.to_sign,
                "house_from_lagna": (to_index - lagna_index) % 12 + 1,
                "house_from_moon": (to_index - moon_index) % 12 + 1,
            }
        )
    return shaped


def _segments_from_events(
    planet: str,
    year_start: date,
    year_end: date,
    sign_at_start: int,
    events: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """Transit segments for one planet across the year.

    Segment ``n`` spans [start, end] (inclusive) with the planet in
    ``sign``. The first segment starts at the year's first day in the
    year-start sign (``slow_planet_signs_on``); each ingress opens the
    next segment on its reported crossing day. A retrograde re-entry is
    simply two more segments — the sign flips back and the timeline stays
    faithful. Zero-length segments (an ingress dated the year's first
    day) are dropped.
    """
    planet_events = sorted(
        (e for e in events if e["planet"] == planet), key=lambda e: e["date"]
    )
    segments: List[Dict[str, Any]] = []
    cursor = year_start
    current_sign = sign_at_start
    for event in planet_events:
        event_day = _parse_day(event["date"])
        if event_day > cursor:
            segments.append(
                {
                    "planet": planet,
                    "sign": SIGN_NAMES[current_sign],
                    "starts_on": _iso(cursor),
                    "ends_on": _iso(event_day - timedelta(days=1)),
                }
            )
        cursor = event_day
        current_sign = SIGN_NAMES.index(event["to_sign"])
    if cursor <= year_end:
        segments.append(
            {
                "planet": planet,
                "sign": SIGN_NAMES[current_sign],
                "starts_on": _iso(cursor),
                "ends_on": _iso(year_end),
            }
        )
    return segments


def _chara_dasha_rows(
    chart: Dict[str, Any], window_start: date, window_end: date
) -> List[Dict[str, Any]]:
    """Chara Dasha Mahadasha and Antardasha windows overlapping the year,
    with each sign's house from the Lagna attached."""
    dashas = (chart.get("jaimini") or {}).get("chara_dasha", {}).get("dashas") or []
    if not dashas:
        raise ValueError("This chart has no Chara Dasha tree, which the report needs")
    lagna_index = _lagna_sign_index(chart)

    rows: List[Dict[str, Any]] = []
    for maha in dashas:
        if not _overlaps(maha, window_start, window_end):
            continue
        start, end = _clip(maha, window_start, window_end)
        rows.append(
            {
                "sign": maha["sign"],
                "level": "maha",
                "start": start,
                "end": end,
                "house_from_lagna": (maha["sign_index"] - lagna_index) % 12 + 1,
            }
        )
        for antar in maha.get("antardashas") or []:
            if not _overlaps(antar, window_start, window_end):
                continue
            start, end = _clip(antar, window_start, window_end)
            rows.append(
                {
                    "sign": antar["sign"],
                    "level": "antar",
                    "start": start,
                    "end": end,
                    "house_from_lagna": (antar["sign_index"] - lagna_index) % 12 + 1,
                }
            )
    if not rows:
        raise ValueError(f"The Chara Dasha tree does not cover {window_start.year}")
    return rows


def _drishti_map_by_name(chart: Dict[str, Any]) -> Dict[str, List[str]]:
    sign_aspects = ((chart.get("jaimini") or {}).get("rashi_drishti") or {}).get(
        "sign_aspects"
    ) or []
    if len(sign_aspects) != 12:
        raise ValueError("This chart has no Rashi Drishti map, which the report needs")
    return {
        SIGN_NAMES[index]: [SIGN_NAMES[target] for target in targets]
        for index, targets in enumerate(sign_aspects)
    }


def _gochar_triggers(
    chart: Dict[str, Any],
    segments: List[Dict[str, Any]],
    chara_rows: List[Dict[str, Any]],
    year_start: date,
    year_end: date,
) -> List[Dict[str, Any]]:
    """
    Jaimini gochar triggers at year grain (plan refinement R2).

    For each slow-planet transit segment and each chara karaka, record
    whether the segment's sign *occupies* or *aspects* (rashi drishti)
    the karaka's own sign and the running Chara Dasha sign — the finer
    (antardasha) window covering the segment, falling back to the
    covering Mahadasha sign when no antardasha overlaps. ``none``
    relations are dropped; Jupiter is a success trigger, Saturn/Rahu/Ketu
    friction (the SUCCESS_TRANSITERS/FRICTION_TRANSITERS split from
    jaimini_reading_service).
    """
    drishti = _drishti_map_by_name(chart)
    karakas = (chart.get("jaimini") or {}).get("karakas") or []
    if not karakas:
        raise ValueError("This chart has no chara karakas, which the report needs")

    antar_rows = [row for row in chara_rows if row["level"] == "antar"]
    maha_rows = [row for row in chara_rows if row["level"] == "maha"]

    def _covering_dasha_sign(segment: Dict[str, Any]) -> Optional[str]:
        mid = _iso(
            _parse_day(segment["starts_on"])
            + (_parse_day(segment["ends_on"]) - _parse_day(segment["starts_on"])) // 2
        )
        for row in antar_rows:
            if row["start"] <= mid <= row["end"]:
                return row["sign"]
        for row in maha_rows:
            if row["start"] <= mid <= row["end"]:
                return row["sign"]
        return None

    triggers: List[Dict[str, Any]] = []
    for segment in segments:
        dasha_sign = _covering_dasha_sign(segment)
        for karaka in karakas:
            karaka_sign = karaka["sign_name"]
            targets: List[Tuple[str, str]] = [("karaka sign", karaka_sign)]
            if dasha_sign:
                targets.append(("dasha sign", dasha_sign))
            for target_label, target_sign in targets:
                relation = _relation(segment["sign"], target_sign, drishti)
                if relation == "none":
                    continue
                planet = segment["planet"]
                triggers.append(
                    {
                        "karaka": karaka["abbr"],
                        "planet": planet,
                        "sign": segment["sign"],
                        "starts_on": segment["starts_on"],
                        "ends_on": segment["ends_on"],
                        "relation": relation,
                        "target": target_label,
                        "kind": (
                            "success" if planet in SUCCESS_TRANSITERS else "friction"
                        )
                        if planet in SUCCESS_TRANSITERS or planet in FRICTION_TRANSITERS
                        else "friction",
                    }
                )
    return triggers


def _rules_payload(rules_matches: Optional[List[Any]]) -> List[Dict[str, Any]]:
    """Render rules-engine matches for the prompt — end-user-visible
    fields only, never ``condition_tree`` (Task 38's redaction)."""
    rendered: List[Dict[str, Any]] = []
    for rule in rules_matches or []:
        rendered.append(
            {
                "name": getattr(rule, "name", None) or "Unnamed rule",
                "sentiment": getattr(rule, "sentiment", None),
                "strength": getattr(rule, "strength", None),
                "summary": getattr(rule, "summary", None),
            }
        )
    return rendered


def build_yearly_facts(
    chart: Dict[str, Any],
    year: int,
    now: datetime,
    rules_matches: Optional[List[Any]] = None,
) -> Dict[str, Any]:
    """
    Build every deterministic fact the yearly report is cast from.

    Raises ``ValueError`` with a client-presentable message when the chart
    cannot supply the report's inputs (no Jaimini block, no dasha tree
    covering the year, no Moon/Ascendant/Atmakaraka, no Rashi Drishti
    map) — the router turns that into a 422 + refund.
    """
    window_start = date(year, 1, 1)
    window_end = date(year, 12, 31)

    identity = _identity(chart)
    moon_index = _moon_sign_index(chart)
    lagna_index = _lagna_sign_index(chart)

    periods = _vimshottari_periods(chart, window_start, window_end)
    events = _transit_events(chart, window_start, window_end)
    chara_rows = _chara_dasha_rows(chart, window_start, window_end)

    # Slow-planet segments: the year-start signs plus the year's crossings.
    signs_at_start = slow_planet_signs_on(window_start)
    segments: List[Dict[str, Any]] = []
    for planet in _SLOW_PLANETS:
        segments.extend(
            _segments_from_events(
                planet, window_start, window_end, signs_at_start[planet], events
            )
        )

    gochar = _gochar_triggers(
        chart, segments, chara_rows, window_start, window_end
    )

    # Sade Sati at the year's two ends (Saturn's phase can shift mid-year).
    try:
        sati_start = analyze_saturn_period(
            moon_index, datetime(year, 1, 1)
        )
        sati_end = analyze_saturn_period(
            moon_index, datetime(year, 12, 31, 23, 59)
        )
        sade_sati = {
            "phase_at_start": sati_start.phase,
            "phase_at_end": sati_end.phase,
            "changed": (sati_start.status, sati_start.phase_number)
            != (sati_end.status, sati_end.phase_number),
        }
    except Exception:
        # Sade Sati is a lens detail, not a report prerequisite — degrade
        # rather than fail the whole report.
        logger.exception("yearly_report: Sade Sati analysis failed — degrading")
        sade_sati = {"phase_at_start": "Unavailable", "phase_at_end": "Unavailable", "changed": False}

    return {
        "year": year,
        "framing": framing_for_year(year, now),
        "identity": identity,
        "natal": {
            "lagna_sign_index": lagna_index,
            "moon_sign_index": moon_index,
        },
        "vimshottari": {"periods": periods},
        "transits": events,
        "segments": segments,
        "sade_sati": sade_sati,
        "jaimini": {
            "karakas": [
                {
                    "abbr": k["abbr"],
                    "planet": k["planet"],
                    "sign": k["sign_name"],
                }
                for k in (chart.get("jaimini") or {}).get("karakas") or []
            ],
            "chara_dasha": chara_rows,
            "gochar": gochar,
        },
        "rules_matches": _rules_payload(rules_matches),
    }


def framing_for_year(year: int, now: datetime) -> str:
    """'past' before the running year, 'current' inside it, 'future' after."""
    current = now.year
    if year < current:
        return "past"
    if year > current:
        return "future"
    return "current"


# ---------------------------------------------------------------------------
# YR-04b — deterministic highlight skeleton
# ---------------------------------------------------------------------------

# Sort key per highlight rank: Sade Sati phase change > Mahadasha change >
# Antardasha change > Jupiter/Saturn ingress over key houses > Jaimini
# triggers on AK/AmK/DK > rules matches. Lower sorts first.
_RANK = {
    "sade_sati": 0,
    "maha": 1,
    "antar": 2,
    "ingress": 3,
    "gochar": 4,
    "rule": 5,
}

# Houses whose sign-ingress counts as a headline event: the angles and the
# money/family houses (1, 4, 7, 10) plus the growth/difficulty houses a
# slow-planet crossing visibly marks (5, 6, 8, 9, 12).
_KEY_HOUSES = frozenset({1, 4, 5, 6, 7, 8, 9, 10, 12})

_KARAKA_DOMAINS = {
    "AK": "soul and direction",
    "AmK": "career and advisers",
    "DK": "relationships and partnership",
    "PK": "children and intellect",
    "BK": "siblings and mentors",
    "MK": "home and mother",
    "GK": "obstacles and health",
}

# Plain-language topic per house-from-Moon for highlight titles.
_HOUSE_TOPICS = {
    1: "self and vitality",
    4: "home and inner peace",
    5: "children and creativity",
    6: "health and daily grind",
    7: "partnerships",
    8: "transformation",
    9: "fortune and learning",
    10: "career and status",
    12: "rest and letting go",
}


def _tag_for(planet: Optional[str]) -> str:
    """Deterministic tag: Jupiter-led = strong, Saturn/Rahu/Ketu-led =
    watchful, dasha-only/neutral = moderate."""
    if planet == "Jupiter":
        return "strong"
    if planet in ("Saturn", "Rahu", "Ketu"):
        return "watchful"
    return "moderate"


def _when_for(start: str, end: Optional[str] = None) -> str:
    if end and end != start:
        return f"{start} → {end}"
    return start


def build_highlights(facts: Dict[str, Any]) -> List[Dict[str, Any]]:
    """
    The deterministic "Year at a Glance" cards (plan refinement R1).

    Same facts in, same cards out — ordered by date, ranked by the table
    above, capped at ``_HIGHLIGHT_CAP``. Every card carries a stable id
    (``h1``..) the AI keys its optional bodies on; ``driver`` is a
    template sentence from the facts so a degraded response still renders
    useful cards. A quiet year still yields at least one card (the
    running Mahadasha) — never an empty list.
    """
    year = facts["year"]
    candidates: List[Dict[str, Any]] = []

    # Sade Sati phase change — the year's headline if present.
    sati = facts["sade_sati"]
    if sati.get("changed"):
        candidates.append(
            {
                "rank": _RANK["sade_sati"],
                "date": f"{year}-12-31",
                "title": "Your Sade Sati phase shifts this year",
                "when": _when_for(sati["phase_at_start"], sati["phase_at_end"]),
                "lens": "parashari",
                "tag": "watchful",
                "driver": (
                    f"Saturn moves from your {sati['phase_at_start']} phase "
                    f"to the {sati['phase_at_end']} phase across {year}"
                ),
            }
        )

    # Dasha changes: a Mahadasha boundary first, then Antardasha ones.
    maha_periods = [p for p in facts["vimshottari"]["periods"] if p["level"] == "maha"]
    antar_periods = [p for p in facts["vimshottari"]["periods"] if p["level"] == "antar"]
    for period in maha_periods:
        if period["start"] != f"{year}-01-01":
            candidates.append(
                {
                    "rank": _RANK["maha"],
                    "date": period["start"],
                    "title": f"A new chapter begins: the {period['lord']} era starts",
                    "when": period["start"],
                    "lens": "parashari",
                    "tag": "moderate",
                    "driver": (
                        f"{period['lord']} Mahadasha begins {period['start']} "
                        f"(runs to {period['end']})"
                    ),
                }
            )
    for period in antar_periods:
        if period["start"] != f"{year}-01-01":
            candidates.append(
                {
                    "rank": _RANK["antar"],
                    "date": period["start"],
                    "title": f"The {period['lord']} sub-period changes the tone",
                    "when": period["start"],
                    "lens": "parashari",
                    "tag": "moderate",
                    "driver": (
                        f"{period['lord']} Antardasha begins {period['start']} "
                        f"inside the {maha_periods[-1]['lord']} Mahadasha"
                        if maha_periods
                        else f"{period['lord']} Antardasha begins {period['start']}"
                    ),
                }
            )

    # Slow-planet ingresses over key houses.
    for event in facts["transits"]:
        if event["planet"] == "Ketu" or event["house_from_moon"] not in _KEY_HOUSES:
            # Rahu/Ketu cross together; Ketu's opposite crossing is the
            # same story and would duplicate Rahu's card.
            continue
        if event["planet"] == "Rahu" and event["house_from_moon"] not in (6, 8, 12):
            # Rahu only headlines over the difficulty houses.
            continue
        house = event["house_from_moon"]
        candidates.append(
            {
                "rank": _RANK["ingress"],
                "date": event["date"],
                "title": (
                    f"{event['planet']} enters your house of "
                    f"{_HOUSE_TOPICS.get(house, 'focus')}"
                ),
                "when": event["date"],
                "lens": "parashari",
                "tag": _tag_for(event["planet"]),
                "driver": (
                    f"{event['planet']} enters sidereal {event['to_sign']} on "
                    f"{event['date']} — house {house} from your Moon "
                    f"({event['house_from_lagna']} from your Lagna)"
                ),
            }
        )

    # Jaimini gochar on the headline karakas (AK/AmK/DK).
    for trigger in facts["jaimini"]["gochar"]:
        if trigger["karaka"] not in ("AK", "AmK", "DK"):
            continue
        domain = _KARAKA_DOMAINS[trigger["karaka"]]
        verb = "enters" if trigger["relation"] == "occupies" else "aspects"
        candidates.append(
            {
                "rank": _RANK["gochar"],
                "date": trigger["starts_on"],
                "title": (
                    f"{trigger['planet']} {verb} the sign tied to your "
                    f"{domain} this {trigger['ends_on'] and ''}season"
                ).replace("  ", " "),
                "when": _when_for(trigger["starts_on"], trigger["ends_on"]),
                "lens": "jaimini",
                "tag": _tag_for(trigger["planet"]),
                "driver": (
                    f"{trigger['planet']} {trigger['relation']} the "
                    f"{trigger['karaka']} ({domain}) {trigger['target']} "
                    f"{trigger['sign']} {trigger['starts_on']}..{trigger['ends_on']}"
                ),
            }
        )

    # Rules matches — the deterministic engine's own findings, lowest rank.
    for match in facts["rules_matches"]:
        if not match.get("name"):
            continue
        candidates.append(
            {
                "rank": _RANK["rule"],
                "date": f"{year}-01-01",
                "title": match["name"].replace("_", " ").title(),
                "when": f"throughout {year}",
                "lens": "both",
                "tag": "moderate",
                "driver": match.get("summary") or match["name"],
            }
        )

    # Selection: rank dominates (the plan's priority order decides which
    # cards survive the cap), then date, then title for stability. The
    # DISPLAY order is by date — the report reads chronologically even
    # though the cap is ranked.
    candidates.sort(key=lambda c: (c["rank"], c["date"], c["title"]))

    if not candidates:
        # A quiet year still gets one card: the running Mahadasha.
        running = maha_periods[0] if maha_periods else None
        if running:
            candidates.append(
                {
                    "rank": _RANK["maha"],
                    "date": f"{year}-01-01",
                    "title": f"A steady year under the {running['lord']} era",
                    "when": _when_for(running["start"], running["end"]),
                    "lens": "parashari",
                    "tag": "moderate",
                    "driver": (
                        f"{running['lord']} Mahadasha runs from "
                        f"{running['start']} to {running['end']}"
                    ),
                }
            )

    selected = sorted(candidates[:_HIGHLIGHT_CAP], key=lambda c: (c["date"], c["rank"]))
    return [
        {
            "id": f"h{index + 1}",
            "title": card["title"],
            "when": card["when"],
            "lens": card["lens"],
            "tag": card["tag"],
            "driver": card["driver"],
            "body": None,  # the AI layer fills this per id; never the model's tag/date
        }
        for index, card in enumerate(selected)
    ]


# ---------------------------------------------------------------------------
# YR-04c — prompt + lenient parser
# ---------------------------------------------------------------------------

_FRAMING_LINES = {
    "past": (
        "The person is looking BACK at {year}, so write in the past tense "
        "and connect the report to what they lived through."
    ),
    "current": (
        "The report covers the RUNNING year {year}: acknowledge what has "
        "already passed this year and frame the rest as the road ahead."
    ),
    "future": (
        "The report looks AHEAD to {year}, so write in the future tense as "
        "guidance for what to expect and where to focus."
    ),
}

_YEARLY_REPORT_SCHEMA_LINES = (
    'Output format: respond with a single JSON object and nothing else:\n'
    '{"highlights": {"h1": "<plain-language paragraph for card h1>", ...},\n'
    ' "parashari": {"sections": [{"key": "<short-slug>", "title": "<reader-facing '
    'title>", "body": "<paragraphs>"}]},\n'
    ' "jaimini": {"sections": [{"key": "...", "title": "...", "body": "..."}]},\n'
    ' "synthesis": "<the why-did-this-happen summary>"}. Every highlight id in '
    "the payload should get a body; omit an id rather than inventing text for it."
)

YEARLY_REPORT_SYSTEM_PROMPT = (
    "You are writing a Yearly Report for someone who does not know "
    "astrology and wants to understand why things happened in their life. "
    "You receive one payload with: their chart identity (rashi/nakshatra/"
    "lagna/Atmakaraka), a Parashari lens (Vimshottari dasha windows, "
    "slow-planet ingresses with houses, Sade Sati phases), a Jaimini lens "
    "(Chara Dasha windows, rashi-drishti gochar triggers on the chara "
    "karakas), the rules-engine findings, and a set of pre-built highlight "
    "cards with stable ids h1..hN.\n\n"
    "Hard rules:\n"
    "- The payload's facts are authoritative. Never invent positions, dates "
    "or houses, never recount houses or re-derive aspects — every number and "
    "date you need is already computed. If a fact is absent, do not state it.\n"
    "- Use the Parashari data only for the Parashari sections and the Jaimini "
    "rashi-drishti data only for the Jaimini sections; do not mix the two "
    "systems' techniques within a section.\n"
    "- Write plain language first; put an astrological term in parentheses "
    "only when it helps (e.g. 'a pressure-heavy stretch (Sade Sati peak)').\n"
    "- The synthesis must name tensions between the two lenses honestly — "
    "one lens may show growth while the other asks for patience. Explain how "
    "they fit together instead of papering over the difference.\n"
    "- Frame everything as guidance and tendencies, not fate, and never give "
    "medical, legal or financial directives.\n"
    "- Keep each section under ~180 words; the whole report should read in "
    "about five minutes.\n\n"
    + _YEARLY_REPORT_SCHEMA_LINES
)


def build_user_payload(facts: Dict[str, Any], highlights: List[Dict[str, Any]]) -> str:
    """The JSON document sent to the model: the framing line, the facts,
    and the highlight cards (ids included so bodies come back keyed)."""
    framing_line = _FRAMING_LINES[facts["framing"]].format(year=facts["year"])
    payload = {
        "framing": framing_line,
        "identity": facts["identity"],
        "highlights": [
            {"id": c["id"], "title": c["title"], "when": c["when"], "driver": c["driver"]}
            for c in highlights
        ],
        "parashari": {
            "periods": facts["vimshottari"]["periods"],
            "transits": facts["transits"],
            "sade_sati": facts["sade_sati"],
        },
        "jaimini": {
            "karakas": facts["jaimini"]["karakas"],
            "chara_dasha": facts["jaimini"]["chara_dasha"],
            "gochar": facts["jaimini"]["gochar"],
        },
        "rules_matches": facts["rules_matches"],
    }
    return json.dumps(payload)


def _section_list(value: Any) -> List[Dict[str, str]]:
    """Sanitize a model-returned sections list; blank/odd entries are
    skipped, non-string bodies are stringified when sane."""
    sections: List[Dict[str, str]] = []
    if not isinstance(value, list):
        return sections
    for entry in value:
        if not isinstance(entry, dict):
            continue
        key = entry.get("key")
        title = entry.get("title")
        body = entry.get("body")
        if not isinstance(key, str) or not key.strip():
            continue
        if not isinstance(body, str) or not body.strip():
            continue
        sections.append(
            {
                "key": key.strip(),
                "title": (title.strip() if isinstance(title, str) and title.strip() else key.strip()),
                "body": body.strip(),
            }
        )
    return sections


def parse_report(
    raw_text: str, highlights: List[Dict[str, Any]]
) -> Tuple[Dict[str, Any], bool]:
    """
    Extract ``(narrative, degraded)`` from the model's JSON-mode output.

    Lenient by design (the ``parse_sections``/``_parse_narrative`` school):
    canned fallback, empty, non-JSON and wrongly-typed responses degrade to
    facts-only output. Known highlight ids get their model body; unknown
    ids are dropped. ``degraded=True`` only when NOTHING usable survives —
    no highlight bodies, no sections, no synthesis.
    """
    empty: Dict[str, Any] = {
        "highlight_bodies": {},
        "parashari_sections": [],
        "jaimini_sections": [],
        "synthesis": None,
    }
    if not raw_text or raw_text.lstrip().startswith(FALLBACK_MARKER):
        return empty, True
    try:
        parsed = json.loads(raw_text)
    except (json.JSONDecodeError, ValueError):
        return empty, True
    if not isinstance(parsed, dict):
        return empty, True

    known_ids = {card["id"] for card in highlights}
    raw_bodies = parsed.get("highlights")
    highlight_bodies: Dict[str, str] = {}
    if isinstance(raw_bodies, dict):
        for key, body in raw_bodies.items():
            if (
                isinstance(key, str)
                and key in known_ids
                and isinstance(body, str)
                and body.strip()
            ):
                highlight_bodies[key] = body.strip()

    parashari_sections = _section_list(parsed.get("parashari", {}).get("sections"))
    jaimini_sections = _section_list(parsed.get("jaimini", {}).get("sections"))

    synthesis = parsed.get("synthesis")
    synthesis_text = synthesis.strip() if isinstance(synthesis, str) and synthesis.strip() else None

    narrative = {
        "highlight_bodies": highlight_bodies,
        "parashari_sections": parashari_sections,
        "jaimini_sections": jaimini_sections,
        "synthesis": synthesis_text,
    }
    degraded = not (
        highlight_bodies or parashari_sections or jaimini_sections or synthesis_text
    )
    return narrative, degraded
