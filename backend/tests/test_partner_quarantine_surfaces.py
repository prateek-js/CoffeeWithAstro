"""Every ordinary chart/read/reading/access boundary shares one quarantine guard."""
from __future__ import annotations

import os
import uuid
from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest
import pytest_asyncio
from fastapi import HTTPException, UploadFile
from sqlalchemy import text
from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.auth import UserContext
from app.models.kundli import Kundli
from app.models.partner import PartnerChart


class _Result:
    def __init__(self, value):
        self.value = value

    def scalar_one_or_none(self):
        return self.value

    def one_or_none(self):
        return self.value


class _DB:
    def __init__(self, kundli, partner_status):
        self.values = [kundli, partner_status]
        self.commit = AsyncMock()

    async def execute(self, statement, *args, **kwargs):
        if len(self.values) >= 2 and (
            self.values[1] is None or isinstance(self.values[1], str)
        ):
            return _Result((self.values.pop(0), self.values.pop(0)))
        if not self.values:
            raise AssertionError("non-ready chart reached an additional database query")
        return _Result(self.values.pop(0))


@pytest_asyncio.fixture
async def quarantine_db():
    url = os.getenv("TEST_PARTNER_DATABASE_URL")
    if not url:
        pytest.skip("TEST_PARTNER_DATABASE_URL is not set")
    parsed = make_url(url)
    if parsed.host not in {"127.0.0.1", "localhost", "::1"}:
        raise RuntimeError("Quarantine tests require loopback PostgreSQL")
    expected = os.getenv("TEST_PARTNER_DATABASE_NAME", "cwa_partner_test")
    if parsed.database != expected or not expected.startswith("cwa_partner_"):
        raise RuntimeError("Quarantine tests require the designated disposable database")
    prefix = f"quarantine_{uuid.uuid4().hex}"
    engine = create_async_engine(url, pool_size=4)
    factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    try:
        yield factory, prefix
    finally:
        async with factory() as db:
            await db.execute(text('DELETE FROM users WHERE id LIKE :prefix'), {"prefix": f"{prefix}%"})
            await db.commit()
        await engine.dispose()


async def _real_rows(factory, prefix, status):
    owner = f"{prefix}_owner"
    kundli_id = f"{prefix}_kundli"
    async with factory() as db:
        await db.execute(
            text('INSERT INTO users (id, email, "accountKind") VALUES (:id, :email, \'INTEGRATION\')'),
            {"id": owner, "email": f"{owner}@example.invalid"},
        )
        await db.execute(
            text('INSERT INTO kundlis (id, "userId", name, "dateOfBirth", "timeOfBirth", "placeOfBirth", latitude, longitude, "createdAt", "updatedAt") '
                 'VALUES (:id, :owner, \'Safe subject\', :dob, \'12:00\', \'Test place\', 23.0, 72.0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)'),
            {"id": kundli_id, "owner": owner, "dob": datetime(1990, 1, 1)},
        )
        await db.execute(
            text('INSERT INTO partner_charts (id, "chartRef", "kundliId", "integrationUserId", "consentPolicyVersion", "consentPurposes", "consentAttestedAt", status, "createdAt", "updatedAt") '
                 'VALUES (:id, :ref, :kundli, :owner, \'2026-12-29\', \'[]\'::jsonb, CURRENT_TIMESTAMP, :status, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)'),
            {"id": f"{prefix}_chart", "ref": f"cwr_{prefix}", "kundli": kundli_id, "owner": owner, "status": status},
        )
        await db.commit()
    return owner, kundli_id


@pytest.mark.asyncio
@pytest.mark.parametrize("status", ["PROCESSING", "FAILED_PERMANENT", "FAILED_RETRYABLE"])
async def test_real_engine_hides_non_ready_partner_rows_even_with_existing_cache(quarantine_db, status):
    factory, prefix = quarantine_db
    owner, kundli_id = await _real_rows(factory, prefix, status)
    async with factory() as db:
        await db.execute(
            text('INSERT INTO chart_cache (id, "kundliId", "houseSystem", "cacheDate", "chartData", "createdAt") '
                 'VALUES (:id, :kundli, \'P\', :cache_date, CAST(:data AS jsonb), CURRENT_TIMESTAMP)'),
            {"id": f"{prefix}_cache", "kundli": kundli_id, "cache_date": datetime(1970, 1, 1), "data": '{"calc_version":7,"kundli_id":"partial"}'},
        )
        await db.commit()
        from app.services.chart_service import generate_chart
        with pytest.raises(ValueError, match="Kundli not found"):
            await generate_chart(kundli_id=kundli_id, house_system="P", transit_date=None, db=db)


@pytest.mark.asyncio
async def test_only_partner_ingestion_can_process_its_own_non_ready_chart(quarantine_db):
    factory, prefix = quarantine_db
    owner, kundli_id = await _real_rows(factory, prefix, "PROCESSING")
    async with factory() as db:
        from app.services.chart_visibility import allow_partner_chart_processing, generate_chart_is_permitted
        assert not await generate_chart_is_permitted(db, kundli_id)
        with pytest.raises(PermissionError):
            async with allow_partner_chart_processing(db, kundli_id, agent_user_id="someone-else"):
                pass
        async with allow_partner_chart_processing(db, kundli_id, agent_user_id=owner):
            assert await generate_chart_is_permitted(db, kundli_id)
        assert not await generate_chart_is_permitted(db, kundli_id)


@pytest.mark.asyncio
@pytest.mark.parametrize("status", ["PROCESSING", "FAILED_PERMANENT", "FAILED_RETRYABLE"])
@pytest.mark.parametrize("surface", [
    "chart_post", "chart_get", "divisional", "jaimini", "prediction", "chat",
    "dream", "coffee", "evaluate", "daily", "panchang", "yearly", "synastry_a",
    "synastry_b", "transit_snapshot", "transit_access", "three_d_access",
])
async def test_every_legacy_reading_chart_and_access_route_hides_non_ready(status, surface):
    kundli_id = f"internal-{surface}-{status}"
    user = UserContext(user_id="owner", role="USER")
    db = _DB(SimpleNamespace(id=kundli_id, user_id=user.user_id, latitude=1.0, longitude=2.0), status)
    blocked = AsyncMock(side_effect=AssertionError("non-ready chart reached protected work"))
    context = patch("app.services.chart_service.geocode_place", blocked)
    with context:
        with pytest.raises(HTTPException) as caught:
            if surface == "chart_post":
                from app.routers.chart import post_chart
                from app.schemas.chart import ChartRequest
                await post_chart(ChartRequest(kundli_id=kundli_id), user=user, db=db)
            elif surface in {"chart_get", "divisional"}:
                from app.routers.chart import get_chart, get_divisional_chart
                if surface == "chart_get":
                    await get_chart(kundli_id, user=user, db=db)
                else:
                    await get_divisional_chart(kundli_id, "D9", user=user, db=db)
            elif surface == "jaimini":
                from app.routers.jaimini_reading import post_jaimini_reading
                from app.schemas.jaimini_reading import JaiminiReadingRequest
                with patch("app.routers.jaimini_reading.check_and_consume_quota", blocked):
                    await post_jaimini_reading(JaiminiReadingRequest(kundli_id=kundli_id), user=user, db=db)
            elif surface == "prediction":
                from app.routers.prediction import post_prediction
                from app.schemas.prediction import PredictionRequest
                with patch("app.routers.prediction.get_prediction", blocked):
                    await post_prediction(PredictionRequest(kundli_id=kundli_id, category="career"), user=user, db=db)
            elif surface == "chat":
                from app.routers.ai_chat import post_ai_chat
                from app.schemas.ai_chat import ChatRequest
                with patch("app.routers.ai_chat.get_barista_reply", blocked):
                    await post_ai_chat(ChatRequest(message="safe", kundli_id=kundli_id), user=user, db=db)
            elif surface == "dream":
                from app.routers.dream import post_dream_interpret
                from app.schemas.dream import DreamInterpretRequest
                with patch("app.routers.dream.check_and_consume_quota", blocked):
                    await post_dream_interpret(DreamInterpretRequest(dream_text="a sufficiently long safe dream", dream_datetime=datetime.now(timezone.utc), location="Test place", kundli_id=kundli_id), user=user, db=db)
            elif surface == "coffee":
                from app.routers.coffee_reading import post_coffee_reading
                image = UploadFile(filename="cup.jpg", file=__import__("io").BytesIO(b"fake"), headers={"content-type": "image/jpeg"})
                with patch("app.routers.coffee_reading.check_and_consume_quota", blocked):
                    await post_coffee_reading(kundli_id=kundli_id, image=image, user=user, db=db)
            elif surface == "evaluate":
                from app.routers.evaluate import post_evaluate
                from app.routers.evaluate import EvaluateRequest
                await post_evaluate(EvaluateRequest(kundli_id=kundli_id), user=user, db=db)
            elif surface in {"daily", "panchang"}:
                from app.routers.daily_brew import get_daily_brew, get_daily_brew_panchang
                if surface == "daily":
                    await get_daily_brew(kundli_id, user=user, db=db)
                else:
                    await get_daily_brew_panchang(kundli_id=kundli_id, user=user, db=db)
            elif surface == "yearly":
                from app.routers.yearly_report import post_yearly_report
                from app.schemas.yearly_report import YearlyReportRequest
                await post_yearly_report(YearlyReportRequest(kundli_id=kundli_id, year=2027), user=user, db=db)
            elif surface.startswith("synastry"):
                from app.routers.synastry import post_synastry
                from app.schemas.synastry import SynastryRequest
                ids = (kundli_id, "other") if surface.endswith("a") else ("other", kundli_id)
                db.values = [SimpleNamespace(id=ids[0], user_id=user.user_id), status,
                             SimpleNamespace(id=ids[1], user_id=user.user_id), None]
                await post_synastry(SynastryRequest(kundli_id_a=ids[0], kundli_id_b=ids[1]), user=user, db=db)
            elif surface == "transit_snapshot":
                from app.routers.transit_snapshot import get_transit_snapshot_endpoint
                await get_transit_snapshot_endpoint(kundli_id, timestamp=0, user=user, db=db)
            elif surface == "transit_access":
                from app.routers.transit_timeline import get_transit_timeline_access
                await get_transit_timeline_access(kundli_id, user=user, db=db)
            else:
                from app.routers.three_d_chart import get_three_d_chart_access
                await get_three_d_chart_access(kundli_id, user=user, db=db)
        assert caught.value.status_code == 404
    blocked.assert_not_called()


@pytest.mark.asyncio
async def test_non_ready_internal_id_is_hidden_before_cross_owner_check():
    user = UserContext(user_id="other-integration", role="USER")
    db = _DB(SimpleNamespace(id="partner-kundli", user_id="owning-integration"), "PROCESSING")
    from app.services.chart_visibility import get_visible_kundli_for_user
    with pytest.raises(HTTPException) as caught:
        await get_visible_kundli_for_user(db, "partner-kundli", user)
    assert caught.value.status_code == 404


@pytest.mark.asyncio
async def test_generate_chart_helper_keeps_personal_and_ready_charts_visible(quarantine_db):
    factory, prefix = quarantine_db
    owner, ready_id = await _real_rows(factory, prefix, "READY")
    async with factory() as db:
        await db.execute(
            text('INSERT INTO kundlis (id, "userId", name, "dateOfBirth", "timeOfBirth", "placeOfBirth", "createdAt", "updatedAt") '
                 'VALUES (:id, :owner, \'Personal\', :dob, \'12:00\', \'Test place\', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)'),
            {"id": f"{prefix}_personal", "owner": owner, "dob": datetime(1990, 1, 1)},
        )
        from app.services.chart_visibility import generate_chart_is_permitted
        assert await generate_chart_is_permitted(db, ready_id)
        assert await generate_chart_is_permitted(db, f"{prefix}_personal")
