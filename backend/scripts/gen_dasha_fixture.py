"""Generate the Vimshottari reference fixture for the Chart Lab dasha gate.

Writes frontend/lib/__fixtures__/dasha-reference.json:

    {
      "description": ...,
      "birthDt": ...,           # the fixed birth datetime used (see below)
      "rows": [                 # one row per probed Moon longitude
        { "moonLongitude": <deg 0-360>, "startLord": "<lord>", "balanceYears": <yr> },
        ...
      ],
      "backendTree": {          # the REAL backend response for one Moon longitude
        "moonLongitude": <deg>,
        "tree": { "dashas": [ { "lord", "start_date", "end_date" }, ... ] }
      }
    }

Moon longitudes covered (>= 9 rows):
  - one in the MIDDLE of a nakshatra for each of the 9 dasha lords
  - START and END edges at nakshatra boundaries: a longitude 0.01 deg inside a
    boundary and 0.01 deg before it, for three boundaries (including the
    360 -> 0 wrap-around)

`startLord` and `balanceYears` come from the backend's own response:
startLord = dashas[0].lord, and balanceYears = (end_date - start_date) of that
first mahadasha / 365.25 — the first node is clipped at birth, so its reported
date span IS the balance, to whole-day granularity (error < 1 day = 0.0028 yr,
inside the test gate's 0.01 yr tolerance).

Birth-date independence: the balance depends only on the Moon's position
within its nakshatra; `birth_dt` only places calendar dates on the tree. The
generator verifies this empirically with a second birth datetime.

`backendTree.tree` carries the mahadasha level of the real backend response
for one Moon longitude; sub-levels (antardashas, ...) are omitted — the
summary gate only reads the mahadasha level, and the full 5-level tree would
be ~66k nodes.

Usage: cd backend && .venv/bin/python scripts/gen_dasha_fixture.py
Run with the backend directory as cwd so ``app`` imports resolve.
"""
from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path

# sys.path note: run with the backend directory as cwd so ``app`` imports
# resolve (same convention as gen_sky_fixture.py).
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.astro.vedic import DASHA_YEARS, VIMSHOTTARI_ORDER, compute_vimshottari_dasha  # noqa: E402

# Mirror of backend/app/astro/vedic.py private constants; the generator's own
# sanity checks below fail loudly if these ever drift from the real function.
NAKSHATRA_SPAN = 360.0 / 27  # 13.333... degrees
DAYS_PER_YEAR = 365.25

FIXTURE_PATH = (
    Path(__file__).resolve().parent.parent.parent
    / "frontend" / "lib" / "__fixtures__" / "dasha-reference.json"
)

# Any fixed instant works: the balance depends only on the Moon's position
# within its nakshatra, never on the birth date (verified below).
BIRTH_DT = datetime(1990, 1, 1, 0, 0, 0)
BIRTH_DT_ALT = datetime(2031, 6, 15, 0, 0, 0)

EDGE_DEG = 0.01  # offset used for the boundary edge rows


def lord_of_nakshatra(nakshatra_index: int) -> str:
    return VIMSHOTTARI_ORDER[nakshatra_index % 9]


def nakshatra_middle(nakshatra_index: int) -> float:
    return round((nakshatra_index + 0.5) * NAKSHATRA_SPAN, 6)


def probe_longitudes() -> list[tuple[float, str]]:
    """(longitude, note) pairs: 9 lord middles + 3 boundary edge pairs."""
    probes: list[tuple[float, str]] = []

    # One middle-of-nakshatra row per dasha lord. Lord of nakshatra n is
    # VIMSHOTTARI_ORDER[n % 9]; n = i + 9*(i%3) spreads them over the zodiac.
    seen_lords: set[str] = set()
    for i, lord in enumerate(VIMSHOTTARI_ORDER):
        n = i + 9 * (i % 3)
        assert lord_of_nakshatra(n) == lord
        lon = nakshatra_middle(n)
        probes.append((lon, f"middle of nakshatra {n} ({lord})"))
        seen_lords.add(lord)
    assert seen_lords == set(VIMSHOTTARI_ORDER), "not all 9 lords covered"

    # Boundary edges: 0.01 deg inside nakshatra n (its start) and 0.01 deg
    # before the boundary (the end of nakshatra n-1). n = 27 wraps past 360.
    for n in (1, 13, 27):
        inside = round(n * NAKSHATRA_SPAN + EDGE_DEG, 6)
        before = round(n * NAKSHATRA_SPAN - EDGE_DEG, 6)
        probes.append((inside, f"0.01 deg inside nakshatra {n % 27} (boundary start edge)"))
        probes.append((before, f"0.01 deg before nakshatra {n % 27} (boundary end edge)"))

    return probes


def balance_years_from_response(response: dict) -> float:
    """Balance of the birth mahadasha from the backend's own date span.

    The first node is clipped at birth, so end_date - start_date is exactly
    the balance in whole days (see compute_vimshottari_dasha / _build_dasha_node).
    """
    first = response["dashas"][0]
    end = datetime.fromisoformat(first["end_date"])
    start = datetime.fromisoformat(first["start_date"])
    return (end - start).days / DAYS_PER_YEAR


def closed_form_balance_years(moon_longitude: float, start_lord: str) -> float:
    """Independent check value: remaining fraction of the lord's years."""
    lon = moon_longitude % 360.0
    traversed = lon % NAKSHATRA_SPAN
    return DASHA_YEARS[start_lord] * (1.0 - traversed / NAKSHATRA_SPAN)


def build_rows() -> list[dict]:
    rows = []
    for lon, note in probe_longitudes():
        response = compute_vimshottari_dasha(lon, BIRTH_DT)
        start_lord = response["dashas"][0]["lord"]
        balance = balance_years_from_response(response)

        # The date-derived balance must agree with the closed form to within
        # a day's granularity — otherwise the constants mirrored above or the
        # reading of the clip logic are wrong.
        assert abs(balance - closed_form_balance_years(lon, start_lord)) * DAYS_PER_YEAR <= 1.0, (
            f"balance mismatch at moon={lon}: {balance} vs "
            f"{closed_form_balance_years(lon, start_lord)}"
        )

        # Birth-date independence: a different birth datetime must give the
        # same startLord and the same date-derived balance (both births are
        # at midnight, so the day-granularity span is identical).
        alt = compute_vimshottari_dasha(lon, BIRTH_DT_ALT)
        assert alt["dashas"][0]["lord"] == start_lord
        assert abs(balance_years_from_response(alt) - balance) < 1e-9

        rows.append(
            {
                "moonLongitude": lon,
                "startLord": start_lord,
                "balanceYears": round(balance, 6),
                "note": note,
            }
        )
    return rows


def build_backend_tree(moon_longitude: float) -> dict:
    """The REAL backend mahadasha level for one Moon longitude.

    Sub-levels are dropped (the summary gate reads only mahadashas; the full
    5-level tree would be ~66k nodes).
    """
    response = compute_vimshottari_dasha(moon_longitude, BIRTH_DT)
    tree = {
        "moonLongitude": moon_longitude,
        "tree": {
            "dashas": [
                {
                    "lord": node["lord"],
                    "start_date": node["start_date"],
                    "end_date": node["end_date"],
                }
                for node in response["dashas"]
            ]
        },
    }
    assert len(tree["tree"]["dashas"]) == 9
    return tree


def main() -> None:
    rows = build_rows()
    assert len(rows) >= 9, f"coverage too small: {len(rows)}"

    tree_longitude = rows[0]["moonLongitude"]
    fixture = {
        "description": (
            "Vimshottari reference generated by backend/scripts/gen_dasha_fixture.py "
            "from backend compute_vimshottari_dasha. startLord = dashas[0].lord; "
            "balanceYears = the birth-clipped first mahadasha's date span / 365.25 "
            "(whole-day granularity, < 0.0028 yr). backendTree is the real backend "
            "mahadasha level for one Moon longitude (sub-levels omitted)."
        ),
        "birthDt": BIRTH_DT.isoformat(),
        "rows": rows,
        "backendTree": build_backend_tree(tree_longitude),
    }

    FIXTURE_PATH.parent.mkdir(parents=True, exist_ok=True)
    FIXTURE_PATH.write_text(json.dumps(fixture, indent=2) + "\n")

    lords = "".join(lord[0] for lord in VIMSHOTTARI_ORDER)
    print(f"birth_dt={BIRTH_DT.isoformat()} (balance is birth-date-independent)")
    print(f"lord coverage: {lords} -> {len(rows)} rows")
    for row in rows:
        print(
            f"  moon {row['moonLongitude']:>9.3f}  {row['startLord']:<8} "
            f"balance {row['balanceYears']:.4f} yr  ({row['note']})"
        )
    print(f"backendTree for moon {tree_longitude} (mahadasha level, real response)")
    print(f"wrote {len(rows)} rows -> {FIXTURE_PATH}")


if __name__ == "__main__":
    main()
