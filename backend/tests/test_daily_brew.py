"""
Tests for the classical Hora sequence (app/astro/hora.py), the Daily Brew
deterministic profile service, and the GET /daily-brew/{kundli_id} endpoint.

Hora tests use real sunrise/sunset times computed independently via
pyswisseph's ``rise_trans`` (the same primitive hora.py itself uses) for a
fixed, known location/date, so the classical weekday-ruler-first /
Chaldean-cycle assertions are genuine ground-truth checks rather than the
module re-checking its own output.

Daily Brew service tests reuse Nehru's reference birth chart (see
test_chart_service.py) and the real generate_chart orchestration (mocked DB
only) to exercise the full Sun/Moon/dasha/Hora pipeline against real,
independently-inspectable chart data. The service accepts an injectable
``now`` parameter (mirroring generate_chart's ``transit_date`` pattern), so
"fixed system clock" tests are done by passing explicit ``now`` values rather
than monkeypatching the system clock.
"""
from __future__ import annotations

from datetime import datetime, timedelta
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
import swisseph as swe
from fastapi.testclient import TestClient

from app.astro import hora
from tests.conftest import (
    clear_app_overrides,
    make_kundli,
    override_app_dependencies,
)
from app.astro.constants import SIGN_NAMES
from app.astro.vedic import VIMSHOTTARI_ORDER
from app.services.daily_brew_service import (
    HORA_CO_RULER,
    MOON_SIGN_ENERGY_BLURBS,
    PLANET_GOVERNOR_LABELS,
    SUN_SIGN_ROAST_PROFILES,
    _current_dasha_lords,
    get_daily_brew_profile,
)


# ---------------------------------------------------------------------------
# Hora sequence tests
# ---------------------------------------------------------------------------

class TestHoraSequence:
    """
    Ground-truth checks for the classical Hora sequence at a fixed location
    (New Delhi) on a fixed, known-weekday date (2026-09-07 is a Monday).
    """

    LAT = 28.6139
    LON = 77.2090
    YEAR, MONTH, DAY = 2026, 9, 7  # Monday -> weekday ruler is Moon

    def _sun_time(self, rise: bool) -> datetime:
        """Independently compute sunrise/sunset for the fixed test date."""
        swe.set_ephe_path("./ephe")
        geopos = (self.LON, self.LAT, 0.0)
        jd0 = swe.julday(self.YEAR, self.MONTH, self.DAY, 0.0)
        rsmi = swe.CALC_RISE if rise else swe.CALC_SET
        res, tret = swe.rise_trans(jd0, swe.SUN, rsmi, geopos)
        assert res == 0, "expected a valid sunrise/sunset at this location/date"
        y, m, d, hour_frac = swe.revjul(tret[0])
        hour = int(hour_frac)
        minute_frac = (hour_frac - hour) * 60
        minute = int(minute_frac)
        second = int(round((minute_frac - minute) * 60))
        return datetime(y, m, d, hour, minute, second)

    def test_first_day_hora_is_ruled_by_the_weekday_ruler(self):
        swe.set_ephe_path("./ephe")
        sunrise = self._sun_time(rise=True)
        now = sunrise + timedelta(minutes=5)

        result = hora.get_current_hora(now, self.LAT, self.LON)

        assert result.planet == "Moon"  # Monday's own ruler
        assert result.weekday_ruler == "Moon"
        assert result.is_day is True
        assert result.fallback is False
        assert result.start <= now < result.end

    def test_second_day_hora_follows_chaldean_order_after_weekday_ruler(self):
        swe.set_ephe_path("./ephe")
        sunrise = self._sun_time(rise=True)
        sunset = self._sun_time(rise=False)
        day_hora_duration = (sunset - sunrise) / 12
        now = sunrise + day_hora_duration + timedelta(minutes=5)

        result = hora.get_current_hora(now, self.LAT, self.LON)

        # Chaldean order: [Saturn, Jupiter, Mars, Sun, Venus, Mercury, Moon].
        # Monday's first hora is Moon (index 6); the next hora cycles to
        # index (6+1) % 7 = 0 -> Saturn.
        assert result.planet == "Saturn"
        assert result.is_day is True

    def test_first_night_hora_continues_the_chaldean_cycle_from_sunset(self):
        swe.set_ephe_path("./ephe")
        sunset = self._sun_time(rise=False)
        now = sunset + timedelta(minutes=5)

        result = hora.get_current_hora(now, self.LAT, self.LON)

        # 12 day horas starting at Chaldean index 6 (Moon) consume indices
        # 6,0,1,2,3,4,5,6,0,1,2,3 (running_k 0..11) -> the 12th day hora
        # (running_k=11) is index (6+11) % 7 = 3 -> Sun. The first night hora
        # continues the cycle at running_k=12 -> index (6+12) % 7 = 4 -> Venus.
        assert result.planet == "Venus"
        assert result.is_day is False

    def test_get_next_auspicious_window_finds_later_same_day_hora(self):
        swe.set_ephe_path("./ephe")
        sunrise = self._sun_time(rise=True)
        now = sunrise + timedelta(minutes=5)  # currently in the Moon hora

        window = hora.get_next_auspicious_window("Saturn", now, self.LAT, self.LON)

        assert window.planet == "Saturn"
        assert window.is_current is False
        assert window.start > now

    def test_get_next_auspicious_window_reports_is_current_when_active_now(self):
        swe.set_ephe_path("./ephe")
        sunrise = self._sun_time(rise=True)
        now = sunrise + timedelta(minutes=5)

        window = hora.get_next_auspicious_window("Moon", now, self.LAT, self.LON)

        assert window.is_current is True
        assert window.start <= now < window.end

    def test_get_next_auspicious_window_rejects_shadow_planets(self):
        swe.set_ephe_path("./ephe")
        now = datetime(self.YEAR, self.MONTH, self.DAY, 6, 0, 0)

        with pytest.raises(ValueError):
            hora.get_next_auspicious_window("Rahu", now, self.LAT, self.LON)
        with pytest.raises(ValueError):
            hora.get_next_auspicious_window("Ketu", now, self.LAT, self.LON)

    def test_circumpolar_latitude_falls_back_to_equal_hour_slots(self):
        swe.set_ephe_path("./ephe")
        # 2026-06-21 (Sunday) at 80N: sun never sets around the solstice.
        lat, lon = 80.0, 0.0
        now = datetime(2026, 6, 21, 0, 30, 0)

        result = hora.get_current_hora(now, lat, lon)

        assert result.fallback is True
        # Sunday's own ruler is Sun; the fallback slot containing 00:30 UTC
        # is the first equal-hour slot of the UTC day.
        assert result.weekday_ruler == "Sun"
        assert result.planet == "Sun"
        assert result.start == datetime(2026, 6, 21, 0, 0, 0)
        assert result.end == datetime(2026, 6, 21, 1, 0, 0)

    def test_circumpolar_next_auspicious_window_still_resolves(self):
        swe.set_ephe_path("./ephe")
        lat, lon = 80.0, 0.0
        now = datetime(2026, 6, 21, 0, 30, 0)

        window = hora.get_next_auspicious_window("Venus", now, lat, lon)

        # Sunday's ruler is Sun (index 3); next hora (Venus, index 4) is the
        # second equal-hour fallback slot: 01:00-02:00 UTC.
        assert window.planet == "Venus"
        assert window.start == datetime(2026, 6, 21, 1, 0, 0)
        assert window.end == datetime(2026, 6, 21, 2, 0, 0)

    @pytest.mark.parametrize(
        "city, lat, lon",
        [
            ("Tokyo", 35.6895, 139.6917),
            ("Sydney", -33.8688, 151.2093),
        ],
    )
    def test_weekday_ruler_uses_local_calendar_date_east_of_utc(self, city, lat, lon):
        """
        Regression test: for locations east of UTC, local sunrise can fall on
        the *next* UTC calendar date. The weekday seeding the Hora sequence
        must come from the local calendar date at (lat, lon), not the UTC
        date of the sunrise instant. 2026-09-07 is a Monday, whose ruler is
        Moon; the UTC-date bug reported 'Sun'.
        """
        swe.set_ephe_path("./ephe")
        geopos = (lon, lat, 0.0)
        # For Tokyo/Sydney the sunrise of local Monday (Sept 7) falls on
        # Sept 6 UT — search from one day earlier to capture it.
        jd0 = swe.julday(2026, 9, 6, 0.0)
        res, tret = swe.rise_trans(jd0, swe.SUN, swe.CALC_RISE, geopos)
        assert res == 0
        sunrise = self._jd_to_dt(tret[0])
        now = sunrise + timedelta(minutes=5)

        result = hora.get_current_hora(now, lat, lon)

        assert result.weekday_ruler == "Moon"
        assert result.planet == "Moon"  # first day hora is the weekday's ruler
        assert result.is_day is True

    @staticmethod
    def _jd_to_dt(jd: float) -> datetime:
        y, m, d, hour_frac = swe.revjul(jd)
        hour = int(hour_frac)
        minute_frac = (hour_frac - hour) * 60
        minute = int(minute_frac)
        second = int(round((minute_frac - minute) * 60))
        return datetime(y, m, d, hour, minute, second)


# ---------------------------------------------------------------------------
# _current_dasha_lords unit tests
# ---------------------------------------------------------------------------

class TestCurrentDashaLords:
    MAHADASHAS = [
        {
            "lord": "Ketu",
            "start_date": "2020-01-01",
            "end_date": "2027-01-01",
            "antardashas": [
                {"lord": "Ketu", "start_date": "2020-01-01", "end_date": "2020-05-01"},
                {"lord": "Venus", "start_date": "2020-05-01", "end_date": "2023-05-01"},
                {"lord": "Sun", "start_date": "2023-05-01", "end_date": "2027-01-01"},
            ],
        },
        {
            "lord": "Venus",
            "start_date": "2027-01-01",
            "end_date": "2047-01-01",
            "antardashas": [
                {"lord": "Venus", "start_date": "2027-01-01", "end_date": "2031-01-01"},
            ],
        },
    ]

    def test_selects_correct_mahadasha_and_early_antardasha(self):
        maha, antar = _current_dasha_lords(self.MAHADASHAS, datetime(2021, 1, 1))
        assert (maha, antar) == ("Ketu", "Venus")

    def test_selects_later_antardasha_within_same_mahadasha(self):
        maha, antar = _current_dasha_lords(self.MAHADASHAS, datetime(2023, 6, 1))
        assert (maha, antar) == ("Ketu", "Sun")

    def test_selects_next_mahadasha_once_crossed(self):
        maha, antar = _current_dasha_lords(self.MAHADASHAS, datetime(2030, 1, 1))
        assert (maha, antar) == ("Venus", "Venus")

    def test_falls_back_to_last_period_beyond_tree_range(self):
        # now beyond every mahadasha's end_date: falls back to the last one
        # rather than raising.
        maha, antar = _current_dasha_lords(self.MAHADASHAS, datetime(2100, 1, 1))
        assert maha == "Venus"

    def test_falls_back_to_first_period_before_tree_range(self):
        # now before every mahadasha's start_date: falls back to the FIRST
        # (nearest) period, not the last, per the docstring contract.
        maha, antar = _current_dasha_lords(self.MAHADASHAS, datetime(1990, 1, 1))
        assert (maha, antar) == ("Ketu", "Ketu")

    def test_empty_dasha_tree_returns_none_pair(self):
        # Anomalous/corrupt chart data (empty dasha tree) must not raise
        # IndexError — callers degrade to "not available" instead.
        assert _current_dasha_lords([], datetime(2021, 1, 1)) == (None, None)


# ---------------------------------------------------------------------------
# Lookup table completeness
# ---------------------------------------------------------------------------

class TestLookupTables:
    def test_sun_sign_roast_profiles_cover_all_twelve_signs(self):
        assert set(SUN_SIGN_ROAST_PROFILES.keys()) == set(SIGN_NAMES)
        for profile in SUN_SIGN_ROAST_PROFILES.values():
            assert profile["roast_archetype"]
            assert len(profile["flavor_notes"]) >= 1

    def test_moon_sign_energy_blurbs_cover_all_twelve_signs(self):
        assert set(MOON_SIGN_ENERGY_BLURBS.keys()) == set(SIGN_NAMES)
        for blurb in MOON_SIGN_ENERGY_BLURBS.values():
            assert blurb

    def test_planet_governor_labels_cover_all_nine_vimshottari_lords(self):
        assert set(PLANET_GOVERNOR_LABELS.keys()) == set(VIMSHOTTARI_ORDER)

    def test_hora_co_ruler_covers_both_shadow_planets(self):
        assert HORA_CO_RULER == {"Rahu": "Saturn", "Ketu": "Mars"}
        for co_ruler in HORA_CO_RULER.values():
            assert co_ruler in hora.HORA_CHALDEAN_ORDER


# ---------------------------------------------------------------------------
# get_daily_brew_profile service tests (Nehru reference chart)
# ---------------------------------------------------------------------------

LAT = 25.4358
LON = 81.8463
BIRTH_DATE = datetime(1889, 11, 14, 0, 0, 0)
TIME_OF_BIRTH = "23:36"


def _make_mock_kundli(lat: float = LAT, lon: float = LON):
    kundli = MagicMock()
    kundli.id = "test-kundli-id"
    kundli.user_id = "test-user-id"
    kundli.date_of_birth = BIRTH_DATE
    kundli.time_of_birth = TIME_OF_BIRTH
    kundli.place_of_birth = "Allahabad, India"
    kundli.latitude = lat
    kundli.longitude = lon
    kundli.name = "Jawaharlal Nehru"
    return kundli


def _make_mock_db_session(kundli, cached_chart=None):
    """
    Mock AsyncSession handling generate_chart's two execute calls (kundli
    lookup, then cache lookup returning None to force computation) followed
    by daily_brew_service's own re-fetch of the kundli row (3rd call).
    """
    db = AsyncMock()
    call_count = [0]

    async def mock_execute(stmt, *args, **kwargs):
        call_count[0] += 1
        mock_result = MagicMock()
        if call_count[0] == 1:
            mock_result.scalar_one_or_none.return_value = kundli
        elif call_count[0] == 2:
            mock_result.scalar_one_or_none.return_value = cached_chart
        else:
            mock_result.scalar_one_or_none.return_value = kundli
        return mock_result

    db.execute = mock_execute
    db.commit = AsyncMock()
    db.rollback = AsyncMock()
    db.add = MagicMock()
    return db


class TestGetDailyBrewProfile:
    @pytest.mark.asyncio
    async def test_profile_reflects_sun_moon_and_dasha_at_now(self):
        swe.set_ephe_path("./ephe")
        kundli = _make_mock_kundli()
        db = _make_mock_db_session(kundli)
        # Within Nehru's Rahu Mahadasha / Jupiter Antardasha window
        # (1957-08-13 to 1960-01-06).
        now = datetime(1958, 1, 1, 6, 0, 0)

        profile = await get_daily_brew_profile("test-kundli-id", db, now=now)

        assert profile.sun_sign == "Scorpio"
        assert profile.moon_sign == "Cancer"
        assert profile.roast_archetype == SUN_SIGN_ROAST_PROFILES["Scorpio"]["roast_archetype"]
        assert profile.flavor_notes == SUN_SIGN_ROAST_PROFILES["Scorpio"]["flavor_notes"]
        assert profile.energy_weather == MOON_SIGN_ENERGY_BLURBS["Cancer"]
        assert profile.mahadasha_lord == "Rahu"
        assert profile.antardasha_lord == "Jupiter"
        assert profile.planetary_governor == PLANET_GOVERNOR_LABELS["Jupiter"]
        assert profile.current_hora_planet in hora.HORA_CHALDEAN_ORDER
        assert profile.hora_fallback is False
        # Jupiter is a classical Hora planet -> co-ruler mapping is a no-op.
        assert profile.auspicious_planet == "Jupiter"

    @pytest.mark.asyncio
    async def test_profile_maps_shadow_planet_antardasha_to_hora_co_ruler(self):
        swe.set_ephe_path("./ephe")
        kundli = _make_mock_kundli()
        db = _make_mock_db_session(kundli)
        # Within Nehru's Rahu Mahadasha / Ketu Antardasha window
        # (1965-06-01 to 1966-06-19).
        now = datetime(1966, 1, 1, 6, 0, 0)

        profile = await get_daily_brew_profile("test-kundli-id", db, now=now)

        assert profile.antardasha_lord == "Ketu"
        assert profile.planetary_governor == PLANET_GOVERNOR_LABELS["Ketu"]
        # Ketu has no Hora of its own -> maps to its classical co-ruler, Mars.
        assert profile.auspicious_planet == "Mars"

    @pytest.mark.asyncio
    async def test_profile_changes_as_antardasha_advances(self):
        swe.set_ephe_path("./ephe")
        kundli = _make_mock_kundli()

        db1 = _make_mock_db_session(kundli)
        profile1 = await get_daily_brew_profile(
            "test-kundli-id", db1, now=datetime(1958, 1, 1, 6, 0, 0)
        )

        db2 = _make_mock_db_session(kundli)
        profile2 = await get_daily_brew_profile(
            "test-kundli-id", db2, now=datetime(1963, 1, 1, 6, 0, 0)
        )

        # Same Mahadasha (Rahu, 1954-12 to 1972-11), different Antardasha.
        assert profile1.mahadasha_lord == profile2.mahadasha_lord == "Rahu"
        assert profile1.antardasha_lord == "Jupiter"
        assert profile2.antardasha_lord == "Mercury"
        assert profile1.planetary_governor != profile2.planetary_governor
        # Natal chart data (Sun/Moon sign) is unaffected by "now".
        assert profile1.sun_sign == profile2.sun_sign == "Scorpio"
        assert profile1.moon_sign == profile2.moon_sign == "Cancer"

    @pytest.mark.asyncio
    async def test_profile_hora_advances_within_the_same_calendar_day(self):
        swe.set_ephe_path("./ephe")
        kundli = _make_mock_kundli()

        db1 = _make_mock_db_session(kundli)
        now1 = datetime(1955, 3, 10, 5, 0, 0)
        profile1 = await get_daily_brew_profile("test-kundli-id", db1, now=now1)

        # Advance just past the end of the current Hora window: the ruling
        # planet must change while the natal chart and dasha lords (which
        # move on a scale of months/years) stay the same.
        now2 = profile1.current_hora_end + timedelta(minutes=2)
        db2 = _make_mock_db_session(kundli)
        profile2 = await get_daily_brew_profile("test-kundli-id", db2, now=now2)

        assert profile2.current_hora_planet != profile1.current_hora_planet
        assert profile1.mahadasha_lord == profile2.mahadasha_lord
        assert profile1.antardasha_lord == profile2.antardasha_lord
        assert profile1.sun_sign == profile2.sun_sign
        assert profile1.moon_sign == profile2.moon_sign

    @pytest.mark.asyncio
    async def test_defaults_now_to_current_utc_time_when_omitted(self):
        swe.set_ephe_path("./ephe")
        kundli = _make_mock_kundli()
        db = _make_mock_db_session(kundli)

        before = datetime.utcnow()
        profile = await get_daily_brew_profile("test-kundli-id", db)
        after = datetime.utcnow()

        generated_naive = profile.generated_at.replace(tzinfo=None)
        assert before - timedelta(seconds=5) <= generated_naive <= after + timedelta(seconds=5)

    @pytest.mark.asyncio
    async def test_missing_kundli_raises_value_error(self):
        db = AsyncMock()

        async def mock_execute(stmt, *args, **kwargs):
            mock_result = MagicMock()
            mock_result.scalar_one_or_none.return_value = None
            return mock_result

        db.execute = mock_execute

        with pytest.raises(ValueError, match="not found"):
            await get_daily_brew_profile("missing-kundli", db, now=datetime(2020, 1, 1))

    @pytest.mark.asyncio
    async def test_empty_dasha_tree_degrades_to_unknown_lords(self):
        # Anomalous chart data (empty dasha tree) must not 500 the profile —
        # the dasha section degrades to Unknown placeholders instead.
        swe.set_ephe_path("./ephe")
        kundli = _make_mock_kundli()
        db = _make_mock_db_session(kundli)

        with patch(
            "app.services.chart_service.compute_vimshottari_dasha",
            return_value={"dashas": []},
        ):
            profile = await get_daily_brew_profile(
                "test-kundli-id", db, now=datetime(1958, 1, 1, 6, 0, 0)
            )

        assert profile.mahadasha_lord == "Unknown"
        assert profile.antardasha_lord == "Unknown"
        assert "unavailable" in profile.planetary_governor.lower()
        # The rest of the profile still renders from real chart data.
        assert profile.sun_sign == "Scorpio"


# ---------------------------------------------------------------------------
# GET /daily-brew/{kundli_id} endpoint tests
# ---------------------------------------------------------------------------

class TestDailyBrewEndpoint:
    _make_kundli = staticmethod(make_kundli)
    _setup_overrides = staticmethod(override_app_dependencies)
    _clear_overrides = staticmethod(clear_app_overrides)

    def test_missing_kundli_returns_404(self):
        from app.main import app

        self._setup_overrides(app, kundli=None)
        try:
            client = TestClient(app, raise_server_exceptions=False)
            response = client.get("/daily-brew/missing-kundli")
        finally:
            self._clear_overrides(app)

        assert response.status_code == 404

    def test_non_owner_kundli_returns_403(self):
        from app.main import app

        kundli = self._make_kundli("k-a", owner="someone-else")
        self._setup_overrides(app, kundli=kundli)
        try:
            client = TestClient(app, raise_server_exceptions=False)
            response = client.get("/daily-brew/k-a")
        finally:
            self._clear_overrides(app)

        assert response.status_code == 403

    def test_success_path_returns_full_profile(self):
        from app.main import app

        kundli = self._make_kundli("k-a")
        self._setup_overrides(app, kundli=kundli)

        fake_now = datetime(2026, 1, 1, 6, 0, 0)
        fake_profile = MagicMock()
        fake_profile.kundli_id = "k-a"
        fake_profile.generated_at = fake_now
        fake_profile.sun_sign = "Leo"
        fake_profile.roast_archetype = SUN_SIGN_ROAST_PROFILES["Leo"]["roast_archetype"]
        fake_profile.flavor_notes = SUN_SIGN_ROAST_PROFILES["Leo"]["flavor_notes"]
        fake_profile.moon_sign = "Cancer"
        fake_profile.energy_weather = MOON_SIGN_ENERGY_BLURBS["Cancer"]
        fake_profile.mahadasha_lord = "Jupiter"
        fake_profile.antardasha_lord = "Venus"
        fake_profile.planetary_governor = PLANET_GOVERNOR_LABELS["Venus"]
        fake_profile.current_hora_planet = "Moon"
        fake_profile.current_hora_start = fake_now
        fake_profile.current_hora_end = fake_now + timedelta(hours=1)
        fake_profile.hora_is_day = True
        fake_profile.hora_fallback = False
        fake_profile.auspicious_planet = "Venus"
        fake_profile.auspicious_window_start = fake_now + timedelta(hours=2)
        fake_profile.auspicious_window_end = fake_now + timedelta(hours=3)
        fake_profile.auspicious_window_is_current = False

        try:
            with patch(
                "app.routers.daily_brew.get_daily_brew_profile",
                new_callable=AsyncMock,
                return_value=fake_profile,
            ):
                client = TestClient(app, raise_server_exceptions=False)
                response = client.get("/daily-brew/k-a")
        finally:
            self._clear_overrides(app)

        assert response.status_code == 200
        data = response.json()
        assert data["kundli_id"] == "k-a"
        assert data["sun_sign"] == "Leo"
        assert data["moon_sign"] == "Cancer"
        assert data["mahadasha_lord"] == "Jupiter"
        assert data["antardasha_lord"] == "Venus"
        assert data["current_hora_planet"] == "Moon"
        assert data["auspicious_planet"] == "Venus"

    def test_service_not_found_error_is_mapped_to_404(self):
        from app.main import app

        kundli = self._make_kundli("k-a")
        self._setup_overrides(app, kundli=kundli)

        try:
            with patch(
                "app.routers.daily_brew.get_daily_brew_profile",
                new_callable=AsyncMock,
                side_effect=ValueError("Kundli not found: k-a"),
            ):
                client = TestClient(app, raise_server_exceptions=False)
                response = client.get("/daily-brew/k-a")
        finally:
            self._clear_overrides(app)

        assert response.status_code == 404

    def test_panchang_success_path(self):
        from app.main import app

        kundli = self._make_kundli("k-a")
        kundli.latitude = 28.6139
        kundli.longitude = 77.2090
        self._setup_overrides(app, kundli=kundli)

        fake_chart = {
            "planets": [
                {"name": "Sun", "longitude": 120.0},
                {"name": "Moon", "longitude": 240.0},
                {"name": "Mercury", "longitude": 122.0},
                {"name": "Venus", "longitude": 140.0},
                {"name": "Mars", "longitude": 80.0},
                {"name": "Saturn", "longitude": 300.0},
            ],
            "transit_planets": [
                {"name": "Sun", "longitude": 122.0},
                {"name": "Moon", "longitude": 245.0},
                {"name": "Mercury", "longitude": 124.0},
                {"name": "Venus", "longitude": 142.0},
                {"name": "Mars", "longitude": 82.0},
                {"name": "Saturn", "longitude": 302.0},
            ]
        }

        try:
            with patch(
                "app.routers.daily_brew.generate_chart",
                new_callable=AsyncMock,
                return_value=fake_chart,
            ):
                client = TestClient(app, raise_server_exceptions=True)
                response = client.get("/daily-brew/panchang?kundli_id=k-a&date=2026-09-07T12:00:00")
        finally:
            self._clear_overrides(app)

        assert response.status_code == 200
        data = response.json()
        assert data["kundli_id"] == "k-a"
        assert "tithi" in data
        assert "nakshatra" in data
        assert "yoga" in data
        assert "energy_barometers" in data
        assert data["energy_barometers"]["focus"] >= 0
        assert data["energy_barometers"]["creativity"] >= 0
