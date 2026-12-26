import base64
import json
import time
import uuid
import pytest
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import padding, rsa
from fastapi.testclient import TestClient

from backend.app.core.config import settings
from backend.app.core.supabase_auth import clear_jwks_cache, set_jwks_cache_for_testing
from backend.app.db.session import init_db
from backend.app.main import app

init_db()
client = TestClient(app)

TEST_SUPABASE_URL = "https://wwxbjglxcpootdmvxswx.supabase.co"


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode("utf-8").rstrip("=")


def _int_to_b64url(n: int) -> str:
    length = (n.bit_length() + 7) // 8
    return _b64url(n.to_bytes(length, "big"))


def _make_rsa_keypair():
    priv = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    pub_nums = priv.public_key().public_numbers()
    jwk = {
        "kty": "RSA",
        "kid": "test-kid-1",
        "use": "sig",
        "alg": "RS256",
        "n": _int_to_b64url(pub_nums.n),
        "e": _int_to_b64url(pub_nums.e),
    }
    return priv, jwk


def _sign_jwt(priv, payload: dict, kid: str = "test-kid-1") -> str:
    header = {"alg": "RS256", "typ": "JWT", "kid": kid}
    h_b64 = _b64url(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    p_b64 = _b64url(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{h_b64}.{p_b64}".encode("utf-8")
    sig = priv.sign(signing_input, padding.PKCS1v15(), hashes.SHA256())
    return f"{h_b64}.{p_b64}.{_b64url(sig)}"


@pytest.fixture
def supabase_jwks(monkeypatch):
    priv, jwk = _make_rsa_keypair()
    monkeypatch.setattr(settings, "SUPABASE_URL", TEST_SUPABASE_URL)
    set_jwks_cache_for_testing([jwk], TEST_SUPABASE_URL)
    yield priv
    clear_jwks_cache()


def test_supabase_jwt_valid_provisions_and_authenticates_user(supabase_jwks):
    sub = str(uuid.uuid4())
    email = f"supa_{sub[:8]}@example.com"
    tok = _sign_jwt(
        supabase_jwks,
        {
            "sub": sub,
            "email": email,
            "aud": "authenticated",
            "iss": f"{TEST_SUPABASE_URL}/auth/v1",
            "exp": int(time.time()) + 3600,
            "role": "authenticated",
        },
    )
    res = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {tok}"})
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["id"] == sub
    assert body["email"] == email


def test_supabase_jwt_rejects_expired_wrong_iss_wrong_aud_and_tampered(supabase_jwks):
    base = {
        "sub": str(uuid.uuid4()),
        "email": "bad@example.com",
        "aud": "authenticated",
        "iss": f"{TEST_SUPABASE_URL}/auth/v1",
        "exp": int(time.time()) + 3600,
    }
    expired = _sign_jwt(supabase_jwks, {**base, "exp": int(time.time()) - 10})
    wrong_iss = _sign_jwt(supabase_jwks, {**base, "iss": "https://evil.example.com/auth/v1"})
    wrong_aud = _sign_jwt(supabase_jwks, {**base, "aud": "anon"})
    valid = _sign_jwt(supabase_jwks, base)
    tampered = valid[:-4] + ("AAAA" if not valid.endswith("AAAA") else "BBBB")

    for bad_tok in (expired, wrong_iss, wrong_aud, tampered):
        res = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {bad_tok}"})
        assert res.status_code == 401


def test_supabase_two_account_isolation(supabase_jwks):
    sub_a = str(uuid.uuid4())
    sub_b = str(uuid.uuid4())
    tok_a = _sign_jwt(
        supabase_jwks,
        {
            "sub": sub_a,
            "email": f"a_{sub_a[:8]}@example.com",
            "aud": "authenticated",
            "iss": f"{TEST_SUPABASE_URL}/auth/v1",
            "exp": int(time.time()) + 3600,
        },
    )
    tok_b = _sign_jwt(
        supabase_jwks,
        {
            "sub": sub_b,
            "email": f"b_{sub_b[:8]}@example.com",
            "aud": "authenticated",
            "iss": f"{TEST_SUPABASE_URL}/auth/v1",
            "exp": int(time.time()) + 3600,
        },
    )
    res_a = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {tok_a}"})
    res_b = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {tok_b}"})
    assert res_a.status_code == 200 and res_b.status_code == 200
    assert res_a.json()["id"] != res_b.json()["id"]

    # Deleting account A must not affect account B
    del_a = client.delete("/api/v1/auth/me", headers={"Authorization": f"Bearer {tok_a}"})
    assert del_a.status_code == 200
    still_b = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {tok_b}"})
    assert still_b.status_code == 200
    assert still_b.json()["id"] == sub_b
