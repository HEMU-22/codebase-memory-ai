import os
import shutil
import uuid
from fastapi import APIRouter, Depends, HTTPException, Header
from sqlalchemy.orm import Session
from backend.app.core.config import settings
from backend.app.db.session import get_db
from backend.app.models.entities.user import User
from backend.app.models.entities.project import Project
from backend.app.models.entities.provider_key import ProviderKey
from backend.app.models.entities.ai_usage import AIUsageEvent
from backend.app.models.schemas.auth import (
    UserRegisterRequest,
    UserLoginRequest,
    UserResponse,
    AuthTokenResponse,
    ForgotPasswordRequest,
    ForgotPasswordResponse,
)
from backend.app.core.security import (
    hash_password,
    verify_password,
    create_access_token,
    decode_access_token,
)
from backend.app.core.supabase_auth import verify_supabase_jwt

router = APIRouter()


def get_current_user(
    authorization: str = Header(None),
    db: Session = Depends(get_db),
) -> User:
    """Dependency extracting user from Authorization Bearer header (local token or Supabase JWT)."""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Authentication token required")

    token = authorization.split(" ", 1)[1].strip()
    is_jwt = token.count(".") == 2

    if is_jwt:
        payload = verify_supabase_jwt(token)
        if not payload or "sub" not in payload:
            raise HTTPException(status_code=401, detail="Invalid or expired Supabase token")
        user = db.query(User).filter(User.id == payload["sub"]).first()
        if not user:
            email = payload.get("email") or f"{payload['sub']}@supabase.local"
            user = User(
                id=payload["sub"],
                email=email,
                full_name=email.split("@")[0],
                hashed_password="supabase-external-auth",
                is_active=True,
            )
            db.add(user)
            db.commit()
            db.refresh(user)
        return user

    payload = decode_access_token(token)
    if not payload or "sub" not in payload:
        raise HTTPException(status_code=401, detail="Invalid or expired token")

    user = db.query(User).filter(User.id == payload["sub"]).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user


@router.post("/register", response_model=AuthTokenResponse)
def register_user(payload: UserRegisterRequest, db: Session = Depends(get_db)):
    """Registers a new user with secure password hashing."""
    existing = db.query(User).filter(User.email == payload.email.lower()).first()
    if existing:
        raise HTTPException(status_code=400, detail="An account with this email already exists")

    user = User(
        id=str(uuid.uuid4()),
        email=payload.email.lower().strip(),
        full_name=payload.full_name.strip(),
        hashed_password=hash_password(payload.password),
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token({"sub": user.id, "email": user.email})
    return AuthTokenResponse(
        access_token=token,
        token_type="bearer",
        user=UserResponse(
            id=user.id,
            email=user.email,
            full_name=user.full_name,
            is_active=user.is_active,
            created_at=user.created_at,
        ),
    )


@router.post("/login", response_model=AuthTokenResponse)
def login_user(payload: UserLoginRequest, db: Session = Depends(get_db)):
    """Authenticates user and returns JWT token."""
    user = db.query(User).filter(User.email == payload.email.lower().strip()).first()
    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    if not user.is_active:
        raise HTTPException(status_code=403, detail="User account is deactivated")

    token = create_access_token({"sub": user.id, "email": user.email})
    return AuthTokenResponse(
        access_token=token,
        token_type="bearer",
        user=UserResponse(
            id=user.id,
            email=user.email,
            full_name=user.full_name,
            is_active=user.is_active,
            created_at=user.created_at,
        ),
    )


@router.get("/me", response_model=UserResponse)
def get_user_profile(user: User = Depends(get_current_user)):
    """Returns the profile of the currently logged-in user."""
    return UserResponse(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        is_active=user.is_active,
        created_at=user.created_at,
    )


@router.delete("/me")
def delete_current_user_account(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Permanently deletes the authenticated user's account, projects, uploads, keys, and usage rows."""
    user_projects = db.query(Project).filter(Project.owner_id == user.id).all()
    projects_removed = len(user_projects)
    for proj in user_projects:
        for folder in (
            os.path.join(settings.UPLOAD_DIR, proj.id),
            os.path.join(settings.UPLOAD_DIR, "workspaces", proj.id),
        ):
            if os.path.isdir(folder):
                shutil.rmtree(folder, ignore_errors=True)
        db.delete(proj)

    keys_removed = db.query(ProviderKey).filter(ProviderKey.user_id == user.id).delete(synchronize_session=False)
    usage_removed = db.query(AIUsageEvent).filter(AIUsageEvent.user_id == user.id).delete(synchronize_session=False)
    db.delete(user)
    db.commit()

    return {
        "deleted": True,
        "projects_removed": projects_removed,
        "keys_removed": int(keys_removed or 0),
        "usage_events_removed": int(usage_removed or 0),
    }


@router.post("/forgot-password", response_model=ForgotPasswordResponse)
def forgot_password(payload: ForgotPasswordRequest, db: Session = Depends(get_db)):
    """Handles password reset request."""
    user = db.query(User).filter(User.email == payload.email.lower().strip()).first()
    # Always return a generic success message to prevent user enumeration attacks
    if not user:
        return ForgotPasswordResponse(
            message="If an account exists with this email, a reset verification code has been dispatched."
        )

    # In production with SMTP, send email; in local dev, provide token
    reset_token = create_access_token({"sub": user.id, "action": "reset_password"})
    return ForgotPasswordResponse(
        message="If an account exists with this email, a reset verification code has been dispatched.",
        reset_token=reset_token[:12] + "...",
    )
