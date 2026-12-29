"""REST and MCP adapters preserve cwr_ ownership resolution through all agent tools."""
from __future__ import annotations

import contextlib
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from app.agent_auth import mint_agent_token
from app.services import agent_tools, agent_usage, subscription_service
from tests.conftest import FakeDB, clear_app_overrides, make_test_client, override_app_with_db
from tests.test_agent_api import CLIENT_ID, GRANT_ID, USER_ID, _bearer, _grant
from tests.test_agent_mcp import _agent_token, _call, _client_with, _close, _tool_json
from tests.test_partner_api import _IntegrationDB


KUNDLI = SimpleNamespace(id="internal-ready", user_id=USER_ID)


def _patches(operation: str, surface: str):
    stack = contextlib.ExitStack()
    cap = agent_usage.CapState(cap=20, used=0, remaining=20, day="2026-12-29")
    stack.enter_context(patch.object(
        agent_tools, "own_kundli_or_raise", new_callable=AsyncMock, return_value=KUNDLI,
    ))
    stack.enter_context(patch.object(agent_tools, "_consume_cap", new_callable=AsyncMock, return_value=cap))
    stack.enter_context(patch.object(
        subscription_service, "get_subscription_tier", new_callable=AsyncMock, return_value="PREMIUM",
    ))
    if operation == "chat":
        target = "app.routers.agent.get_barista_reply" if surface == "rest" else "app.services.agent_tools.get_barista_reply"
        downstream = stack.enter_context(patch(target, new_callable=AsyncMock, return_value={
            "reply": "ok", "persona": "holistic", "mode": "instant",
            "free_questions_remaining": 1, "token_balance": 2, "ai_failed": False,
        }))
    elif operation == "jaimini":
        downstream = stack.enter_context(patch.object(agent_tools, "generate_chart", new_callable=AsyncMock, return_value={"chart": True}))
        stack.enter_context(patch.object(agent_tools, "_consume_user_quota", new_callable=AsyncMock, return_value=SimpleNamespace(free_questions_remaining=1, token_balance=2)))
        stack.enter_context(patch.object(agent_tools, "build_reading_input", return_value={
            "chara_dasha_timeline": {"current_dasha": {"sign": "Aries", "start_date": "2026", "end_date": "2027"}},
        }))
        stack.enter_context(patch.object(agent_tools, "generate_text", new_callable=AsyncMock, return_value="reading"))
        stack.enter_context(patch.object(agent_tools, "parse_sections", return_value=([], False)))
    elif operation == "prediction":
        downstream = stack.enter_context(patch.object(agent_tools, "get_prediction", new_callable=AsyncMock, return_value={
            "narrative": "ok", "highlights": [], "ingresses": [], "engine": "premium_thinking",
            "sade_sati": None, "free_questions_remaining": 1, "token_balance": 2, "ai_failed": False,
        }))
    else:
        downstream = stack.enter_context(patch.object(agent_tools, "generate_chart", new_callable=AsyncMock, return_value={"planets": []}))
        stack.enter_context(patch.object(agent_tools, "find_upcoming_ingresses", return_value=[]))
        stack.enter_context(patch.object(agent_tools, "compute_sade_sati_analysis", return_value=None))
    return stack, downstream


def _rest_call(client, operation: str, token: str):
    headers = _bearer(token)
    if operation == "chat":
        return client.post("/agent/v1/chat", json={"message": "hi", "kundli_id": "cwr_ready"}, headers=headers)
    if operation == "jaimini":
        return client.get("/agent/v1/charts/cwr_ready/jaimini-reading", headers=headers)
    if operation == "prediction":
        return client.get("/agent/v1/charts/cwr_ready/prediction?category=career", headers=headers)
    return client.post("/agent/v1/charts/cwr_ready/transit-forecast", headers=headers)


@pytest.mark.parametrize("operation", ["chat", "jaimini", "prediction", "transit"])
def test_rest_ready_public_ref_reaches_downstream_as_internal_id(operation):
    from app.main import app

    scope = "chat" if operation == "chat" else "readings:read"
    db = _IntegrationDB([_grant(scopes=scope), {"accountKind": "INTEGRATION", "disabledAt": None}])
    override_app_with_db(app, db)
    token = mint_agent_token(
        user_id=USER_ID, client_id=CLIENT_ID, grant_id=GRANT_ID, scopes=[scope], account_kind="INTEGRATION",
    )
    try:
        stack, downstream = _patches(operation, "rest")
        with stack:
            response = _rest_call(TestClient(app), operation, token)
        assert response.status_code == 200, response.text
        assert downstream.await_args.kwargs["kundli_id"] == KUNDLI.id
        response_id = response.json().get("kundli_id")
        if response_id is not None:
            assert response_id == "cwr_ready"
    finally:
        clear_app_overrides(app)


@pytest.mark.parametrize("operation", ["chat", "jaimini", "prediction", "transit"])
def test_mcp_ready_public_ref_reaches_downstream_as_internal_id(operation):
    client = _client_with()
    token = _agent_token()
    try:
        stack, downstream = _patches(operation, "mcp")
        with client, stack:
            arguments = {"kundli_id": "cwr_ready"}
            if operation == "chat":
                arguments = {"message": "hi", "kundli_id": "cwr_ready"}
                tool = "ask_astrologer"
            elif operation == "jaimini":
                tool = "jaimini_reading"
            elif operation == "prediction":
                tool = "prediction"
                arguments["category"] = "career"
            else:
                tool = "transit_forecast"
            err, payload = _tool_json(_call(client, token, tool, arguments))
        assert err is False, payload
        assert downstream.await_args.kwargs["kundli_id"] == KUNDLI.id
        if "kundli_id" in payload:
            assert payload["kundli_id"] == "cwr_ready"
    finally:
        _close(client)
