"""Public cwr_ references resolve once before every downstream chart/AI call."""
from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest

from app.agent_auth import AgentContext
from app.services import agent_tools
from app.services.agent_usage import CapState


AGENT = AgentContext(
    user_id="integration-user",
    client_id="client-live",
    grant_id="grant-live",
    scopes=frozenset({"chat", "charts:read", "readings:read"}),
    account_kind="INTEGRATION",
)
KUNDLI = SimpleNamespace(id="internal-kundli", user_id=AGENT.user_id)
CAP = CapState(cap=20, used=0, remaining=20, day="2026-12-29")


def _cap_patches():
    return (
        patch.object(agent_tools, "_consume_cap", new_callable=AsyncMock, return_value=CAP),
        patch.object(agent_tools, "_refund_cap", new_callable=AsyncMock),
        patch.object(
            agent_tools.subscription_service,
            "get_subscription_tier",
            new_callable=AsyncMock,
            return_value="PREMIUM",
        ),
    )


@pytest.mark.asyncio
async def test_chat_passes_internal_id_to_service():
    chat = AsyncMock(return_value={
        "reply": "ok", "persona": "holistic", "free_questions_remaining": 1,
        "token_balance": 2, "ai_failed": False,
    })
    consume, _, tier = _cap_patches()
    with patch.object(agent_tools, "own_kundli_or_raise", new_callable=AsyncMock, return_value=KUNDLI), consume as consume_mock, tier:
        await agent_tools.ask_astrologer(
            AsyncMock(), AGENT, message="hello", kundli_id="cwr_ready", chat_fn=chat,
        )
    assert chat.await_args.kwargs["kundli_id"] == KUNDLI.id
    consume_mock.assert_awaited_once()


@pytest.mark.asyncio
async def test_jaimini_passes_internal_id_to_chart_engine():
    chart = AsyncMock(return_value={"chart": True})
    consume, _, tier = _cap_patches()
    with patch.object(agent_tools, "own_kundli_or_raise", new_callable=AsyncMock, return_value=KUNDLI), consume as consume_mock, tier, \
         patch.object(agent_tools, "_consume_user_quota", new_callable=AsyncMock, return_value=SimpleNamespace(free_questions_remaining=1, token_balance=2)), \
         patch.object(agent_tools, "generate_chart", chart), \
         patch.object(agent_tools, "build_reading_input", return_value={"chara_dasha_timeline": {"current_dasha": {}}}), \
         patch.object(agent_tools, "generate_text", new_callable=AsyncMock, return_value="reading"), \
         patch.object(agent_tools, "parse_sections", return_value=([], False)):
        await agent_tools.jaimini_reading(AsyncMock(), AGENT, kundli_id="cwr_ready")
    assert chart.await_args.kwargs["kundli_id"] == KUNDLI.id
    consume_mock.assert_awaited_once()


@pytest.mark.asyncio
async def test_prediction_passes_internal_id_to_service():
    prediction = AsyncMock(return_value={
        "narrative": "ok", "highlights": [], "ingresses": [], "engine": "premium_thinking",
        "sade_sati": None, "free_questions_remaining": 1, "token_balance": 2,
        "ai_failed": False,
    })
    consume, _, tier = _cap_patches()
    with patch.object(agent_tools, "own_kundli_or_raise", new_callable=AsyncMock, return_value=KUNDLI), consume as consume_mock, tier, \
         patch.object(agent_tools, "get_prediction", prediction):
        await agent_tools.prediction(
            AsyncMock(), AGENT, kundli_id="cwr_ready", category="career",
        )
    assert prediction.await_args.kwargs["kundli_id"] == KUNDLI.id
    consume_mock.assert_awaited_once()


@pytest.mark.asyncio
async def test_transit_passes_internal_id_to_chart_engine():
    chart_result = {
        "kp_cusps": [{"longitude": 120.0}],
        "planets": [{"name": "Moon", "longitude": 150.0, "sign_index": 4}],
    }
    chart = AsyncMock(return_value=chart_result)
    with patch.object(agent_tools, "own_kundli_or_raise", new_callable=AsyncMock, return_value=KUNDLI), \
         patch.object(agent_tools, "generate_chart", chart), \
         patch.object(agent_tools, "find_upcoming_ingresses", return_value=[]), \
         patch.object(agent_tools, "compute_sade_sati_analysis", return_value=None):
        await agent_tools.transit_forecast(AsyncMock(), AGENT, kundli_id="cwr_ready")
    assert chart.await_args.kwargs["kundli_id"] == KUNDLI.id


@pytest.mark.asyncio
@pytest.mark.parametrize("operation", ["chat", "jaimini", "prediction", "transit"])
async def test_unresolved_public_ref_never_consumes_cap_or_calls_service(operation):
    consume = AsyncMock()
    quota = AsyncMock()
    downstream = AsyncMock()
    with patch.object(
        agent_tools, "own_kundli_or_raise",
        new_callable=AsyncMock,
        side_effect=agent_tools.AgentToolError("not_found", "Kundli not found", 404),
    ), patch.object(agent_tools, "_consume_cap", consume), \
         patch.object(agent_tools, "_consume_user_quota", quota), \
         patch.object(agent_tools, "generate_chart", downstream), \
         patch.object(agent_tools, "get_prediction", downstream):
        with pytest.raises(agent_tools.AgentToolError):
            if operation == "chat":
                await agent_tools.ask_astrologer(
                    AsyncMock(), AGENT, message="hello", kundli_id="cwr_missing", chat_fn=downstream,
                )
            elif operation == "jaimini":
                await agent_tools.jaimini_reading(AsyncMock(), AGENT, kundli_id="cwr_missing")
            elif operation == "prediction":
                await agent_tools.prediction(
                    AsyncMock(), AGENT, kundli_id="cwr_missing", category="career",
                )
            else:
                await agent_tools.transit_forecast(AsyncMock(), AGENT, kundli_id="cwr_missing")
    consume.assert_not_awaited()
    quota.assert_not_awaited()
    downstream.assert_not_awaited()
