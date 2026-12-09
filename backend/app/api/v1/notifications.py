"""Phase 7 In-App Notifications & Notification Preferences API."""

import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import AuthContext, get_current_auth
from app.core.database import get_db
from app.models.community import Notification
from app.schemas.community import NotificationPatchIn, NotificationPreferencePatchIn
from app.services.notification_service import get_or_create_notification_prefs

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("")
async def list_notifications(
    unread_only: bool = False,
    limit: int = Query(default=25, ge=1, le=60),
    offset: int = Query(default=0, ge=0),
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Notification).where(Notification.user_id == auth.user.id)
    if unread_only:
        stmt = stmt.where(Notification.is_read.is_(False))

    total = (
        await db.execute(select(func.count()).select_from(stmt.subquery()))
    ).scalar() or 0
    unread_count = (
        await db.execute(
            select(func.count(Notification.id)).where(
                Notification.user_id == auth.user.id, Notification.is_read.is_(False)
            )
        )
    ).scalar() or 0

    rows = (
        await db.execute(
            stmt.order_by(Notification.created_at.desc()).offset(offset).limit(limit)
        )
    ).scalars().all()

    return {
        "total": total,
        "unread_count": unread_count,
        "limit": limit,
        "offset": offset,
        "notifications": [
            {
                "id": str(n.id),
                "kind": n.kind,
                "title": n.title,
                "body": n.body,
                "link_url": n.link_url,
                "is_read": n.is_read,
                "created_at": n.created_at,
            }
            for n in rows
        ],
    }


@router.get("/preferences")
async def get_notification_preferences(
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    prefs = await get_or_create_notification_prefs(db, auth.user.id)
    await db.commit()
    return {
        "in_app_enabled": prefs.in_app_enabled,
        "email_enabled": prefs.email_enabled,
        "trip_updates": prefs.trip_updates,
        "community_interactions": prefs.community_interactions,
        "moderation_updates": prefs.moderation_updates,
        "security_alerts": prefs.security_alerts,
    }


@router.patch("/preferences")
async def update_notification_preferences(
    payload: NotificationPreferencePatchIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    prefs = await get_or_create_notification_prefs(db, auth.user.id)
    for field in (
        "in_app_enabled",
        "email_enabled",
        "trip_updates",
        "community_interactions",
        "moderation_updates",
        "security_alerts",
    ):
        val = getattr(payload, field)
        if val is not None:
            setattr(prefs, field, val)
    await db.commit()
    return {
        "in_app_enabled": prefs.in_app_enabled,
        "email_enabled": prefs.email_enabled,
        "trip_updates": prefs.trip_updates,
        "community_interactions": prefs.community_interactions,
        "moderation_updates": prefs.moderation_updates,
        "security_alerts": prefs.security_alerts,
    }


@router.patch("/{notification_id}")
async def update_notification_read_status(
    notification_id: uuid.UUID,
    payload: NotificationPatchIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    notif = (
        await db.execute(
            select(Notification).where(
                Notification.id == notification_id, Notification.user_id == auth.user.id
            )
        )
    ).scalar_one_or_none()
    if not notif:
        raise HTTPException(status_code=404, detail="Notification not found")
    notif.is_read = payload.is_read
    await db.commit()
    return {"id": str(notif.id), "is_read": notif.is_read}


@router.post("/read-all")
async def mark_all_notifications_read(
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    await db.execute(
        update(Notification)
        .where(Notification.user_id == auth.user.id, Notification.is_read.is_(False))
        .values(is_read=True)
    )
    await db.commit()
    return {"ok": True}
