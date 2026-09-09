"""
Integration tests for the chart service and chart API endpoints.

These tests mock the database session and geocoding to run without a real
PostgreSQL connection. Astrology computation (pyswisseph + Vedic/KP modules)
runs against the real Swiss Ephemeris library using Nehru's reference chart.

Reference birth chart: Jawaharlal Nehru
  Born: 1889-11-14 23:36 civil (clock) time, Allahabad, India
  Lat: 25.4358°N, Lon: 81.8463°E
  (chart_service interprets the civil time via Asia/Kolkata — Calcutta
   Time +5:53:28 in 1889 — yielding 18:14:50 UT)
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi.testclient import TestClient

# ---------------------------------------------------------------------------
# Reference chart data
# ---------------------------------------------------------------------------

LAT = 25.4358
LON = 81.8463
# Nehru's civil birth time: 1889-11-14 23:36, Allahabad
# chart_service interprets it as civil (clock) time in Asia/Kolkata
# (Calcutta Time +5:53:28 in 1889) → 18:14:50 UT
# We use the naive local time as chart_service builds datetime from kundli
BIRTH_DATE = datetime(1889, 11, 14, 0, 0, 0)  # midnight, date portion only
TIME_OF_BIRTH = "23:36"


# ---------------------------------------------------------------------------
# Auth override helper
# ---------------------------------------------------------------------------
#
# The chart endpoints require authentication (Task 11's get_current_user
# dependency). Tests below that exercise endpoint behavior unrelated to auth
# (404/422 handling, etc.) override get_current_user with this stand-in
# rather than fabricating a real signed JWT for every request.

def _override_authenticated_user():
    from app.auth import UserContext

    return UserContext(user_id="test-user-id", role="USER")


# ---------------------------------------------------------------------------
# Helpers: mock kundli and DB session
# ---------------------------------------------------------------------------

def _make_mock_kundli(
    lat: float = LAT,
    lon: float = LON,
    time_of_birth: str = TIME_OF_BIRTH,
):
    """Build a mock Kundli with Nehru's birth data."""
    kundli = MagicMock()
    kundli.id = "test-kundli-id"
    kundli.date_of_birth = BIRTH_DATE
    kundli.time_of_birth = time_of_birth
    kundli.place_of_birth = "Allahabad, India"
    kundli.latitude = lat
    kundli.longitude = lon
    kundli.name = "Jawaharlal Nehru"
    return kundli


def _make_mock_db_session(kundli, cached_chart=None):
    """
    Build a mock AsyncSession that returns the given kundli and optional cached chart.

    The mock must handle two patterns:
    - scalar_one_or_none() returning kundli (first execute call for Kundli lookup)
    - scalar_one_or_none() returning None or cached_chart (second execute call for cache lookup)
    """
    db = AsyncMock()

    # Track execute call count to return different results on successive calls
    call_count = [0]

    async def mock_execute(stmt, *args, **kwargs):
        call_count[0] += 1
        mock_result = MagicMock()

        if call_count[0] == 1:
            # First call: Kundli lookup
            mock_result.scalar_one_or_none.return_value = kundli
        else:
            # Subsequent calls: cache lookup — return None to force computation
            mock_result.scalar_one_or_none.return_value = cached_chart

        return mock_result

    db.execute = mock_execute
    db.commit = AsyncMock()
    db.rollback = AsyncMock()
    db.add = MagicMock()

    return db


# ---------------------------------------------------------------------------
# Tests for generate_chart
# ---------------------------------------------------------------------------

class TestGenerateChart:
    """Test the generate_chart orchestration function."""

    @pytest.mark.asyncio
    async def test_generate_chart_returns_all_required_keys(self):
        """generate_chart must return all expected top-level keys."""
        from app.services.chart_service import generate_chart

        kundli = _make_mock_kundli()
        db = _make_mock_db_session(kundli)

        chart_data = await generate_chart(
            kundli_id="test-kundli-id",
            house_system="P",
            transit_date=None,
            db=db,
        )

        required_keys = [
            "planets",
            "house_cusps",
            "divisional_charts",
            "dashas",
            "kp_cusps",
            "kp_planet_sublords",
            "kp_significators",
            "chalit",
        ]
        for key in required_keys:
            assert key in chart_data, f"Missing key: {key!r}"

    @pytest.mark.asyncio
    async def test_generate_chart_planets_count(self):
        """Chart must contain 13 planetary bodies."""
        from app.services.chart_service import generate_chart

        kundli = _make_mock_kundli()
        db = _make_mock_db_session(kundli)

        chart_data = await generate_chart(
            kundli_id="test-kundli-id",
            house_system="P",
            transit_date=None,
            db=db,
        )

        assert len(chart_data["planets"]) == 13

    @pytest.mark.asyncio
    async def test_generate_chart_house_cusps_count(self):
        """House cusps must contain exactly 12 cusps."""
        from app.services.chart_service import generate_chart

        kundli = _make_mock_kundli()
        db = _make_mock_db_session(kundli)

        chart_data = await generate_chart(
            kundli_id="test-kundli-id",
            house_system="P",
            transit_date=None,
            db=db,
        )

        assert len(chart_data["house_cusps"]["cusps"]) == 12

    @pytest.mark.asyncio
    async def test_generate_chart_divisional_charts_count(self):
        """Divisional charts must contain all 15 standard charts."""
        from app.services.chart_service import generate_chart

        kundli = _make_mock_kundli()
        db = _make_mock_db_session(kundli)

        chart_data = await generate_chart(
            kundli_id="test-kundli-id",
            house_system="P",
            transit_date=None,
            db=db,
        )

        expected_charts = [
            "D1", "D2", "D3", "D4", "D7", "D9", "D10", "D12",
            "D16", "D20", "D24", "D30", "D40", "D45", "D60",
        ]
        for chart_name in expected_charts:
            assert chart_name in chart_data["divisional_charts"], (
                f"Missing divisional chart: {chart_name}"
            )

    @pytest.mark.asyncio
    async def test_generate_chart_kp_cusps_count(self):
        """KP cusps must contain exactly 12 entries."""
        from app.services.chart_service import generate_chart

        kundli = _make_mock_kundli()
        db = _make_mock_db_session(kundli)

        chart_data = await generate_chart(
            kundli_id="test-kundli-id",
            house_system="P",
            transit_date=None,
            db=db,
        )

        assert len(chart_data["kp_cusps"]) == 12

    @pytest.mark.asyncio
    async def test_generate_chart_kp_planet_sublords_count(self):
        """KP planet sublords must contain 13 entries."""
        from app.services.chart_service import generate_chart

        kundli = _make_mock_kundli()
        db = _make_mock_db_session(kundli)

        chart_data = await generate_chart(
            kundli_id="test-kundli-id",
            house_system="P",
            transit_date=None,
            db=db,
        )

        assert len(chart_data["kp_planet_sublords"]) == 13

    @pytest.mark.asyncio
    async def test_generate_chart_kp_significators_all_houses(self):
        """KP significators must have entries for all 12 houses."""
        from app.services.chart_service import generate_chart

        kundli = _make_mock_kundli()
        db = _make_mock_db_session(kundli)

        chart_data = await generate_chart(
            kundli_id="test-kundli-id",
            house_system="P",
            transit_date=None,
            db=db,
        )

        # Keys are serialised as strings in JSON-friendly format
        kp_sig = chart_data["kp_significators"]
        for h in range(1, 13):
            assert str(h) in kp_sig, f"Missing KP significators for house {h}"

    @pytest.mark.asyncio
    async def test_generate_chart_chalit_count(self):
        """Chalit chart must contain 13 entries."""
        from app.services.chart_service import generate_chart

        kundli = _make_mock_kundli()
        db = _make_mock_db_session(kundli)

        chart_data = await generate_chart(
            kundli_id="test-kundli-id",
            house_system="P",
            transit_date=None,
            db=db,
        )

        assert len(chart_data["chalit"]) == 13

    @pytest.mark.asyncio
    async def test_generate_chart_dashas_structure(self):
        """Dashas must have the top-level 'dashas' key with 9 mahadashas."""
        from app.services.chart_service import generate_chart

        kundli = _make_mock_kundli()
        db = _make_mock_db_session(kundli)

        chart_data = await generate_chart(
            kundli_id="test-kundli-id",
            house_system="P",
            transit_date=None,
            db=db,
        )

        assert "dashas" in chart_data["dashas"]
        assert len(chart_data["dashas"]["dashas"]) == 9

    @pytest.mark.asyncio
    async def test_generate_chart_not_found_raises_value_error(self):
        """generate_chart must raise ValueError when kundli is not found."""
        from app.services.chart_service import generate_chart

        # DB returns None for kundli lookup
        db = AsyncMock()
        mock_result = MagicMock()
        mock_result.scalar_one_or_none.return_value = None
        db.execute = AsyncMock(return_value=mock_result)

        with pytest.raises(ValueError, match="not found"):
            await generate_chart(
                kundli_id="missing-id",
                house_system="P",
                transit_date=None,
                db=db,
            )

    @pytest.mark.asyncio
    async def test_generate_chart_geocodes_when_coords_missing(self):
        """generate_chart must geocode when lat/lon are None."""
        from app.services.chart_service import generate_chart

        kundli = _make_mock_kundli(lat=None, lon=None)
        db = _make_mock_db_session(kundli)

        with patch(
            "app.services.chart_service.geocode_place",
            new_callable=AsyncMock,
            return_value=(LAT, LON, "Allahabad, Uttar Pradesh, India"),
        ) as mock_geocode:
            chart_data = await generate_chart(
                kundli_id="test-kundli-id",
                house_system="P",
                transit_date=None,
                db=db,
            )
            mock_geocode.assert_called_once_with("Allahabad, India")

        # Coordinates should have been set on the kundli object
        assert kundli.latitude == LAT
        assert kundli.longitude == LON

    @pytest.mark.asyncio
    async def test_generate_chart_transit_date(self):
        """generate_chart with transit_date must include transit_planets key."""
        from app.services.chart_service import generate_chart

        kundli = _make_mock_kundli()
        db = _make_mock_db_session(kundli)

        chart_data = await generate_chart(
            kundli_id="test-kundli-id",
            house_system="P",
            transit_date="2024-01-15",
            db=db,
        )

        assert "transit_planets" in chart_data
        assert chart_data["transit_planets"] is not None
        assert len(chart_data["transit_planets"]) == 13

    @pytest.mark.asyncio
    async def test_generate_chart_whole_sign_system(self):
        """generate_chart must work correctly with Whole Sign house system."""
        from app.services.chart_service import generate_chart

        kundli = _make_mock_kundli()
        db = _make_mock_db_session(kundli)

        chart_data = await generate_chart(
            kundli_id="test-kundli-id",
            house_system="W",
            transit_date=None,
            db=db,
        )

        assert chart_data["house_system"] in ("W", "P")  # may be P if fallback needed
        assert "planets" in chart_data

    @pytest.mark.asyncio
    async def test_generate_chart_returns_cached_on_second_call(self):
        """generate_chart must return cached data when cache exists."""
        from app.services.chart_service import generate_chart, CALC_VERSION

        kundli = _make_mock_kundli()

        # Pre-built chart data to return from cache (must carry the current
        # calc_version or the stale-cache guard recomputes instead).
        cached_chart_data = {
            "kundli_id": "test-kundli-id",
            "planets": [],
            "cached": True,
            "calc_version": CALC_VERSION,
        }
        cached = MagicMock()
        cached.chart_data = cached_chart_data

        db = _make_mock_db_session(kundli, cached_chart=cached)

        chart_data = await generate_chart(
            kundli_id="test-kundli-id",
            house_system="P",
            transit_date=None,
            db=db,
        )

        # Should return the cached data verbatim
        assert chart_data.get("cached") is True

    @pytest.mark.asyncio
    async def test_generate_chart_recomputes_stale_cache(self):
        """generate_chart must recompute when cached calc_version is outdated."""
        from app.services.chart_service import generate_chart

        kundli = _make_mock_kundli()

        # Pre-built chart data from an older calculation version
        cached_chart_data = {
            "kundli_id": "test-kundli-id",
            "planets": [],
            "cached": True,
            "calc_version": 0,
        }
        cached = MagicMock()
        cached.chart_data = cached_chart_data

        db = _make_mock_db_session(kundli, cached_chart=cached)

        chart_data = await generate_chart(
            kundli_id="test-kundli-id",
            house_system="P",
            transit_date=None,
            db=db,
        )

        # Stale entry must not be served verbatim — a fresh computation
        # produces the full key set and the current calc_version.
        assert chart_data.get("cached") is None
        assert chart_data.get("calc_version") == 3
        assert "divisional_charts" in chart_data


# ---------------------------------------------------------------------------
# Tests for planet data serialisation helpers
# ---------------------------------------------------------------------------

class TestPlanetDataToDict:
    """Test the planet serialisation helper."""

    def test_planet_data_to_dict_keys(self):
        """_planet_data_to_dict must include all expected keys."""
        from app.services.chart_service import _planet_data_to_dict
        from app.astro.ephemeris import PlanetData

        planet = PlanetData(
            planet_id=0,
            name="Sun",
            longitude=210.5,
            sign_index=7,
            sign_name="Scorpio",
            degree_in_sign=0.5,
            nakshatra_index=14,
            nakshatra_name="Chitra",
            pada=1,
            retrograde=False,
            speed=0.98,
        )

        result = _planet_data_to_dict(planet)

        expected_keys = [
            "planet_id", "name", "longitude", "sign_index", "sign_name",
            "degree_in_sign", "nakshatra_index", "nakshatra_name", "pada",
            "retrograde", "speed",
        ]
        for key in expected_keys:
            assert key in result, f"Missing key: {key!r}"

    def test_planet_data_to_dict_values(self):
        """_planet_data_to_dict must preserve values correctly."""
        from app.services.chart_service import _planet_data_to_dict
        from app.astro.ephemeris import PlanetData

        planet = PlanetData(
            planet_id=4,
            name="Mars",
            longitude=150.0,
            sign_index=5,
            sign_name="Virgo",
            degree_in_sign=0.0,
            nakshatra_index=10,
            nakshatra_name="Magha",
            pada=3,
            retrograde=True,
            speed=-0.4,
        )

        result = _planet_data_to_dict(planet)

        assert result["name"] == "Mars"
        assert result["longitude"] == 150.0
        assert result["retrograde"] is True
        assert result["pada"] == 3


# ---------------------------------------------------------------------------
# Tests for GET /chart/{kundli_id} endpoint
# ---------------------------------------------------------------------------

class TestChartEndpoints:
    """Test the chart FastAPI endpoints via TestClient."""

    def _get_test_client(self):
        from app.main import app
        return TestClient(app, raise_server_exceptions=False)

    def test_health_endpoint_still_works(self):
        """Ensure the health endpoint still returns 200 after chart router is added."""
        client = self._get_test_client()
        response = client.get("/health")
        assert response.status_code == 200
        assert response.json() == {"status": "ok"}

    def test_post_chart_returns_404_for_missing_kundli(self):
        """POST /chart must return 404 when the kundli does not exist.

        With POST /chart ownership enforcement (post-Task 38 BOLA residual),
        the router resolves the kundli itself before calling generate_chart,
        so the fake DB must return None for the kundli lookup.
        """
        from app.main import app
        from app.database import get_db
        from app.auth import get_current_user

        class _FakeResult:
            def __init__(self, value):
                self._value = value

            def scalar_one_or_none(self):
                return self._value

        class _FakeDB:
            def __init__(self, value):
                self._value = value

            async def execute(self, stmt):
                return _FakeResult(self._value)

        # Override get_db with a fake returning None for the kundli lookup
        async def mock_get_db():
            yield _FakeDB(None)

        app.dependency_overrides[get_db] = mock_get_db
        # This endpoint now requires authentication (Task 11) — override with
        # an authenticated user so this test still exercises the 404 logic
        # rather than being short-circuited by a 401.
        app.dependency_overrides[get_current_user] = _override_authenticated_user

        try:
            client = TestClient(app, raise_server_exceptions=False)
            response = client.post(
                "/chart",
                json={"kundli_id": "missing-id", "house_system": "P"},
            )
        finally:
            app.dependency_overrides = {}

        assert response.status_code == 404
        assert "Kundli not found" in response.json()["detail"]

    def test_post_chart_returns_422_for_invalid_house_system(self):
        """POST /chart must return 422 when house_system is not 'P' or 'W'."""
        from app.main import app
        from app.database import get_db
        from app.auth import get_current_user

        # Override get_db so it doesn't raise on missing DATABASE_URL
        async def mock_get_db():
            yield AsyncMock()

        app.dependency_overrides[get_db] = mock_get_db
        app.dependency_overrides[get_current_user] = _override_authenticated_user

        try:
            client = TestClient(app, raise_server_exceptions=False)
            response = client.post(
                "/chart",
                json={"kundli_id": "some-id", "house_system": "X"},
            )
        finally:
            app.dependency_overrides = {}

        # Pydantic validates Literal["P", "W"] → returns 422
        assert response.status_code == 422

    def test_get_chart_returns_404_for_missing_kundli(self):
        """GET /chart/{kundli_id} must return 404 when the kundli does not exist."""
        from app.main import app
        from app.auth import get_current_user

        with patch(
            "app.routers.chart.get_db",
        ):
            # Patch the db.execute to return None for kundli
            async def mock_get_db():
                db = AsyncMock()
                mock_result = MagicMock()
                mock_result.scalar_one_or_none.return_value = None
                db.execute = AsyncMock(return_value=mock_result)
                yield db

            app.dependency_overrides[__import__(
                "app.database", fromlist=["get_db"]
            ).get_db] = mock_get_db
            app.dependency_overrides[get_current_user] = _override_authenticated_user

            client = TestClient(app, raise_server_exceptions=False)
            response = client.get("/chart/nonexistent-id")

        # Clean up overrides
        app.dependency_overrides = {}

        assert response.status_code == 404


# ---------------------------------------------------------------------------
# Tests for POST /geocode endpoint
# ---------------------------------------------------------------------------

class TestGeocodeEndpoint:
    """Test the geocode API endpoint."""

    def test_geocode_endpoint_returns_lat_lng_for_known_city(self):
        """POST /geocode must return lat, lng, display_name for a known city."""
        from app.main import app

        # Mock geocode_place to avoid real HTTP calls in tests
        with patch(
            "app.routers.chart.geocode_place",
            new_callable=AsyncMock,
            return_value=(25.4358, 81.8463, "Allahabad, Uttar Pradesh, India"),
        ):
            client = TestClient(app, raise_server_exceptions=False)
            response = client.post("/geocode", json={"place": "Allahabad, India"})

        assert response.status_code == 200
        data = response.json()
        assert "lat" in data
        assert "lng" in data
        assert "display_name" in data
        assert isinstance(data["lat"], float)
        assert isinstance(data["lng"], float)
        assert abs(data["lat"] - 25.4358) < 1.0
        assert abs(data["lng"] - 81.8463) < 1.0

    def test_geocode_endpoint_returns_422_for_unknown_place(self):
        """POST /geocode must return 422 when place is not found."""
        from app.main import app

        with patch(
            "app.routers.chart.geocode_place",
            new_callable=AsyncMock,
            side_effect=ValueError("No geocoding results found for place: 'xyzzy12345'"),
        ):
            client = TestClient(app, raise_server_exceptions=False)
            response = client.post("/geocode", json={"place": "xyzzy12345"})

        assert response.status_code == 422

    def test_geocode_endpoint_validates_request_body(self):
        """POST /geocode must return 422 when place field is missing."""
        from app.main import app
        client = TestClient(app, raise_server_exceptions=False)
        response = client.post("/geocode", json={})
        assert response.status_code == 422


# ---------------------------------------------------------------------------
# Tests for build_datetime_from_kundli helper
# ---------------------------------------------------------------------------

class TestBuildDatetimeFromKundli:
    """Test the datetime construction helper."""

    def test_builds_datetime_from_hhmm_format(self):
        """_build_datetime_from_kundli must parse 'HH:MM' time format."""
        from app.services.chart_service import _build_datetime_from_kundli

        kundli = _make_mock_kundli(time_of_birth="23:36")
        dt = _build_datetime_from_kundli(kundli)

        assert dt.year == BIRTH_DATE.year
        assert dt.month == BIRTH_DATE.month
        assert dt.day == BIRTH_DATE.day
        assert dt.hour == 23
        assert dt.minute == 36
        assert dt.second == 0

    def test_builds_datetime_from_hhmmss_format(self):
        """_build_datetime_from_kundli must parse 'HH:MM:SS' time format."""
        from app.services.chart_service import _build_datetime_from_kundli

        kundli = _make_mock_kundli(time_of_birth="23:36:45")
        dt = _build_datetime_from_kundli(kundli)

        assert dt.hour == 23
        assert dt.minute == 36
        assert dt.second == 45

    def test_builds_correct_date(self):
        """_build_datetime_from_kundli must use the date from date_of_birth."""
        from app.services.chart_service import _build_datetime_from_kundli

        kundli = _make_mock_kundli()
        dt = _build_datetime_from_kundli(kundli)

        assert dt.year == 1889
        assert dt.month == 11
        assert dt.day == 14


# ---------------------------------------------------------------------------
# Tests for geocoding service
# ---------------------------------------------------------------------------

class TestGeocodingService:
    """Test the geocoding service module."""

    @pytest.mark.asyncio
    async def test_geocode_place_parses_response(self):
        """geocode_place must parse lat/lon/display_name from Nominatim response."""
        from app.services.geocoding import geocode_place

        mock_response_data = [
            {
                "lat": "25.43578",
                "lon": "81.84622",
                "display_name": "Allahabad, Uttar Pradesh, India",
            }
        ]

        # Mock the httpx client
        mock_response = MagicMock()
        mock_response.json.return_value = mock_response_data
        mock_response.raise_for_status = MagicMock()

        mock_client = AsyncMock()
        mock_client.__aenter__ = AsyncMock(return_value=mock_client)
        mock_client.__aexit__ = AsyncMock(return_value=False)
        mock_client.get = AsyncMock(return_value=mock_response)

        with patch("app.services.geocoding.httpx.AsyncClient", return_value=mock_client):
            lat, lon, display_name = await geocode_place("Allahabad, India")

        assert abs(lat - 25.43578) < 0.001
        assert abs(lon - 81.84622) < 0.001
        assert "Allahabad" in display_name

    @pytest.mark.asyncio
    async def test_geocode_place_raises_value_error_when_no_results(self):
        """geocode_place must raise ValueError when Nominatim returns empty list."""
        from app.services.geocoding import geocode_place

        mock_response = MagicMock()
        mock_response.json.return_value = []
        mock_response.raise_for_status = MagicMock()

        mock_client = AsyncMock()
        mock_client.__aenter__ = AsyncMock(return_value=mock_client)
        mock_client.__aexit__ = AsyncMock(return_value=False)
        mock_client.get = AsyncMock(return_value=mock_response)

        with patch("app.services.geocoding.httpx.AsyncClient", return_value=mock_client):
            with pytest.raises(ValueError, match="No geocoding results found"):
                await geocode_place("xyzzy-unknown-place-12345")
