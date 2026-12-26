import os
import hmac
import json
import base64
import hashlib
import secrets
from datetime import datetime, timezone, timedelta
from typing import Optional

from backend.app.core.config import settings

SECRET_KEY = settings.SECRET_KEY
TOKEN_EXPIRE_DAYS = 30


def hash_password(password: str) -> str:
    """Hash a password using PBKDF2-HMAC-SHA256 with 100,000 iterations and 16-byte salt."""
    salt = secrets.token_bytes(16)
    key = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 100000)
    # Storage format: salt_hex:key_hex
    return f"{salt.hex()}:{key.hex()}"


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a plain password against the stored salt:key hash."""
    try:
        parts = hashed_password.split(":")
        if len(parts) != 2:
            return False
        salt = bytes.fromhex(parts[0])
        expected_key = bytes.fromhex(parts[1])
        actual_key = hashlib.pbkdf2_hmac("sha256", plain_password.encode("utf-8"), salt, 100000)
        return hmac.compare_digest(expected_key, actual_key)
    except Exception:
        return False


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    """Creates a secure URL-safe base64 token with expiration and HMAC-SHA256 signature."""
    payload = data.copy()
    now = datetime.now(timezone.utc)
    if expires_delta:
        expire = now + expires_delta
    else:
        expire = now + timedelta(days=TOKEN_EXPIRE_DAYS)

    payload["exp"] = int(expire.timestamp())
    payload["iat"] = int(now.timestamp())

    payload_json = json.dumps(payload, sort_keys=True).encode("utf-8")
    payload_b64 = base64.urlsafe_b64encode(payload_json).decode("utf-8").rstrip("=")

    sig = hmac.new(SECRET_KEY.encode("utf-8"), payload_b64.encode("utf-8"), hashlib.sha256).digest()
    sig_b64 = base64.urlsafe_b64encode(sig).decode("utf-8").rstrip("=")

    return f"{payload_b64}.{sig_b64}"


def decode_access_token(token: str) -> Optional[dict]:
    """Decodes and validates token signature and expiration."""
    try:
        parts = token.split(".")
        if len(parts) != 2:
            return None

        payload_b64, sig_b64 = parts

        # Verify signature
        expected_sig = hmac.new(SECRET_KEY.encode("utf-8"), payload_b64.encode("utf-8"), hashlib.sha256).digest()
        # Add padding back
        rem = len(sig_b64) % 4
        padded_sig_b64 = sig_b64 + ("=" * ((4 - rem) % 4))
        actual_sig = base64.urlsafe_b64decode(padded_sig_b64)

        if not hmac.compare_digest(expected_sig, actual_sig):
            return None

        # Decode payload
        rem_p = len(payload_b64) % 4
        padded_p_b64 = payload_b64 + ("=" * ((4 - rem_p) % 4))
        payload_data = json.loads(base64.urlsafe_b64decode(padded_p_b64).decode("utf-8"))

        # Check expiration
        exp = payload_data.get("exp")
        if exp and exp < datetime.now(timezone.utc).timestamp():
            return None

        return payload_data
    except Exception:
        return None
