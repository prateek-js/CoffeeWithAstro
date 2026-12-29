"""
MCP server over Streamable HTTP at /mcp (TASK-053, Phase 4).

Mounted inside the FastAPI app using the official Python MCP SDK
(`mcp.server.fastmcp.FastMCP`, stateless mode: a fresh transport per
request, no session IDs to manage). EVERY HTTP request to /mcp must carry
a valid agent token — verified against the SAME grant-row re-check the
REST /agent/v1 API uses (`agent_auth.authenticate_agent_token`: live,
non-revoked, token scopes within the grant; a web/mobile token fails the
agent-token verification, 401). No specific scope is demanded at the HTTP
layer; scope is enforced PER TOOL at call time from the authenticated
AgentContext, so get_agent_user/token isolation is untouched.

A missing/invalid token gets 401 with:

    WWW-Authenticate: Bearer resource_metadata="<frontend>/.well-known/oauth-protected-resource"

per the MCP authorization spec — the URL of the frontend's RFC 9728
protected-resource metadata document (frontend/app/.well-known/
oauth-protected-resource/route.ts), which in turn points clients at the
Next.js authorization server. `{frontend}` is PUBLIC_FRONTEND_BASE_URL
(app/config.py, env-overridable).

Tools call the shared operations in `app/services/agent_tools.py` — the
same functions the REST /agent/v1 routes call — so scope, ownership, the
per-grant daily credit cap and the rate limit live in exactly one place.
Every MCP TOOL call counts against the same per-grant rate limit as the
REST API (protocol-level requests like tools/list and initialize do not
invoke tools, so they cost no rate-limit or cap credit).

Tool failures return MCP tool errors (isError=true content) carrying the
stable codes (cap_reached, quota_exhausted, premium_required, rate_limited,
not_found, forbidden) with no stack traces or internals. Tool outputs are
plain JSON data — no instructions or markdown directives (prompt-injection
discipline). Tool descriptions state credit cost so the agent can budget.
"""
from __future__ import annotations

import json
import logging
from contextlib import asynccontextmanager
from typing import Annotated, Any, Dict, List, Literal, Optional, TypedDict

from fastapi import APIRouter, HTTPException
from pydantic import Field, ValidationError
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.routing import Route

from mcp.server.fastmcp import Context, FastMCP
from mcp.server.fastmcp.exceptions import ToolError
from mcp.server.fastmcp.tools import Tool
from mcp.server.transport_security import TransportSecuritySettings
from mcp.shared import session as sdk_session
from mcp.types import CallToolResult, TextContent

from app.agent_auth import AgentContext, authenticate_agent_token
from app.config import settings
from app.database import get_db
from app.routers.partner import _safe_errors, _safe_field
from app.schemas.partner import (
    ClientSubmissionKey,
    PartnerBirthDetails,
    PartnerChartCreateRequest,
    PartnerChartResponse,
    PartnerConsent,
    PartnerQuestionCreateRequest,
    PartnerQuestionResponse,
)
from app.services import agent_tools
from app.services.agent_tools import AgentToolError
from app.services.partner_charts import create_partner_chart, delete_partner_chart
from app.services.partner_questions import add_partner_question
from app.services.partner_submissions import PartnerSubmissionError
from app.services.partner_usage import PartnerUsageLimitError

class _MCPEnvelopeValidationLogFilter(logging.Filter):
    """Redact installed-SDK request envelopes while retaining safe events.

    MCP 1.30 logs raw Pydantic errors/messages through the root logger before
    FastMCP tools run. In-process clients also log complete outgoing requests.
    Keep generic events visible but remove interpolation, cached message text,
    exceptions, and stacks only for the exact SDK log statements below.
    """

    _SAFE_MESSAGES = (
        ("Failed to validate request:", "Failed to validate request: details redacted"),
        ("Message that failed validation:", "Message that failed validation: details redacted"),
        ("Failed to validate notification:", "Failed to validate notification: details redacted"),
    )

    def filter(self, record: logging.LogRecord) -> bool:
        # An in-process installed-SDK client shares the application's root
        # logger in real-client tests. Its raw outgoing envelope otherwise
        # reproduces every submitted partner field at DEBUG.
        if (
            record.name == "mcp.client.streamable_http"
            and record.funcName == "post_writer"
            and str(record.msg).startswith("Sending client message:")
        ):
            record.msg = "Sending client message: details redacted"
            record.args = ()
            record.exc_info = None
            record.exc_text = None
            record.stack_info = None
            if "message" in record.__dict__:
                record.message = str(record.msg)
            return True
        if record.pathname != sdk_session.__file__ or record.funcName != "_receive_loop":
            return True
        message = str(record.msg)
        for prefix, replacement in self._SAFE_MESSAGES:
            if message.startswith(prefix):
                record.msg = replacement
                record.args = ()
                record.exc_info = None
                record.exc_text = None
                record.stack_info = None
                if "message" in record.__dict__:
                    record.message = replacement
                break
        return True


logging.getLogger().addFilter(_MCPEnvelopeValidationLogFilter())
logging.getLogger("mcp.client.streamable_http").addFilter(
    _MCPEnvelopeValidationLogFilter()
)

logger = logging.getLogger(__name__)

router = APIRouter(tags=["mcp"])


def _protected_resource_metadata_url() -> str:
    """The frontend's RFC 9728 metadata URL for the 401 challenge."""
    base = settings.PUBLIC_FRONTEND_BASE_URL.rstrip("/")
    return f"{base}/.well-known/oauth-protected-resource"


# ---------------------------------------------------------------------------
# Auth gate + ASGI wiring
# ---------------------------------------------------------------------------


class MCPAuthMiddleware:
    """
    ASGI middleware around the MCP transport app: reject any request without
    a verifiable agent token BEFORE the transport sees it. The DB session
    comes from the OUTER FastAPI app's registered get_db dependency
    override when one is installed (tests), else from get_db itself — the
    same session source the REST routes use, so FakeDB-based tests drive
    /mcp exactly like /agent/v1.

    The outer app is captured at mount time (host_app), NOT read from
    scope["app"]: the inner Starlette app overwrites scope["app"] when it
    runs, so a tool (or this middleware, if it ran later) would see the
    wrong application object.
    """

    def __init__(self, app: Any, host_app: Any) -> None:
        self.app = app
        self.host_app = host_app

    def _db_override(self, scope: Any):
        """The host app's current get_db override, if one is installed."""
        if self.host_app is None:
            app = scope.get("app")
            return (
                app.dependency_overrides.get(get_db) if app is not None else None
            )
        return self.host_app.dependency_overrides.get(get_db)

    async def __call__(self, scope: Any, receive: Any, send: Any) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        headers = {k.decode().lower(): v.decode() for k, v in scope.get("headers", [])}
        auth_header = headers.get("authorization", "")
        token = auth_header[7:].strip() if auth_header.lower().startswith("bearer ") else ""

        override = self._db_override(scope)
        db = None
        try:
            if override is not None:
                db_gen = override()
            else:
                db_gen = get_db()
            db = await db_gen.__anext__()
            agent = await authenticate_agent_token(token, db)
        except HTTPException as exc:
            await self._send_401(send, exc.detail)
            return
        except Exception:
            logger.exception("MCP auth middleware: unexpected auth failure")
            await self._send_401(send, "Authentication failed")
            return
        finally:
            if db is not None:
                await db_gen.aclose()

        # Authenticated: pass through with the verified AgentContext AND the
        # host app reference on the scope. The tool layer re-checks the
        # token (grant row) per tool call on the tool's own session — a
        # revoked grant between the HTTP gate and the tool call still fails
        # — and enforces scope per tool from the same token.
        scope = dict(scope)
        scope["cwa_host_app"] = self.host_app
        scope["cwa_agent_context"] = agent
        await self.app(scope, receive, send)

    async def _send_401(self, send: Any, detail: Any) -> None:
        body = json.dumps({"error": "invalid_token", "error_description": str(detail)}).encode()
        await send(
            {
                "type": "http.response.start",
                "status": 401,
                "headers": [
                    (b"content-type", b"application/json"),
                    (b"content-length", str(len(body)).encode()),
                    (
                        b"www-authenticate",
                        (
                            f'Bearer resource_metadata="{_protected_resource_metadata_url()}"'
                        ).encode(),
                    ),
                ],
            }
        )
        await send({"type": "http.response.body", "body": body})


def _request_token(context: Context) -> str:
    """The Bearer token from the tool's own HTTP request (empty if none)."""
    request_context = context.request_context
    request = request_context.request if request_context is not None else None
    if request is None:
        return ""
    auth = request.headers.get("authorization", "")
    return auth[7:].strip() if auth.lower().startswith("bearer ") else ""


def _tool_session(scope: Any):
    """
    The DB session a tool runs on: the host FastAPI app's registered
    get_db override when one is installed (tests install FakeDB), else a
    fresh real session. Mirrors how the REST routes resolve get_db. The
    host app is read from scope["cwa_host_app"] (stashed by the auth
    middleware) — scope["app"] is the INNER Starlette app by the time a
    tool runs.
    """
    app = scope.get("cwa_host_app") or scope.get("app")
    override = app.dependency_overrides.get(get_db) if app is not None else None
    if override is not None:
        return _OverrideSession(override())
    from app.database import AsyncSessionLocal

    if AsyncSessionLocal is None:
        raise AgentToolError(
            code="forbidden", message="Database not configured", status=500
        )
    return AsyncSessionLocal()


class _OverrideSession:
    """
    Async-context-manager adapter over a get_db override generator: yields
    the override's session and closes the generator on exit (no closing of
    the underlying session — the override owns it).
    """

    def __init__(self, gen) -> None:
        self._gen = gen

    async def __aenter__(self):
        return await self._gen.__anext__()

    async def __aexit__(self, exc_type, exc, tb):
        await self._gen.aclose()
        return False


async def _agent_from_context(context: Context) -> AgentContext:
    """
    The request's authenticated agent identity.

    The HTTP gate (MCPAuthMiddleware) verified the token against the live
    grant row and stashed the resulting AgentContext on the ASGI scope —
    EVERY MCP HTTP request passes that gate (a tool call is one HTTP
    request), so a revoked grant fails there before any tool runs. The
    scope check itself is per tool, at call time (`_require_scope` in each
    tool body), from this context's token scopes.

    Defense in depth: if the stashed context is somehow missing (a direct
    transport call that bypassed the gate), fall back to authenticating
    the request's token here — never trusting an unauthenticated request.
    """
    request_context = context.request_context
    request = request_context.request if request_context is not None else None
    scope = request.scope if request is not None else {}
    stashed = scope.get("cwa_agent_context") if scope else None
    if stashed is not None:
        return stashed
    # Fallback: no gate context — authenticate the token explicitly.
    token = _request_token(context)
    if not token:
        raise AgentToolError(
            code="forbidden",
            message="No agent token on the MCP request",
            status=401,
        )
    async with _tool_session(scope) as session:
        return await authenticate_agent_token(token, session)


# ---------------------------------------------------------------------------
# Tool error plumbing — structured MCP tool errors, no stack traces
# ---------------------------------------------------------------------------


async def _run_tool(context: Context, body_fn):
    """
    Shared execution shape for every tool: resolve the request's verified
    AgentContext (the HTTP gate's stashed context — the gate did the
    grant-row check for this very HTTP request), run the body on the
    session the app is configured to serve, and translate failures into a
    structured CallToolResult(isError=True) carrying the stable code.
    Never leaks internals or stack traces.

    Returns the CallToolResult itself — FastMCP passes a raw
    CallToolResult through to the lowlevel server untouched
    (func_metadata.convert_result), which gives an exact, prefix-free
    error payload (a raised ToolError would be wrapped in an
    "Error executing tool ..." string).
    """
    try:
        agent = await _agent_from_context(context)
        request_context = context.request_context
        request = request_context.request if request_context is not None else None
        scope = request.scope if request is not None else {}
        async with _tool_session(scope) as db:
            return await body_fn(agent, db)
    except AgentToolError as exc:
        return CallToolResult(
            content=[TextContent(type="text", text=json.dumps(exc.payload()))],
            isError=True,
        )
    except HTTPException as exc:
        # A 401 from the per-tool token re-check (grant revoked between the
        # HTTP gate and the tool call, token exceeds grant, ...) — a
        # structured error, not a stack trace.
        return CallToolResult(
            content=[
                TextContent(
                    type="text",
                    text=json.dumps(
                        {
                            "error": "not_authenticated",
                            "message": str(exc.detail),
                        }
                    ),
                )
            ],
            isError=True,
        )
    except Exception:
        # Anything else is a bug: log it with the stack (server side) and
        # hand the agent a generic structured error — no internals, no
        # stack traces in tool output.
        logger.exception("MCP tool %s failed unexpectedly", body_fn)
        return CallToolResult(
            content=[
                TextContent(
                    type="text",
                    text=json.dumps(
                        {
                            "error": "internal_error",
                            "message": (
                                "The request could not be completed. No "
                                "credits were charged for a failed call."
                            ),
                        }
                    ),
                )
            ],
            isError=True,
        )


# ---------------------------------------------------------------------------
# The FastMCP server + tools
# ---------------------------------------------------------------------------

class _SafePartnerTool(Tool):
    """Keep SDK validation typed while replacing its value-echoing errors.

    FastMCP validates function arguments before the decorated function (and
    therefore before ``_run_tool``) executes. Its default ToolError contains
    Pydantic's raw error string, including rejected input values. This
    adapter uses the same generated argument/output models, but converts
    only ValidationError to the REST-safe field/code shape. Operational
    errors still use ``_run_tool``'s AgentToolError -> CallToolResult path.
    """

    async def run(
        self,
        arguments: dict[str, Any],
        context: Context | None = None,
        convert_result: bool = False,
    ) -> Any:
        try:
            # Delay conversion so an output-typed tool can still return an
            # unstructured, structured-error CallToolResult safely.
            result = await super().run(arguments, context, convert_result=False)
        except ToolError as exc:
            if isinstance(exc.__cause__, ValidationError):
                return CallToolResult(
                    content=[TextContent(
                        type="text",
                        text=json.dumps({
                            "error": "invalid_request",
                            "message": "Request validation failed",
                            "errors": _safe_errors(exc.__cause__.errors()),
                        }),
                    )],
                    isError=True,
                )
            raise
        if isinstance(result, CallToolResult) and result.isError:
            return result
        return self.fn_metadata.convert_result(result) if convert_result else result


_LEGACY_TOOL_NAMES = frozenset({
    "list_charts",
    "get_chart",
    "ask_astrologer",
    "jaimini_reading",
    "prediction",
    "transit_forecast",
    "get_credit_balance",
})


def _validate_partner_tool_registration(tools: list[Tool]) -> list[Tool]:
    """Fail closed before native list registration can shadow another tool."""
    seen: set[str] = set()
    for tool in tools:
        if tool.name in seen or tool.name in _LEGACY_TOOL_NAMES:
            raise ValueError(f"Duplicate MCP tool name: {tool.name}")
        seen.add(tool.name)
    return tools


def _make_partner_tool(fn, *, name: str, description: str) -> Tool:
    """Build a typed native Tool with top-level unknown-field rejection."""
    tool = _SafePartnerTool.from_function(
        fn,
        name=name,
        description=description,
        structured_output=True,
    )
    arg_model = tool.fn_metadata.arg_model
    # The SDK's generated function-argument model otherwise ignores unknown
    # top-level keys even though nested PartnerContract models forbid them.
    arg_model.model_config = {**arg_model.model_config, "extra": "forbid"}
    arg_model.model_rebuild(force=True)
    tool.parameters = arg_model.model_json_schema(by_alias=True)
    return tool


def _as_agent_tool_error(
    exc: PartnerSubmissionError | PartnerUsageLimitError,
) -> AgentToolError:
    """Translate safe partner domain failures into the shared tool shape."""
    extra: dict[str, Any] = {}
    if isinstance(exc, PartnerSubmissionError):
        field = getattr(exc, "field", None)
        if isinstance(field, str):
            safe_field = _safe_field(field.split("."))
            if safe_field != "body":
                extra["field"] = safe_field
        retry_after = getattr(exc, "retry_after_seconds", None)
        if isinstance(retry_after, int) and not isinstance(retry_after, bool):
            extra["retry_after_seconds"] = max(1, retry_after)
        status = exc.status
    else:
        status = 429
        extra = {
            key: value
            for key, value in exc.payload().items()
            if key not in {"error", "message"}
        }
    return AgentToolError(
        code=exc.code,
        message=exc.message,
        status=status,
        extra=extra or None,
    )


class PartnerChartDeleteResult(TypedDict):
    chart_ref: str
    deleted: Literal[True]


async def _tool_create_partner_chart(
    context: Context,
    client_submission_key: ClientSubmissionKey,
    birth_details: PartnerBirthDetails,
    consent: PartnerConsent,
    questions: list[Annotated[str, Field(min_length=1, max_length=4000)]] = Field(
        default_factory=list,
        max_length=20,
    ),
) -> PartnerChartResponse:
    # Validate the flattened MCP arguments as the exact same canonical REST
    # model before entering _run_tool, so the safe SDK adapter catches any
    # remaining strip-whitespace/model-level validation errors.
    request = PartnerChartCreateRequest(
        client_submission_key=client_submission_key,
        birth_details=birth_details,
        questions=questions,
        consent=consent,
    )

    async def body(agent: AgentContext, db: AsyncSession):
        _require_scope(agent, "charts:write")
        agent_tools.enforce_rate_limit(agent)
        try:
            return await create_partner_chart(db, agent, request)
        except (PartnerSubmissionError, PartnerUsageLimitError) as exc:
            raise _as_agent_tool_error(exc) from None

    return await _run_tool(context, body)


async def _tool_add_partner_question(
    context: Context,
    chart_ref: str,
    client_submission_key: ClientSubmissionKey,
    question: Annotated[str, Field(min_length=1, max_length=4000)],
) -> PartnerQuestionResponse:
    request = PartnerQuestionCreateRequest(
        client_submission_key=client_submission_key,
        question=question,
    )

    async def body(agent: AgentContext, db: AsyncSession):
        _require_scope(agent, "questions:write")
        agent_tools.enforce_rate_limit(agent)
        try:
            return await add_partner_question(db, agent, chart_ref, request)
        except (PartnerSubmissionError, PartnerUsageLimitError) as exc:
            raise _as_agent_tool_error(exc) from None

    return await _run_tool(context, body)


async def _tool_delete_partner_chart(
    context: Context,
    chart_ref: str,
) -> PartnerChartDeleteResult:
    async def body(agent: AgentContext, db: AsyncSession):
        _require_scope(agent, "charts:delete")
        agent_tools.enforce_rate_limit(agent)
        try:
            await delete_partner_chart(db, agent, chart_ref)
        except (PartnerSubmissionError, PartnerUsageLimitError) as exc:
            raise _as_agent_tool_error(exc) from None
        return {"chart_ref": chart_ref, "deleted": True}

    return await _run_tool(context, body)


_PARTNER_TOOLS = _validate_partner_tool_registration([
    _make_partner_tool(
        _tool_create_partner_chart,
        name="create_partner_chart",
        description=(
            "Create or idempotently resume one genuine chart owned by the "
            "authenticated integration account, with optional question receipts. "
            "FREE of personal AI credits and never calls Gemini. Consent is "
            "required. Scope required: charts:write."
        ),
    ),
    _make_partner_tool(
        _tool_add_partner_question,
        name="add_partner_question",
        description=(
            "Add or idempotently replay one question receipt on an owned READY "
            "partner chart. FREE of personal AI credits and never calls Gemini. "
            "Status RECEIVED is only a receipt, NOT an astrological answer or "
            "interpretation. Scope required: questions:write."
        ),
    ),
    _make_partner_tool(
        _tool_delete_partner_chart,
        name="delete_partner_chart",
        description=(
            "Hard-delete one chart owned by the authenticated integration "
            "account, including its partner questions and ingestion state. FREE. "
            "Scope required: charts:delete."
        ),
    ),
])


mcp = FastMCP(
    name="coffeewithastro",
    tools=_PARTNER_TOOLS,
    instructions=(
        "CoffeeWithAstro: Vedic astrology over the user's own saved birth "
        "charts. Personal read/chat tools act on ONE user — the one who "
        "connected this agent — and only access that user's charts. "
        "list_charts first "
        "to discover chart ids. Several tools consume the user's credits: "
        "ask_astrologer, jaimini_reading and prediction each debit the "
        "user's free-question allowance or token balance AND count against "
        "a per-app daily credit cap that resets at 00:00 UTC. Use "
        "get_credit_balance to check allowance, balance and the daily cap "
        "before spending. transit_forecast and get_credit_balance are free. "
        "Partner ingestion is separate: create_partner_chart, "
        "add_partner_question and delete_partner_chart act only on the "
        "authenticated integration account, require their named write/delete "
        "scopes, and are FREE of personal AI credits. A partner question "
        "result with status RECEIVED is only a durable receipt, never an "
        "answer or interpretation; do not present it as one."
    ),
    stateless_http=True,
    json_response=True,
    # The transport's inner route is "/" — the outer wrapper in
    # mount_mcp_into_app() supplies the /mcp prefix. With the SDK default
    # ("/mcp") the double prefix would 404 every request.
    streamable_http_path="/",
    # DNS-rebinding protection OFF: every request must carry a valid agent
    # token (a DNS-rebinding attack in a browser cannot attach our Bearer
    # token, and an allowlist cannot know the deployment's public host —
    # the SDK default 421s any Host other than localhost). The transport
    # security knob the SDK offers exists for token-less servers.
    transport_security=TransportSecuritySettings(
        enable_dns_rebinding_protection=False
    ),
)


@mcp.tool(name="list_charts",
    description=(
        "List the connected user's saved birth charts (id, name, birth "
        "date, birth place). Free — call this first to get the chart ids "
        "the other tools need. Scope required: charts:read."
    )
)
async def _tool_list_charts(context: Context):
    async def body(agent: AgentContext, db: AsyncSession):
        _require_scope(agent, "charts:read")
        agent_tools.enforce_rate_limit(agent)
        rows = await agent_tools.list_charts(db, agent)
        return {"charts": rows}

    return await _run_tool(context, body)


@mcp.tool(name="get_chart",
    description=(
        "Get one saved birth chart's full computed data (planets, houses, "
        "divisional charts) by id — the user's own chart only. Free. "
        "Scope required: charts:read."
    )
)
async def _tool_get_chart(context: Context, kundli_id: str):
    async def body(agent: AgentContext, db: AsyncSession):
        _require_scope(agent, "charts:read")
        agent_tools.enforce_rate_limit(agent)
        return await agent_tools.get_chart(db, agent, kundli_id)

    return await _run_tool(context, body)


@mcp.tool(name="ask_astrologer",
    description=(
        "Ask the astrologer one question and get one answer. COSTS 1 "
        "credit from the user's free allowance or token balance and "
        "counts against the per-app daily cap. Pass kundli_id to ask "
        "about a specific saved chart — that is premium-only for the "
        "user and the chart must be theirs. Scope required: chat."
    )
)
async def _tool_ask_astrologer(
    context: Context,
    message: str,
    kundli_id: Optional[str] = None,
    persona: Optional[str] = None,
    history: Optional[List[Dict[str, str]]] = None,
):
    async def body(agent: AgentContext, db: AsyncSession):
        _require_scope(agent, "chat")
        agent_tools.enforce_rate_limit(agent)
        result = await agent_tools.ask_astrologer(
            db,
            agent,
            message=message,
            kundli_id=kundli_id,
            persona=persona or "holistic",
            conversation_history=history,
        )
        return {
            "reply": result.reply,
            "persona": result.persona,
            "free_questions_remaining": result.free_questions_remaining,
            "token_balance": result.token_balance,
            "daily_cap": _cap_dict(result.cap_state),
            "charged_credits": result.cap_rate,
            "degraded": result.ai_failed,
        }

    return await _run_tool(context, body)


@mcp.tool(name="jaimini_reading",
    description=(
        "One Jaimini life reading for a saved chart (one section per chara "
        "karaka: Soul & Purpose ... Partnership & Spouse). COSTS 1 credit "
        "from the user's allowance/balance and counts against the per-app "
        "daily cap; refunded if the chart lacks Jaimini inputs or the AI "
        "fails. Scope required: readings:read."
    )
)
async def _tool_jaimini_reading(context: Context, kundli_id: str):
    async def body(agent: AgentContext, db: AsyncSession):
        _require_scope(agent, "readings:read")
        agent_tools.enforce_rate_limit(agent)
        result = await agent_tools.jaimini_reading(db, agent, kundli_id=kundli_id)
        return {
            "kundli_id": kundli_id,
            "sections": result.sections,
            "degraded": result.degraded,
            "current_dasha": result.current_dasha,
            "free_questions_remaining": result.free_questions_remaining,
            "token_balance": result.token_balance,
            "daily_cap": _cap_dict(result.cap_state),
            "charged_credits": result.cap_rate,
        }

    return await _run_tool(context, body)


@mcp.tool(name="prediction",
    description=(
        "One Prediction Engine report for a saved chart: a narrative over "
        "the next 12 months of real transits plus Sade Sati status. COSTS "
        "1 credit from the user's allowance/balance and counts against "
        "the per-app daily cap; refunded if the AI fails. Scope required: "
        "readings:read."
    )
)
async def _tool_prediction(
    context: Context,
    kundli_id: str,
    category: str,
    question: Optional[str] = None,
):
    async def body(agent: AgentContext, db: AsyncSession):
        _require_scope(agent, "readings:read")
        agent_tools.enforce_rate_limit(agent)
        result = await agent_tools.prediction(
            db, agent, kundli_id=kundli_id, category=category, question=question
        )
        return {
            "kundli_id": kundli_id,
            "category": category,
            "narrative": result.narrative,
            "highlights": result.highlights,
            "ingresses": result.ingresses,
            "engine": result.engine,
            "sade_sati": result.sade_sati,
            "free_questions_remaining": result.free_questions_remaining,
            "token_balance": result.token_balance,
            "daily_cap": _cap_dict(result.cap_state),
            "charged_credits": result.cap_rate,
        }

    return await _run_tool(context, body)


@mcp.tool(name="transit_forecast",
    description=(
        "Deterministic transit forecast for a saved chart: every sign "
        "ingress of Jupiter, Saturn, Rahu and Ketu over the next 12 "
        "months, plus Sade Sati / Dhaiya analysis. FREE — pure ephemeris "
        "computation, no credits and no cap. Scope required: readings:read."
    )
)
async def _tool_transit_forecast(context: Context, kundli_id: str):
    async def body(agent: AgentContext, db: AsyncSession):
        _require_scope(agent, "readings:read")
        agent_tools.enforce_rate_limit(agent)
        result = await agent_tools.transit_forecast(db, agent, kundli_id=kundli_id)
        return {
            "kundli_id": kundli_id,
            "ingresses": result.ingresses,
            "sade_sati": result.sade_sati,
        }

    return await _run_tool(context, body)


@mcp.tool(name="get_credit_balance",
    description=(
        "Check the connected user's remaining free questions, token "
        "balance, and how much of this app's daily credit cap is used "
        "(resets 00:00 UTC). FREE and never charges anything — call it "
        "before paid tools to budget. Any valid scope works."
    )
)
async def _tool_get_credit_balance(context: Context):
    async def body(agent: AgentContext, db: AsyncSession):
        agent_tools.enforce_rate_limit(agent)
        result = await agent_tools.get_credit_balance(db, agent)
        return {
            "free_questions_remaining": result.free_questions_remaining,
            "token_balance": result.token_balance,
            "daily_cap": _cap_dict(result.cap_state),
        }

    return await _run_tool(context, body)


def _require_scope(agent: AgentContext, needed: str) -> None:
    """Per-tool scope check (the HTTP layer authenticated without one)."""
    if needed not in agent.scopes:
        raise AgentToolError(
            code="forbidden",
            message=f"Token lacks required scope: {needed}",
            status=403,
        )


def _cap_dict(state) -> Dict[str, Any]:
    """CapState -> plain dict with the derived UTC reset instant."""
    from datetime import datetime, timedelta

    day = datetime.fromisoformat(f"{state.day}T00:00:00+00:00")
    resets_at = (day + timedelta(days=1)).strftime("%Y-%m-%dT%H:%M:%SZ")
    return {
        "cap": state.cap,
        "used": state.used,
        "remaining": state.remaining,
        "day": state.day,
        "resets_at_utc": resets_at,
    }


# ---------------------------------------------------------------------------
# Mounting
# ---------------------------------------------------------------------------


class _StripPrefix:
    """ASGI middleware that rewrites /mcp/* to /* before the sub-app."""

    def __init__(self, app: Any, prefix: str = "/mcp") -> None:
        self.app = app
        self.prefix = prefix.encode()

    async def __call__(self, scope: Any, receive: Any, send: Any) -> None:
        if scope["type"] == "http":
            path = scope.get("path", "")
            if path == self.prefix.decode():
                scope = dict(scope)
                scope["path"] = "/"
                scope["raw_path"] = self.prefix + b"/"
            elif path.startswith(self.prefix.decode() + "/"):
                scope = dict(scope)
                scope["path"] = path[len(self.prefix):]
                scope["raw_path"] = scope.get("raw_path", path.encode())[len(self.prefix):]
        await self.app(scope, receive, send)


class _TransportHolder:
    """
    Delegates to the CURRENT transport app (swapped by mcp_lifespan per
    lifespan entry, because the SDK's StreamableHTTPSessionManager is
    single-use: one run() per instance). A request arriving with no live
    transport (lifespan not started) is a hard 503 — /mcp only serves
    while the app's lifespan is running, like any ASGI app.
    """

    def __init__(self) -> None:
        self.app: Any = None

    async def __call__(self, scope: Any, receive: Any, send: Any) -> None:
        if self.app is None:
            body = b'{"error": "mcp_unavailable", "message": "MCP transport not started"}'
            await send(
                {
                    "type": "http.response.start",
                    "status": 503,
                    "headers": [
                        (b"content-type", b"application/json"),
                        (b"content-length", str(len(body)).encode()),
                    ],
                }
            )
            await send({"type": "http.response.body", "body": body})
            return
        await self.app(scope, receive, send)


_transport_holder = _TransportHolder()


def mount_mcp_into_app(app) -> None:
    """
    Attach the /mcp endpoint to the FastAPI app directly (a Route wrapper,
    NOT a Mount): FastAPI's include_router copies only
    APIRoute/Route/WebSocketRoute entries and SILENTLY DROPS a Mount, so
    the mount cannot travel through an APIRouter, and a Mount adds a
    trailing-slash redirect (307 /mcp -> /mcp/) that MCP clients must
    follow. A Starlette Route on the prefix-stripped transport app handles
    POST /mcp exactly, with no redirect. Called from create_app() so the
    endpoint exists from the start (never reachable unauthenticated) — the
    auth middleware wraps the transport before anything can reach it.
    """
    wrapped = MCPAuthMiddleware(_transport_holder, host_app=app)
    app.router.routes.append(Route(
        "/mcp",
        endpoint=wrapped,
        methods=["GET", "POST", "DELETE"],
    ))


_MCP_SESSION_MANAGER_STARTED = False


@asynccontextmanager
async def mcp_lifespan(app):
    """
    Run the MCP session manager inside the FastAPI app's lifespan — a
    Starlette Mount does NOT forward lifespan to sub-apps, so the manager
    must be started here explicitly.

    The SDK's StreamableHTTPSessionManager is single-use (one run() per
    instance), and the FastAPI app object in this module is a process
    singleton (built at import; the same object serves every TestClient in
    the test suite). So EACH lifespan entry builds a FRESH transport app
    (new session manager) and swaps it into the module-level holder the
    mounted /mcp Route delegates to. streamable_http_app() only creates
    the manager when its private _session_manager is None, so the old
    exhausted instance is cleared first (a documented-in-code poke at the
    SDK's lazy-init; the FastMCP instance itself — name, tools, handlers —
    is reused untouched). Production: one lifespan per process.
    Tests: every TestClient context gets a working transport.
    """
    mcp._session_manager = None  # noqa: SLF001 — force a fresh manager
    # The holder gets the BARE stripped transport: the mounted /mcp Route
    # already wraps the holder in MCPAuthMiddleware (mount_mcp_into_app),
    # so wrapping here too would authenticate twice per request.
    _transport_holder.app = _StripPrefix(mcp.streamable_http_app())
    try:
        async with mcp.session_manager.run():
            yield
    finally:
        _transport_holder.app = None
