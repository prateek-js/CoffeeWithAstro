"""Versioned partner REST adapters and privacy boundary tests."""
from __future__ import annotations

import asyncio
import copy
import json
from datetime import datetime, timezone
from unittest.mock import AsyncMock, patch

import pytest
from fastapi import Request
from fastapi.exceptions import RequestValidationError

from app.agent_auth import (
    SCOPE_CHARTS_DELETE,
    SCOPE_CHARTS_READ,
    SCOPE_CHARTS_WRITE,
    SCOPE_QUESTIONS_WRITE,
    mint_agent_token,
)
from app.schemas.partner import (
    PartnerChartResponse,
    PartnerQuestionResponse,
)
from app.services.agent_rate_limit import reset_rate_limiter
from app.services.partner_submissions import PartnerSubmissionError
from tests.conftest import FakeDB, clear_app_overrides, make_test_client, override_app_with_db
from tests.test_agent_api import CLIENT_ID, GRANT_ID, USER_ID, _grant



class _IntegrationResult:
    def __init__(self, result):
        self._result = result

    def mappings(self):
        return self

    def first(self):
        return self._result._value

    def __getattr__(self, name):
        return getattr(self._result, name)


class _IntegrationDB(FakeDB):
    async def execute(self, stmt, *args, **kwargs):
        result = await super().execute(stmt, *args, **kwargs)
        return _IntegrationResult(result)

CHART_REF = "cwr_1234567890abcdef1234567890abcdef"
QUESTION_REF = "qwr_1234567890abcdef1234567890abcdef"
MARKER = "DO-NOT-LEAK-7c8d01d0-birth-marker"

CHART_REQUEST = {
    "client_submission_key": "submission-1234567890",
    "birth_details": {
        "name": "Example Subject",
        "date_of_birth": "1990-05-12",
        "time_of_birth": "14:35",
        "place_of_birth": "New Delhi, India",
        "latitude": 28.6139,
        "longitude": 77.209,
    },
    "questions": ["What is the career outlook?"],
    "consent": {
        "subject_consent_attested": True,
        "purposes": [
            "chart_generation",
            "gemini_question_interpretation",
            "explicitly_approved_export",
        ],
        "policy_version": "2026-12-29",
    },
}
QUESTION_REQUEST = {
    "client_submission_key": "question-key-1234567890",
    "question": "What is the career outlook?",
}
CHART_RESPONSE = PartnerChartResponse(
    chart_ref=CHART_REF,
    status="READY",
    created_at=datetime(2026, 12, 29, tzinfo=timezone.utc),
    question_refs=[QUESTION_REF],
    idempotent_replay=False,
)
QUESTION_RESPONSE = PartnerQuestionResponse(
    chart_ref=CHART_REF,
    question_ref=QUESTION_REF,
    status="RECEIVED",
    created_at=datetime(2026, 12, 29, tzinfo=timezone.utc),
    idempotent_replay=False,
)


def _token(scope: str) -> str:
    return mint_agent_token(
        user_id=USER_ID,
        client_id=CLIENT_ID,
        grant_id=GRANT_ID,
        scopes=[scope],
        account_kind="INTEGRATION",
    )


def _headers(scope: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {_token(scope)}"}


def _client(scope: str, owner=None):
    from app.main import app

    reset_rate_limiter()
    db = _IntegrationDB([
        _grant(scopes=scope),
        owner if owner is not None else {"accountKind": "INTEGRATION", "disabledAt": None},
    ])
    override_app_with_db(app, db)
    return make_test_client(), db


@pytest.fixture(autouse=True)
def _clean_agent_state():
    from app.main import app

    clear_app_overrides(app)
    reset_rate_limiter()
    yield
    clear_app_overrides(app)
    reset_rate_limiter()


def test_create_chart_delegates_to_shared_service_and_returns_201():
    client, db = _client(SCOPE_CHARTS_WRITE)
    with patch("app.routers.partner.create_partner_chart", new_callable=AsyncMock, return_value=CHART_RESPONSE) as service:
        response = client.post("/agent/v1/charts", json=CHART_REQUEST, headers=_headers(SCOPE_CHARTS_WRITE))

    assert response.status_code == 201
    assert response.json() == CHART_RESPONSE.model_dump(mode="json")
    args = service.await_args.args
    assert args[0] is db
    assert args[1].user_id == USER_ID
    assert args[1].account_kind == "INTEGRATION"
    assert args[2].model_dump(mode="json") == CHART_REQUEST


def test_exact_chart_replay_returns_200():
    client, _ = _client(SCOPE_CHARTS_WRITE)
    replay = CHART_RESPONSE.model_copy(update={"idempotent_replay": True})
    with patch("app.routers.partner.create_partner_chart", new_callable=AsyncMock, return_value=replay):
        response = client.post("/agent/v1/charts", json=CHART_REQUEST, headers=_headers(SCOPE_CHARTS_WRITE))
    assert response.status_code == 200
    original = CHART_RESPONSE.model_dump(mode="json")
    assert response.json() == {**original, "idempotent_replay": True}


def test_add_question_delegates_to_shared_service_with_new_and_replay_statuses():
    for replay, expected_status in ((False, 201), (True, 200)):
        client, db = _client(SCOPE_QUESTIONS_WRITE)
        result = QUESTION_RESPONSE.model_copy(update={"idempotent_replay": replay})
        with patch("app.routers.partner.add_partner_question", new_callable=AsyncMock, return_value=result) as service:
            response = client.post(
                f"/agent/v1/charts/{CHART_REF}/questions",
                json=QUESTION_REQUEST,
                headers=_headers(SCOPE_QUESTIONS_WRITE),
            )
        assert response.status_code == expected_status
        original = QUESTION_RESPONSE.model_dump(mode="json")
        assert response.json() == {**original, "idempotent_replay": replay}
        args = service.await_args.args
        assert args[0] is db
        assert args[1].user_id == USER_ID
        assert args[2] == CHART_REF
        assert args[3].model_dump() == QUESTION_REQUEST


def test_delete_delegates_to_shared_service_and_returns_204():
    client, db = _client(SCOPE_CHARTS_DELETE)
    with patch("app.routers.partner.delete_partner_chart", new_callable=AsyncMock, return_value=None) as service:
        response = client.delete(f"/agent/v1/charts/{CHART_REF}", headers=_headers(SCOPE_CHARTS_DELETE))
    assert response.status_code == 204
    assert response.content == b""
    args = service.await_args.args
    assert args[0] is db
    assert args[1].user_id == USER_ID
    assert args[2] == CHART_REF


@pytest.mark.parametrize(
    "method,path,scope,body",
    [
        ("post", "/agent/v1/charts", SCOPE_CHARTS_WRITE, CHART_REQUEST),
        ("post", f"/agent/v1/charts/{CHART_REF}/questions", SCOPE_QUESTIONS_WRITE, QUESTION_REQUEST),
        ("delete", f"/agent/v1/charts/{CHART_REF}", SCOPE_CHARTS_DELETE, None),
    ],
)
def test_missing_scope_and_invalid_credential_are_denied(method, path, scope, body):
    client, _ = _client(scope)
    response = getattr(client, method)(path, json=body) if body is not None else getattr(client, method)(path)
    assert response.status_code == 401
    response = getattr(client, method)(path, json=body, headers=_headers(SCOPE_CHARTS_READ)) if body is not None else getattr(client, method)(path, headers=_headers(SCOPE_CHARTS_READ))
    assert response.status_code == 403




def test_revoked_integration_is_denied_before_ingestion():
    revoked = _grant(
        scopes=SCOPE_CHARTS_WRITE,
        revoked_at=datetime.now(timezone.utc),
    )
    client, _ = _client(SCOPE_CHARTS_WRITE)
    client.app.dependency_overrides.clear()
    db = FakeDB([revoked])
    override_app_with_db(client.app, db)
    with patch("app.routers.partner.create_partner_chart", new_callable=AsyncMock) as service:
        response = client.post("/agent/v1/charts", json=CHART_REQUEST, headers=_headers(SCOPE_CHARTS_WRITE))
    assert response.status_code == 401
    assert service.await_count == 0


def test_submission_errors_keep_stable_http_shape_and_safe_metadata():
    client, _ = _client(SCOPE_CHARTS_WRITE)
    error = PartnerSubmissionError("submission_in_progress", "Submission is active", status=409)
    error.field = "birth_details.name"
    error.retry_after_seconds = 7
    with patch("app.routers.partner.create_partner_chart", new_callable=AsyncMock, side_effect=error):
        response = client.post("/agent/v1/charts", json=CHART_REQUEST, headers=_headers(SCOPE_CHARTS_WRITE))
    assert response.status_code == 409
    assert response.json()["detail"] == {
        "error": "submission_in_progress",
        "message": "Submission is active",
        "field": "birth_details.name",
        "retry_after_seconds": 7,
    }
    assert response.headers["Retry-After"] == "7"


@pytest.mark.parametrize("size,expected_status", [(65_536, 422), (65_537, 413)])
def test_actual_body_limit_is_enforced_before_model_validation(size, expected_status):
    client, _ = _client(SCOPE_CHARTS_WRITE)
    body = b"{}" + (b" " * (size - 2))
    with patch("app.routers.partner.create_partner_chart", new_callable=AsyncMock) as service:
        response = client.post(
            "/agent/v1/charts",
            content=body,
            headers={**_headers(SCOPE_CHARTS_WRITE), "Content-Type": "application/json"},
        )
    assert response.status_code == expected_status
    assert service.await_count == 0
    if expected_status == 413:
        assert response.json()["detail"]["error"] == "payload_too_large"


def test_declared_content_length_limit_is_enforced_even_with_a_small_body():
    client, _ = _client(SCOPE_CHARTS_WRITE)
    response = client.post(
        "/agent/v1/charts",
        content=b"{}",
        headers={
            **_headers(SCOPE_CHARTS_WRITE),
            "Content-Type": "application/json",
            "Content-Length": "65537",
        },
    )
    assert response.status_code == 413
    assert response.json()["detail"] == {
        "error": "payload_too_large",
        "message": "JSON request body must not exceed 65536 bytes",
    }


def test_actual_bytes_are_enforced_even_when_declared_length_is_at_the_cap():
    client, _ = _client(SCOPE_CHARTS_WRITE)
    response = client.post(
        "/agent/v1/charts",
        content=b"{}" + (b" " * 65_535),
        headers={
            **_headers(SCOPE_CHARTS_WRITE),
            "Content-Type": "application/json",
            "Content-Length": "65536",
        },
    )
    assert response.status_code == 413
    assert response.json()["detail"]["error"] == "payload_too_large"


def test_invalid_json_and_pydantic_input_never_echo_marker_or_log_it(caplog):
    malformed = ('{"name":"' + MARKER + '",').encode()
    client, _ = _client(SCOPE_CHARTS_WRITE)
    response = client.post(
        "/agent/v1/charts",
        content=malformed,
        headers={**_headers(SCOPE_CHARTS_WRITE), "Content-Type": "application/json"},
    )
    assert response.status_code == 422
    assert response.json()["detail"]["error"] == "invalid_request"
    assert MARKER not in response.text
    assert MARKER not in caplog.text

    client, _ = _client(SCOPE_CHARTS_WRITE)
    payload = copy.deepcopy(CHART_REQUEST)
    payload[MARKER] = {"birth": MARKER}
    response = client.post("/agent/v1/charts", json=payload, headers=_headers(SCOPE_CHARTS_WRITE))
    assert response.status_code == 422
    detail = response.json()["detail"]
    assert detail["error"] == "invalid_request"
    assert detail["message"] == "Request validation failed"
    assert all(set(item) == {"field", "code"} for item in detail["errors"])
    assert MARKER not in response.text
    assert MARKER not in caplog.text


def test_framework_validation_handler_sanitizes_only_partner_requests():
    from app.main import app

    marker_error = RequestValidationError([
        {"type": "value_error", "loc": ("body", MARKER), "msg": MARKER, "input": MARKER}
    ])

    async def run_handler(method: str, path: str):
        scope = {
            "type": "http",
            "asgi": {"version": "3.0"},
            "http_version": "1.1",
            "method": method,
            "scheme": "http",
            "path": path,
            "raw_path": path.encode(),
            "query_string": b"",
            "root_path": "",
            "headers": [],
            "client": ("testclient", 50000),
            "server": ("testserver", 80),
        }
        return await app.exception_handlers[RequestValidationError](Request(scope), marker_error)

    partner_response = asyncio.run(run_handler("POST", "/agent/v1/charts"))
    assert partner_response.status_code == 422
    assert MARKER.encode() not in partner_response.body
    assert json.loads(partner_response.body)["detail"]["error"] == "invalid_request"

    legacy_response = asyncio.run(run_handler("POST", "/agent/v1/chat"))
    assert legacy_response.status_code == 422
    assert MARKER.encode() in legacy_response.body


def test_partner_routes_use_the_existing_grant_rate_limiter():
    client, _ = _client(SCOPE_CHARTS_WRITE)
    with (
        patch("app.routers.partner._enforce_rate_limit") as rate_limit,
        patch("app.routers.partner.create_partner_chart", new_callable=AsyncMock, return_value=CHART_RESPONSE),
    ):
        response = client.post("/agent/v1/charts", json=CHART_REQUEST, headers=_headers(SCOPE_CHARTS_WRITE))
    assert response.status_code == 201
    rate_limit.assert_called_once()



@pytest.mark.parametrize(
    "method,path,scope,body",
    [
        ("post", "/agent/v1/charts", SCOPE_CHARTS_WRITE, CHART_REQUEST),
        ("post", f"/agent/v1/charts/{CHART_REF}/questions", SCOPE_QUESTIONS_WRITE, QUESTION_REQUEST),
        ("delete", f"/agent/v1/charts/{CHART_REF}", SCOPE_CHARTS_DELETE, None),
    ],
)
def test_disabled_integration_is_forbidden_on_every_mutation_route(
    method, path, scope, body
):
    client, _ = _client(
        scope,
        owner={"accountKind": "INTEGRATION", "disabledAt": datetime.now(timezone.utc)},
    )
    with (
        patch("app.routers.partner.create_partner_chart", new_callable=AsyncMock) as create,
        patch("app.routers.partner.add_partner_question", new_callable=AsyncMock) as question,
        patch("app.routers.partner.delete_partner_chart", new_callable=AsyncMock) as delete,
    ):
        kwargs = {"headers": _headers(scope)}
        if body is not None:
            kwargs["json"] = body
        response = getattr(client, method)(path, **kwargs)
    assert response.status_code == 403
    assert response.json()["detail"] == {
        "error": "integration_disabled",
        "message": "Integration account is disabled",
    }
    assert create.await_count == 0
    assert question.await_count == 0
    assert delete.await_count == 0


@pytest.mark.parametrize(
    "birth_changes,expected_fields",
    [
        ({"date_of_birth": "2023-02-30"}, {"birth_details.date_of_birth"}),
        ({"date_of_birth": "1990-5-12"}, {"birth_details.date_of_birth"}),
        ({"time_of_birth": "2:35pm"}, {"birth_details.time_of_birth"}),
        (
            {"latitude": float("nan"), "longitude": 0.0},
            {"birth_details.latitude"},
        ),
        (
            {"latitude": 0.0, "longitude": float("inf")},
            {"birth_details.longitude"},
        ),
        (
            {"latitude": 91.0, "longitude": 181.0},
            {"birth_details.latitude", "birth_details.longitude"},
        ),
    ],
)
def test_malformed_birth_fields_are_bounded_safe_and_never_ingested(
    birth_changes, expected_fields, caplog
):
    client, _ = _client(SCOPE_CHARTS_WRITE)
    payload = copy.deepcopy(CHART_REQUEST)
    payload["birth_details"].update(birth_changes)
    payload[MARKER] = MARKER
    with patch("app.routers.partner.create_partner_chart", new_callable=AsyncMock) as service:
        response = client.post(
            "/agent/v1/charts",
            content=json.dumps(payload).encode(),
            headers={**_headers(SCOPE_CHARTS_WRITE), "Content-Type": "application/json"},
        )
    assert response.status_code == 422
    detail = response.json()["detail"]
    assert detail["error"] == "invalid_request"
    assert detail["message"] == "Request validation failed"
    assert all(set(error) == {"field", "code"} for error in detail["errors"])
    assert expected_fields <= {error["field"] for error in detail["errors"]}
    assert all(error["code"] for error in detail["errors"])
    assert service.await_count == 0
    assert MARKER not in response.text
    assert MARKER not in caplog.text


def test_streaming_route_stops_reading_immediately_after_the_overflow_byte():
    from app.main import app

    _client(SCOPE_CHARTS_WRITE)
    calls = 0

    async def receive():
        nonlocal calls
        calls += 1
        if calls == 1:
            return {"type": "http.request", "body": b"x" * 65_536, "more_body": True}
        if calls == 2:
            return {"type": "http.request", "body": b"y", "more_body": True}
        raise AssertionError("framework or route read beyond the 65,537-byte boundary")

    sent = []

    async def send(message):
        sent.append(message)

    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": "POST",
        "scheme": "http",
        "path": "/agent/v1/charts",
        "raw_path": b"/agent/v1/charts",
        "query_string": b"",
        "root_path": "",
        "headers": [
            (b"authorization", f"Bearer {_token(SCOPE_CHARTS_WRITE)}".encode()),
            (b"content-type", b"application/json"),
            # An understated declaration must not bypass the streaming byte cap.
            (b"content-length", b"1"),
        ],
        "client": ("testclient", 50000),
        "server": ("testserver", 80),
    }
    with patch("app.routers.partner.create_partner_chart", new_callable=AsyncMock) as service:
        asyncio.run(app(scope, receive, send))
    start = next(message for message in sent if message["type"] == "http.response.start")
    assert start["status"] == 413
    assert calls == 2
    assert service.await_count == 0
