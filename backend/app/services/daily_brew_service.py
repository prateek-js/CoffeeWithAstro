"""
Daily Brew: a deterministic "coffee roast profile" derived entirely from a
kundli's already-computed chart data.

No AI call is made and no token quota is consumed. Every value returned by
:func:`get_daily_brew_profile` is looked up from fixed classical tables keyed
by data already produced by Task 5 (planet positions) and Task 6 (Vimshottari
Dasha), orchestrated through Task 8's ``generate_chart``:

- Sun sign        -> a coffee "roast archetype" + flavor notes (fixed table)
- Moon sign       -> a short "energy weather" blurb (fixed table)
- Current Mahadasha/Antardasha lord (evaluated at "now") -> a "planetary
  governor" label (fixed table)
- Classical Hora (planetary hour) for "now" at the kundli's birthplace,
  plus the next auspicious Hora window ruled by the current Antardasha lord
  (Rahu/Ketu map to their classical Hora co-rulers, since they have no Hora
  of their own — see ``HORA_CO_RULER``)
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.astro import hora
from app.models.kundli import Kundli
from app.services.chart_service import generate_chart

HOUSE_SYSTEM = "P"  # Sun/Moon sign & dasha are house-system independent; matches synastry.py

# ---------------------------------------------------------------------------
# Shadow-planet -> classical Hora co-ruler.
#
# Rahu and Ketu are not part of the seven-planet Chaldean Hora sequence (see
# app.astro.hora). When the current Antardasha lord is a shadow planet, its
# auspicious Hora window is looked up via its traditional co-ruler: Rahu is
# conventionally treated as a Saturn-like (Shani) influence, Ketu as a
# Mars-like (Kuja) influence, in classical Jyotish practice.
# ---------------------------------------------------------------------------
HORA_CO_RULER: Dict[str, str] = {
    "Rahu": "Saturn",
    "Ketu": "Mars",
}


# ---------------------------------------------------------------------------
# Sun sign -> roast archetype + flavor notes
# ---------------------------------------------------------------------------
SUN_SIGN_ROAST_PROFILES: Dict[str, Dict[str, Any]] = {
    "Aries": {
        "roast_archetype": "Bold Espresso Roast",
        "flavor_notes": ["dark chocolate", "smoked cedar", "bright citrus zest"],
    },
    "Taurus": {
        "roast_archetype": "Velvet Medium Roast",
        "flavor_notes": ["caramel", "toasted hazelnut", "vanilla bean"],
    },
    "Gemini": {
        "roast_archetype": "Bright Light Roast",
        "flavor_notes": ["lemon peel", "honeysuckle", "green apple"],
    },
    "Cancer": {
        "roast_archetype": "Comforting Milk Roast",
        "flavor_notes": ["brown sugar", "warm milk", "stone fruit"],
    },
    "Leo": {
        "roast_archetype": "Sun-Kissed Full Roast",
        "flavor_notes": ["golden honey", "roasted almond", "orange blossom"],
    },
    "Virgo": {
        "roast_archetype": "Precision Pour-Over Roast",
        "flavor_notes": ["clean cocoa", "green tea", "crisp pear"],
    },
    "Libra": {
        "roast_archetype": "Balanced City Roast",
        "flavor_notes": ["rose petal", "milk chocolate", "red berry"],
    },
    "Scorpio": {
        "roast_archetype": "Intense Dark Roast",
        "flavor_notes": ["black cherry", "molasses", "smoky oak"],
    },
    "Sagittarius": {
        "roast_archetype": "Adventurous Single-Origin Roast",
        "flavor_notes": ["wild spice", "dried fig", "toasted pecan"],
    },
    "Capricorn": {
        "roast_archetype": "Classic French Roast",
        "flavor_notes": ["dark cocoa", "toasted grain", "earthy tobacco"],
    },
    "Aquarius": {
        "roast_archetype": "Experimental Cold Brew Roast",
        "flavor_notes": ["blue lotus", "ginger", "electric mint"],
    },
    "Pisces": {
        "roast_archetype": "Dreamy Filter Roast",
        "flavor_notes": ["lavender", "sea salt caramel", "soft plum"],
    },
}

# ---------------------------------------------------------------------------
# Moon sign -> "energy weather" blurb (short, mood-forecast style)
# ---------------------------------------------------------------------------
MOON_SIGN_ENERGY_BLURBS: Dict[str, str] = {
    "Aries": "Fast-moving energy today — brew fast, drink faster, and lead with instinct.",
    "Taurus": "Grounded and slow-sipping energy — savor a longer brew and take your time.",
    "Gemini": "Chatty, quick-shifting energy — a two-cup kind of day, ideas over espresso.",
    "Cancer": "Tender, nostalgic energy — a familiar cup at a familiar table feels right.",
    "Leo": "Warm, radiant energy — this is a cup to be seen with, brewed with a little flair.",
    "Virgo": "Detail-oriented energy — measure the grounds, mind the ratio, enjoy the ritual.",
    "Libra": "Social, harmonious energy — coffee is better shared with good company today.",
    "Scorpio": "Deep, focused energy — a strong, dark cup to match an intense inner world.",
    "Sagittarius": "Restless, exploratory energy — try a new roast or a new corner of the cafe.",
    "Capricorn": "Steady, disciplined energy — the same reliable order, brewed with purpose.",
    "Aquarius": "Unconventional, idea-driven energy — an unusual pour for an unusual mind.",
    "Pisces": "Soft, dreamy energy — a gentle cup to drift through the day's quiet moments.",
}

# ---------------------------------------------------------------------------
# Vimshottari dasha lord -> "planetary governor" label
# ---------------------------------------------------------------------------
PLANET_GOVERNOR_LABELS: Dict[str, str] = {
    "Sun": "The Sovereign — governs clarity, vitality, and bold single-origin choices.",
    "Moon": "The Nurturer — governs comfort, routine, and the day's emotional undertone.",
    "Mars": "The Igniter — governs intensity, urgency, and a craving for strong roasts.",
    "Mercury": "The Messenger — governs conversation, quick decisions, and light roasts.",
    "Jupiter": "The Benefactor — governs abundance, generosity, and a rich, expansive cup.",
    "Venus": "The Aesthete — governs pleasure, indulgence, and beautifully presented drinks.",
    "Saturn": "The Disciplinarian — governs patience, restraint, and a slow, deliberate brew.",
    "Rahu": "The Amplifier — governs obsession, novelty, and an unexpected flavor detour.",
    "Ketu": "The Ascetic — governs detachment, simplicity, and a return to the basics.",
}


@dataclass
class DailyBrewProfile:
    """Assembled Daily Brew profile for a single kundli, evaluated at ``now``."""

    kundli_id: str
    generated_at: datetime

    sun_sign: str
    roast_archetype: str
    flavor_notes: List[str]

    moon_sign: str
    energy_weather: str

    mahadasha_lord: str
    antardasha_lord: str
    planetary_governor: str

    current_hora_planet: str
    current_hora_start: datetime
    current_hora_end: datetime
    hora_is_day: bool
    hora_fallback: bool

    auspicious_planet: str
    auspicious_window_start: datetime
    auspicious_window_end: datetime
    auspicious_window_is_current: bool


def _current_dasha_lords(
    mahadashas: List[dict], now: datetime
) -> tuple[Optional[str], Optional[str]]:
    """
    Walk the Vimshottari Mahadasha list (as produced by
    ``compute_vimshottari_dasha``) and return the ``(mahadasha_lord,
    antardasha_lord)`` active at ``now``, or ``(None, None)`` when the
    list is empty (anomalous/corrupt chart data).

    Dasha node ``start_date``/``end_date`` are date-only ISO strings
    ("YYYY-MM-DD"); ISO date strings compare correctly with plain string
    ordering, so ``now``'s date is compared lexically rather than parsed.

    If ``now`` falls before the first mahadasha's start or after the last
    mahadasha's end (should not normally happen — the tree spans a full
    120-year Vimshottari cycle from birth), the nearest boundary period is
    used rather than raising.
    """
    if not mahadashas:
        return None, None

    now_date = now.date().isoformat()

    def _select(chapters: List[dict]) -> dict:
        # In-range match wins; otherwise clamp to the nearest boundary
        # period — the first if ``now`` precedes the whole list, the last
        # if ``now`` is beyond every window.
        for chapter in chapters:
            if chapter["start_date"] <= now_date < chapter["end_date"]:
                return chapter
        if now_date < chapters[0]["start_date"]:
            return chapters[0]
        return chapters[-1]

    chosen = _select(mahadashas)

    antardashas = chosen.get("antardashas", [])
    if not antardashas:
        return chosen["lord"], chosen["lord"]

    chosen_antar = _select(antardashas)

    return chosen["lord"], chosen_antar["lord"]


async def get_daily_brew_profile(
    kundli_id: str,
    db: AsyncSession,
    now: Optional[datetime] = None,
) -> DailyBrewProfile:
    """
    Assemble the Daily Brew profile for ``kundli_id``.

    Args:
        kundli_id: Primary key of the Kundli record.
        db:        SQLAlchemy async session.
        now:       Instant to evaluate the dasha/Hora at. Defaults to the
                   current UTC time; injectable for deterministic testing
                   (mirrors the ``transit_date`` pattern in
                   ``chart_service.generate_chart``).

    Returns:
        A fully assembled :class:`DailyBrewProfile`.

    Raises:
        ValueError: with a "not found" message if the kundli does not exist
                    (propagated from ``generate_chart``, or raised directly
                    if the kundli disappears between existence check and
                    chart generation).
    """
    if now is None:
        now = datetime.now(timezone.utc)

    # Reuse Task 8's orchestration for planets + dashas (cached or freshly
    # computed) — this also raises ValueError("Kundli not found: ...") for a
    # missing kundli, and geocodes/persists lat/lon if not already stored.
    chart = await generate_chart(
        kundli_id=kundli_id,
        house_system=HOUSE_SYSTEM,
        transit_date=None,
        db=db,
    )

    # Re-fetch the kundli row to reliably read lat/lon (post-geocoding, if
    # generate_chart just persisted it for the first time).
    result = await db.execute(select(Kundli).where(Kundli.id == kundli_id))
    kundli = result.scalar_one_or_none()
    if kundli is None:
        raise ValueError(f"Kundli not found: {kundli_id}")

    lat = kundli.latitude
    lon = kundli.longitude
    if lat is None or lon is None:
        raise ValueError(
            f"Kundli {kundli_id} is missing geocoded coordinates required for Hora computation"
        )

    planets = chart.get("planets", [])
    sun = next((p for p in planets if p.get("name") == "Sun"), None)
    moon = next((p for p in planets if p.get("name") == "Moon"), None)
    if sun is None or moon is None:
        raise ValueError(f"Sun/Moon position not found in chart for kundli {kundli_id}")

    sun_sign = sun["sign_name"]
    moon_sign = moon["sign_name"]

    roast = SUN_SIGN_ROAST_PROFILES[sun_sign]
    energy_weather = MOON_SIGN_ENERGY_BLURBS[moon_sign]

    mahadashas = chart.get("dashas", {}).get("dashas", [])
    resolved_maha, resolved_antar = _current_dasha_lords(mahadashas, now)
    if resolved_maha is None or resolved_antar is None:
        # Anomalous chart data (empty dasha tree) — degrade the dasha-driven
        # display fields rather than 500ing the profile; the auspicious
        # window falls back to the Sun (a universal Hora planet) so the
        # rest of the shape still renders from real data.
        mahadasha_lord = "Unknown"
        antardasha_lord = "Unknown"
        planetary_governor = "No active dasha — the dasha tree is unavailable."
        auspicious_target = "Sun"
    else:
        mahadasha_lord = resolved_maha
        antardasha_lord = resolved_antar
        planetary_governor = PLANET_GOVERNOR_LABELS[antardasha_lord]
        auspicious_target = HORA_CO_RULER.get(antardasha_lord, antardasha_lord)

    current_hora = hora.get_current_hora(now, lat, lon)
    auspicious_window = hora.get_next_auspicious_window(auspicious_target, now, lat, lon)

    return DailyBrewProfile(
        kundli_id=kundli_id,
        generated_at=now,
        sun_sign=sun_sign,
        roast_archetype=roast["roast_archetype"],
        flavor_notes=list(roast["flavor_notes"]),
        moon_sign=moon_sign,
        energy_weather=energy_weather,
        mahadasha_lord=mahadasha_lord,
        antardasha_lord=antardasha_lord,
        planetary_governor=planetary_governor,
        current_hora_planet=current_hora.planet,
        current_hora_start=current_hora.start,
        current_hora_end=current_hora.end,
        hora_is_day=current_hora.is_day,
        hora_fallback=current_hora.fallback,
        auspicious_planet=auspicious_window.planet,
        auspicious_window_start=auspicious_window.start,
        auspicious_window_end=auspicious_window.end,
        auspicious_window_is_current=auspicious_window.is_current,
    )
