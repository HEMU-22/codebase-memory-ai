import base64
import hashlib
import hmac
import json
import time
from typing import Any, Dict, Optional
import httpx
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec, padding, rsa
from cryptography.hazmat.primitives.asymmetric.utils import encode_dss_signature

from backend.app.core.config import settings
from backend.app.core.logging import logger

_JWKS_CACHE: Dict[str, Any] = {"url": None, "keys": [], "fetched_at": 0.0}
_JWKS_TTL_SECONDS = 600.0


def _b64url_decode(segment: str) -> bytes:
    rem = len(segment) % 4
    if rem:
        segment += "=" * (4 - rem)
    return base64.urlsafe_b64decode(segment.encode("utf-8"))


def _int_from_b64url(val: str) -> int:
    return int.from_bytes(_b64url_decode(val), byteorder="big")


def set_jwks_cache_for_testing(keys: list[dict], supabase_url: str) -> None:
    """Test helper to inject JWK public keys without network calls."""
    _JWKS_CACHE["url"] = supabase_url.rstrip("/")
    _JWKS_CACHE["keys"] = keys
    _JWKS_CACHE["fetched_at"] = time.time()


def clear_jwks_cache() -> None:
    _JWKS_CACHE["url"] = None
    _JWKS_CACHE["keys"] = []
    _JWKS_CACHE["fetched_at"] = 0.0


def _fetch_jwks(supabase_url: str) -> list[dict]:
    base = supabase_url.rstrip("/")
    now = time.time()
    if _JWKS_CACHE["url"] == base and (now - _JWKS_CACHE["fetched_at"]) < _JWKS_TTL_SECONDS and _JWKS_CACHE["keys"]:
        return _JWKS_CACHE["keys"]

    jwks_url = f"{base}/auth/v1/.well-known/jwks.json"
    try:
        resp = httpx.get(jwks_url, timeout=5.0)
        resp.raise_for_status()
        keys = resp.json().get("keys") or []
        _JWKS_CACHE["url"] = base
        _JWKS_CACHE["keys"] = keys
        _JWKS_CACHE["fetched_at"] = now
        return keys
    except Exception as exc:
        logger.warning(f"Failed fetching Supabase JWKS from {jwks_url}: {exc}")
        return _JWKS_CACHE["keys"] if _JWKS_CACHE["url"] == base else []


def _verify_jwk_signature(jwk: dict, alg: str, signing_input: bytes, signature: bytes) -> bool:
    kty = jwk.get("kty")
    try:
        if kty == "RSA" and alg == "RS256":
            pub = rsa.RSAPublicNumbers(_int_from_b64url(jwk["e"]), _int_from_b64url(jwk["n"])).public_key()
            pub.verify(signature, signing_input, padding.PKCS1v15(), hashes.SHA256())
            return True
        if kty == "EC" and alg == "ES256" and jwk.get("crv") == "P-256":
            pub = ec.EllipticCurvePublicNumbers(
                _int_from_b64url(jwk["x"]),
                _int_from_b64url(jwk["y"]),
                ec.SECP256R1(),
            ).public_key()
            # JWS ES256 signature is raw R||S (64 bytes); convert to DER for cryptography
            if len(signature) != 64:
                return False
            r = int.from_bytes(signature[:32], "big")
            s = int.from_bytes(signature[32:], "big")
            der_sig = encode_dss_signature(r, s)
            pub.verify(der_sig, signing_input, ec.ECDSA(hashes.SHA256()))
            return True
    except (InvalidSignature, KeyError, ValueError):
        return False
    return False


def verify_supabase_jwt(token: str) -> Optional[Dict[str, Any]]:
    """Verifies a Supabase Auth JWT via JWKS (RS256/ES256) or HS256 secret.

    Enforces issuer, audience, and expiration. Never uses user_metadata for authorization.
    """
    supabase_url = (settings.SUPABASE_URL or "").strip().rstrip("/")
    if not supabase_url:
        return None

    parts = token.split(".")
    if len(parts) != 3:
        return None

    header_b64, payload_b64, sig_b64 = parts
    try:
        header = json.loads(_b64url_decode(header_b64).decode("utf-8"))
        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
        signature = _b64url_decode(sig_b64)
    except Exception:
        return None

    alg = str(header.get("alg", ""))
    kid = header.get("kid")
    signing_input = f"{header_b64}.{payload_b64}".encode("utf-8")

    verified = False
    if alg == "HS256" and settings.SUPABASE_JWT_SECRET:
        expected = hmac.new(settings.SUPABASE_JWT_SECRET.encode("utf-8"), signing_input, hashlib.sha256).digest()
        verified = hmac.compare_digest(expected, signature)
    elif alg in ("RS256", "ES256"):
        keys = _fetch_jwks(supabase_url)
        candidates = [k for k in keys if not kid or k.get("kid") == kid] or keys
        for jwk in candidates:
            if _verify_jwk_signature(jwk, alg, signing_input, signature):
                verified = True
                break

    if not verified:
        return None

    # Validate standard claims
    now = time.time()
    exp = payload.get("exp")
    if not isinstance(exp, (int, float)) or exp < now:
        return None

    expected_iss = f"{supabase_url}/auth/v1"
    if payload.get("iss") != expected_iss:
        return None

    aud = payload.get("aud")
    expected_aud = settings.SUPABASE_JWT_AUDIENCE
    if isinstance(aud, list):
        if expected_aud not in aud:
            return None
    elif aud != expected_aud:
        return None

    sub = payload.get("sub")
    if not sub or not isinstance(sub, str):
        return None

    return {
        "sub": sub,
        "email": str(payload.get("email") or f"{sub}@supabase.local").lower(),
        "role": payload.get("role", "authenticated"),
        "provider": "supabase",
    }
