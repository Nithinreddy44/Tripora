"""Centralized in-app notification & user activity tracking helpers."""

import json
import smtplib
import uuid
from email.message import EmailMessage
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.models.auth import User, UserActivity, UserPreference
from app.models.community import Notification, NotificationPreference

_KIND_TO_PREF = {
    "trip_invite": "trip_updates",
    "trip_collaboration": "trip_updates",
    "trip_shared": "trip_updates",
    "community_like": "community_interactions",
    "community_comment": "community_interactions",
    "moderation_review": "moderation_updates",
    "moderation_post": "moderation_updates",
    "moderation_report": "moderation_updates",
    "security": "security_alerts",
}


async def get_or_create_notification_prefs(
    db: AsyncSession, user_id: uuid.UUID
) -> NotificationPreference:
    pref = (
        await db.execute(
            select(NotificationPreference).where(NotificationPreference.user_id == user_id)
        )
    ).scalar_one_or_none()
    if not pref:
        pref = NotificationPreference(user_id=user_id)
        db.add(pref)
        await db.flush()
    return pref


def _send_smtp_if_configured(to_email: str, subject: str, body: str) -> None:
    settings = get_settings()
    if not settings.SMTP_HOST or not settings.SMTP_USER:
        return
    try:
        msg = EmailMessage()
        msg["Subject"] = f"[Tripora] {subject}"
        msg["From"] = settings.SMTP_FROM_EMAIL
        msg["To"] = to_email
        msg.set_content(body)
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=5) as server:
            server.starttls()
            if settings.SMTP_PASSWORD:
                server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            server.send_message(msg)
    except Exception:
        # Never break core API mutations if optional SMTP fails
        return


async def notify_user(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    kind: str,
    title: str,
    body: str,
    link_url: str | None = None,
) -> Notification | None:
    prefs = await get_or_create_notification_prefs(db, user_id)
    category_field = _KIND_TO_PREF.get(kind)
    if category_field and not getattr(prefs, category_field, True):
        return None

    notif: Notification | None = None
    if prefs.in_app_enabled:
        notif = Notification(
            user_id=user_id,
            kind=kind,
            title=title[:180],
            body=body,
            link_url=link_url[:300] if link_url else None,
            is_read=False,
        )
        db.add(notif)

    if prefs.email_enabled:
        user = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
        if user and user.is_active:
            _send_smtp_if_configured(user.email, title, body)

    return notif


async def record_user_activity(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    activity_type: str,
    entity_type: str,
    title: str,
    entity_id: str | None = None,
    entity_slug: str | None = None,
    metadata: dict[str, Any] | None = None,
) -> None:
    pref = (
        await db.execute(select(UserPreference).where(UserPreference.user_id == user_id))
    ).scalar_one_or_none()
    if pref and not pref.track_activity:
        return

    db.add(
        UserActivity(
            user_id=user_id,
            activity_type=activity_type[:48],
            entity_type=entity_type[:32],
            entity_id=entity_id[:64] if entity_id else None,
            entity_slug=entity_slug[:160] if entity_slug else None,
            title=title[:200],
            metadata_json=json.dumps(metadata) if metadata else None,
        )
    )
