"""
Tests for the transit snapshot: natal baselines caching in generate_chart,
the snapshot service (real Swiss Ephemeris), and GET /transit-snapshot/{id}
(404-before-403 ownership, 422 validation, encrypted 200 payload).
"""
from __future__ import annotations

import json
from datetime import datetime
from unittest.mock import MagicMock

import pytest

from app.astro.transit_lenses import FAVORABLE_HOUSES
from app.services.chart_service import CALC_VERSION
from app.services.payload_crypto import decrypt_payload
from tests.conftest import (
    FakeDB,
    clear_app_overrides,
    make_authenticated_user,
    make_fake_db,
    make_kundli,
    make_test_client,
    override_app_with_db,
)

# 2024-04-01 12:00 UTC (Saturn direct) and 2024-08-15 12:00 UTC (Saturn retrograde)
TS_SATURN_DIRECT = 1711972800
TS_SATURN_RETRO = 1723723200


def _natal_chart(lagna_sign: int = 8, moon_sign: int = 1) -> dict:
    """Synthetic cached natal chart: all signs fixed so assertions are exact."""
    sign_by_planet = {
        "Sun": 5, "Moon": moon_sign, "Mars": 9, "Mercury": 5,
        "Jupiter": 12, "Venus": 6, "Saturn": 8, "Rahu": 3, "Ketu": 9,
    }
    return {
        "kundli_id": "k-1",
        "house_system": "P",
        "calc_version": CALC_VERSION,
        "natal_baselines": {
            "lagna_sign_id": lagna_sign, "lagna_degree": 12.34,
            "moon_sign_id": moon_sign, "moon_degree": 5.67,
        },
        "planets": [
            {"name": n, "sign_index": s - 1} for n, s in sign_by_planet.items()
        ],
        "dashas": {
            "dashas": [{
                "lord": "Venus", "start_date": "2020-01-01", "end_date": "2040-01-01",
                "antardashas": [
                    {"lord": "Mercury", "start_date": "2023-06-01", "end_date": "2026-01-01"},
                ],
            }]
        },
        "house_cusps": {}, "divisional_charts": {}, "kp_cusps": [],
        "kp_planet_sublords": [], "kp_significators": {}, "chalit": [],
    }


class TestNatalBaselinesCached:
    @pytest.mark.asyncio
    async def test_generate_chart_stores_baselines(self):
        from tests.test_chart_service import _make_mock_kundli
        from app.services.chart_service import generate_chart

        chart = await generate_chart(
            kundli_id="test-kundli-id", house_system="P", transit_date=None,
            db=make_fake_db(_make_mock_kundli()),
        )

        asc = next(p for p in chart["planets"] if p["name"] == "Ascendant")
        moon = next(p for p in chart["planets"] if p["name"] == "Moon")
        baselines = chart["natal_baselines"]
        assert baselines["lagna_sign_id"] == asc["sign_index"] + 1
        assert baselines["moon_sign_id"] == moon["sign_index"] + 1
        assert baselines["lagna_degree"] == asc["degree_in_sign"]
        assert baselines["moon_degree"] == moon["degree_in_sign"]
        assert 1 <= baselines["lagna_sign_id"] <= 12

    @pytest.mark.asyncio
    async def test_pre_baseline_cache_entry_is_recomputed(self):
        from tests.test_chart_service import _make_mock_kundli
        from app.services.chart_service import generate_chart

        old = MagicMock()
        old.chart_data = {"kundli_id": "test-kundli-id", "calc_version": CALC_VERSION - 1}
        chart = await generate_chart(
            kundli_id="test-kundli-id", house_system="P", transit_date=None,
            db=make_fake_db(_make_mock_kundli(), old),
        )
        assert "natal_baselines" in chart


class TestBuildSnapshot:
    def test_payload_shape_and_lens_consistency(self):
        from app.services.transit_snapshot_service import build_snapshot

        snap = build_snapshot(_natal_chart(), TS_SATURN_DIRECT).model_dump(mode="json")

        assert snap["timestamp"] == TS_SATURN_DIRECT
        assert snap["baselines"] == {
            "lagna_sign_id": 8, "moon_sign_id": 1, "lagna_degree": 12.34, "moon_degree": 5.67,
        }
        assert set(snap["transits"]) == {
            "sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn", "rahu", "ketu",
        }
        for name, t in snap["transits"].items():
            sign = t["current_sign_id"]
            assert 1 <= sign <= 12
            assert t["house_from_lagna"] == (sign - 8 + 12) % 12 + 1
            assert t["house_from_moon"] == (sign - 1 + 12) % 12 + 1
            assert 0 <= t["degree_in_sign"] < 30
            assert sign == int(t["longitude"] // 30) + 1
            if name in ("rahu", "ketu"):
                assert t["bav_score"] is None
                assert t["is_retrograde"] is False
            else:
                assert 0 <= t["bav_score"] <= 8
            if not t["vedha"]["is_blocked"]:
                assert t["vedha"]["blocked_by"] == []

        rahu = snap["transits"]["rahu"]["longitude"]
        ketu = snap["transits"]["ketu"]["longitude"]
        assert abs((rahu - ketu) % 360 - 180) < 1e-6

    def test_dasha_lords_and_roles(self):
        from app.services.transit_snapshot_service import build_snapshot

        snap = build_snapshot(_natal_chart(), TS_SATURN_DIRECT).model_dump(mode="json")
        assert snap["dasha"] == {"maha_lord": "venus", "antar_lord": "mercury"}
        roles = {n: t["dasha_role"] for n, t in snap["transits"].items()}
        assert roles["venus"] == "maha"
        assert roles["mercury"] == "antar"
        assert [n for n, r in roles.items() if r] == ["mercury", "venus"]

    def test_dasha_out_of_range_gives_nulls(self):
        from app.services.transit_snapshot_service import build_snapshot

        chart = _natal_chart()
        chart["dashas"] = {"dashas": []}
        snap = build_snapshot(chart, TS_SATURN_DIRECT).model_dump(mode="json")
        assert snap["dasha"] == {"maha_lord": None, "antar_lord": None}
        assert all(t["dasha_role"] is None for t in snap["transits"].values())

    def test_true_retrograde_from_ephemeris(self):
        from app.services.transit_snapshot_service import build_snapshot

        direct = build_snapshot(_natal_chart(), TS_SATURN_DIRECT).transits["saturn"]
        retro = build_snapshot(_natal_chart(), TS_SATURN_RETRO).transits["saturn"]
        assert direct.is_retrograde is False
        assert retro.is_retrograde is True
        # Saturn was in sidereal Aquarius throughout 2024.
        assert direct.current_sign_id == retro.current_sign_id == 11

    def test_vedha_and_conflict_wired_through(self):
        from app.services.transit_snapshot_service import build_snapshot

        snap = build_snapshot(_natal_chart(), TS_SATURN_DIRECT)
        for name, t in snap.transits.items():
            assert t.interpretation.lagna_favorable == (
                t.house_from_lagna in FAVORABLE_HOUSES[name]
            )
            assert t.interpretation.moon_favorable == (
                t.house_from_moon in FAVORABLE_HOUSES[name]
            )
            expected = None
            if t.interpretation.lagna_favorable and not t.interpretation.moon_favorable:
                expected = "bittersweet"
            elif t.interpretation.moon_favorable and not t.interpretation.lagna_favorable:
                expected = "resilience"
            assert t.interpretation.conflict == expected


def _get(path: str, *, user=None, db=None):
    from app.main import app

    override_app_with_db(app, db, user=user)
    try:
        return make_test_client().get(path)
    finally:
        clear_app_overrides(app)


def _cached_row(chart: dict) -> MagicMock:
    row = MagicMock()
    row.chart_data = chart
    return row


class TestEndpoint:
    def test_missing_kundli_404(self):
        r = _get("/transit-snapshot/nope", db=FakeDB([None]), user=make_authenticated_user())
        assert r.status_code == 404

    def test_non_owner_403(self):
        k = make_kundli("k-1", owner="someone-else")
        r = _get("/transit-snapshot/k-1", db=FakeDB([k]), user=make_authenticated_user())
        assert r.status_code == 403

    @pytest.mark.parametrize(
        "query",
        ["timestamp=abc", "timestamp=1.5", "timestamp=-2208988801", "timestamp=7258118401",
         "house_system=X"],
    )
    def test_invalid_params_422(self, query):
        k = make_kundli("k-1")
        r = _get(f"/transit-snapshot/k-1?{query}", db=FakeDB([k]), user=make_authenticated_user())
        assert r.status_code == 422

    def test_200_returns_encrypted_snapshot(self):
        k = make_kundli("k-1")
        # Router kundli lookup, generate_chart kundli lookup, cache lookup.
        db = FakeDB([k, k, _cached_row(_natal_chart())])
        r = _get(
            f"/transit-snapshot/k-1?timestamp={TS_SATURN_DIRECT}",
            db=db, user=make_authenticated_user(),
        )

        assert r.status_code == 200
        assert r.headers["content-type"] == "application/octet-stream"
        with pytest.raises(ValueError):
            json.loads(r.content)  # not plaintext JSON

        body = decrypt_payload(r.content, aad=b"k-1")
        assert body["timestamp"] == TS_SATURN_DIRECT
        assert body["baselines"]["lagna_sign_id"] == 8
        assert body["baselines"]["moon_sign_id"] == 1
        assert body["dasha"] == {"maha_lord": "venus", "antar_lord": "mercury"}
        jupiter = body["transits"]["jupiter"]
        assert set(jupiter) == {
            "current_sign_id", "house_from_lagna", "house_from_moon", "is_retrograde",
            "longitude", "degree_in_sign", "bav_score", "vedha", "dasha_role", "interpretation",
        }
        assert set(jupiter["vedha"]) == {"is_blocked", "vedha_house", "blocked_by"}
        assert set(jupiter["interpretation"]) == {"lagna_favorable", "moon_favorable", "conflict"}

    def test_timestamp_defaults_to_now(self):
        k = make_kundli("k-1")
        db = FakeDB([k, k, _cached_row(_natal_chart())])
        before = int(datetime.now().timestamp())
        r = _get("/transit-snapshot/k-1", db=db, user=make_authenticated_user())
        assert r.status_code == 200
        ts = decrypt_payload(r.content, aad=b"k-1")["timestamp"]
        assert before - 5 <= ts <= before + 60

    def test_admin_may_read_other_users_kundli(self):
        k = make_kundli("k-1", owner="someone-else")
        db = FakeDB([k, k, _cached_row(_natal_chart())])
        r = _get(
            f"/transit-snapshot/k-1?timestamp={TS_SATURN_DIRECT}",
            db=db, user=make_authenticated_user(role="ADMIN"),
        )
        assert r.status_code == 200
