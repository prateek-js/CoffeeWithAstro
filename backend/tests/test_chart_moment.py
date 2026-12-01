"""
Tests for the stateless POST /chart/moment endpoint (Chart Lab, Task 2).

/chart/moment computes a real Swiss Ephemeris chart for any date/time/
coordinates without a kundli row and without storing anything. The tests
prove:

  - authentication is required and nothing is computed without it
  - the chart is byte-equivalent to the saved-kundli path (generate_chart)
    for the same civil date/time/coordinates
  - civil time is converted through the IANA timezone exactly once (DST
    is applied once, not doubled, not skipped)
  - malformed date/time and out-of-range coordinates are 422s
  - years outside the bundled ephemeris coverage are 422s naming the range
  - the request leaves chart_cache (and everything else) untouched

DB/auth mocking follows the suite's conftest helpers. The reference birth
data is the same Jawaharlal Nehru chart test_chart_service.py pins.
"""
from __future__ import annotations

import asyncio
import re
from datetime import datetime
from unittest.mock import patch

import pytest
import swisseph as swe

from app.services.payload_crypto import decrypt_payload
from tests.conftest import (
    clear_app_overrides,
    make_authenticated_user,
    make_fake_db,
    make_kundli,
    make_test_client,
)

# Nehru reference birth data (same chart test_chart_service.py pins):
# 1889-11-14 23:36 civil, Allahabad, 25.4358N 81.8463E
MOMENT_DATE = "1889-11-14"
MOMENT_TIME = "23:36"
MOMENT_LAT = 25.4358
MOMENT_LON = 81.8463


def _live_ephe_path() -> str:
    """Read back the live Swiss Ephemeris search path (same seam as
    test_chart_service.py — pyswisseph exposes no get_ephe_path accessor)."""
    jd_beyond_files = swe.julday(30000, 1, 1, 0.0)
    try:
        swe.calc_ut(jd_beyond_files, swe.SUN, swe.FLG_SWIEPH)
    except swe.Error as exc:
        match = re.search(r"PATH '([^']*)'", str(exc))
        if match:
            return match.group(1)
    return ".:/users/ephe2/:/users/ephe/"


@pytest.fixture(autouse=True)
def _pin_swisseph_ephe_path():
    """Re-pin the Swiss Ephemeris path around every test in this file.

    ``swe.set_ephe_path`` (and ``swe.close``, which the app's lifespan calls
    on shutdown — test_agent_mcp's ``with client:`` blocks trigger it) mutate
    process-global pyswisseph state: after a close, subsequent computations
    drift in the last ~1e-6 of a degree from the SE-file values, which breaks
    the saved-kundli equivalence assertions depending on collection order.
    Saving and restoring the live path (exactly the golden test's pattern)
    keeps this file order-independent without touching any other file.
    """
    pre_test_path = _live_ephe_path()
    swe.set_ephe_path("./ephe")
    yield
    swe.set_ephe_path(pre_test_path)


def _post_moment(payload: dict) -> object:
    """POST /chart/moment with the auth override wired (house pattern)."""
    from app.main import app

    from app.auth import get_current_user

    app.dependency_overrides[get_current_user] = lambda: make_authenticated_user()
    try:
        return make_test_client().post("/chart/moment", json=payload)
    finally:
        clear_app_overrides(app)


def _valid_payload(**overrides) -> dict:
    body = {
        "date": MOMENT_DATE,
        "time": MOMENT_TIME,
        "latitude": MOMENT_LAT,
        "longitude": MOMENT_LON,
        "house_system": "P",
    }
    body.update(overrides)
    return body


def _planet_key(chart: dict) -> list:
    """Order-sensitive (name, sign, nakshatra, pada) for every body."""
    return [
        (p["name"], p["sign_index"], p["nakshatra_name"], p["nakshatra_index"], p["pada"])
        for p in chart["planets"]
    ]


def _longitudes(chart: dict) -> dict:
    """Every body's longitude, including the Ascendant's."""
    return {p["name"]: p["longitude"] for p in chart["planets"]}


def _planetary_longitudes(chart: dict) -> dict:
    """Body → longitude, excluding the Ascendant (place-dependent)."""
    return {
        p["name"]: p["longitude"]
        for p in chart["planets"]
        if p["name"] != "Ascendant"
    }


class TestMomentAuth:
    def test_requires_auth(self):
        """No token → 401, and the ephemeris is never consulted."""
        from app.main import app

        # No overrides at all: the real get_current_user must reject the
        # request before any computation runs.
        clear_app_overrides(app)
        with patch("app.routers.chart.build_chart_payload") as mock_compute:
            client = make_test_client()
            response = client.post("/chart/moment", json=_valid_payload())

        assert response.status_code == 401
        assert response.json()["detail"] == "Not authenticated"
        mock_compute.assert_not_called()


class TestMomentMatchesSavedKundli:
    def test_matches_saved_kundli_chart(self):
        """The moment chart must equal the saved-kundli chart for the same
        civil data — every planet's sign + nakshatra, the ascendant sign,
        the first dasha lord, and in fact the whole payload."""
        from app.main import app
        from app.auth import get_current_user
        from app.services.chart_service import generate_chart
        from tests.test_chart_service import _make_mock_kundli

        kundli = _make_mock_kundli()
        saved = asyncio.run(
            generate_chart(
                kundli_id="test-kundli-id",
                house_system="P",
                transit_date=None,
                db=make_fake_db(kundli),
            )
        )

        app.dependency_overrides[get_current_user] = lambda: make_authenticated_user()
        try:
            response = make_test_client().post("/chart/moment", json=_valid_payload())
        finally:
            clear_app_overrides(app)

        assert response.status_code == 200
        assert response.headers["content-type"] == "application/octet-stream"
        moment = decrypt_payload(response.content, aad=b"moment")
        assert moment["kundli_id"] == "moment"

        # Named equivalences (readable failure messages) …
        assert _planet_key(moment) == _planet_key(saved)
        asc_moment = next(p for p in moment["planets"] if p["name"] == "Ascendant")
        asc_saved = next(p for p in saved["planets"] if p["name"] == "Ascendant")
        assert asc_moment["sign_index"] == asc_saved["sign_index"]
        assert moment["dashas"]["dashas"][0]["lord"] == saved["dashas"]["dashas"][0]["lord"]

        # … and the strongest form: the entire wire payload matches except
        # the embedded kundli_id. Both sides go through the same
        # ChartResponse round-trip the endpoints use (adds the None-valued
        # optional fields, drops internal-only keys like calc_version), so
        # the comparison is wire-format to wire-format.
        from app.schemas.chart import ChartResponse

        saved_wire = ChartResponse(**saved).model_dump(mode="json")
        moment_wire = ChartResponse(**moment).model_dump(mode="json")
        moment_wo_id = {k: v for k, v in moment_wire.items() if k != "kundli_id"}
        saved_wo_id = {k: v for k, v in saved_wire.items() if k != "kundli_id"}
        assert moment_wo_id == saved_wo_id

    def test_dst_uses_civil_time_conversion(self):
        """A London summer (BST) civil time must be shifted to UT exactly once.

        London on 2024-07-01 is UTC+1, so 12:00 civil == 11:00 UT. Reykjavik
        is UTC+0 year-round with no DST, so 11:00 civil there is the same
        instant: the two charts must carry identical planet longitudes. A
        double shift (or a missed shift) moves the UT instant by an hour and
        every longitude with it (~0.5 deg for the Moon alone).
        """
        from app.main import app
        from app.auth import get_current_user
        from app.services.chart_service import generate_chart

        app.dependency_overrides[get_current_user] = lambda: make_authenticated_user()
        try:
            client = make_test_client()
            london = decrypt_payload(
                client.post(
                    "/chart/moment",
                    json={
                        "date": "2024-07-01", "time": "12:00",
                        "latitude": 51.5074, "longitude": -0.1278,
                    },
                ).content,
                aad=b"moment",
            )
            reykjavik = decrypt_payload(
                client.post(
                    "/chart/moment",
                    json={
                        "date": "2024-07-01", "time": "11:00",
                        "latitude": 64.1466, "longitude": -21.9426,
                    },
                ).content,
                aad=b"moment",
            )
        finally:
            clear_app_overrides(app)

        assert london["birth_timezone"] == "Europe/London"
        assert reykjavik["birth_timezone"] == "Atlantic/Reykjavik"
        # Same UT instant → same planets (the ascendant differs by place, so
        # it is excluded here; its place-dependence is covered by the
        # saved-kundli cross-check below, which pins London's ascendant).
        assert _planetary_longitudes(london) == _planetary_longitudes(reykjavik)

        # Cross-path check: the same London civil data through the saved-kundli
        # service layer must yield the same ascendant the route returned — the
        # route adds no shift of its own.
        kundli = make_kundli(
            "k-london",
            date_of_birth=datetime(2024, 7, 1),
            time_of_birth="12:00",
            place_of_birth="London, UK",
            latitude=51.5074,
            longitude=-0.1278,
            name="Londoner",
        )
        saved = asyncio.run(
            generate_chart(
                kundli_id="k-london", house_system="P", transit_date=None,
                db=make_fake_db(kundli),
            )
        )
        assert _planet_key(london) == _planet_key(saved)
        # Longitude-level ascendant equality, not just sign/pada: a uniform
        # hour shift moves the ascendant ~15 deg, which could stay within
        # the same sign/pada on some dates — the raw longitude cannot.
        assert (
            _longitudes(london)["Ascendant"] == _longitudes(saved)["Ascendant"]
        )


class TestMomentValidation:
    @pytest.mark.parametrize(
        "field, value",
        [
            ("date", "2026-13-45"),   # month 13, day 45
            ("time", "25:99"),        # hour 25, minute 99
            ("latitude", 91),         # > 90
            ("longitude", -181),      # < -180
        ],
    )
    def test_invalid_date_time_and_coordinates_return_422(self, field, value):
        response = _post_moment(_valid_payload(**{field: value}))
        assert response.status_code == 422
        assert field in str(response.json()["detail"])

    def test_out_of_range_year_returns_422_with_message(self):
        """9999 is far outside the bundled ephemeris coverage; the 422 must
        name the supported range — and must fire before any computation
        (pyswisseph would otherwise raise a missing-file error → 500)."""
        from app.routers.chart import MOMENT_MAX_YEAR, MOMENT_MIN_YEAR

        with patch("app.routers.chart.build_chart_payload") as mock_compute:
            response = _post_moment(
                _valid_payload(date="9999-06-15", time="12:00")
            )

        assert response.status_code == 422
        detail = response.json()["detail"]
        assert str(MOMENT_MIN_YEAR) in detail
        assert str(MOMENT_MAX_YEAR) in detail
        mock_compute.assert_not_called()


class TestMomentStateless:
    def test_nothing_is_stored(self):
        """A successful moment request must not open a database session at
        all — and must not write a ChartCache row (or anything else)."""
        from sqlalchemy import text
        from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
        from sqlalchemy.orm import sessionmaker
        from sqlalchemy.pool import StaticPool

        from app.auth import get_current_user
        from app.database import get_db
        from app.main import app

        # One shared in-memory SQLite DB for the whole test: StaticPool makes
        # "sqlite+aiosqlite://" a single connection, so the table the
        # request's session sees is the one we count rows in.
        engine = create_async_engine(
            "sqlite+aiosqlite://",
            poolclass=StaticPool,
            connect_args={"check_same_thread": False},
        )

        async def _create_table() -> None:
            async with engine.begin() as conn:
                # Raw DDL: ChartCache's JSONB column is Postgres-only, so
                # SQLite gets a TEXT stand-in (counting rows only).
                await conn.execute(
                    text(
                        'CREATE TABLE chart_cache (id TEXT PRIMARY KEY, '
                        '"kundliId" TEXT NOT NULL, "houseSystem" TEXT NOT NULL, '
                        '"cacheDate" TIMESTAMP, "chartData" TEXT NOT NULL, '
                        '"createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP)'
                    )
                )

        async def _count_rows() -> int:
            async with engine.connect() as conn:
                return (
                    await conn.execute(text("SELECT COUNT(*) FROM chart_cache"))
                ).scalar()

        # A real chart_cache table exists and is empty …
        asyncio.run(_create_table())
        assert asyncio.run(_count_rows()) == 0

        # … and a real (async) session is available to the request via get_db.
        # The endpoint is stateless, so it must not even open one.
        session_factory = sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
        session_opened = False

        async def _real_get_db():
            nonlocal session_opened
            session_opened = True
            async with session_factory() as session:
                yield session

        app.dependency_overrides[get_db] = _real_get_db
        app.dependency_overrides[get_current_user] = lambda: make_authenticated_user()
        try:
            response = make_test_client().post("/chart/moment", json=_valid_payload())
        finally:
            clear_app_overrides(app)

        assert response.status_code == 200
        # Statelessness, both ways: no session opened for the request, and
        # zero rows before and after.
        assert session_opened is False
        assert asyncio.run(_count_rows()) == 0
        asyncio.run(engine.dispose())


class TestMomentYearBoundsTrackEphemerisFiles:
    def test_bounds_match_bundled_ephemeris_files(self):
        """MOMENT_MIN_YEAR/MOMENT_MAX_YEAR must track the bundled .se1 files.

        Swiss Ephemeris short files are 600-year chunks: ``sepl_NN.se1`` (and
        ``semo_NN.se1``) cover 100*NN … 100*NN+599. Coverage is per TYPE
        (planets vs moon), intersected across types — not a global
        intersection across all files (see _moment_year_bounds). Empirically
        verified for the bundled files: 1800 and 2399 compute from the files
        while 1799 and 2400 silently fall back to the built-in Moshier
        ephemeris (slightly different positions — unacceptable drift vs the
        saved-kundli charts).
        """
        from pathlib import Path

        from app.config import settings
        from app.routers.chart import MOMENT_MAX_YEAR, MOMENT_MIN_YEAR

        ephe_dir = Path(settings.EPHE_PATH)
        se1_files = sorted(ephe_dir.glob("se*.se1")) if ephe_dir.is_dir() else []
        relevant = [
            f for f in se1_files
            if (m := re.fullmatch(r"(se[a-z]{2})_(\d+)\.se1", f.name))
            and m.group(1) in ("sepl", "semo")
        ]
        if not relevant:
            pytest.skip(
                "bundled ephemeris files not present in this environment "
                f"(EPHE_PATH={settings.EPHE_PATH!r})"
            )

        starts_by_type: dict[str, list[int]] = {}
        for f in relevant:
            match = re.fullmatch(r"(se[a-z]{2})_(\d+)\.se1", f.name)
            assert match is not None, f"unrecognised ephemeris file name: {f.name}"
            starts_by_type.setdefault(match.group(1), []).append(
                int(match.group(2)) * 100
            )

        expected_min = max(min(v) for v in starts_by_type.values())
        expected_max = min(max(v) + 599 for v in starts_by_type.values())
        assert (MOMENT_MIN_YEAR, MOMENT_MAX_YEAR) == (expected_min, expected_max)

    def test_widening_directory_extends_bounds_per_type(self, tmp_path, monkeypatch):
        """Adding a next-century PAIR of planets+moon files moves the bounds
        outward (to 2999) — a global intersection would collapse to an
        empty 2400..2399 and 422 every request. Adding a planets file
        alone must NOT move any bound past what the moon files still cover
        (the old global intersection raised min to 2400 there, rejecting
        still-covered 1800-2399). The directory is simulated
        deterministically with a temp dir of empty marker files (only
        names are parsed, never contents)."""
        from app.config import settings
        from app.routers.chart import _moment_year_bounds

        monkeypatch.setattr(settings, "EPHE_PATH", str(tmp_path))

        # Baseline: the bundled pair.
        (tmp_path / "sepl_18.se1").touch()
        (tmp_path / "semo_18.se1").touch()
        assert _moment_year_bounds() == (1800, 2399)

        # Planets-only widening: the moon files still top out at 2399, so
        # neither bound may move — a global intersection would have made
        # this (2400, 2399): empty, every request 422.
        (tmp_path / "sepl_24.se1").touch()
        assert _moment_year_bounds() == (1800, 2399)

        # Now the matching moon file arrives → BOTH types cover the 24th
        # century and the range extends outward.
        (tmp_path / "semo_24.se1").touch()
        assert _moment_year_bounds() == (1800, 2999)

        # Another planets-only step: the moon bound (2999) keeps charge.
        (tmp_path / "sepl_30.se1").touch()
        assert _moment_year_bounds() == (1800, 2999)

        # Non-planets/moon files (asteroid ephemeris) must not narrow the
        # range even when they cover fewer centuries.
        (tmp_path / "seasm_18.se1").touch()
        assert _moment_year_bounds() == (1800, 2999)

    def test_bounds_fall_back_when_no_relevant_files(self, tmp_path, monkeypatch):
        """No (or only irrelevant) se1 files → the conservative default, so
        a Moshier-only environment keeps a sane, non-empty range."""
        from app.config import settings
        from app.routers.chart import _moment_year_bounds

        monkeypatch.setattr(settings, "EPHE_PATH", str(tmp_path))
        assert _moment_year_bounds() == (1800, 2399)

        # An unrelated se1 file alone does not change the fallback.
        (tmp_path / "seasm_18.se1").touch()
        assert _moment_year_bounds() == (1800, 2399)
