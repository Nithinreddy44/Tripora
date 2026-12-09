"""Phase 7 Personal Dashboard Overview & User Activity Tracking API."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import AuthContext, get_current_auth
from app.core.database import get_db
from app.models.auth import UserActivity
from app.models.community import AIConversation, CommunityPost, Notification
from app.models.trips import SavedCollection, SavedPlace, Trip, TripMember
from app.schemas.community import ActivityCreateIn
from app.services.notification_service import record_user_activity

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/overview")
async def get_dashboard_overview(
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    uid = auth.user.id

    owned_trips = (
        await db.execute(
            select(Trip)
            .where(Trip.owner_id == uid, Trip.deleted_at.is_(None))
            .order_by(Trip.start_date.asc().nullslast(), Trip.updated_at.desc())
        )
    ).scalars().all()

    member_trips_count = (
        await db.execute(
            select(func.count(TripMember.id)).where(
                TripMember.user_id == uid, TripMember.invitation_status == "accepted"
            )
        )
    ).scalar() or 0

    saved_rows = (
        await db.execute(select(SavedPlace).where(SavedPlace.user_id == uid))
    ).scalars().all()

    collections_count = (
        await db.execute(select(func.count(SavedCollection.id)).where(SavedCollection.user_id == uid))
    ).scalar() or 0

    unread_notifications = (
        await db.execute(
            select(func.count(Notification.id)).where(
                Notification.user_id == uid, Notification.is_read.is_(False)
            )
        )
    ).scalar() or 0

    community_posts_count = (
        await db.execute(
            select(func.count(CommunityPost.id)).where(
                CommunityPost.user_id == uid, CommunityPost.deleted_at.is_(None)
            )
        )
    ).scalar() or 0

    ai_conversations_count = (
        await db.execute(
            select(func.count(AIConversation.id)).where(
                AIConversation.user_id == uid, AIConversation.deleted_at.is_(None)
            )
        )
    ).scalar() or 0

    upcoming_trips = [t for t in owned_trips if t.status in {"upcoming", "planned", "planning"}]
    completed_trips = [t for t in owned_trips if t.status == "completed"]
    shared_trips = [t for t in owned_trips if t.is_public]
    next_trip = upcoming_trips[0] if upcoming_trips else (owned_trips[0] if owned_trips else None)

    return {
        "metrics": {
            "total_trips": len(owned_trips),
            "upcoming_trips": len(upcoming_trips),
            "completed_trips": len(completed_trips),
            "saved_destinations": sum(1 for r in saved_rows if r.destination_id is not None),
            "favorite_attractions": sum(
                1 for r in saved_rows if r.attraction_id is not None or r.is_favorite
            ),
            "shared_trips": len(shared_trips) + member_trips_count,
            "collections_count": collections_count,
            "unread_notifications": unread_notifications,
            "community_posts_count": community_posts_count,
            "ai_conversations_count": ai_conversations_count,
        },
        "upcoming_trip": (
            {
                "id": str(next_trip.id),
                "title": next_trip.title,
                "status": next_trip.status,
                "start_date": next_trip.start_date,
                "duration_days": next_trip.duration_days,
                "travelers_count": next_trip.travelers_count,
            }
            if next_trip
            else None
        ),
    }


@router.get("/activity")
async def get_recent_activity(
    limit: int = Query(default=20, ge=1, le=60),
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(
            select(UserActivity)
            .where(UserActivity.user_id == auth.user.id)
            .order_by(UserActivity.created_at.desc())
            .limit(limit)
        )
    ).scalars().all()
    return {
        "tracking_enabled": auth.user.preferences.track_activity if auth.user.preferences else True,
        "activities": [
            {
                "id": str(a.id),
                "activity_type": a.activity_type,
                "entity_type": a.entity_type,
                "entity_id": a.entity_id,
                "entity_slug": a.entity_slug,
                "title": a.title,
                "created_at": a.created_at,
            }
            for a in rows
        ],
    }


@router.post("/activity", status_code=201)
async def log_user_activity(
    payload: ActivityCreateIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    await record_user_activity(
        db,
        user_id=auth.user.id,
        activity_type=payload.activity_type,
        entity_type=payload.entity_type,
        entity_id=payload.entity_id,
        entity_slug=payload.entity_slug,
        title=payload.title,
    )
    await db.commit()
    return {"recorded": True}


@router.delete("/activity")
async def clear_user_activity(
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    await db.execute(delete(UserActivity).where(UserActivity.user_id == auth.user.id))
    await db.commit()
    return {"cleared": True}
