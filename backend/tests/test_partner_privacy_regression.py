"""Cross-surface partner privacy regression with real local PostgreSQL."""
from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import os
import socket
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import asyncpg
import httpx
import pytest
from sqlalchemy import select, text
from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.agent_auth import mint_agent_token
from app.config import settings
from app.database import get_db
from app.models.agent_grant import AgentGrant
from app.models.partner import PartnerChart, PartnerSubmission, PartnerUsage
from app.services import partner_charts
from app.services.agent_rate_limit import reset_rate_limiter
from app.services.partner_geocoding import BirthPlaceNotFound, BirthPlaceProviderUnavailable

SCOPES = "charts:write questions:write charts:delete charts:read"
NAME = "Task13 private subject Omega-6201"
DATE = "1991-07-13"
TIME = "07:42"
PLACE = "Task13 private place Delta-6201"
LATITUDE = "12.345678901"
LONGITUDE = "98.765432109"
QUESTION = "Task13 private question Psi-6201"
HMAC_SECRET = "task13-hmac-secret-value-6201"
AGENT_SECRET = "task13-agent-signing-secret-6201"
WEB_SECRET = "task13-web-signing-secret-6201"
ENCRYPTION_SECRET = "task13-chart-encryption-secret-6201"
PROVIDER_SECRET = "task13-raw-provider-response-6201"
SQL_SECRET = "task13-raw-sql-and-stack-6201"
MARKERS = (
    NAME,
    DATE,
    TIME,
    PLACE,
    LATITUDE,
    LONGITUDE,
    QUESTION,
    HMAC_SECRET,
    AGENT_SECRET,
    WEB_SECRET,
    ENCRYPTION_SECRET,
    PROVIDER_SECRET,
    SQL_SECRET,
)


def _chart_payload(key: str, scenario: str) -> dict:
    birth = {
        "name": NAME,
        "date_of_birth": DATE,
        "time_of_birth": TIME,
        "place_of_birth": f"{PLACE} {scenario}",
        "latitude": float(LATITUDE),
        "longitude": float(LONGITUDE),
    }
    if scenario != "success":
        del birth["latitude"]
        del birth["longitude"]
    return {
        "client_submission_key": key,
        "birth_details": birth,
        "questions": [f"{QUESTION} {scenario}"],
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


def _token(owner_id: str, grant_id: str, client_id: str) -> str:
    return mint_agent_token(
        user_id=owner_id,
        client_id=client_id,
        grant_id=grant_id,
        scopes=SCOPES.split(),
        account_kind="INTEGRATION",
    )


def _leak_indexes(rendered: str, credentials=()) -> list[int]:
    """Return opaque indexes only; never put credential values in failures."""
    return [
        index
        for index, value in enumerate((*MARKERS, *credentials))
        if value in rendered
    ]


def _assert_no_markers(rendered: str, credentials=()) -> None:
    leaks = _leak_indexes(rendered, credentials)
    assert not leaks, f"Sensitive marker indexes leaked: {leaks}"


def _assert_no_credentials(rendered: str, credentials) -> None:
    credential_start = len(MARKERS)
    leaks = [
        index - credential_start
        for index in _leak_indexes(rendered, credentials)
        if index >= credential_start
    ]
    assert not leaks, f"Credential indexes leaked: {leaks}"


def _record_leaks(records, credentials=()) -> list[dict]:
    leaks = []
    for record in records:
        surfaces = {
            "formatted_message": record.getMessage(),
            "raw_msg": str(record.msg),
            "raw_args": str(record.args),
            "exception_text": record.exc_text or "",
            "stack_info": record.stack_info or "",
        }
        for surface, rendered in surfaces.items():
            indexes = _leak_indexes(rendered, credentials)
            if indexes:
                leaks.append(
                    {
                        "logger": record.name,
                        "function": record.funcName,
                        "surface": surface,
                        "marker_indexes": indexes,
                    }
                )
    return leaks


def _assert_records_safe(records, credentials=()) -> None:
    leaks = _record_leaks(records, credentials)
    assert not leaks, f"Sensitive log locations: {leaks}"


def _assert_real_client_privacy(
    rendered, caplog, env, *, authorized_rendered=()
) -> None:
    responses = chr(10).join(rendered)
    _assert_no_markers(responses, env.credentials)
    _assert_no_credentials(
        responses + chr(10).join(authorized_rendered), env.credentials
    )
    _assert_no_markers(caplog.text, env.credentials)
    _assert_records_safe(caplog.records, env.credentials)
    assert any(
        record.name == "uvicorn.access" for record in env.observability_records
    ), "Live Uvicorn access sink capture must not be empty"
    _assert_records_safe(env.observability_records, env.credentials)


class _RedactedCredentials(tuple):
    def __new__(cls, values):
        return super().__new__(cls, values)

    def __repr__(self):
        return "<credentials redacted>"

    __str__ = __repr__


class _TestEnvironment(SimpleNamespace):
    def __repr__(self):
        return "<local test environment; credentials redacted>"


class _AppendLogRecords(logging.Handler):
    def __init__(self, records):
        super().__init__()
        self.records = records

    def emit(self, record):
        self.records.append(record)


class _Hooks:
    """Controlled provider/compute behavior keyed by unique private places."""

    def __init__(self):
        self.geocode_calls: dict[str, int] = {}
        self.compute_calls: dict[str, int] = {}
        self.observed: list[str] = []

    async def geocode(self, db, place: str):
        self.observed.append(place)
        self.geocode_calls[place] = self.geocode_calls.get(place, 0) + 1
        if "permanent" in place:
            raise BirthPlaceNotFound()
        if "provider" in place and self.geocode_calls[place] == 1:
            raise BirthPlaceProviderUnavailable()
        return float(LATITUDE), float(LONGITUDE)

    async def compute(self, kundli_id: str, *, db, **kwargs):
        from app.models.kundli import Kundli

        kundli = await db.get(Kundli, kundli_id)
        place = kundli.place_of_birth
        self.observed.append(place)
        self.compute_calls[place] = self.compute_calls.get(place, 0) + 1
        if "compute" in place and self.compute_calls[place] == 1:
            raise RuntimeError(f"{PROVIDER_SECRET} {SQL_SECRET} {place}")
        return {"planets": []}

    def calls(self, scenario: str) -> tuple[int, int]:
        place = next(place for place in self.observed if scenario in place)
        return self.geocode_calls.get(place, 0), self.compute_calls.get(place, 0)


@asynccontextmanager
async def _real_clients(monkeypatch, *, genuine_chart=False):
    """Serve real routes with a loopback database and two live OAuth grants."""
    url = os.getenv("TEST_PARTNER_DATABASE_URL")
    if not url:
        pytest.skip("TEST_PARTNER_DATABASE_URL is not set")
    parsed = make_url(url)
    if (
        parsed.host not in {"127.0.0.1", "localhost", "::1"}
        or not parsed.database
        or not parsed.database.startswith("cwa_partner_")
    ):
        raise RuntimeError("Privacy regression requires a named cwa_partner_* loopback database")

    connections: list[asyncpg.Connection] = []

    async def connect_test_db():
        connection = await asyncpg.connect(
            host=parsed.host,
            port=parsed.port or 5432,
            user=parsed.username,
            password=parsed.password,
            database=parsed.database,
            ssl="disable",
            timeout=10,
            command_timeout=10,
        )
        connections.append(connection)
        return connection

    from app.main import app

    prefix = f"task13_{uuid.uuid4().hex}"
    owner_id = f"{prefix}_owner"
    other_id = f"{prefix}_other"
    owner_grant = f"{prefix}_owner_grant"
    other_grant = f"{prefix}_other_grant"
    client_id = f"{prefix}_oauth_client"
    engine = create_async_engine(
        url,
        async_creator=connect_test_db,
        pool_size=12,
        max_overflow=0,
        pool_pre_ping=True,
    )
    factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    hooks = _Hooks()
    real_create = partner_charts.create_partner_chart

    async def controlled_create(db, agent, request):
        return await real_create(
            db,
            agent,
            request,
            chart_fn=hooks.compute,
            geocode_fn=hooks.geocode,
            now_fn=lambda: datetime(2026, 12, 29, 12, 0, tzinfo=timezone.utc),
        )

    async def genuine_create(db, agent, request):
        async def reject_geocoder(*args):
            raise AssertionError("Fixed-coordinate genuine chart must not geocode")

        return await real_create(
            db, agent, request, geocode_fn=reject_geocoder
        )

    async def real_db():
        async with factory() as db:
            yield db

    create_adapter = genuine_create if genuine_chart else controlled_create
    monkeypatch.setattr("app.routers.partner.create_partner_chart", create_adapter)
    monkeypatch.setattr("app.routers.mcp.create_partner_chart", create_adapter)
    app.dependency_overrides[get_db] = real_db
    reset_rate_limiter()
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    import uvicorn

    server = uvicorn.Server(
        uvicorn.Config(
            app,
            host="127.0.0.1",
            port=port,
            log_level="info",
            access_log=True,
        )
    )
    task = asyncio.create_task(server.serve())
    base_url = f"http://127.0.0.1:{port}"
    observability_records: list[logging.LogRecord] = []
    access_logger = logging.getLogger("uvicorn.access")
    error_logger = logging.getLogger("uvicorn.error")
    observability_handler = _AppendLogRecords(observability_records)
    middleware_names = tuple(
        f"{middleware.cls.__module__}.{middleware.cls.__name__}"
        for middleware in app.user_middleware
    )
    try:
        async with factory() as db:
            await db.execute(
                text(
                    'INSERT INTO oauth_clients (id, name, "redirectUris") '
                    "VALUES (:id, 'Task 13 local client', '[]'::jsonb)"
                ),
                {"id": client_id},
            )
            for user_id, grant_id in ((owner_id, owner_grant), (other_id, other_grant)):
                await db.execute(
                    text(
                        'INSERT INTO users (id, email, "accountKind") '
                        "VALUES (:id, :email, 'INTEGRATION')"
                    ),
                    {"id": user_id, "email": f"{user_id}@example.invalid"},
                )
                db.add(
                    AgentGrant(
                        id=grant_id,
                        user_id=user_id,
                        client_id=client_id,
                        scopes=SCOPES,
                    )
                )
            await db.commit()
        for _ in range(100):
            if server.started:
                break
            if task.done():
                await task
            await asyncio.sleep(0.05)
        assert server.started
        access_logger.addHandler(observability_handler)
        error_logger.addHandler(observability_handler)
        owner_token = _token(owner_id, owner_grant, client_id)
        other_token = _token(other_id, other_grant, client_id)
        yield _TestEnvironment(
            base_url=base_url,
            factory=factory,
            hooks=hooks,
            owner_id=owner_id,
            other_id=other_id,
            credentials=_RedactedCredentials((owner_token, other_token)),
            observability_records=observability_records,
            middleware_names=middleware_names,
            owner_headers={"Authorization": f"Bearer {owner_token}"},
            other_headers={"Authorization": f"Bearer {other_token}"},
        )
    finally:
        access_logger.removeHandler(observability_handler)
        error_logger.removeHandler(observability_handler)
        server.should_exit = True
        await task
        app.dependency_overrides.clear()
        reset_rate_limiter()
        async with factory() as db:
            usage_keys = [
                hashlib.sha256(f"partner-usage:{owner}".encode()).hexdigest()
                for owner in (owner_id, other_id)
            ]
            await db.execute(
                text("DELETE FROM partner_usage WHERE key = ANY(:keys)"),
                {"keys": usage_keys},
            )
            await db.execute(
                text("DELETE FROM users WHERE id = ANY(:ids)"),
                {"ids": [owner_id, other_id]},
            )
            await db.execute(
                text("DELETE FROM oauth_clients WHERE id = :id"), {"id": client_id}
            )
            await db.commit()
        for connection in connections:
            connection.terminate()
        await engine.dispose()


class _RestSurface:
    def __init__(self, client: httpx.AsyncClient, env):
        self.client = client
        self.env = env

    @staticmethod
    def _payload(response: httpx.Response):
        if not response.content:
            return {}
        body = response.json()
        return body.get("detail", body)

    async def create(self, payload: dict, *, other=False):
        response = await self.client.post(
            "/agent/v1/charts",
            json=payload,
            headers=self.env.other_headers if other else self.env.owner_headers,
        )
        return response.status_code, self._payload(response)

    async def question(self, chart_ref: str, payload: dict, *, other=False):
        response = await self.client.post(
            f"/agent/v1/charts/{chart_ref}/questions",
            json=payload,
            headers=self.env.other_headers if other else self.env.owner_headers,
        )
        return response.status_code, self._payload(response)

    async def delete(self, chart_ref: str, *, other=False):
        response = await self.client.delete(
            f"/agent/v1/charts/{chart_ref}",
            headers=self.env.other_headers if other else self.env.owner_headers,
        )
        return response.status_code, self._payload(response)


class _McpSurface:
    def __init__(self, session, env):
        self.session = session
        self.env = env

    async def _call(self, name: str, arguments: dict, *, other=False):
        if other:
            from mcp import ClientSession
            from mcp.client.streamable_http import streamablehttp_client

            async with streamablehttp_client(
                f"{self.env.base_url}/mcp", headers=self.env.other_headers
            ) as (read, write, _):
                async with ClientSession(read, write) as other_session:
                    await other_session.initialize()
                    result = await other_session.call_tool(name, arguments)
        else:
            result = await self.session.call_tool(name, arguments)
        payload = json.loads(result.content[0].text)
        return (200 if not result.isError else None), payload

    async def create(self, payload: dict, *, other=False):
        return await self._call("create_partner_chart", payload, other=other)

    async def question(self, chart_ref: str, payload: dict, *, other=False):
        return await self._call(
            "add_partner_question", {"chart_ref": chart_ref, **payload}, other=other
        )

    async def delete(self, chart_ref: str, *, other=False):
        status, payload = await self._call(
            "delete_partner_chart", {"chart_ref": chart_ref}, other=other
        )
        if status == 200:
            status = 204
        return status, payload


async def _exercise_surface(surface, env, rendered: list[str]):
    async def record(result):
        rendered.append(json.dumps(result, default=str, ensure_ascii=False))
        return result

    permanent_key = "permanent-task13-6201"
    permanent = _chart_payload(permanent_key, "permanent")
    first_status, first = await record(await surface.create(permanent))
    replay_status, replay = await record(await surface.create(permanent))
    assert first["error"] == replay["error"] == "birth_place_not_found"
    assert first_status == replay_status
    assert env.hooks.calls("permanent") == (1, 0)

    provider_key = "provider-task13-6201"
    provider = _chart_payload(provider_key, "provider")
    failed_status, failed = await record(await surface.create(provider))
    assert failed["error"] == "ingestion_retryable"
    async with env.factory() as db:
        original_ref = await db.scalar(
            select(PartnerChart.chart_ref)
            .join(PartnerSubmission, PartnerSubmission.chart_id == PartnerChart.id)
            .where(PartnerSubmission.client_submission_key == provider_key)
        )
    resumed_status, resumed = await record(await surface.create(provider))
    assert resumed.get("status") == "READY", resumed
    assert resumed["chart_ref"] == original_ref
    assert env.hooks.calls("provider") == (2, 1)
    assert failed_status != resumed_status

    compute_key = "compute-task13-6201"
    compute = _chart_payload(compute_key, "compute")
    failed_status, failed = await record(await surface.create(compute))
    assert failed["error"] == "ingestion_retryable"
    async with env.factory() as db:
        compute_ref = await db.scalar(
            select(PartnerChart.chart_ref)
            .join(PartnerSubmission, PartnerSubmission.chart_id == PartnerChart.id)
            .where(PartnerSubmission.client_submission_key == compute_key)
        )
    recovered_status, recovered = await record(await surface.create(compute))
    assert recovered["chart_ref"] == compute_ref
    assert recovered["status"] == "READY"
    assert env.hooks.calls("compute") == (1, 2)
    assert failed_status != recovered_status

    success_key = "success-task13-6201"
    success = _chart_payload(success_key, "success")
    created_status, created = await record(await surface.create(success))
    replayed_status, replayed = await record(await surface.create(success))
    chart_ref = created["chart_ref"]
    assert created["status"] == "READY"
    assert created["idempotent_replay"] is False
    assert replayed == {**created, "idempotent_replay": True}
    assert env.hooks.calls("success") == (0, 1)
    assert created_status in (200, 201)
    assert replayed_status == 200

    question_payload = {
        "client_submission_key": "question-task13-6201",
        "question": QUESTION,
    }
    _, question = await record(await surface.question(chart_ref, question_payload))
    _, question_replay = await record(await surface.question(chart_ref, question_payload))
    assert question["status"] == "RECEIVED"
    assert question["idempotent_replay"] is False
    assert question_replay == {**question, "idempotent_replay": True}

    denied_status, denied = await record(await surface.delete(chart_ref, other=True))
    assert denied["error"] == "chart_not_found"
    assert denied_status in (None, 404)
    deleted_status, deleted = await record(await surface.delete(chart_ref))
    assert deleted_status == 204
    assert deleted in ({}, {"chart_ref": chart_ref, "deleted": True})
    missing_status, missing = await record(await surface.delete(chart_ref))
    assert missing["error"] == "chart_not_found"
    assert missing_status in (None, 404)

    # Delete erases replay history: the old key is now a genuinely new request.
    _, recreated = await record(await surface.create(success))
    assert recreated["status"] == "READY"
    assert recreated["idempotent_replay"] is False
    assert recreated["chart_ref"] != chart_ref
    assert env.hooks.calls("success") == (0, 2)


async def _reject_sensitive_envelopes(env, surface_name: str, rendered: list[str]):
    malformed = ('{"birth_details":"' + NAME + '",').encode()
    invalid = _chart_payload("invalid-task13-6201", "success")
    invalid[NAME] = NAME
    headers = {
        **env.owner_headers,
        "Content-Type": "application/json",
        "Accept": "application/json",
    }
    async with httpx.AsyncClient(base_url=env.base_url, timeout=10) as client:
        if surface_name == "rest":
            malformed_response = await client.post(
                "/agent/v1/charts", content=malformed, headers=headers
            )
            invalid_response = await client.post(
                "/agent/v1/charts", json=invalid, headers=headers
            )
        else:
            malformed_response = await client.post("/mcp", content=malformed, headers=headers)
            envelope = {
                "jsonrpc": "2.0",
                "id": 91,
                "method": "tools/call",
                "params": {"name": "create_partner_chart", "arguments": [NAME]},
            }
            non_object = await client.post("/mcp", json=envelope, headers=headers)
            rendered.append(non_object.text)
            typed = {**envelope, "id": 92}
            typed["params"] = {"name": "create_partner_chart", "arguments": invalid}
            invalid_response = await client.post("/mcp", json=typed, headers=headers)
        rendered.extend((malformed_response.text, invalid_response.text))


@pytest.fixture(autouse=True)
def _secret_configuration_and_debug_logs(monkeypatch, caplog):
    caplog.set_level(logging.DEBUG)
    monkeypatch.setattr(settings, "PARTNER_IDEMPOTENCY_HMAC_SECRET", HMAC_SECRET)
    monkeypatch.setattr(settings, "AGENT_TOKEN_SECRET", AGENT_SECRET)
    monkeypatch.setattr(settings, "SECRET_KEY", WEB_SECRET)
    monkeypatch.setattr(settings, "CHART_PAYLOAD_KEY", ENCRYPTION_SECRET)
    reset_rate_limiter()
    yield
    reset_rate_limiter()


@pytest.mark.asyncio
@pytest.mark.parametrize("surface_name", ["rest", "mcp"])
async def test_real_client_privacy_across_failures_replays_ownership_and_deletion(
    surface_name, monkeypatch, caplog
):
    """A raw-value or secret leak in any adapter/log/replay outcome fails here."""
    rendered: list[str] = []
    async with _real_clients(monkeypatch) as env:
        await _reject_sensitive_envelopes(env, surface_name, rendered)
        if surface_name == "rest":
            async with httpx.AsyncClient(base_url=env.base_url, timeout=15) as client:
                await _exercise_surface(_RestSurface(client, env), env, rendered)
        else:
            from mcp import ClientSession
            from mcp.client.streamable_http import streamablehttp_client

            async with streamablehttp_client(
                f"{env.base_url}/mcp", headers=env.owner_headers
            ) as (read, write, _):
                async with ClientSession(read, write) as session:
                    await session.initialize()
                    await _exercise_surface(_McpSurface(session, env), env, rendered)
            assert "Sending client message: details redacted" in caplog.text

        async with env.factory() as db:
            submissions = (
                await db.scalars(
                    select(PartnerSubmission).where(
                        PartnerSubmission.integration_user_id == env.owner_id
                    )
                )
            ).all()
            usage = (await db.scalars(select(PartnerUsage))).all()
            safe_stored = [
                {
                    "fingerprint": row.request_fingerprint,
                    "response": row.response,
                    "error": row.error,
                    "resource_ref": row.resource_ref,
                }
                for row in submissions
            ]
            safe_stored.extend({"usage_key": row.key, "kind": row.kind} for row in usage)
            assert submissions
            rendered.append(json.dumps(safe_stored, default=str))

    _assert_real_client_privacy(rendered, caplog, env)


def test_sensitive_detection_sanity_uses_only_a_benign_fixture(caplog):
    """Prove marker checks work without logging a real credential/value."""
    marker = "TASK13-BENIGN-SANITY-NOT-A-CREDENTIAL"
    record = logging.LogRecord(
        "privacy.sanity",
        logging.DEBUG,
        __file__,
        1,
        "benign %s",
        (marker,),
        None,
    )
    caplog.handler.emit(record)
    sanity_index = len(MARKERS)
    assert _leak_indexes(caplog.text, (marker,)) == [sanity_index]
    surfaces = {
        (entry["surface"], tuple(entry["marker_indexes"]))
        for entry in _record_leaks([record], (marker,))
    }
    assert ("formatted_message", (sanity_index,)) in surfaces
    assert ("raw_args", (sanity_index,)) in surfaces
    with pytest.raises(AssertionError) as detected:
        _assert_no_markers(marker, (marker,))
    assert marker not in str(detected.value)


@pytest.mark.asyncio
async def test_installed_mcp_client_creates_reads_and_deletes_genuine_chart(
    monkeypatch, caplog
):
    """The real MCP route composes with the actual ephemeris chart engine."""
    from mcp import ClientSession
    from mcp.client.streamable_http import streamablehttp_client

    payload = _chart_payload("genuine-mcp-task13-6201", "success")
    payload["questions"] = []
    rendered: list[str] = []
    authorized_rendered: list[str] = []
    async with _real_clients(monkeypatch, genuine_chart=True) as env:
        async with streamablehttp_client(
            f"{env.base_url}/mcp", headers=env.owner_headers
        ) as (read, write, _):
            async with ClientSession(read, write) as session:
                await session.initialize()
                created_result = await session.call_tool(
                    "create_partner_chart", payload
                )
                assert created_result.isError is False, created_result.content
                created = json.loads(created_result.content[0].text)
                rendered.append(created_result.content[0].text)
                assert created["status"] == "READY"
                assert created["question_refs"] == []
                assert created["idempotent_replay"] is False

                chart_result = await session.call_tool(
                    "get_chart", {"kundli_id": created["chart_ref"]}
                )
                assert chart_result.isError is False, chart_result.content
                chart = json.loads(chart_result.content[0].text)
                authorized_rendered.append(chart_result.content[0].text)
                assert len(chart["planets"]) == 13
                assert len(chart["house_cusps"]["cusps"]) == 12
                assert {"Sun", "Moon"} <= {
                    planet["name"] for planet in chart["planets"]
                }
                assert all(
                    isinstance(planet["longitude"], (int, float))
                    for planet in chart["planets"]
                )

                deleted_result = await session.call_tool(
                    "delete_partner_chart", {"chart_ref": created["chart_ref"]}
                )
                assert deleted_result.isError is False, deleted_result.content
                rendered.append(deleted_result.content[0].text)
                assert json.loads(deleted_result.content[0].text) == {
                    "chart_ref": created["chart_ref"],
                    "deleted": True,
                }

        async with env.factory() as db:
            assert await db.scalar(
                select(PartnerChart).where(
                    PartnerChart.chart_ref == created["chart_ref"]
                )
            ) is None
            assert await db.scalar(
                select(PartnerSubmission).where(
                    PartnerSubmission.client_submission_key
                    == "genuine-mcp-task13-6201"
                )
            ) is None

        _assert_real_client_privacy(
            rendered, caplog, env, authorized_rendered=authorized_rendered
        )


@pytest.mark.asyncio
async def test_legacy_chart_timezone_and_geocoding_failures_remain_safe_at_debug(caplog):
    """The pre-existing chart paths touched by this work retain redaction."""
    from app.services import chart_service
    from app.services.geocoding import GeocodingProviderError, geocode_place
    from tests.conftest import make_fake_db, make_kundli

    finder = MagicMock()
    finder.timezone_at.side_effect = RuntimeError(
        f"{LATITUDE},{LONGITUDE} {PROVIDER_SECRET}"
    )
    with patch.object(chart_service, "_timezonefinder_instance", finder):
        assert chart_service._resolve_timezone(float(LATITUDE), float(LONGITUDE)) is None

    kundli = make_kundli(
        "task13-legacy-chart",
        name=NAME,
        place_of_birth=PLACE,
        latitude=None,
        longitude=None,
        date_of_birth=datetime(1991, 7, 13, tzinfo=timezone.utc),
        time_of_birth=TIME,
    )
    with patch(
        "app.services.chart_service.geocode_place",
        new_callable=AsyncMock,
        side_effect=RuntimeError(f"{PLACE} {PROVIDER_SECRET} {SQL_SECRET}"),
    ):
        with pytest.raises(ValueError) as safe_chart_error:
            await chart_service.generate_chart(
                kundli.id, house_system="P", transit_date=None, db=make_fake_db(kundli)
            )

    with patch(
        "app.services.geocoding._nominatim_search",
        new_callable=AsyncMock,
        side_effect=httpx.HTTPError(f"{PLACE} {PROVIDER_SECRET}"),
    ):
        with pytest.raises(GeocodingProviderError) as safe_provider_error:
            await geocode_place(PLACE)

    _assert_no_markers(str(safe_chart_error.value) + str(safe_provider_error.value))
    _assert_no_markers(caplog.text)
    _assert_records_safe(caplog.records)
    assert "chart_timezone_lookup_failed" in caplog.text
    assert "chart_geocode_failed" in caplog.text
