"""Real PostgreSQL + real JWT + actual HTTP quarantine coverage for integrations."""
from __future__ import annotations

import socket
import time
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone

import pytest
import httpx
import uvicorn
from jose import jwt
from sqlalchemy import text

from app.auth import JWT_ALGORITHM
from app.config import settings
from app.database import get_db
from tests.test_partner_quarantine_surfaces import quarantine_db, _real_rows  # noqa: F401


@asynccontextmanager
async def _http_client(factory):
    from app.main import app
    async def override_db():
        async with factory() as db:
            yield db
    app.dependency_overrides[get_db] = override_db
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=port, log_level="critical", access_log=False))
    task = __import__("asyncio").create_task(server.serve())
    try:
        for _ in range(100):
            if server.started:
                break
            if task.done():
                await task
            await __import__("asyncio").sleep(0.02)
        assert server.started
        async with httpx.AsyncClient(base_url=f"http://127.0.0.1:{port}", timeout=10) as client:
            yield client
    finally:
        server.should_exit = True
        await task
        app.dependency_overrides.pop(get_db, None)


SURFACES = [
    "chart_post", "chart_get", "divisional", "jaimini", "prediction", "chat",
    "dream", "coffee", "evaluate", "daily", "panchang", "yearly", "synastry_a",
    "synastry_b", "transit_snapshot", "transit_access", "three_d_access",
]


def _token(user_id: str, role: str = "USER") -> dict[str, str]:
    value = jwt.encode(
        {"sub": user_id, "role": role, "exp": int(time.time()) + 300},
        settings.SECRET_KEY,
        algorithm=JWT_ALGORITHM,
    )
    return {"Authorization": f"Bearer {value}"}


async def _call(client: httpx.AsyncClient, surface: str, kundli_id: str, other_id: str, headers):
    if surface == "chart_post":
        return await client.post("/chart", json={"kundli_id": kundli_id, "house_system": "P"}, headers=headers)
    if surface == "chart_get":
        return await client.get(f"/chart/{kundli_id}", headers=headers)
    if surface == "divisional":
        return await client.get(f"/divisional/{kundli_id}/D9", headers=headers)
    if surface == "jaimini":
        return await client.post("/jaimini/reading", json={"kundli_id": kundli_id}, headers=headers)
    if surface == "prediction":
        return await client.post("/prediction", json={"kundli_id": kundli_id, "category": "career"}, headers=headers)
    if surface == "chat":
        return await client.post("/ai/chat", json={"kundli_id": kundli_id, "message": "safe"}, headers=headers)
    if surface == "dream":
        return await client.post("/dream/interpret", json={
            "dream_text": "a sufficiently long safe dream", "dream_datetime": datetime.now(timezone.utc).isoformat(),
            "location": "Test place", "kundli_id": kundli_id,
        }, headers=headers)
    if surface == "coffee":
        return await client.post(
            "/coffee-reading", data={"kundli_id": kundli_id},
            files={"image": ("cup.jpg", b"safe", "image/jpeg")}, headers=headers,
        )
    if surface == "evaluate":
        return await client.post("/evaluate", json={"kundli_id": kundli_id, "house_system": "P"}, headers=headers)
    if surface == "daily":
        return await client.get(f"/daily-brew/{kundli_id}", headers=headers)
    if surface == "panchang":
        return await client.get("/daily-brew/panchang", params={"kundli_id": kundli_id}, headers=headers)
    if surface == "yearly":
        return await client.post("/yearly-report", json={"kundli_id": kundli_id, "year": 2027}, headers=headers)
    if surface.startswith("synastry"):
        ids = (kundli_id, other_id) if surface.endswith("a") else (other_id, kundli_id)
        return await client.post("/synastry", json={"kundli_id_a": ids[0], "kundli_id_b": ids[1]}, headers=headers)
    if surface == "transit_snapshot":
        return await client.get(f"/transit-snapshot/{kundli_id}?timestamp=0", headers=headers)
    if surface == "transit_access":
        return await client.get(f"/transit-timeline/access/{kundli_id}", headers=headers)
    return await client.get(f"/three-d-chart/access/{kundli_id}", headers=headers)


@pytest.mark.parametrize("status", ["PROCESSING", "FAILED_PERMANENT", "FAILED_RETRYABLE"])
@pytest.mark.parametrize("surface", SURFACES)
@pytest.mark.asyncio
async def test_real_http_internal_partner_id_is_hidden_for_owning_integration(quarantine_db, surface, status):
    factory, prefix = quarantine_db
    owner, kundli_id = await _real_rows(factory, prefix, status)
    other_id = f"{prefix}_personal"
    async def add_personal():
        async with factory() as db:
            await db.execute(text(
                'INSERT INTO kundlis (id, "userId", name, "dateOfBirth", "timeOfBirth", "placeOfBirth", "createdAt", "updatedAt") '
                'VALUES (:id, :owner, \'Personal\', :dob, \'12:00\', \'Test place\', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)'
            ), {"id": other_id, "owner": owner, "dob": datetime(1990, 1, 1)})
            await db.commit()
    await add_personal()
    async with _http_client(factory) as client:
        response = await _call(client, surface, kundli_id, other_id, _token(owner))
        assert response.status_code == 404, (surface, status, response.text)
        assert response.json()["detail"].startswith("Kundli not found")


@pytest.mark.asyncio
async def test_real_http_non_ready_id_is_hidden_from_other_integration_and_admin(quarantine_db):
    factory, prefix = quarantine_db
    owner, kundli_id = await _real_rows(factory, prefix, "PROCESSING")
    async with _http_client(factory) as client:
        for identity in (f"{prefix}_other_integration", "different-admin"):
            role = "ADMIN" if identity == "different-admin" else "USER"
            response = await client.post("/chart", json={"kundli_id": kundli_id}, headers=_token(identity, role))
            assert response.status_code == 404
