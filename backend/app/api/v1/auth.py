import hashlib
import hmac
import json
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode

import httpx
import pyotp
from fastapi import APIRouter, Cookie, Depends, HTTPException, Query, Request, Response, status
from fastapi.responses import RedirectResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import AuthContext, get_current_auth, get_optional_auth
from app.core.config import get_settings
from app.core.database import get_db
from app.core.rate_limit import rate_limit
from app.core.security import (
    create_access_token,
    generate_opaque_token,
    hash_password,
    hash_token,
    verify_password,
    verify_totp_code,
)
from app.models.auth import (
    AuthToken,
    Role,
    RolePermission,
    User,
    UserPreference,
    UserProfile,
    UserRole,
    UserSession,
)
from app.schemas.auth import (
    ForgotPasswordIn,
    LoginRequest,
    RegisterRequest,
    ResetPasswordIn,
    TokenResponse,
    UserOut,
    VerifyEmailIn,
)
from app.services.audit import write_audit_log
from app.services.notification_service import notify_user

router = APIRouter(prefix="/auth", tags=["auth"])


def _build_user_out(user: User, roles: list[str], permissions: list[str]) -> UserOut:
    prefs = user.preferences
    interests = []
    if prefs and prefs.travel_interests_json:
        try:
            interests = json.loads(prefs.travel_interests_json)
        except Exception:
            interests = []
    return UserOut(
        id=user.id,
        email=user.email,
        full_name=user.profile.full_name if user.profile else user.email.split("@")[0],
        avatar_url=user.profile.avatar_url if user.profile else None,
        bio=user.profile.bio if user.profile else None,
        home_country_code=user.profile.home_country_code if user.profile else None,
        home_city=user.profile.home_city if user.profile else None,
        profile_visibility=user.profile.profile_visibility if user.profile else "private",
        roles=sorted(roles),
        permissions=sorted(permissions),
        is_verified=user.is_verified,
        is_active=user.is_active,
        totp_enabled=user.totp_enabled,
        preferred_language=prefs.preferred_language if prefs else "en",
        preferred_currency=prefs.preferred_currency if prefs else "USD",
        unit_system=prefs.unit_system if prefs else "metric",
        travel_interests=interests,
        default_budget_tier=prefs.default_budget_tier if prefs else "moderate",
        default_pace=prefs.default_pace if prefs else "balanced",
        preferred_transportation=prefs.preferred_transportation if prefs else None,
        preferred_accommodation=prefs.preferred_accommodation if prefs else None,
        travel_style=prefs.travel_style if prefs else None,
        allow_location_services=prefs.allow_location_services if prefs else False,
        track_activity=prefs.track_activity if prefs else True,
        created_at=user.created_at,
    )


def _set_auth_cookies(
    response: Response, access_token: str, refresh_token: str, csrf_token: str
) -> None:
    settings = get_settings()
    response.set_cookie(
        key="tripora_access",
        value=access_token,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        path="/",
    )
    response.set_cookie(
        key="tripora_refresh",
        value=refresh_token,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 86400,
        path="/api/v1/auth",
    )
    response.set_cookie(
        key="tripora_csrf",
        value=csrf_token,
        httponly=False,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 86400,
        path="/",
    )


@router.post(
    "/register",
    response_model=TokenResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit("auth_register", max_requests=15, window_seconds=60))],
)
async def register(
    payload: RegisterRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    if not payload.terms_accepted:
        raise HTTPException(status_code=400, detail="You must accept the Terms and Conditions")

    existing = (
        await db.execute(select(User).where(User.email == payload.email.lower()))
    ).scalar_one_or_none()
    if existing:
        raise HTTPException(status_code=409, detail="Email is already registered")

    customer_role = (
        await db.execute(
            select(Role)
            .where(Role.name == "customer")
            .options(selectinload(Role.role_permissions).selectinload(RolePermission.permission))
        )
    ).scalar_one()

    user = User(
        email=payload.email.lower(),
        password_hash=hash_password(payload.password),
        is_active=True,
        is_verified=False,
    )
    db.add(user)
    await db.flush()

    profile = UserProfile(
        user_id=user.id,
        full_name=payload.full_name.strip(),
        home_country_code=(
            payload.country.strip()[:4].upper()
            if payload.country and payload.country.strip()
            else None
        ),
    )
    prefs = UserPreference(user_id=user.id)
    db.add_all([profile, prefs, UserRole(user_id=user.id, role_id=customer_role.id)])
    await db.flush()

    roles = ["customer"]
    permissions = [rp.permission.code for rp in customer_role.role_permissions]

    refresh_raw = generate_opaque_token(32)
    csrf_token = generate_opaque_token(16)
    settings = get_settings()
    db.add(
        UserSession(
            user_id=user.id,
            refresh_token_hash=hash_token(refresh_raw),
            user_agent=request.headers.get("user-agent"),
            ip_address=request.client.host if request.client else None,
            expires_at=datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
        )
    )
    await write_audit_log(
        db, user.id, "auth.register", "user", str(user.id),
        ip_address=request.client.host if request.client else None,
    )
    await db.commit()
    await db.refresh(user, ["profile", "preferences"])

    access_token = create_access_token(str(user.id), roles, permissions)
    _set_auth_cookies(response, access_token, refresh_raw, csrf_token)
    return TokenResponse(
        access_token=access_token,
        csrf_token=csrf_token,
        user=_build_user_out(user, roles, permissions),
    )


@router.post(
    "/login",
    response_model=TokenResponse,
    dependencies=[Depends(rate_limit("auth_login", max_requests=25, window_seconds=60))],
)
async def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(User)
        .where(User.email == payload.email.lower(), User.deleted_at.is_(None))
        .options(
            selectinload(User.profile),
            selectinload(User.preferences),
            selectinload(User.user_roles)
            .selectinload(UserRole.role)
            .selectinload(Role.role_permissions)
            .selectinload(RolePermission.permission),
        )
    )
    user = (await db.execute(stmt)).scalar_one_or_none()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    if not user.is_active or user.is_suspended:
        raise HTTPException(status_code=403, detail="Account is suspended or inactive")

    if user.totp_enabled:
        if not payload.totp_code or not user.totp_secret or not verify_totp_code(user.totp_secret, payload.totp_code):
            raise HTTPException(status_code=401, detail="Valid 2FA verification code required")

    roles = sorted({ur.role.name for ur in user.user_roles})
    permissions = sorted(
        {rp.permission.code for ur in user.user_roles for rp in ur.role.role_permissions}
    )

    refresh_raw = generate_opaque_token(32)
    csrf_token = generate_opaque_token(16)
    settings = get_settings()
    user.last_login_at = datetime.now(timezone.utc)
    db.add(
        UserSession(
            user_id=user.id,
            refresh_token_hash=hash_token(refresh_raw),
            user_agent=request.headers.get("user-agent"),
            ip_address=request.client.host if request.client else None,
            expires_at=datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
        )
    )
    await write_audit_log(
        db, user.id, "auth.login", "user", str(user.id),
        ip_address=request.client.host if request.client else None,
    )
    await db.commit()

    access_token = create_access_token(str(user.id), roles, permissions)
    _set_auth_cookies(response, access_token, refresh_raw, csrf_token)
    return TokenResponse(
        access_token=access_token,
        csrf_token=csrf_token,
        user=_build_user_out(user, roles, permissions),
    )


@router.get("/session")
async def get_session_status(auth: AuthContext | None = Depends(get_optional_auth)):
    """Check current session status without returning 401 for unauthenticated visitors."""
    if not auth:
        return {"authenticated": False, "user": None}
    return {
        "authenticated": True,
        "user": _build_user_out(auth.user, list(auth.roles), list(auth.permissions)),
    }


@router.post("/refresh", response_model=TokenResponse)
async def refresh_session(
    request: Request,
    response: Response,
    refresh_cookie: str | None = Cookie(default=None, alias="tripora_refresh"),
    db: AsyncSession = Depends(get_db),
):
    if not refresh_cookie:
        raise HTTPException(status_code=401, detail="Missing refresh token")
    token_hash = hash_token(refresh_cookie)
    session = (
        await db.execute(
            select(UserSession).where(
                UserSession.refresh_token_hash == token_hash,
                UserSession.revoked_at.is_(None),
            )
        )
    ).scalar_one_or_none()
    now = datetime.now(timezone.utc)
    if not session or session.expires_at.replace(tzinfo=timezone.utc) < now:
        raise HTTPException(status_code=401, detail="Refresh session expired or revoked")

    stmt = (
        select(User)
        .where(User.id == session.user_id, User.deleted_at.is_(None))
        .options(
            selectinload(User.profile),
            selectinload(User.preferences),
            selectinload(User.user_roles)
            .selectinload(UserRole.role)
            .selectinload(Role.role_permissions)
            .selectinload(RolePermission.permission),
        )
    )
    user = (await db.execute(stmt)).scalar_one_or_none()
    if not user or not user.is_active or user.is_suspended:
        raise HTTPException(status_code=403, detail="Account unavailable")

    # Rotate refresh token
    session.revoked_at = now
    new_refresh = generate_opaque_token(32)
    csrf_token = generate_opaque_token(16)
    settings = get_settings()
    db.add(
        UserSession(
            user_id=user.id,
            refresh_token_hash=hash_token(new_refresh),
            user_agent=request.headers.get("user-agent"),
            ip_address=request.client.host if request.client else None,
            expires_at=now + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
        )
    )
    await db.commit()

    roles = sorted({ur.role.name for ur in user.user_roles})
    permissions = sorted(
        {rp.permission.code for ur in user.user_roles for rp in ur.role.role_permissions}
    )
    access_token = create_access_token(str(user.id), roles, permissions)
    _set_auth_cookies(response, access_token, new_refresh, csrf_token)
    return TokenResponse(
        access_token=access_token,
        csrf_token=csrf_token,
        user=_build_user_out(user, roles, permissions),
    )


@router.post("/logout")
async def logout(
    response: Response,
    refresh_cookie: str | None = Cookie(default=None, alias="tripora_refresh"),
    db: AsyncSession = Depends(get_db),
):
    if refresh_cookie:
        token_hash = hash_token(refresh_cookie)
        session = (
            await db.execute(select(UserSession).where(UserSession.refresh_token_hash == token_hash))
        ).scalar_one_or_none()
        if session and session.revoked_at is None:
            session.revoked_at = datetime.now(timezone.utc)
            await db.commit()
    response.delete_cookie("tripora_access", path="/")
    response.delete_cookie("tripora_refresh", path="/api/v1/auth")
    response.delete_cookie("tripora_csrf", path="/")
    return {"ok": True}


@router.post("/2fa/setup")
async def setup_totp(
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    secret = pyotp.random_base32()
    auth.user.totp_secret = secret
    await db.commit()
    uri = pyotp.TOTP(secret).provisioning_uri(name=auth.user.email, issuer_name="Tripora")
    return {"secret": secret, "provisioning_uri": uri}


@router.post("/2fa/verify")
async def enable_totp(
    code: str,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    if not auth.user.totp_secret or not verify_totp_code(auth.user.totp_secret, code):
        raise HTTPException(status_code=400, detail="Invalid verification code")
    auth.user.totp_enabled = True
    await write_audit_log(db, auth.user.id, "auth.2fa_enabled", "user", str(auth.user.id))
    await db.commit()
    return {"totp_enabled": True}


@router.post(
    "/request-verification",
    dependencies=[Depends(rate_limit("auth_verify", max_requests=10, window_seconds=60))],
)
async def request_email_verification(
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    if auth.user.is_verified:
        return {"is_verified": True, "message": "Email is already verified."}
    raw_token = generate_opaque_token(24)
    db.add(
        AuthToken(
            user_id=auth.user.id,
            token_type="email_verification",
            token_hash=hash_token(raw_token),
            expires_at=datetime.now(timezone.utc) + timedelta(hours=24),
        )
    )
    await notify_user(
        db,
        user_id=auth.user.id,
        kind="security",
        title="Verify your Tripora email",
        body="A verification request was triggered for your Tripora account.",
        link_url="/verify-email",
    )
    await db.commit()
    settings = get_settings()
    resp: dict[str, object] = {
        "ok": True,
        "message": "Verification instructions sent.",
    }
    if settings.APP_ENV == "development" and not settings.SMTP_HOST:
        resp["dev_verification_token"] = raw_token
    return resp


@router.post(
    "/verify-email",
    dependencies=[Depends(rate_limit("auth_verify", max_requests=15, window_seconds=60))],
)
async def verify_email(
    payload: VerifyEmailIn | None = None,
    auth: AuthContext | None = Depends(get_optional_auth),
    db: AsyncSession = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    if payload and payload.token:
        tok = (
            await db.execute(
                select(AuthToken).where(
                    AuthToken.token_hash == hash_token(payload.token),
                    AuthToken.token_type == "email_verification",
                    AuthToken.used_at.is_(None),
                )
            )
        ).scalar_one_or_none()
        if not tok or tok.expires_at.replace(tzinfo=timezone.utc) < now:
            raise HTTPException(status_code=400, detail="Verification token invalid or expired")
        target_user = (await db.execute(select(User).where(User.id == tok.user_id))).scalar_one_or_none()
        if not target_user:
            raise HTTPException(status_code=404, detail="User not found")
        tok.used_at = now
        target_user.is_verified = True
        await write_audit_log(db, target_user.id, "auth.email_verified", "user", str(target_user.id))
        await notify_user(
            db,
            user_id=target_user.id,
            kind="security",
            title="Email Verified",
            body="Your Tripora email address has been verified.",
            link_url="/profile",
        )
        await db.commit()
        return {"is_verified": True}

    if not auth:
        raise HTTPException(status_code=401, detail="Verification token or authenticated session required")
    auth.user.is_verified = True
    await write_audit_log(db, auth.user.id, "auth.email_verified", "user", str(auth.user.id))
    await notify_user(
        db,
        user_id=auth.user.id,
        kind="security",
        title="Email Verified",
        body="Your Tripora email address has been verified.",
        link_url="/profile",
    )
    await db.commit()
    return {"is_verified": True}


@router.post(
    "/forgot-password",
    dependencies=[Depends(rate_limit("auth_reset", max_requests=10, window_seconds=60))],
)
async def forgot_password(
    payload: ForgotPasswordIn | None = None,
    email: str | None = None,
    db: AsyncSession = Depends(get_db),
):
    target_email = (payload.email if payload else email or "").strip().lower()
    settings = get_settings()
    resp: dict[str, object] = {
        "ok": True,
        "message": "If an account exists for that email, reset instructions have been queued.",
    }
    if target_email:
        user = (
            await db.execute(
                select(User).where(User.email == target_email, User.deleted_at.is_(None))
            )
        ).scalar_one_or_none()
        if user:
            raw_token = generate_opaque_token(24)
            db.add(
                AuthToken(
                    user_id=user.id,
                    token_type="password_reset",
                    token_hash=hash_token(raw_token),
                    expires_at=datetime.now(timezone.utc) + timedelta(hours=1),
                )
            )
            await write_audit_log(db, user.id, "auth.password_reset_requested", "user", str(user.id))
            await notify_user(
                db,
                user_id=user.id,
                kind="security",
                title="Password Reset Requested",
                body="A password reset was requested for your Tripora account.",
                link_url="/profile",
            )
            await db.commit()
            if settings.APP_ENV == "development" and not settings.SMTP_HOST:
                resp["dev_reset_token"] = raw_token
    return resp


@router.post(
    "/reset-password",
    dependencies=[Depends(rate_limit("auth_reset", max_requests=15, window_seconds=60))],
)
async def reset_password(
    payload: ResetPasswordIn,
    db: AsyncSession = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    tok = (
        await db.execute(
            select(AuthToken).where(
                AuthToken.token_hash == hash_token(payload.token),
                AuthToken.token_type == "password_reset",
                AuthToken.used_at.is_(None),
            )
        )
    ).scalar_one_or_none()
    if not tok or tok.expires_at.replace(tzinfo=timezone.utc) < now:
        raise HTTPException(status_code=400, detail="Password reset token invalid or expired")

    user = (await db.execute(select(User).where(User.id == tok.user_id, User.deleted_at.is_(None)))).scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    user.password_hash = hash_password(payload.new_password)
    tok.used_at = now
    sessions = (
        await db.execute(select(UserSession).where(UserSession.user_id == user.id, UserSession.revoked_at.is_(None)))
    ).scalars().all()
    for s in sessions:
        s.revoked_at = now
    await write_audit_log(db, user.id, "auth.password_reset", "user", str(user.id))
    await notify_user(
        db,
        user_id=user.id,
        kind="security",
        title="Password Changed",
        body="Your Tripora password was reset and all previous sessions were signed out.",
        link_url="/login",
    )
    await db.commit()
    return {"ok": True, "message": "Password has been reset successfully."}


def _sanitize_next_path(next_path: str | None) -> str:
    if not next_path or not next_path.startswith("/") or next_path.startswith("//"):
        return "/dashboard"
    return next_path


def _google_redirect_uri(request: Request) -> str:
    settings = get_settings()
    if (settings.GOOGLE_OAUTH_REDIRECT_URI or "").strip():
        return settings.GOOGLE_OAUTH_REDIRECT_URI.strip()
    return f"{settings.APP_URL.rstrip('/')}/api/v1/auth/google/callback"


def _sign_oauth_state(raw_state: str, next_path: str) -> str:
    settings = get_settings()
    payload = f"{raw_state}|{next_path}"
    sig = hmac.new(settings.CSRF_SECRET.encode(), payload.encode(), hashlib.sha256).hexdigest()
    return f"{payload}|{sig}"


def _verify_oauth_state(cookie_val: str | None, state_param: str) -> str | None:
    if not cookie_val or not state_param:
        return None
    parts = cookie_val.split("|", 2)
    if len(parts) != 3:
        return None
    raw_state, next_path, sig = parts
    if not hmac.compare_digest(raw_state, state_param):
        return None
    settings = get_settings()
    expected = hmac.new(
        settings.CSRF_SECRET.encode(), f"{raw_state}|{next_path}".encode(), hashlib.sha256
    ).hexdigest()
    if not hmac.compare_digest(sig, expected):
        return None
    return _sanitize_next_path(next_path)


@router.get("/google/status")
async def google_oauth_status():
    settings = get_settings()
    enabled = bool(
        (settings.GOOGLE_OAUTH_CLIENT_ID or "").strip()
        and (settings.GOOGLE_OAUTH_CLIENT_SECRET or "").strip()
    )
    return {"enabled": enabled}


@router.get(
    "/google/login",
    dependencies=[Depends(rate_limit("auth_google_login", max_requests=30, window_seconds=60))],
)
async def google_oauth_login(
    request: Request,
    next: str = Query(default="/dashboard", max_length=200),
):
    settings = get_settings()
    client_id = (settings.GOOGLE_OAUTH_CLIENT_ID or "").strip()
    client_secret = (settings.GOOGLE_OAUTH_CLIENT_SECRET or "").strip()
    safe_next = _sanitize_next_path(next)
    if not client_id or not client_secret:
        return RedirectResponse(
            url=f"{settings.APP_URL.rstrip('/')}/login?error=google_not_configured",
            status_code=302,
        )

    raw_state = generate_opaque_token(24)
    params = urlencode(
        {
            "client_id": client_id,
            "redirect_uri": _google_redirect_uri(request),
            "response_type": "code",
            "scope": "openid email profile",
            "state": raw_state,
            "prompt": "select_account",
        }
    )
    resp = RedirectResponse(
        url=f"https://accounts.google.com/o/oauth2/v2/auth?{params}",
        status_code=302,
    )
    resp.set_cookie(
        key="tripora_oauth_state",
        value=_sign_oauth_state(raw_state, safe_next),
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite="lax",
        max_age=600,
        path="/",
    )
    return resp


@router.get(
    "/google/callback",
    dependencies=[Depends(rate_limit("auth_google_callback", max_requests=30, window_seconds=60))],
)
async def google_oauth_callback(
    request: Request,
    code: str | None = None,
    state: str | None = None,
    error: str | None = None,
    oauth_cookie: str | None = Cookie(default=None, alias="tripora_oauth_state"),
    db: AsyncSession = Depends(get_db),
):
    settings = get_settings()
    login_base = f"{settings.APP_URL.rstrip('/')}/login"

    if error or not code or not state:
        return RedirectResponse(url=f"{login_base}?error=google_cancelled", status_code=302)

    safe_next = _verify_oauth_state(oauth_cookie, state)
    if not safe_next:
        return RedirectResponse(url=f"{login_base}?error=google_invalid_state", status_code=302)

    client_id = (settings.GOOGLE_OAUTH_CLIENT_ID or "").strip()
    client_secret = (settings.GOOGLE_OAUTH_CLIENT_SECRET or "").strip()
    if not client_id or not client_secret:
        return RedirectResponse(url=f"{login_base}?error=google_not_configured", status_code=302)

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            token_res = await client.post(
                "https://oauth2.googleapis.com/token",
                data={
                    "code": code,
                    "client_id": client_id,
                    "client_secret": client_secret,
                    "redirect_uri": _google_redirect_uri(request),
                    "grant_type": "authorization_code",
                },
            )
            if token_res.status_code != 200:
                return RedirectResponse(url=f"{login_base}?error=google_token_failed", status_code=302)
            google_access = token_res.json().get("access_token")
            if not google_access:
                return RedirectResponse(url=f"{login_base}?error=google_token_failed", status_code=302)

            userinfo_res = await client.get(
                "https://openidconnect.googleapis.com/v1/userinfo",
                headers={"Authorization": f"Bearer {google_access}"},
            )
            if userinfo_res.status_code != 200:
                return RedirectResponse(url=f"{login_base}?error=google_profile_failed", status_code=302)
            profile_data = userinfo_res.json()
    except httpx.HTTPError:
        return RedirectResponse(url=f"{login_base}?error=google_network_error", status_code=302)

    email = (profile_data.get("email") or "").strip().lower()
    email_verified = bool(profile_data.get("email_verified"))
    if not email or not email_verified:
        return RedirectResponse(url=f"{login_base}?error=google_unverified_email", status_code=302)

    full_name = (profile_data.get("name") or email.split("@")[0]).strip()[:120]
    avatar_url = (profile_data.get("picture") or "").strip()[:500] or None

    stmt = (
        select(User)
        .where(User.email == email, User.deleted_at.is_(None))
        .options(
            selectinload(User.profile),
            selectinload(User.preferences),
            selectinload(User.user_roles)
            .selectinload(UserRole.role)
            .selectinload(Role.role_permissions)
            .selectinload(RolePermission.permission),
        )
    )
    user = (await db.execute(stmt)).scalar_one_or_none()

    if user is None:
        user = User(
            email=email,
            password_hash=hash_password(generate_opaque_token(32)),
            is_active=True,
            is_verified=True,
        )
        db.add(user)
        await db.flush()
        db.add(UserProfile(user_id=user.id, full_name=full_name, avatar_url=avatar_url))
        db.add(UserPreference(user_id=user.id, preferred_currency="INR"))
        traveler_role = (await db.execute(select(Role).where(Role.name == "traveler"))).scalar_one_or_none()
        if traveler_role:
            db.add(UserRole(user_id=user.id, role_id=traveler_role.id))
        await db.flush()
        user = (await db.execute(stmt)).scalar_one()
    else:
        if not user.is_active or user.is_suspended:
            return RedirectResponse(url=f"{login_base}?error=account_suspended", status_code=302)
        if not user.is_verified:
            user.is_verified = True
        if user.profile and not user.profile.avatar_url and avatar_url:
            user.profile.avatar_url = avatar_url

    roles = sorted({ur.role.name for ur in user.user_roles})
    permissions = sorted(
        {rp.permission.code for ur in user.user_roles for rp in ur.role.role_permissions}
    )

    refresh_raw = generate_opaque_token(32)
    csrf_token = generate_opaque_token(16)
    user.last_login_at = datetime.now(timezone.utc)
    db.add(
        UserSession(
            user_id=user.id,
            refresh_token_hash=hash_token(refresh_raw),
            user_agent=request.headers.get("user-agent"),
            ip_address=request.client.host if request.client else None,
            expires_at=datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
        )
    )
    await write_audit_log(
        db, user.id, "auth.google_login", "user", str(user.id),
        ip_address=request.client.host if request.client else None,
    )
    await db.commit()

    access_token = create_access_token(str(user.id), roles, permissions)
    redirect = RedirectResponse(url=f"{settings.APP_URL.rstrip('/')}{safe_next}", status_code=302)
    _set_auth_cookies(redirect, access_token, refresh_raw, csrf_token)
    redirect.delete_cookie("tripora_oauth_state", path="/")
    return redirect
