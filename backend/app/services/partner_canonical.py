"""Deterministic keyed fingerprints for validated partner operations."""
from __future__ import annotations

import hashlib
import hmac
import json

from pydantic import BaseModel

from app.config import settings


def canonical_request_fingerprint(operation: str, payload: BaseModel) -> str:
    """Return HMAC-SHA256 over validated values and their operation name."""
    secret = settings.PARTNER_IDEMPOTENCY_HMAC_SECRET
    if not secret:
        raise RuntimeError("PARTNER_IDEMPOTENCY_HMAC_SECRET is not configured")
    canonical = json.dumps(
        {"operation": operation, "payload": payload.model_dump(mode="json")},
        ensure_ascii=False,
        separators=(",", ":"),
        sort_keys=True,
    ).encode("utf-8")
    return hmac.new(secret.encode("utf-8"), canonical, hashlib.sha256).hexdigest()
