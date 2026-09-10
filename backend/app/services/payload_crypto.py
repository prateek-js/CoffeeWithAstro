"""
AES-256-GCM encryption for chart payloads sent to web/mobile clients.

Wire format (identical to the browser WebCrypto and RN @noble/ciphers
implementations that decrypt this on the other end):

    nonce (12 bytes) || ciphertext_with_tag

AESGCM appends its 16-byte auth tag to the ciphertext by default, matching
WebCrypto's and noble's default behavior — no custom framing beyond
prepending the nonce is needed.
"""
from __future__ import annotations

import base64
import binascii
import json
import os

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from app.config import settings

_NONCE_LENGTH = 12
_KEY_LENGTH = 32


def _get_key() -> bytes:
    raw = settings.CHART_PAYLOAD_KEY
    try:
        key = base64.b64decode(raw, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise RuntimeError(
            "CHART_PAYLOAD_KEY is not valid base64. Generate one with: "
            'python -c "import secrets,base64;print(base64.b64encode('
            'secrets.token_bytes(32)).decode())"'
        ) from exc
    if len(key) != _KEY_LENGTH:
        raise RuntimeError(
            f"CHART_PAYLOAD_KEY must decode to exactly {_KEY_LENGTH} bytes, "
            f"got {len(key)}."
        )
    return key


def encrypt_payload(data: dict, aad: bytes) -> bytes:
    """Encrypt ``data`` as JSON, bound to ``aad`` (the kundli_id)."""
    plaintext = json.dumps(data, default=str).encode("utf-8")
    nonce = os.urandom(_NONCE_LENGTH)
    ciphertext = AESGCM(_get_key()).encrypt(nonce, plaintext, aad)
    return nonce + ciphertext


def decrypt_payload(blob: bytes, aad: bytes) -> dict:
    """Inverse of ``encrypt_payload``. Used by tests to assert on the JSON
    body of an encrypted chart response without a real client-side decrypt."""
    nonce, ciphertext = blob[:_NONCE_LENGTH], blob[_NONCE_LENGTH:]
    plaintext = AESGCM(_get_key()).decrypt(nonce, ciphertext, aad)
    return json.loads(plaintext)
