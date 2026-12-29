"""Thin authenticated REST adapters for partner chart/question ingestion."""
from __future__ import annotations

import json
import re
from typing import Any, TypeVar

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials
from pydantic import BaseModel, ValidationError
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import _bearer_scheme
from app.agent_auth import (
    SCOPE_CHARTS_DELETE,
    SCOPE_CHARTS_WRITE,
    SCOPE_QUESTIONS_WRITE,
    AgentContext,
    get_agent_user,
    verify_agent_token,
)
from app.database import get_db
from app.routers.agent import _enforce_rate_limit
from app.schemas.partner import (
    PartnerChartCreateRequest,
    PartnerChartResponse,
    PartnerQuestionCreateRequest,
    PartnerQuestionResponse,
)
from app.services.partner_charts import create_partner_chart, delete_partner_chart
from app.services.partner_questions import add_partner_question
from app.services.partner_submissions import PartnerSubmissionError
from app.services.partner_usage import PartnerUsageLimitError

MAX_PARTNER_JSON_BYTES = 65_536
router = APIRouter(prefix="/agent/v1", tags=["partner"])
_Model = TypeVar("_Model", bound=BaseModel)

_SAFE_FIELDS = frozenset(
    {
        "client_submission_key",
        "birth_details",
        "name",
        "date_of_birth",
        "time_of_birth",
        "place_of_birth",
        "latitude",
        "longitude",
        "questions",
        "consent",
        "subject_consent_attested",
        "purposes",
        "policy_version",
        "question",
    }
)
_SAFE_CODE = re.compile(r"[a-z0-9_.-]{1,64}")


def _partner_agent_user(required_scope: str):
    """Translate only the verified disabled-integration case to HTTP 403."""
    agent_dependency = get_agent_user(required_scope)

    async def _dependency(
        credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
        db: AsyncSession = Depends(get_db),
    ) -> AgentContext:
        try:
            return await agent_dependency(credentials, db)
        except HTTPException as exc:
            if (
                exc.status_code != 401
                or exc.detail != "Integration account not available"
                or credentials is None
            ):
                raise
            payload = verify_agent_token(credentials.credentials)
            owner = (
                await db.execute(
                    text(
                        'SELECT "accountKind", "disabledAt" FROM users '
                        "WHERE id = :user_id"
                    ),
                    {"user_id": payload["sub"]},
                )
            ).mappings().first()
            if (
                owner is None
                or owner.get("accountKind") != "INTEGRATION"
                or owner.get("disabledAt") is None
            ):
                raise
            raise HTTPException(
                status_code=403,
                detail={
                    "error": "integration_disabled",
                    "message": "Integration account is disabled",
                },
            ) from None

    return _dependency


def _is_partner_request(method: str, path: str) -> bool:
    """Limit the sanitized framework handler to the new mutation routes."""
    if method == "POST" and path == "/agent/v1/charts":
        return True
    if not path.startswith("/agent/v1/charts/"):
        return False
    suffix = path.removeprefix("/agent/v1/charts/")
    if method == "POST":
        return suffix.endswith("/questions") and suffix.count("/") == 1
    return method == "DELETE" and bool(suffix) and "/" not in suffix


def _safe_field(parts: tuple[Any, ...] | list[Any]) -> str:
    safe: list[str] = []
    for part in parts:
        if isinstance(part, int):
            if safe:
                safe[-1] = f"{safe[-1]}[{part}]"
            continue
        if part == "body" or not isinstance(part, str) or part not in _SAFE_FIELDS:
            return "body"
        safe.append(part)
    return ".".join(safe) or "body"


def _safe_errors(errors: list[dict[str, Any]]) -> list[dict[str, str]]:
    safe = []
    for error in errors[:20]:
        code = error.get("type")
        if not isinstance(code, str) or not _SAFE_CODE.fullmatch(code):
            code = "invalid_value"
        safe.append({"field": _safe_field(error.get("loc", ())), "code": code})
    return safe


def _request_problem(
    *,
    code: str,
    message: str,
    http_status: int = status.HTTP_422_UNPROCESSABLE_CONTENT,
    errors: list[dict[str, str]] | None = None,
) -> HTTPException:
    detail: dict[str, Any] = {"error": code, "message": message}
    if errors is not None:
        detail["errors"] = errors
    return HTTPException(status_code=http_status, detail=detail)


def validation_error_response(errors: list[dict[str, Any]]) -> JSONResponse:
    """Safe framework-level counterpart to local canonical validation."""
    problem = _request_problem(
        code="invalid_request",
        message="Request validation failed",
        errors=_safe_errors(errors),
    )
    return JSONResponse(status_code=problem.status_code, content={"detail": problem.detail})


async def _canonical_body(request: Request, model: type[_Model]) -> _Model:
    declared = request.headers.get("content-length")
    if declared is not None:
        try:
            declared_bytes = int(declared)
        except ValueError:
            raise _request_problem(
                code="invalid_request",
                message="Content-Length must be a non-negative integer",
                http_status=status.HTTP_400_BAD_REQUEST,
            ) from None
        if declared_bytes < 0:
            raise _request_problem(
                code="invalid_request",
                message="Content-Length must be a non-negative integer",
                http_status=status.HTTP_400_BAD_REQUEST,
            )
        if declared_bytes > MAX_PARTNER_JSON_BYTES:
            raise _request_problem(
                code="payload_too_large",
                message="JSON request body must not exceed 65536 bytes",
                http_status=status.HTTP_413_CONTENT_TOO_LARGE,
            )

    # No BaseModel parameter is bound by FastAPI, so this is the first body
    # read. Keep at most one overflow byte and stop the ASGI stream immediately.
    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > MAX_PARTNER_JSON_BYTES:
            remaining = MAX_PARTNER_JSON_BYTES + 1 - len(body)
            body.extend(chunk[:remaining])
            raise _request_problem(
                code="payload_too_large",
                message="JSON request body must not exceed 65536 bytes",
                http_status=status.HTTP_413_CONTENT_TOO_LARGE,
            )
        body.extend(chunk)
    raw = bytes(body)
    try:
        data = json.loads(raw)
    except (json.JSONDecodeError, UnicodeDecodeError):
        raise _request_problem(
            code="invalid_request",
            message="Request body must contain valid JSON",
            errors=[{"field": "body", "code": "invalid_json"}],
        ) from None
    try:
        return model.model_validate(data)
    except ValidationError as exc:
        raise _request_problem(
            code="invalid_request",
            message="Request validation failed",
            errors=_safe_errors(exc.errors()),
        ) from None


def _raise_service_http(exc: PartnerSubmissionError | PartnerUsageLimitError) -> None:
    detail = exc.payload()
    headers = None
    if isinstance(exc, PartnerSubmissionError):
        field = getattr(exc, "field", None)
        if isinstance(field, str):
            safe_field = _safe_field(field.split("."))
            if safe_field != "body":
                detail["field"] = safe_field
        retry_after = getattr(exc, "retry_after_seconds", None)
        if isinstance(retry_after, int) and not isinstance(retry_after, bool):
            detail["retry_after_seconds"] = max(1, retry_after)
            headers = {"Retry-After": str(max(1, retry_after))}
    elif isinstance(exc, PartnerUsageLimitError):
        headers = {"Retry-After": str(max(1, exc.retry_after_seconds))}
    raise HTTPException(status_code=exc.status if hasattr(exc, "status") else 429, detail=detail, headers=headers) from exc


@router.post("/charts", response_model=PartnerChartResponse, status_code=201)
async def post_partner_chart(
    request: Request,
    agent: AgentContext = Depends(_partner_agent_user(SCOPE_CHARTS_WRITE)),
    db: AsyncSession = Depends(get_db),
):
    _enforce_rate_limit(agent)
    try:
        canonical = await _canonical_body(request, PartnerChartCreateRequest)
        result = await create_partner_chart(db, agent, canonical)
    except (PartnerSubmissionError, PartnerUsageLimitError) as exc:
        _raise_service_http(exc)
    return JSONResponse(
        status_code=200 if result.idempotent_replay else 201,
        content=result.model_dump(mode="json"),
    )


@router.post("/charts/{chart_ref}/questions", response_model=PartnerQuestionResponse, status_code=201)
async def post_partner_question(
    chart_ref: str,
    request: Request,
    agent: AgentContext = Depends(_partner_agent_user(SCOPE_QUESTIONS_WRITE)),
    db: AsyncSession = Depends(get_db),
):
    _enforce_rate_limit(agent)
    try:
        canonical = await _canonical_body(request, PartnerQuestionCreateRequest)
        result = await add_partner_question(db, agent, chart_ref, canonical)
    except (PartnerSubmissionError, PartnerUsageLimitError) as exc:
        _raise_service_http(exc)
    return JSONResponse(
        status_code=200 if result.idempotent_replay else 201,
        content=result.model_dump(mode="json"),
    )


@router.delete("/charts/{chart_ref}", status_code=204)
async def delete_partner_chart_rest(
    chart_ref: str,
    agent: AgentContext = Depends(_partner_agent_user(SCOPE_CHARTS_DELETE)),
    db: AsyncSession = Depends(get_db),
):
    _enforce_rate_limit(agent)
    try:
        await delete_partner_chart(db, agent, chart_ref)
    except (PartnerSubmissionError, PartnerUsageLimitError) as exc:
        _raise_service_http(exc)
    return Response(status_code=204)
