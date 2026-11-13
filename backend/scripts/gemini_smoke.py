#!/usr/bin/env python3
"""
Gemini smoke test (Gemini key integration Step 1.2) — verifies a real key
against the real API, bypassing app.services.ai_provider entirely.

Why bypass it: `generate_text` degrades every failure (missing key,
revoked key, retired model, rate limit, network) to the same canned
string, so it can never prove "works". This script calls `google.genai`
directly and prints the real error class and message instead.

What it does, per the design doc:
  1. Lists the models the key can actually see (models.list) and marks
     whether each configured id (GEMINI_MODEL / GEMINI_PREMIUM_MODEL) is
     among them.
  2. Runs one tiny JSON-mode generate_content per configured model —
     JSON mode (response_mime_type="application/json") is what every AI
     feature in this backend relies on, so a model that ignores it is
     caught here and not in production.

Output is one line per check: `OK` or the real error class + message.
The API key is NEVER printed. Exit code 0 only if every configured model
is listed AND answers a JSON-mode call — non-zero otherwise, so this can
gate a release.

Usage (from backend/, with GEMINI_API_KEY set in the environment or
backend/.env):
    .venv/bin/python scripts/gemini_smoke.py
    GEMINI_API_KEY=... .venv/bin/python scripts/gemini_smoke.py
"""
from __future__ import annotations

import asyncio
import json
import sys

# Make `from app.config import settings` work when run as a script from
# anywhere (backend/ is the usual cwd; this covers `python scripts/gemini_smoke.py`
# from the repo root too).
sys.path.insert(0, str(__import__("pathlib").Path(__file__).resolve().parent.parent))

from app.config import settings  # noqa: E402


def _shorten(message: object, limit: int = 300) -> str:
    text = " ".join(str(message).split())
    return text if len(text) <= limit else text[: limit - 3] + "..."


async def _list_available_models(client) -> tuple[set[str], str | None]:
    """Return (model-name set, error string). Names are the full
    'models/...' resource names the SDK returns."""
    try:
        names: set[str] = set()
        async for model in await client.aio.models.list():
            name = getattr(model, "name", None)
            if name:
                names.add(name.removeprefix("models/"))
        return names, None
    except Exception as exc:  # noqa: BLE001 — the whole point is to show the real error
        return set(), f"{type(exc).__name__}: {_shorten(exc)}"


async def _json_mode_call(client, model_id: str) -> str | None:
    """One tiny JSON-mode call; returns an error string or None on success."""
    try:
        response = await client.aio.models.generate_content(
            model=model_id,
            contents=(
                'Respond with exactly this JSON object and nothing else: '
                '{"ok": true, "note": "smoke test"}'
            ),
            config={
                "system_instruction": (
                    "You are a smoke test. Always answer with a single JSON object."
                ),
                "response_mime_type": "application/json",
                "max_output_tokens": 2000,  # thinking models spend tokens before the JSON
            },
        )
        text = (getattr(response, "text", None) or "").strip()
        if not text:
            return "empty response text (model returned no text)"
        try:
            parsed = json.loads(text)
        except json.JSONDecodeError:
            return f"response was not valid JSON: {_shorten(text, 120)}"
        if not isinstance(parsed, dict) or "ok" not in parsed:
            return f"unexpected JSON shape: {_shorten(text, 120)}"
        return None
    except Exception as exc:  # noqa: BLE001
        return f"{type(exc).__name__}: {_shorten(exc)}"


async def main() -> int:
    key = settings.GEMINI_API_KEY
    configured = {"free": settings.GEMINI_MODEL, "premium": settings.GEMINI_PREMIUM_MODEL}

    print("gemini_smoke — never prints the key")
    print(f"  configured free model:    {configured['free']}")
    print(f"  configured premium model: {configured['premium']}")

    if not key:
        print("FAIL no_key: GEMINI_API_KEY is not set (backend/.env or environment)")
        return 2

    from google import genai

    from google.genai import types

    # Same API version as app/services/ai_provider.py, so this reflects production.
    client = genai.Client(
        api_key=key, http_options=types.HttpOptions(api_version="v1beta")
    )

    # Step 1: what can this key actually see?
    names, list_error = await _list_available_models(client)
    if list_error:
        print(f"FAIL models.list: {list_error}")
        print("  (auth problems usually land here — check the key is valid and active)")
        return 3
    print(f"OK models.list: {len(names)} models visible to this key")

    exit_code = 0
    for tier, model_id in configured.items():
        listed = model_id in names or f"models/{model_id}" in names
        if listed:
            print(f"OK listed[{tier}]: {model_id} is visible to this key")
        else:
            print(f"WARN listed[{tier}]: {model_id} NOT in models.list "
                  f"(may be retired, or gated to other projects)")
            exit_code = exit_code or 4

        # Step 2: JSON-mode round trip — the contract every feature uses.
        error = await _json_mode_call(client, model_id)
        if error is None:
            print(f"OK generate[{tier}]: {model_id} answered a JSON-mode call")
        else:
            print(f"FAIL generate[{tier}]: {model_id} — {error}")
            exit_code = exit_code or 5

    if exit_code == 0:
        print("SMOKE OK — the key works and both configured models answer in JSON mode")
    else:
        print("SMOKE FAILED — see the FAIL/WARN lines above; update GEMINI_MODEL / "
              "GEMINI_PREMIUM_MODEL to ids this key can use (then config.py defaults "
              "and docs, per the design doc's Step 2)")
    return exit_code


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
