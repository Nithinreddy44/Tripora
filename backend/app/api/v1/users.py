import json
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import AuthContext, get_current_auth
from app.api.v1.auth import _build_user_out
from app.core.database import get_db
from app.models.auth import User, UserSession
from app.models.bookings import BookingRecord
from app.models.community import CommunityPost, Notification, Review
from app.models.operations import AuditLog
from app.models.payments import InvoiceRecord, Order, RefundRecord
from app.models.trips import SavedCollection, SavedPlace, Trip
from app.schemas.auth import SessionOut, UserOut, UserPreferencePatch, UserProfilePatch
from app.services.audit import write_audit_log
from app.services.notification_service import notify_user

router = APIRouter(prefix="/users", tags=["users"])


@router.get("/me", response_model=UserOut)
async def get_me(auth: AuthContext = Depends(get_current_auth)):
    return _build_user_out(auth.user, list(auth.roles), list(auth.permissions))


@router.patch("/me", response_model=UserOut)
async def update_me(
    payload: UserProfilePatch,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    profile = auth.user.profile
    if profile:
        if payload.full_name is not None:
            profile.full_name = payload.full_name.strip()
        if payload.avatar_url is not None:
            profile.avatar_url = payload.avatar_url.strip() or None
        if payload.bio is not None:
            profile.bio = payload.bio.strip() or None
        if payload.home_country_code is not None:
            profile.home_country_code = payload.home_country_code.strip().upper() or None
        if payload.home_city is not None:
            profile.home_city = payload.home_city.strip() or None
        if payload.profile_visibility is not None:
            profile.profile_visibility = payload.profile_visibility
    await write_audit_log(db, auth.user.id, "user.profile_updated", "user", str(auth.user.id))
    await db.commit()
    return _build_user_out(auth.user, list(auth.roles), list(auth.permissions))


@router.get("/me/preferences")
async def get_preferences(auth: AuthContext = Depends(get_current_auth)):
    prefs = auth.user.preferences
    interests = json.loads(prefs.travel_interests_json) if prefs else []
    return {
        "preferred_language": prefs.preferred_language if prefs else "en",
        "preferred_currency": prefs.preferred_currency if prefs else "USD",
        "unit_system": prefs.unit_system if prefs else "metric",
        "travel_interests": interests,
        "default_budget_tier": prefs.default_budget_tier if prefs else "moderate",
        "default_pace": prefs.default_pace if prefs else "balanced",
        "preferred_transportation": prefs.preferred_transportation if prefs else None,
        "preferred_accommodation": prefs.preferred_accommodation if prefs else None,
        "travel_style": prefs.travel_style if prefs else None,
        "allow_location_services": prefs.allow_location_services if prefs else False,
        "marketing_opt_in": prefs.marketing_opt_in if prefs else False,
        "track_activity": prefs.track_activity if prefs else True,
    }


@router.patch("/me/preferences")
async def update_preferences(
    payload: UserPreferencePatch,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    prefs = auth.user.preferences
    if not prefs:
        raise HTTPException(status_code=404, detail="Preferences not initialized")
    if payload.preferred_language is not None:
        prefs.preferred_language = payload.preferred_language
    if payload.preferred_currency is not None:
        prefs.preferred_currency = payload.preferred_currency.upper()
    if payload.unit_system is not None:
        prefs.unit_system = payload.unit_system
    if payload.travel_interests is not None:
        prefs.travel_interests_json = json.dumps(payload.travel_interests)
    if payload.default_budget_tier is not None:
        prefs.default_budget_tier = payload.default_budget_tier
    if payload.default_pace is not None:
        prefs.default_pace = payload.default_pace
    if payload.preferred_transportation is not None:
        prefs.preferred_transportation = payload.preferred_transportation.strip() or None
    if payload.preferred_accommodation is not None:
        prefs.preferred_accommodation = payload.preferred_accommodation.strip() or None
    if payload.travel_style is not None:
        prefs.travel_style = payload.travel_style.strip() or None
    if payload.allow_location_services is not None:
        prefs.allow_location_services = payload.allow_location_services
    if payload.marketing_opt_in is not None:
        prefs.marketing_opt_in = payload.marketing_opt_in
    if payload.track_activity is not None:
        prefs.track_activity = payload.track_activity
    await write_audit_log(db, auth.user.id, "user.preferences_updated", "user", str(auth.user.id))
    await db.commit()
    return await get_preferences(auth)


@router.post("/me/preferences/clear")
async def clear_preferences(
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    prefs = auth.user.preferences
    if prefs:
        prefs.travel_interests_json = "[]"
        prefs.default_budget_tier = "moderate"
        prefs.default_pace = "balanced"
        prefs.preferred_transportation = None
        prefs.preferred_accommodation = None
        prefs.travel_style = None
        prefs.allow_location_services = False
        prefs.marketing_opt_in = False
        await write_audit_log(db, auth.user.id, "user.preferences_cleared", "user", str(auth.user.id))
        await db.commit()
    return await get_preferences(auth)


@router.get("/me/sessions", response_model=list[SessionOut])
async def list_my_sessions(
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(
            select(UserSession)
            .where(UserSession.user_id == auth.user.id, UserSession.revoked_at.is_(None))
            .order_by(UserSession.created_at.desc())
        )
    ).scalars().all()
    return [
        SessionOut(
            id=s.id,
            user_agent=s.user_agent,
            ip_address=s.ip_address,
            created_at=s.created_at,
            expires_at=s.expires_at,
        )
        for s in rows
    ]


@router.delete("/me/sessions/{session_id}")
async def revoke_my_session(
    session_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    session = (
        await db.execute(
            select(UserSession).where(
                UserSession.id == session_id, UserSession.user_id == auth.user.id
            )
        )
    ).scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    session.revoked_at = datetime.now(timezone.utc)
    await write_audit_log(db, auth.user.id, "auth.session_revoked", "user_session", str(session.id))
    await db.commit()
    return {"revoked": True}


@router.post("/me/sessions/revoke-all")
async def revoke_all_sessions(
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    rows = (
        await db.execute(
            select(UserSession).where(UserSession.user_id == auth.user.id, UserSession.revoked_at.is_(None))
        )
    ).scalars().all()
    for s in rows:
        s.revoked_at = now
    await write_audit_log(db, auth.user.id, "auth.sessions_revoked_all", "user", str(auth.user.id))
    await notify_user(
        db,
        user_id=auth.user.id,
        kind="security",
        title="All Sessions Revoked",
        body="You signed out all active Tripora sessions.",
        link_url="/profile",
    )
    await db.commit()
    return {"revoked_count": len(rows)}


@router.get("/me/activity-security")
async def list_security_activity(
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    logs = (
        await db.execute(
            select(AuditLog)
            .where(AuditLog.actor_id == auth.user.id)
            .order_by(AuditLog.created_at.desc())
            .limit(30)
        )
    ).scalars().all()
    return [
        {
            "id": str(entry.id),
            "action": entry.action,
            "target_type": entry.resource_type,
            "ip_address": entry.ip_address,
            "created_at": entry.created_at,
        }
        for entry in logs
    ]


@router.get("/me/notifications")
async def get_notifications(
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(
            select(Notification)
            .where(Notification.user_id == auth.user.id)
            .order_by(Notification.created_at.desc())
            .limit(30)
        )
    ).scalars().all()
    return [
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
    ]


@router.get("/me/export")
async def export_user_data(
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    trips = (
        await db.execute(select(Trip).where(Trip.owner_id == auth.user.id, Trip.deleted_at.is_(None)))
    ).scalars().all()
    saved = (
        await db.execute(select(SavedPlace).where(SavedPlace.user_id == auth.user.id))
    ).scalars().all()
    collections = (
        await db.execute(select(SavedCollection).where(SavedCollection.user_id == auth.user.id))
    ).scalars().all()
    posts = (
        await db.execute(
            select(CommunityPost).where(
                CommunityPost.user_id == auth.user.id, CommunityPost.deleted_at.is_(None)
            )
        )
    ).scalars().all()
    reviews = (
        await db.execute(
            select(Review).where(Review.user_id == auth.user.id, Review.deleted_at.is_(None))
        )
    ).scalars().all()
    bookings = (
        await db.execute(
            select(BookingRecord)
            .where(BookingRecord.user_id == auth.user.id, BookingRecord.deleted_at.is_(None))
        )
    ).scalars().all()
    orders = (
        await db.execute(select(Order).where(Order.user_id == auth.user.id))
    ).scalars().all()
    refunds = (
        await db.execute(select(RefundRecord).where(RefundRecord.user_id == auth.user.id))
    ).scalars().all()
    invoices = (
        await db.execute(select(InvoiceRecord).where(InvoiceRecord.user_id == auth.user.id))
    ).scalars().all()
    return {
        "user": _build_user_out(auth.user, list(auth.roles), list(auth.permissions)).model_dump(),
        "trips_count": len(trips),
        "trips": [{"id": str(t.id), "title": t.title, "status": t.status} for t in trips],
        "saved_places_count": len(saved),
        "collections": [{"id": str(c.id), "name": c.name, "is_public": c.is_public} for c in collections],
        "community_posts": [
            {"id": str(p.id), "title": p.title, "visibility": p.visibility} for p in posts
        ],
        "reviews": [{"id": str(r.id), "title": r.title, "rating": r.rating} for r in reviews],
        "bookings": [
            {
                "id": str(b.id),
                "booking_reference": b.booking_reference,
                "title": b.title,
                "service_category": b.service_category,
                "provider_name": b.provider_name,
                "status": b.status,
            }
            for b in bookings
        ],
        "orders": [
            {
                "id": str(o.id),
                "order_number": o.order_number,
                "status": o.status,
                "payment_status": o.payment_status,
                "booking_status": o.booking_status,
                "total_amount": float(o.total_amount),
                "currency_code": o.currency_code,
            }
            for o in orders
        ],
        "refunds": [
            {
                "id": str(rf.id),
                "order_id": str(rf.order_id),
                "amount": float(rf.amount),
                "currency_code": rf.currency_code,
                "status": rf.status,
            }
            for rf in refunds
        ],
        "invoices": [
            {
                "invoice_number": inv.invoice_number,
                "document_type": inv.document_type,
                "total_amount": float(inv.total_amount),
                "currency_code": inv.currency_code,
            }
            for inv in invoices
        ],
        "exported_at": datetime.now(timezone.utc).isoformat(),
    }


@router.delete("/me")
async def delete_my_account(
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    auth.user.deleted_at = now
    auth.user.is_active = False
    sessions = (
        await db.execute(select(UserSession).where(UserSession.user_id == auth.user.id))
    ).scalars().all()
    for s in sessions:
        if s.revoked_at is None:
            s.revoked_at = now
    await write_audit_log(db, auth.user.id, "user.account_deleted", "user", str(auth.user.id))
    await db.commit()
    return {"deleted": True}


@router.get("/public/{user_id}")
async def get_public_traveler_profile(
    user_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
):
    user = (
        await db.execute(
            select(User)
            .where(
                User.id == user_id,
                User.deleted_at.is_(None),
                User.is_active.is_(True),
                User.is_suspended.is_(False),
            )
            .options(selectinload(User.profile))
        )
    ).scalar_one_or_none()
    if not user or not user.profile or user.profile.profile_visibility != "public":
        raise HTTPException(status_code=404, detail="Public profile unavailable")

    posts = (
        await db.execute(
            select(CommunityPost)
            .where(
                CommunityPost.user_id == user.id,
                CommunityPost.visibility == "public",
                CommunityPost.moderation_status == "approved",
                CommunityPost.deleted_at.is_(None),
            )
            .order_by(CommunityPost.created_at.desc())
            .limit(20)
        )
    ).scalars().all()

    public_collections = (
        await db.execute(
            select(SavedCollection)
            .where(SavedCollection.user_id == user.id, SavedCollection.is_public.is_(True))
            .options(selectinload(SavedCollection.items))
        )
    ).scalars().all()

    public_trips = (
        await db.execute(
            select(Trip)
            .where(Trip.owner_id == user.id, Trip.is_public.is_(True), Trip.deleted_at.is_(None))
            .order_by(Trip.updated_at.desc())
            .limit(12)
        )
    ).scalars().all()

    # Strictly omit email, user preferences, sessions, and private data
    return {
        "id": str(user.id),
        "full_name": user.profile.full_name,
        "avatar_url": user.profile.avatar_url,
        "bio": user.profile.bio,
        "home_country_code": user.profile.home_country_code,
        "posts": [
            {
                "id": str(p.id),
                "title": p.title,
                "post_type": p.post_type,
                "body": p.body,
                "likes_count": p.likes_count,
                "created_at": p.created_at,
                "is_verified": False,
            }
            for p in posts
        ],
        "collections": [
            {
                "id": str(c.id),
                "name": c.name,
                "description": c.description,
                "items_count": len(c.items),
            }
            for c in public_collections
        ],
        "shared_trips": [
            {
                "id": str(t.id),
                "title": t.title,
                "duration_days": t.duration_days,
                "share_token": t.share_token,
            }
            for t in public_trips
        ],
    }
