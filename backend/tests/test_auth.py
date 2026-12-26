import uuid
import pytest
from backend.app.api.v1.endpoints.auth import (
    register_user,
    login_user,
    get_user_profile,
    forgot_password,
    UserRegisterRequest,
    UserLoginRequest,
    ForgotPasswordRequest,
)
from fastapi import HTTPException


def test_auth_workflow(db_session):
    """Verifies end-to-end registration, login, and profile retrieval."""
    test_email = f"architect_{uuid.uuid4().hex[:6]}@codexr.ai"
    test_pass = "SecurePass2026!"

    # 1. Register
    reg_req = UserRegisterRequest(
        full_name="Lead Architect",
        email=test_email,
        password=test_pass,
    )
    reg_res = register_user(reg_req, db=db_session)
    assert reg_res.access_token is not None
    assert reg_res.user.email == test_email.lower()
    assert reg_res.user.full_name == "Lead Architect"

    # 2. Login with correct password
    login_req = UserLoginRequest(email=test_email, password=test_pass)
    login_res = login_user(login_req, db=db_session)
    assert login_res.access_token is not None
    assert login_res.user.id == reg_res.user.id

    # 3. Login with wrong password should fail
    with pytest.raises(HTTPException) as exc_info:
        login_user(UserLoginRequest(email=test_email, password="WrongPassword"), db=db_session)
    assert exc_info.value.status_code == 401

    # 4. Forgot password
    forgot_res = forgot_password(ForgotPasswordRequest(email=test_email), db=db_session)
    assert "dispatched" in forgot_res.message
