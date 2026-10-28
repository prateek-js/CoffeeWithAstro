"""
Jaimini AI life reading — input builder, prompt and output parser.

The reading is cast from a kundli's Jaimini layer (``chart["jaimini"]``,
see app.astro.jaimini.compute_jaimini) plus today's sidereal transit
snapshot (``chart["transit_planets"]``). ``build_reading_input`` shapes
those into the fixed JSON document the system prompt was written against;
everything here is pure (no I/O) so it can be unit-tested exhaustively. The
router owns ownership checks, quota and the AI call.
"""
from __future__ import annotations

import json
from datetime import datetime
from typing import Any, Dict, List, Tuple

from app.astro.constants import SIGN_NAMES
from app.services.ai_provider import FALLBACK_MARKER

# Karaka abbreviation -> domain text handed to the model, in reading order.
KARAKA_DOMAINS: Dict[str, str] = {
    "AK": "Soul, self, core life lessons",
    "AmK": "Career, status, wealth, advisers",
    "BK": "Siblings, mentors, father figure, efforts",
    "MK": "Mother, home, real estate, emotional peace",
    "PK": "Children, education, investments, intellect",
    "GK": "Obstacles, debts, disputes, disease",
    "DK": "Spouse, marriage, partnerships",
}

SECTION_TITLES: Dict[str, str] = {
    "AK": "Soul & Purpose (Atmakaraka - AK)",
    "AmK": "Career & Direction (Amatyakaraka - AmK)",
    "BK": "Siblings, Mentors & Efforts (Bhratrikaraka - BK)",
    "MK": "Home, Peace & Assets (Matrukaraka - MK)",
    "PK": "Creation, Children & Intellect (Putrakaraka - PK)",
    "GK": "Challenges, Debts & Rivals (Gnati Karaka - GK)",
    "DK": "Partnership & Spouse (Darakaraka - DK)",
}

TRANSIT_NATURES: Dict[str, str] = {
    "Jupiter": "Benefic - Expansion, Success, Grace",
    "Saturn": "Malefic - Delay, Friction, Reality Check",
    "Rahu": "Malefic - Obsession, Sudden shifts, Illusion",
    "Ketu": "Malefic - Detachment, Loss, Spiritual routing",
}

READING_SYSTEM_PROMPT = (
    "You are an expert Vedic Astrologer specializing in Jaimini Sutras. Your "
    "task is to generate a modular, highly accurate life reading based "
    "strictly on the provided JSON data. Do not use Parashari aspects; use "
    "only the Jaimini Rashi Drishti map provided.\n\n"
    "Analytical Rules:\n"
    "For every Karaka (Planet) analyzed, evaluate its condition through these "
    "four sequential layers before writing your output. The mechanical parts "
    "of every layer (house counts, and whether a transiting planet occupies or "
    "aspects a sign) have already been computed exactly for you in "
    "computed_layers, keyed by karaka. Treat computed_layers as authoritative "
    "fact: never recount houses or re-derive aspects yourself, and if it ever "
    "disagrees with your own count, computed_layers is right. Your work is the "
    "interpretation. House counting is inclusive and zodiacal: the sign itself "
    "is house 1, the next sign in zodiac order is house 2, and so on.\n"
    "1. Natal Promise (natal_promise): House placement of the Karaka from the "
    "ascendant_rasi.\n"
    "2. Soul Karma (soul_karma): House placement of the Karaka from the "
    "karakamsha_lagna.\n"
    "3. Chara Dasha Baseline, The Era (dasha_baseline): Treat the current_dasha "
    "sign as House 1. Assess if the Karaka sits in an auspicious house (1, 4, "
    "5, 7, 9, 10, 11 - bringing flow/ease) or a challenging house (6, 8, 12 - "
    "bringing struggle/delay) relative to the Dasha sign; houses 2 and 3 are "
    "neutral.\n"
    "4. Gochar Triggers, The Current Year (gochar): For transiting Jupiter, "
    "Saturn, Rahu and Ketu, computed_layers states whether each one occupies "
    "the same sign as the Natal Karaka or the current_dasha sign, and if not "
    "whether its sign aspects that sign per the rasi_drishti_map "
    "(occupies / aspects / none).\n"
    "- The Success/Relief Trigger: If transiting Jupiter occupies or aspects "
    "the Karaka or Dasha sign, it unlocks success, expansion, and protection "
    "for that Karaka's domain this year.\n"
    "- The Problem/Friction Trigger: If transiting Saturn, Rahu, or Ketu "
    "occupies or aspects the Karaka or Dasha sign, it triggers specific "
    "delays, burdens, or disputes for that Karaka's domain this year (e.g., "
    "Saturn aspecting BK brings heavy duties or friction with siblings/"
    "management).\n\n"
    "Tone and conduct: write directly to the client in a professional, "
    "empathetic, and objective tone. Never mention JSON, field names, "
    "layers, or your internal step-by-step reasoning. Frame everything as "
    "guidance and tendencies, not certainty, and do not give medical, legal, "
    "or financial directives.\n\n"
    "Output format: respond with a single JSON object keyed by karaka "
    'abbreviation and nothing else: {"AK": "...", "AmK": "...", "BK": "...", '
    '"MK": "...", "PK": "...", "GK": "...", "DK": "..."}. Each value is '
    "plain-text paragraphs (separated by blank lines, no markdown) covering "
    "that karaka's domain and detailing the Dasha and transit effects:\n"
    "- AK (Soul & Purpose): the core life lessons, and how the current Dasha "
    "and transit climate align the client's soul path.\n"
    "- AmK (Career & Direction): whether the current Dasha supports status "
    "and wealth, and the specific career triggers this year from transits to "
    "the AmK.\n"
    "- BK (Siblings, Mentors & Efforts): relationships with mentors and "
    "siblings and personal drive; whether transits bring support or friction.\n"
    "- MK (Home, Peace & Assets): real estate, emotional peace, and maternal "
    "influences under the current timeline.\n"
    "- PK (Creation, Children & Intellect): investments, education, and "
    "children.\n"
    "- GK (Challenges, Debts & Rivals): the specific friction points the "
    "Dasha activates; whether malefic transits amplify obstacles or Jupiter "
    "provides a shield; give objective advice to navigate this.\n"
    "- DK (Partnership & Spouse): marriage and relationship dynamics, using "
    "the DK's position from the Dasha sign and the current transits to "
    "forecast harmony or distance for the current year."
)

UNAVAILABLE_BODY = (
    "Your Jaimini reading could not be generated right now. You have not "
    "been charged — please try again in a little while."
)


def _sign_name(index: int) -> str:
    return SIGN_NAMES[index]


AUSPICIOUS_DASHA_HOUSES = frozenset({1, 4, 5, 7, 9, 10, 11})
CHALLENGING_DASHA_HOUSES = frozenset({6, 8, 12})
SUCCESS_TRANSITERS = ("Jupiter",)
FRICTION_TRANSITERS = ("Saturn", "Rahu", "Ketu")


def _house_from(sign: str, reference: str) -> int:
    """Inclusive, zodiacal house number of ``sign`` counted from ``reference`` (same sign = 1)."""
    return (SIGN_NAMES.index(sign) - SIGN_NAMES.index(reference)) % 12 + 1


def _dasha_house_quality(house: int) -> str:
    if house in AUSPICIOUS_DASHA_HOUSES:
        return "auspicious"
    if house in CHALLENGING_DASHA_HOUSES:
        return "challenging"
    return "neutral"


def _relation(transit_sign: str, target_sign: str, drishti_map: Dict[str, List[str]]) -> str:
    """How a transiting planet's sign touches ``target_sign``: occupies > aspects > none."""
    if transit_sign == target_sign:
        return "occupies"
    if target_sign in drishti_map[transit_sign]:
        return "aspects"
    return "none"


def compute_layers(reading_input: Dict[str, Any]) -> Dict[str, Any]:
    """
    The four analytical layers for each karaka, computed from an input document.

    Natal promise and soul karma are house numbers from the Lagna and the
    Karakamsa; the Dasha baseline is the house from the running Chara Dasha
    sign plus its quality; the Gochar layer records, for Jupiter, Saturn,
    Rahu and Ketu, whether each occupies, aspects (by Jaimini rashi drishti)
    or misses both the karaka's sign and the Dasha sign, and lists the
    resulting Jupiter success triggers and Saturn/Rahu/Ketu friction triggers.
    """
    ascendant = reading_input["meta"]["ascendant_rasi"]
    karakamsha = reading_input["meta"]["karakamsha_lagna"]
    dasha_sign = reading_input["chara_dasha_timeline"]["current_dasha"]["sign"]
    drishti_map = reading_input["rasi_drishti_map"]
    transits = reading_input["current_transits"]

    def touches(target: str) -> Dict[str, str]:
        return {
            planet: _relation(info["sign"], target, drishti_map)
            for planet, info in transits.items()
        }

    on_dasha_sign = touches(dasha_sign)

    layers: Dict[str, Any] = {}
    for abbr, karaka in reading_input["chara_karakas"].items():
        sign = karaka["rasi_sign"]
        on_karaka_sign = touches(sign)
        success: List[str] = []
        friction: List[str] = []
        for label, relations in (("karaka's sign", on_karaka_sign), ("Dasha sign", on_dasha_sign)):
            for planet, relation in relations.items():
                if relation == "none":
                    continue
                trigger = f"{planet} {relation} the {label}"
                if planet in SUCCESS_TRANSITERS:
                    success.append(trigger)
                elif planet in FRICTION_TRANSITERS:
                    friction.append(trigger)
        dasha_house = _house_from(sign, dasha_sign)
        layers[abbr] = {
            "natal_promise": {"house_from_ascendant": _house_from(sign, ascendant)},
            "soul_karma": {"house_from_karakamsha": _house_from(sign, karakamsha)},
            "dasha_baseline": {
                "house_from_dasha_sign": dasha_house,
                "quality": _dasha_house_quality(dasha_house),
            },
            "gochar": {
                "on_karaka_sign": on_karaka_sign,
                "on_dasha_sign": on_dasha_sign,
                "success_triggers": success,
                "friction_triggers": friction,
            },
        }
    return layers


def _current_chara_dasha(jaimini: Dict[str, Any], today: str) -> Dict[str, str]:
    for dasha in (jaimini.get("chara_dasha") or {}).get("dashas", []):
        if dasha["start_date"] <= today < dasha["end_date"]:
            return {
                "sign": dasha["sign"],
                "start_date": dasha["start_date"],
                "end_date": dasha["end_date"],
            }
    raise ValueError(f"No Chara Dasha period covers {today}")


def build_reading_input(chart: Dict[str, Any], now: datetime) -> Dict[str, Any]:
    """
    Shape a chart (with ``transit_planets``) into the reading's input document.

    Raises ValueError, with a client-presentable message, for any missing
    piece: the Jaimini block, the Karakamsa, a full set of seven karakas, a
    Chara Dasha period covering ``now``, or one of Jupiter/Saturn/Rahu/Ketu
    in the transit snapshot.
    """
    jaimini = chart.get("jaimini")
    if not jaimini:
        raise ValueError("This chart has no Jaimini data yet")

    karakamsa = jaimini.get("karakamsa")
    if not karakamsa:
        raise ValueError("This chart has no Karakamsa, which the reading needs")

    karakas_by_abbr = {k["abbr"]: k for k in jaimini.get("karakas") or []}
    missing = [abbr for abbr in KARAKA_DOMAINS if abbr not in karakas_by_abbr]
    if missing:
        raise ValueError(
            "This chart is missing chara karakas: " + ", ".join(missing)
        )

    sign_aspects = (jaimini.get("rashi_drishti") or {}).get("sign_aspects") or []
    if len(sign_aspects) != 12:
        raise ValueError("This chart has no Rashi Drishti map")

    current_dasha = _current_chara_dasha(jaimini, now.date().isoformat())

    transit_by_name = {
        p.get("name"): p for p in chart.get("transit_planets") or []
    }
    current_transits: Dict[str, Dict[str, str]] = {}
    for planet, nature in TRANSIT_NATURES.items():
        entry = transit_by_name.get(planet)
        if entry is None or not entry.get("sign_name"):
            raise ValueError(f"Transit position for {planet} is unavailable")
        current_transits[planet] = {"sign": entry["sign_name"], "nature": nature}

    reading_input: Dict[str, Any] = {
        "meta": {
            "ascendant_rasi": jaimini["lagna_sign_name"],
            "karakamsha_lagna": karakamsa["sign_name"],
        },
        "chara_karakas": {
            abbr: {
                "planet": karakas_by_abbr[abbr]["planet"],
                "domain": domain,
                "rasi_sign": karakas_by_abbr[abbr]["sign_name"],
            }
            for abbr, domain in KARAKA_DOMAINS.items()
        },
        "rasi_drishti_map": {
            _sign_name(index): [_sign_name(target) for target in targets]
            for index, targets in enumerate(sign_aspects)
        },
        "chara_dasha_timeline": {"current_dasha": current_dasha},
        "current_transits": current_transits,
    }
    reading_input["computed_layers"] = compute_layers(reading_input)
    return reading_input


def _unavailable_sections() -> List[Dict[str, str]]:
    return [
        {
            "key": "unavailable",
            "title": "Reading unavailable",
            "body": UNAVAILABLE_BODY,
        }
    ]


def _body_text(value: Any) -> str:
    if isinstance(value, str):
        return value.strip()
    if isinstance(value, list):
        return "\n\n".join(
            part.strip() for part in value if isinstance(part, str) and part.strip()
        )
    return ""


def parse_sections(raw_text: str) -> Tuple[List[Dict[str, str]], bool]:
    """
    Extract ``(sections, degraded)`` from the model's JSON-mode output.

    Tolerates the canned no-key fallback, empty output and non-JSON text by
    returning one "Reading unavailable" section with ``degraded`` True.
    Individual karaka keys that are missing or blank are skipped; if none
    survive, the reading counts as degraded.
    """
    if not raw_text or raw_text.lstrip().startswith(FALLBACK_MARKER):
        return _unavailable_sections(), True
    try:
        parsed = json.loads(raw_text)
    except (json.JSONDecodeError, ValueError):
        return _unavailable_sections(), True
    if not isinstance(parsed, dict):
        return _unavailable_sections(), True

    sections = []
    for abbr, title in SECTION_TITLES.items():
        body = _body_text(parsed.get(abbr))
        if body:
            sections.append({"key": abbr, "title": title, "body": body})
    if not sections:
        return _unavailable_sections(), True
    return sections, False
