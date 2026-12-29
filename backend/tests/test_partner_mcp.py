"""Partner ingestion tools over raw JSON-RPC and the installed MCP SDK."""
from __future__ import annotations

import asyncio
import copy
import importlib.metadata
import json
import logging
import socket
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from app.agent_auth import (
    SCOPE_CHARTS_DELETE,
    SCOPE_CHARTS_READ,
    SCOPE_CHARTS_WRITE,
    SCOPE_QUESTIONS_WRITE,
    mint_agent_token,
)
from app.services import agent_tools
from app.services.agent_rate_limit import reset_rate_limiter
from app.services.partner_submissions import PartnerSubmissionError
from app.services.partner_usage import PartnerUsageLimitError
from tests.conftest import FakeDB, clear_app_overrides, override_app_with_db
from tests.test_agent_api import CLIENT_ID, GRANT_ID, USER_ID, _grant
from tests.test_partner_api import (
    CHART_REF,
    CHART_REQUEST,
    CHART_RESPONSE,
    MARKER,
    QUESTION_REQUEST,
    QUESTION_RESPONSE,
    _IntegrationDB,
)

RPC_HEADERS = {"Accept": "application/json", "Content-Type": "application/json"}
PARTNER_SCOPES = (SCOPE_CHARTS_WRITE, SCOPE_QUESTIONS_WRITE, SCOPE_CHARTS_DELETE)
PARTNER_TOOLS = {"create_partner_chart", "add_partner_question", "delete_partner_chart"}
OWNER = {"accountKind": "INTEGRATION", "disabledAt": None}


class _CyclingIntegrationDB(_IntegrationDB):
    """Repeat the grant/owner authentication pair for each HTTP request."""

    async def execute(self, stmt, *args, **kwargs):
        result = await super().execute(stmt, *args, **kwargs)
        if self._calls == len(self._returns):
            self._calls = 0
        return result


def _token(scopes, *, account_kind="PERSONAL"):
    return mint_agent_token(
        user_id=USER_ID,
        client_id=CLIENT_ID,
        grant_id=GRANT_ID,
        scopes=list(scopes),
        account_kind=account_kind,
    )


def _client(scopes=(SCOPE_CHARTS_READ,), *, integration=False, script=None):
    from app.main import app

    reset_rate_limiter()
    if integration:
        db = _CyclingIntegrationDB([
            _grant(scopes=" ".join(scopes)),
            OWNER,
        ])
    else:
        db = FakeDB(script or [_grant(scopes=" ".join(scopes))])
    override_app_with_db(app, db)
    return TestClient(app)


def _rpc(method, params=None, request_id=1):
    return {"jsonrpc": "2.0", "id": request_id, "method": method, "params": params or {}}


def _post(client, token, method, params=None, request_id=1):
    return client.post(
        "/mcp",
        json=_rpc(method, params, request_id),
        headers={**RPC_HEADERS, "Authorization": f"Bearer {token}"},
    )


def _call(client, token, name, arguments, request_id=2):
    return _post(
        client,
        token,
        "tools/call",
        {"name": name, "arguments": arguments},
        request_id,
    )


def _tool_json(response):
    assert response.status_code == 200
    result = response.json()["result"]
    text = result["content"][0]["text"]
    try:
        payload = json.loads(text)
    except json.JSONDecodeError:
        payload = {"raw": text}
    return result.get("isError", False), payload


@pytest.fixture(autouse=True)
def _clean_agent_state():
    from app.main import app

    clear_app_overrides(app)
    reset_rate_limiter()
    yield
    clear_app_overrides(app)
    reset_rate_limiter()


def test_partner_discovery_preserves_typed_strict_input_and_output_schemas():
    client = _client()
    try:
        with client:
            response = _post(client, _token((SCOPE_CHARTS_READ,)), "tools/list")
        tools = {tool["name"]: tool for tool in response.json()["result"]["tools"]}
        assert PARTNER_TOOLS <= set(tools)

        create = tools["create_partner_chart"]
        assert set(create["inputSchema"]["properties"]) == {
            "client_submission_key", "birth_details", "questions", "consent"
        }
        assert set(create["inputSchema"]["required"]) == {
            "client_submission_key", "birth_details", "consent"
        }
        assert create["inputSchema"]["additionalProperties"] is False
        birth = create["inputSchema"]["$defs"]["PartnerBirthDetails"]
        assert birth["additionalProperties"] is False
        assert birth["properties"]["name"]["minLength"] == 1
        assert birth["properties"]["name"]["maxLength"] == 120
        assert create["inputSchema"]["properties"]["questions"]["maxItems"] == 20
        assert create["outputSchema"]["properties"]["status"]["const"] == "READY"

        question = tools["add_partner_question"]
        assert set(question["inputSchema"]["properties"]) == {
            "chart_ref", "client_submission_key", "question"
        }
        assert set(question["inputSchema"]["required"]) == {
            "chart_ref", "client_submission_key", "question"
        }
        assert question["inputSchema"]["additionalProperties"] is False
        assert question["inputSchema"]["properties"]["question"]["maxLength"] == 4000
        assert question["outputSchema"]["properties"]["status"]["const"] == "RECEIVED"

        delete = tools["delete_partner_chart"]
        assert set(delete["inputSchema"]["properties"]) == {"chart_ref"}
        assert delete["inputSchema"]["required"] == ["chart_ref"]
        assert delete["inputSchema"]["additionalProperties"] is False
        assert delete["outputSchema"]["properties"]["deleted"]["const"] is True
    finally:
        clear_app_overrides(client.app)


@pytest.mark.parametrize(
    "tool,arguments,required_scope",
    [
        ("create_partner_chart", CHART_REQUEST, SCOPE_CHARTS_WRITE),
        (
            "add_partner_question",
            {"chart_ref": CHART_REF, **QUESTION_REQUEST},
            SCOPE_QUESTIONS_WRITE,
        ),
        ("delete_partner_chart", {"chart_ref": CHART_REF}, SCOPE_CHARTS_DELETE),
    ],
)
def test_missing_partner_scope_is_structured_forbidden(tool, arguments, required_scope):
    client = _client()
    with (
        patch("app.routers.mcp.create_partner_chart", create=True, new_callable=AsyncMock) as create,
        patch("app.routers.mcp.add_partner_question", create=True, new_callable=AsyncMock) as question,
        patch("app.routers.mcp.delete_partner_chart", create=True, new_callable=AsyncMock) as delete,
    ):
        try:
            with client:
                is_error, payload = _tool_json(
                    _call(client, _token((SCOPE_CHARTS_READ,)), tool, arguments)
                )
        finally:
            clear_app_overrides(client.app)
    assert is_error is True
    assert payload["error"] == "forbidden"
    assert required_scope in payload["message"]
    assert create.await_count == 0
    assert question.await_count == 0
    assert delete.await_count == 0


def test_chart_create_and_replay_delegate_with_only_authenticated_ownership():
    token = _token(PARTNER_SCOPES, account_kind="INTEGRATION")
    replay = CHART_RESPONSE.model_copy(update={"idempotent_replay": True})
    client = _client(PARTNER_SCOPES, integration=True)
    with patch(
        "app.routers.mcp.create_partner_chart",
        create=True,
        new_callable=AsyncMock,
        side_effect=[CHART_RESPONSE, replay],
    ) as service:
        try:
            with client:
                first = _tool_json(_call(client, token, "create_partner_chart", CHART_REQUEST))
                second = _tool_json(_call(client, token, "create_partner_chart", CHART_REQUEST, 3))
        finally:
            clear_app_overrides(client.app)
    assert first == (False, CHART_RESPONSE.model_dump(mode="json"))
    assert second == (False, replay.model_dump(mode="json"))
    assert service.await_count == 2
    for call in service.await_args_list:
        assert call.args[1].user_id == USER_ID
        assert call.args[1].account_kind == "INTEGRATION"
        assert call.args[2].model_dump(mode="json") == CHART_REQUEST
        assert "user_id" not in call.kwargs
        assert "integration_user_id" not in call.kwargs


def test_question_and_delete_delegate_and_return_safe_receipts():
    token = _token(PARTNER_SCOPES, account_kind="INTEGRATION")
    client = _client(PARTNER_SCOPES, integration=True)
    with (
        patch(
            "app.routers.mcp.add_partner_question",
            create=True,
            new_callable=AsyncMock,
            return_value=QUESTION_RESPONSE,
        ) as question,
        patch(
            "app.routers.mcp.delete_partner_chart",
            create=True,
            new_callable=AsyncMock,
            return_value=None,
        ) as delete,
    ):
        try:
            with client:
                added = _tool_json(_call(
                    client,
                    token,
                    "add_partner_question",
                    {"chart_ref": CHART_REF, **QUESTION_REQUEST},
                ))
                deleted = _tool_json(_call(
                    client,
                    token,
                    "delete_partner_chart",
                    {"chart_ref": CHART_REF},
                    3,
                ))
        finally:
            clear_app_overrides(client.app)
    assert added == (False, QUESTION_RESPONSE.model_dump(mode="json"))
    assert deleted == (False, {"chart_ref": CHART_REF, "deleted": True})
    q_args = question.await_args.args
    assert q_args[1].user_id == USER_ID
    assert q_args[2] == CHART_REF
    assert q_args[3].model_dump() == QUESTION_REQUEST
    d_args = delete.await_args.args
    assert d_args[1].user_id == USER_ID
    assert d_args[2] == CHART_REF


def test_submission_and_usage_errors_keep_safe_stable_codes(caplog):
    token = _token((SCOPE_CHARTS_WRITE,), account_kind="INTEGRATION")
    client = _client((SCOPE_CHARTS_WRITE,), integration=True)
    submission = PartnerSubmissionError("submission_in_progress", "Submission is active")
    submission.field = f"birth_details.{MARKER}"
    submission.retry_after_seconds = 7
    usage = PartnerUsageLimitError(
        code="rate_limited",
        limit=30,
        retry_after_seconds=11,
        resets_at=datetime(2026, 12, 29, 12, 1, tzinfo=timezone.utc),
    )
    with patch(
        "app.routers.mcp.create_partner_chart",
        create=True,
        new_callable=AsyncMock,
        side_effect=[submission, usage],
    ):
        try:
            with client:
                first = _tool_json(_call(client, token, "create_partner_chart", CHART_REQUEST))
                second = _tool_json(_call(client, token, "create_partner_chart", CHART_REQUEST, 3))
        finally:
            clear_app_overrides(client.app)
    assert first == (
        True,
        {
            "error": "submission_in_progress",
            "message": "Submission is active",
            "retry_after_seconds": 7,
        },
    )
    assert second[0] is True
    assert second[1]["error"] == "rate_limited"
    assert second[1]["retry_after_seconds"] == 11
    assert MARKER not in json.dumps([first, second])
    assert MARKER not in caplog.text


@pytest.mark.parametrize(
    "tool,payload",
    [
        ("create_partner_chart", {"birth_details.date_of_birth": MARKER}),
        ("create_partner_chart", {"birth_details.time_of_birth": MARKER}),
        ("create_partner_chart", {"birth_details.latitude": MARKER}),
        ("create_partner_chart", {MARKER: MARKER}),
        ("create_partner_chart", {"questions": [MARKER + "x" * 4000]}),
        (
            "add_partner_question",
            {"question": MARKER + "x" * 4000},
        ),
    ],
)
def test_sdk_validation_never_echoes_or_logs_sensitive_input(tool, payload, caplog):
    token_scopes = PARTNER_SCOPES
    token = _token(token_scopes, account_kind="INTEGRATION")
    client = _client(token_scopes, integration=True)
    if tool == "create_partner_chart":
        arguments = copy.deepcopy(CHART_REQUEST)
        for path, value in payload.items():
            if path.startswith("birth_details."):
                arguments["birth_details"][path.split(".", 1)[1]] = value
            else:
                arguments[path] = value
        service_path = "app.routers.mcp.create_partner_chart"
    else:
        arguments = {
            "chart_ref": CHART_REF,
            **QUESTION_REQUEST,
            **payload,
        }
        service_path = "app.routers.mcp.add_partner_question"
    with patch(service_path, create=True, new_callable=AsyncMock) as service:
        try:
            with client:
                response = _call(client, token, tool, arguments)
                is_error, error = _tool_json(response)
        finally:
            clear_app_overrides(client.app)
    assert is_error is True
    assert error["error"] == "invalid_request"
    assert error["message"] == "Request validation failed"
    assert error["errors"]
    assert all(set(item) == {"field", "code"} for item in error["errors"])
    assert all(item["field"] and item["code"] for item in error["errors"])
    assert MARKER not in response.text
    assert MARKER not in caplog.text
    assert "Traceback" not in response.text
    assert service.await_count == 0


def test_non_object_tool_arguments_have_generic_error_and_no_sdk_debug_leak(caplog):
    caplog.set_level(logging.DEBUG)
    token = _token(PARTNER_SCOPES, account_kind="INTEGRATION")
    client = _client(PARTNER_SCOPES, integration=True)
    request = {
        "jsonrpc": "2.0",
        "id": 90,
        "method": "tools/call",
        "params": {"name": "create_partner_chart", "arguments": [MARKER]},
    }
    with patch(
        "app.routers.mcp.create_partner_chart", create=True, new_callable=AsyncMock
    ) as service:
        try:
            with client:
                response = client.post(
                    "/mcp",
                    json=request,
                    headers={**RPC_HEADERS, "Authorization": f"Bearer {token}"},
                )
            logging.getLogger().info("UNRELATED-ROOT-LOG-REMAINS-VISIBLE")
        finally:
            clear_app_overrides(client.app)
    assert response.status_code == 200
    assert response.json() == {
        "jsonrpc": "2.0",
        "id": 90,
        "error": {
            "code": -32602,
            "message": "Invalid request parameters",
            "data": "",
        },
    }
    assert MARKER not in response.text
    assert MARKER not in caplog.text
    assert "Failed to validate request" in caplog.text
    assert "Message that failed validation" in caplog.text
    assert "UNRELATED-ROOT-LOG-REMAINS-VISIBLE" in caplog.text
    assert service.await_count == 0


def test_non_object_notification_arguments_never_reach_sdk_warning_logs(caplog):
    caplog.set_level(logging.DEBUG)
    token = _token(PARTNER_SCOPES, account_kind="INTEGRATION")
    client = _client(PARTNER_SCOPES, integration=True)
    notification = {
        "jsonrpc": "2.0",
        "method": "tools/call",
        "params": {"name": "add_partner_question", "arguments": MARKER},
    }
    with patch(
        "app.routers.mcp.add_partner_question", create=True, new_callable=AsyncMock
    ) as service:
        try:
            with client:
                response = client.post(
                    "/mcp",
                    json=notification,
                    headers={**RPC_HEADERS, "Authorization": f"Bearer {token}"},
                )
        finally:
            clear_app_overrides(client.app)
    assert response.status_code == 202
    assert MARKER.encode() not in response.content
    assert MARKER not in caplog.text
    assert "Failed to validate notification" in caplog.text
    assert service.await_count == 0


def test_safe_native_tool_list_registration_rejects_collisions():
    from app.routers import mcp as mcp_router

    assert isinstance(mcp_router._PARTNER_TOOLS, list)
    assert {tool.name for tool in mcp_router._PARTNER_TOOLS} == PARTNER_TOOLS
    assert all(isinstance(tool, mcp_router._SafePartnerTool) for tool in mcp_router._PARTNER_TOOLS)
    with pytest.raises(ValueError, match="Duplicate MCP tool name: list_charts"):
        mcp_router._validate_partner_tool_registration(
            [mcp_router._PARTNER_TOOLS[0].model_copy(update={"name": "list_charts"})]
        )
    with pytest.raises(ValueError, match="Duplicate MCP tool name: create_partner_chart"):
        mcp_router._validate_partner_tool_registration(
            [mcp_router._PARTNER_TOOLS[0], mcp_router._PARTNER_TOOLS[0]]
        )


def test_payload_owner_fields_are_rejected_before_any_shared_service():
    token = _token(PARTNER_SCOPES, account_kind="INTEGRATION")
    client = _client(PARTNER_SCOPES, integration=True)
    arguments = copy.deepcopy(CHART_REQUEST)
    arguments["user_id"] = "payload-owner"
    arguments["birth_details"]["integration_user_id"] = "nested-payload-owner"
    with patch(
        "app.routers.mcp.create_partner_chart", create=True, new_callable=AsyncMock
    ) as service:
        try:
            with client:
                is_error, payload = _tool_json(
                    _call(client, token, "create_partner_chart", arguments)
                )
        finally:
            clear_app_overrides(client.app)
    assert is_error is True
    assert payload["error"] == "invalid_request"
    assert service.await_count == 0


def _kundli(chart_id="k-personal"):
    return SimpleNamespace(
        id=chart_id,
        user_id=USER_ID,
        name="Personal chart",
        date_of_birth=datetime(1990, 5, 12, tzinfo=timezone.utc),
        time_of_birth="14:35",
        place_of_birth="New Delhi, India",
    )


def test_legacy_list_keeps_personal_and_ready_partner_charts_only():
    scopes = (SCOPE_CHARTS_READ,)
    token = _token(scopes)
    grant = _grant(scopes=SCOPE_CHARTS_READ)
    rows = [
        (_kundli("k-personal"), None, None),
        (_kundli("k-ready"), CHART_REF, "READY"),
        (_kundli("k-processing"), "cwr_processing", "PROCESSING"),
    ]
    client = _client(scopes, script=[grant, rows])
    try:
        with client:
            is_error, payload = _tool_json(_call(client, token, "list_charts", {}))
    finally:
        clear_app_overrides(client.app)
    assert is_error is False
    assert payload == {
        "charts": [
            {
                "id": "k-personal",
                "name": "Personal chart",
                "birth_date": "1990-05-12",
                "birth_place": "New Delhi, India",
            },
            {
                "id": "k-ready",
                "name": "Personal chart",
                "birth_date": "1990-05-12",
                "birth_place": "New Delhi, India",
                "chart_ref": CHART_REF,
            },
        ]
    }


def test_legacy_get_preserves_personal_reads_and_quarantines_non_ready_charts():
    scopes = (SCOPE_CHARTS_READ,)
    token = _token(scopes)
    grant = _grant(scopes=SCOPE_CHARTS_READ)
    personal = _client(scopes, script=[grant, [(_kundli(), None, None)]])
    with patch(
        "app.routers.mcp.agent_tools.generate_chart",
        new_callable=AsyncMock,
        return_value={"planets": []},
    ):
        try:
            with personal:
                assert _tool_json(_call(personal, token, "get_chart", {"kundli_id": "k-personal"})) == (
                    False, {"planets": []}
                )
        finally:
            clear_app_overrides(personal.app)

    processing = _client(
        scopes,
        script=[grant, [(_kundli("k-processing"), CHART_REF, "PROCESSING")]],
    )
    with patch(
        "app.routers.mcp.agent_tools.generate_chart", new_callable=AsyncMock
    ) as chart:
        try:
            with processing:
                is_error, payload = _tool_json(
                    _call(processing, token, "get_chart", {"kundli_id": "k-processing"})
                )
        finally:
            clear_app_overrides(processing.app)
    assert is_error is True
    assert payload["error"] == "not_found"
    assert chart.await_count == 0


@asynccontextmanager
async def _live_sdk_server(scopes):
    import uvicorn

    from app.main import app

    reset_rate_limiter()
    db = _CyclingIntegrationDB([_grant(scopes=" ".join(scopes)), OWNER])
    override_app_with_db(app, db)
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    server = uvicorn.Server(uvicorn.Config(
        app,
        host="127.0.0.1",
        port=port,
        log_level="critical",
    ))
    task = asyncio.create_task(server.serve())
    try:
        for _ in range(100):
            if server.started:
                break
            if task.done():
                await task
            await asyncio.sleep(0.05)
        assert server.started
        yield port
    finally:
        server.should_exit = True
        await task
        clear_app_overrides(app)
        reset_rate_limiter()


@pytest.mark.asyncio
async def test_installed_sdk_streamable_http_create_replay_question_delete_flow():
    from mcp import ClientSession
    from mcp.client.streamable_http import streamablehttp_client

    assert importlib.metadata.version("mcp") == "1.30.0"
    token = _token(PARTNER_SCOPES, account_kind="INTEGRATION")
    chart_replay = CHART_RESPONSE.model_copy(update={"idempotent_replay": True})
    question_replay = QUESTION_RESPONSE.model_copy(update={"idempotent_replay": True})
    async with _live_sdk_server(PARTNER_SCOPES) as port:
        with (
            patch(
                "app.routers.mcp.create_partner_chart",
                create=True,
                new_callable=AsyncMock,
                side_effect=[CHART_RESPONSE, chart_replay],
            ) as create,
            patch(
                "app.routers.mcp.add_partner_question",
                create=True,
                new_callable=AsyncMock,
                side_effect=[QUESTION_RESPONSE, question_replay],
            ) as question,
            patch(
                "app.routers.mcp.delete_partner_chart",
                create=True,
                new_callable=AsyncMock,
                return_value=None,
            ) as delete,
        ):
            async with streamablehttp_client(
                f"http://127.0.0.1:{port}/mcp",
                headers={"Authorization": f"Bearer {token}"},
            ) as (read, write, _):
                async with ClientSession(read, write) as session:
                    await session.initialize()
                    tools = await session.list_tools()
                    assert PARTNER_TOOLS <= {tool.name for tool in tools.tools}

                    async def call(name, arguments):
                        result = await session.call_tool(name, arguments)
                        assert result.isError is False, result.content
                        return json.loads(result.content[0].text)

                    assert await call("create_partner_chart", CHART_REQUEST) == CHART_RESPONSE.model_dump(mode="json")
                    assert await call("create_partner_chart", CHART_REQUEST) == chart_replay.model_dump(mode="json")
                    assert await call(
                        "add_partner_question", {"chart_ref": CHART_REF, **QUESTION_REQUEST}
                    ) == QUESTION_RESPONSE.model_dump(mode="json")
                    assert await call(
                        "add_partner_question", {"chart_ref": CHART_REF, **QUESTION_REQUEST}
                    ) == question_replay.model_dump(mode="json")
                    assert await call("delete_partner_chart", {"chart_ref": CHART_REF}) == {
                        "chart_ref": CHART_REF,
                        "deleted": True,
                    }

    assert create.await_count == 2
    assert question.await_count == 2
    assert delete.await_count == 1
    for call in [*create.await_args_list, *question.await_args_list, *delete.await_args_list]:
        assert call.args[1].user_id == USER_ID
        assert call.args[1].account_kind == "INTEGRATION"
