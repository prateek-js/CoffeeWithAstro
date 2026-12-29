"""Direct payment-kind isolation for partner-owned charts (no Next proxy involved)."""
from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest

from app.services import payment_service


class _Result:
    def __init__(self, row):
        self.row = row

    def scalar_one_or_none(self):
        return self.row


class _DB:
    def __init__(self, kundli, partner_status):
        self.row = (kundli, partner_status)

    async def execute(self, statement):
        if "partner_charts" in str(statement):
            return _Result(self.row)
        return _Result(self.row[0])


@pytest.mark.asyncio
@pytest.mark.parametrize("status", ["PROCESSING", "FAILED_PERMANENT", "FAILED_RETRYABLE", "READY"])
@pytest.mark.parametrize("kind", ["three_d_chart", "transit_timeline"])
async def test_partner_chart_cannot_be_priced_for_purchase(kind, status):
    kundli = SimpleNamespace(id="internal-partner", user_id="integration-owner")
    service_name = "three_d_chart_service" if kind == "three_d_chart" else "transit_timeline_service"
    pricing = AsyncMock(side_effect=AssertionError("pricing must not run for partner-owned charts"))
    with patch.object(getattr(payment_service, service_name), "get_config", pricing):
        with pytest.raises(payment_service.UnknownReferenceError):
            await payment_service.KIND_HANDLERS[kind].validate_and_price(
                _DB(kundli, status), kundli.id, kundli.user_id,
            )
    pricing.assert_not_awaited()


@pytest.mark.asyncio
@pytest.mark.parametrize("kind", ["three_d_chart", "transit_timeline"])
async def test_non_ready_cross_owner_id_does_not_reveal_partner_lifecycle(kind):
    kundli = SimpleNamespace(id="internal-partner", user_id="owning-integration")
    service_name = "three_d_chart_service" if kind == "three_d_chart" else "transit_timeline_service"
    pricing = AsyncMock(side_effect=AssertionError("pricing must not run"))
    with patch.object(getattr(payment_service, service_name), "get_config", pricing):
        with pytest.raises(payment_service.UnknownReferenceError):
            await payment_service.KIND_HANDLERS[kind].validate_and_price(
                _DB(kundli, "PROCESSING"), kundli.id, "another-integration",
            )
    pricing.assert_not_awaited()


@pytest.mark.asyncio
@pytest.mark.parametrize("kind", ["three_d_chart", "transit_timeline"])
async def test_personal_cross_owner_error_remains_ownership_specific(kind):
    kundli = SimpleNamespace(id="personal-chart", user_id="personal-owner")
    with pytest.raises(payment_service.PaymentOwnershipError):
        await payment_service.KIND_HANDLERS[kind].validate_and_price(
            _DB(kundli, None), kundli.id, "another-personal-user",
        )


@pytest.mark.asyncio
@pytest.mark.parametrize("kind,price", [("three_d_chart", 111), ("transit_timeline", 222)])
async def test_ordinary_personal_purchase_pricing_is_unchanged(kind, price):
    kundli = SimpleNamespace(id="personal-chart", user_id="personal-owner")
    service_name = "three_d_chart_service" if kind == "three_d_chart" else "transit_timeline_service"
    with patch.object(
        getattr(payment_service, service_name), "get_config",
        new_callable=AsyncMock,
        return_value=SimpleNamespace(price_in_rupees=price),
    ) as pricing:
        assert await payment_service.KIND_HANDLERS[kind].validate_and_price(
            _DB(kundli, None), kundli.id, kundli.user_id,
        ) == price
    pricing.assert_awaited_once()
