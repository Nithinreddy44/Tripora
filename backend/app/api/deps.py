import uuid
from dataclasses import dataclass

import jwt
from fastapi import Cookie, Depends, Header, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.security import decode_access_token
from app.models.auth import Role, RolePermission, User, UserRole


@dataclass
class AuthContext:
    user: User
    roles: set[str]
    permissions: set[str]


async def _load_user_context(db: AsyncSession, user_id: uuid.UUID) -> AuthContext | None:
    stmt = (
        select(User)
        .where(User.id == user_id, User.deleted_at.is_(None))
        .options(
            selectinload(User.profile),
            selectinload(User.preferences),
            selectinload(User.user_roles)
            .selectinload(UserRole.role)
            .selectinload(Role.role_permissions)
            .selectinload(RolePermission.permission),
        )
    )
    result = await db.execute(stmt)
    user = result.scalar_one_or_none()
    if user is None or not user.is_active or user.is_suspended:
        return None

    roles: set[str] = set()
    permissions: set[str] = set()
    for ur in user.user_roles:
        roles.add(ur.role.name)
        for rp in ur.role.role_permissions:
            permissions.add(rp.permission.code)
    return AuthContext(user=user, roles=roles, permissions=permissions)


def _extract_bearer_or_cookie(
    authorization: str | None = Header(default=None),
    access_cookie: str | None = Cookie(default=None, alias="tripora_access"),
) -> str | None:
    if authorization and authorization.lower().startswith("bearer "):
        return authorization[7:].strip()
    return access_cookie


async def get_optional_auth(
    request: Request,
    db: AsyncSession = Depends(get_db),
    token: str | None = Depends(_extract_bearer_or_cookie),
) -> AuthContext | None:
    if not token:
        return None
    try:
        payload = decode_access_token(token)
        user_id = uuid.UUID(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        return None
    return await _load_user_context(db, user_id)


async def get_current_auth(
    auth: AuthContext | None = Depends(get_optional_auth),
) -> AuthContext:
    if auth is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
        )
    return auth


def require_roles(*allowed_roles: str):
    async def dependency(auth: AuthContext = Depends(get_current_auth)) -> AuthContext:
        if "super_admin" in auth.roles:
            return auth
        if not auth.roles.intersection(allowed_roles):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient role permissions",
            )
        return auth

    return dependency


def require_permissions(*required_perms: str):
    async def dependency(auth: AuthContext = Depends(get_current_auth)) -> AuthContext:
        if "super_admin" in auth.roles:
            return auth
        if not set(required_perms).issubset(auth.permissions):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Missing required permission",
            )
        return auth

    return dependency
