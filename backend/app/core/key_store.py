import os
from typing import Dict, List, Optional
from cryptography.fernet import Fernet, InvalidToken
from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.core.logging import logger
from backend.app.models.entities.provider_key import ProviderKey

# Providers that support API keys in the BYOK vault
BYOK_SUPPORTED_PROVIDERS: List[str] = [
    "openai",
    "anthropic",
    "gemini",
    "groq",
    "openrouter",
    "mistral",
    "local_bridge",
]

# Mapping from provider ID to environment variable fallback in Settings
ENV_KEY_MAP: Dict[str, str] = {
    "openai": "OPENAI_API_KEY",
    "anthropic": "ANTHROPIC_API_KEY",
    "gemini": "GEMINI_API_KEY",
    "groq": "GROQ_API_KEY",
    "openrouter": "OPENROUTER_API_KEY",
    "mistral": "MISTRAL_API_KEY",
}

_MASTER_KEY_FILE = os.path.abspath(
    os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), ".byok_master.key")
)

_fernet_instance: Optional[Fernet] = None


def _get_fernet() -> Fernet:
    """Returns a Fernet cipher seeded from BYOK_MASTER_KEY or a local gitignored keyfile."""
    global _fernet_instance
    if _fernet_instance is not None:
        return _fernet_instance

    env_key = (settings.BYOK_MASTER_KEY or os.getenv("BYOK_MASTER_KEY") or "").strip()
    if env_key:
        _fernet_instance = Fernet(env_key.encode("utf-8"))
        return _fernet_instance

    if os.path.exists(_MASTER_KEY_FILE):
        with open(_MASTER_KEY_FILE, "rb") as fp:
            key_bytes = fp.read().strip()
        _fernet_instance = Fernet(key_bytes)
        return _fernet_instance

    key_bytes = Fernet.generate_key()
    os.makedirs(os.path.dirname(_MASTER_KEY_FILE), exist_ok=True)
    with open(_MASTER_KEY_FILE, "wb") as fp:
        fp.write(key_bytes)
    try:
        os.chmod(_MASTER_KEY_FILE, 0o600)
    except OSError:
        pass
    logger.info("Generated local Fernet master key file for BYOK vault.")
    _fernet_instance = Fernet(key_bytes)
    return _fernet_instance


def reset_fernet_cache() -> None:
    """Helper for tests that swap BYOK_MASTER_KEY."""
    global _fernet_instance
    _fernet_instance = None


def encrypt_secret(plaintext: str) -> str:
    return _get_fernet().encrypt(plaintext.encode("utf-8")).decode("utf-8")


def decrypt_secret(ciphertext: str) -> Optional[str]:
    try:
        return _get_fernet().decrypt(ciphertext.encode("utf-8")).decode("utf-8")
    except InvalidToken:
        logger.warning("Stored BYOK key could not be decrypted (master key mismatch or corrupted token).")
        return None
    except Exception:
        logger.warning("Unexpected error decrypting BYOK key.")
        return None


def _get_env_key(provider: str) -> Optional[str]:
    attr = ENV_KEY_MAP.get(provider)
    if not attr:
        return None
    val = getattr(settings, attr, None)
    return val.strip() if isinstance(val, str) and val.strip() else None


def _find_record(db: Session, provider: str, user_id: Optional[str]) -> Optional[ProviderKey]:
    if user_id:
        rec = (
            db.query(ProviderKey)
            .filter(ProviderKey.user_id == user_id, ProviderKey.provider == provider)
            .first()
        )
        if rec:
            return rec
    return (
        db.query(ProviderKey)
        .filter(ProviderKey.user_id.is_(None), ProviderKey.provider == provider)
        .first()
    )


def save_provider_key(
    db: Session,
    provider: str,
    api_key: str,
    default_model: Optional[str] = None,
    user_id: Optional[str] = None,
) -> ProviderKey:
    """Encrypts and upserts a provider API key. Never logs or returns plaintext."""
    prov = provider.lower().strip()
    encrypted = encrypt_secret(api_key.strip())

    rec = (
        db.query(ProviderKey)
        .filter(
            ProviderKey.user_id == user_id if user_id is not None else ProviderKey.user_id.is_(None),
            ProviderKey.provider == prov,
        )
        .first()
    )
    if rec:
        rec.encrypted_key = encrypted
        if default_model is not None:
            rec.default_model = default_model.strip() or None
    else:
        rec = ProviderKey(
            user_id=user_id,
            provider=prov,
            encrypted_key=encrypted,
            default_model=default_model.strip() if default_model else None,
        )
        db.add(rec)

    db.commit()
    db.refresh(rec)
    logger.info(f"Saved encrypted BYOK key for provider '{prov}'.")
    return rec


def delete_provider_key(db: Session, provider: str, user_id: Optional[str] = None) -> bool:
    """Deletes a stored BYOK key (preserves default flag reset cleanly)."""
    prov = provider.lower().strip()
    rec = (
        db.query(ProviderKey)
        .filter(
            ProviderKey.user_id == user_id if user_id is not None else ProviderKey.user_id.is_(None),
            ProviderKey.provider == prov,
        )
        .first()
    )
    if not rec:
        return False

    if rec.is_default:
        rec.encrypted_key = None
        db.commit()
    else:
        db.delete(rec)
        db.commit()
    logger.info(f"Deleted BYOK key for provider '{prov}'.")
    return True


def resolve_provider_api_key(
    provider: str,
    db: Optional[Session] = None,
    user_id: Optional[str] = None,
) -> Optional[str]:
    """Resolves plaintext API key in-memory only: user BYOK -> workspace BYOK -> .env."""
    prov = provider.lower().strip()
    if db is not None:
        rec = _find_record(db, prov, user_id)
        if rec and rec.encrypted_key:
            dec = decrypt_secret(rec.encrypted_key)
            if dec:
                return dec
    return _get_env_key(prov)


def resolve_provider_model(
    provider: str,
    db: Optional[Session] = None,
    user_id: Optional[str] = None,
) -> Optional[str]:
    prov = provider.lower().strip()
    if db is not None:
        rec = _find_record(db, prov, user_id)
        if rec and rec.default_model:
            return rec.default_model
    return None


def set_default_provider(db: Session, provider: str, user_id: Optional[str] = None) -> str:
    """Persists the default LLM provider preference."""
    prov = provider.lower().strip()
    scope_filter = (
        ProviderKey.user_id == user_id if user_id is not None else ProviderKey.user_id.is_(None)
    )
    rows = db.query(ProviderKey).filter(scope_filter).all()
    found = None
    for row in rows:
        row.is_default = row.provider == prov
        if row.provider == prov:
            found = row
    if not found:
        found = ProviderKey(user_id=user_id, provider=prov, encrypted_key=None, is_default=True)
        db.add(found)
    db.commit()
    return prov


def get_default_provider(db: Optional[Session] = None, user_id: Optional[str] = None) -> str:
    """Returns persisted default provider for user/workspace or falls back to settings."""
    if db is not None:
        if user_id:
            rec = (
                db.query(ProviderKey)
                .filter(ProviderKey.user_id == user_id, ProviderKey.is_default.is_(True))
                .first()
            )
            if rec:
                return rec.provider
        rec = (
            db.query(ProviderKey)
            .filter(ProviderKey.user_id.is_(None), ProviderKey.is_default.is_(True))
            .first()
        )
        if rec:
            return rec.provider
    return settings.DEFAULT_LLM_PROVIDER


def list_key_statuses(db: Session, user_id: Optional[str] = None) -> List[Dict]:
    """Returns boolean-only key configuration status. NEVER returns keys or key prefixes."""
    statuses: List[Dict] = []
    default_prov = get_default_provider(db, user_id)
    for prov in BYOK_SUPPORTED_PROVIDERS:
        rec = _find_record(db, prov, user_id)
        byok_ok = False
        needs_reentry = False
        if rec and rec.encrypted_key:
            dec = decrypt_secret(rec.encrypted_key)
            if dec:
                byok_ok = True
            else:
                needs_reentry = True

        env_ok = _get_env_key(prov) is not None
        if byok_ok:
            source = "byok"
            configured = True
        elif env_ok:
            source = "env"
            configured = True
        elif prov == "local_bridge" and (settings.LOCAL_BRIDGE_URL or "").strip():
            source = "env"
            configured = True
        else:
            source = "none"
            configured = False

        statuses.append(
            {
                "provider": prov,
                "configured": configured,
                "source": source,
                "needs_reentry": needs_reentry,
                "default_model": rec.default_model if rec else None,
                "is_default": default_prov == prov,
            }
        )
    return statuses
