import json
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import AuthContext, require_permissions
from app.api.v1.destinations import to_attraction_out, to_destination_summary
from app.core.cache import cache_service
from app.core.config import get_settings
from app.core.database import get_db
from app.integrations.ai import get_ai_provider
from app.integrations.base import get_provider_configuration_status
from app.integrations.payment_providers import list_payment_gateways_status
from app.models.auth import Role, User, UserRole
from app.models.bookings import BookingRecord, BookingSearchEvent
from app.models.community import CommunityPost, KnowledgeDocument, Notification, Report, Review
from app.models.geography import (
    Attraction,
    Country,
    Destination,
    DestinationImage,
    MediaAsset,
    Region,
)
from app.models.operations import (
    AIUsageLog,
    APIProviderConfig,
    APIUsageLog,
    AuditLog,
    FeatureFlag,
)
from app.models.payments import (
    BookingStatusHistory,
    CancellationRequest,
    Order,
    Payment,
    PaymentWebhookEvent,
    ReconciliationRecord,
    RefundRecord,
)
from app.models.trips import Trip
from app.schemas.payments import AdminRefundActionIn
from app.services.audit import write_audit_log
from app.services.import_pipeline import (
    commit_destination_import,
    preview_destination_import,
)
from app.services.notification_service import notify_user
from app.services.payment_service import (
    admin_process_refund_service,
    reconcile_payment_with_gateway,
    serialize_order,
    serialize_payment,
    serialize_refund,
)
from app.services.rag_service import ingest_verified_knowledge
from app.services.tourism_quality import (
    VALID_EDITORIAL_STATUSES,
    compute_attraction_quality,
    compute_destination_quality,
)

router = APIRouter(prefix="/admin", tags=["admin"])


class RoleUpdateIn(BaseModel):
    roles: list[str] = Field(min_length=1)


class ModerationUpdateIn(BaseModel):
    status: str = Field(pattern="^(approved|rejected|flagged|escalated|resolved)$")
    reason: str | None = None


class ProviderPatchIn(BaseModel):
    is_enabled: bool | None = None
    rate_limit_rpm: int | None = None
    notes: str | None = None


class FlagPatchIn(BaseModel):
    is_enabled: bool


class ImportPreviewIn(BaseModel):
    query: str = Field(min_length=2, max_length=160)


class ImportCommitIn(BaseModel):
    candidate: dict


@router.get("/overview")
async def admin_overview(
    auth: AuthContext = Depends(require_permissions("admin:overview:read")),
    db: AsyncSession = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    day_ago = now - timedelta(hours=24)

    total_users = (await db.execute(select(func.count(User.id)).where(User.deleted_at.is_(None)))).scalar() or 0
    active_users = (
        await db.execute(
            select(func.count(User.id)).where(
                User.deleted_at.is_(None), User.is_active.is_(True), User.is_suspended.is_(False)
            )
        )
    ).scalar() or 0
    total_destinations = (
        await db.execute(select(func.count(Destination.id)).where(Destination.deleted_at.is_(None)))
    ).scalar() or 0
    verified_destinations = (
        await db.execute(
            select(func.count(Destination.id)).where(
                Destination.deleted_at.is_(None), Destination.verification_status == "verified"
            )
        )
    ).scalar() or 0
    total_attractions = (
        await db.execute(select(func.count(Attraction.id)).where(Attraction.deleted_at.is_(None)))
    ).scalar() or 0
    total_trips = (
        await db.execute(select(func.count(Trip.id)).where(Trip.deleted_at.is_(None)))
    ).scalar() or 0
    ai_requests = (await db.execute(select(func.count(AIUsageLog.id)))).scalar() or 0
    api_requests_24h = (
        await db.execute(select(func.count(APIUsageLog.id)).where(APIUsageLog.created_at >= day_ago))
    ).scalar() or 0
    pending_reviews = (
        await db.execute(select(func.count(Review.id)).where(Review.moderation_status == "pending"))
    ).scalar() or 0
    pending_reports = (
        await db.execute(select(func.count(Report.id)).where(Report.status == "pending"))
    ).scalar() or 0
    community_posts = (
        await db.execute(select(func.count(CommunityPost.id)).where(CommunityPost.deleted_at.is_(None)))
    ).scalar() or 0
    total_notifications = (await db.execute(select(func.count(Notification.id)))).scalar() or 0

    dest_rows = (
        await db.execute(
            select(Destination)
            .where(Destination.deleted_at.is_(None))
            .options(selectinload(Destination.country))
            .order_by(Destination.view_count.desc())
            .limit(8)
        )
    ).scalars().all()

    return {
        "metrics": {
            "total_users": total_users,
            "active_users": active_users,
            "total_destinations": total_destinations,
            "verified_destinations": verified_destinations,
            "total_attractions": total_attractions,
            "total_trips": total_trips,
            "ai_requests": ai_requests,
            "api_requests_24h": api_requests_24h,
            "pending_reviews": pending_reviews,
            "pending_reports": pending_reports,
            "community_posts": community_posts,
            "total_notifications": total_notifications,
        },
        "destination_popularity": [
            {
                "name": d.name,
                "country": d.country.name if d.country else "",
                "views": d.view_count,
                "latitude": d.latitude,
                "longitude": d.longitude,
            }
            for d in dest_rows
        ],
    }


@router.get("/users")
async def admin_list_users(
    q: str | None = None,
    auth: AuthContext = Depends(require_permissions("admin:users:read")),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(
            select(User)
            .where(User.deleted_at.is_(None))
            .options(
                selectinload(User.profile),
                selectinload(User.user_roles).selectinload(UserRole.role),
            )
            .order_by(User.created_at.desc())
            .limit(100)
        )
    ).scalars().all()

    items = []
    for u in rows:
        name = u.profile.full_name if u.profile else ""
        if q and q.lower() not in u.email.lower() and q.lower() not in name.lower():
            continue
        items.append({
            "id": str(u.id),
            "email": u.email,
            "full_name": name,
            "roles": sorted({ur.role.name for ur in u.user_roles}),
            "is_active": u.is_active,
            "is_verified": u.is_verified,
            "is_suspended": u.is_suspended,
            "last_login_at": u.last_login_at,
            "created_at": u.created_at,
        })
    return {"users": items}


@router.patch("/users/{user_id}/suspend")
async def suspend_user(
    user_id: uuid.UUID,
    reason: str = Query(default="Policy review"),
    auth: AuthContext = Depends(require_permissions("admin:users:write")),
    db: AsyncSession = Depends(get_db),
):
    user = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    user.is_suspended = True
    user.suspension_reason = reason
    await write_audit_log(db, auth.user.id, "admin.user_suspended", "user", str(user.id), metadata={"reason": reason})
    await db.commit()
    return {"is_suspended": True}


@router.patch("/users/{user_id}/restore")
async def restore_user(
    user_id: uuid.UUID,
    auth: AuthContext = Depends(require_permissions("admin:users:write")),
    db: AsyncSession = Depends(get_db),
):
    user = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    user.is_suspended = False
    user.suspension_reason = None
    await write_audit_log(db, auth.user.id, "admin.user_restored", "user", str(user.id))
    await db.commit()
    return {"is_suspended": False}


@router.patch("/users/{user_id}/roles")
async def update_user_roles(
    user_id: uuid.UUID,
    payload: RoleUpdateIn,
    auth: AuthContext = Depends(require_permissions("admin:roles:write")),
    db: AsyncSession = Depends(get_db),
):
    user = (
        await db.execute(select(User).where(User.id == user_id).options(selectinload(User.user_roles)))
    ).scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    roles = (await db.execute(select(Role).where(Role.name.in_(payload.roles)))).scalars().all()
    if len(roles) != len(set(payload.roles)):
        raise HTTPException(status_code=400, detail="One or more roles are invalid")

    user.user_roles.clear()
    await db.flush()
    for role in roles:
        db.add(UserRole(user_id=user.id, role_id=role.id))
    await write_audit_log(
        db, auth.user.id, "admin.user_roles_updated", "user", str(user.id),
        metadata={"roles": payload.roles},
    )
    await db.commit()
    return {"roles": [r.name for r in roles]}


@router.get("/destinations")
async def admin_list_destinations(
    auth: AuthContext = Depends(require_permissions("admin:destinations:read")),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(
            select(Destination)
            .where(Destination.deleted_at.is_(None))
            .options(
                selectinload(Destination.country),
                selectinload(Destination.region),
                selectinload(Destination.data_source),
                selectinload(Destination.images).selectinload(DestinationImage.media_asset),
            )
            .order_by(Destination.updated_at.desc())
        )
    ).scalars().all()
    return {
        "destinations": [to_destination_summary(d) for d in rows],
        "quality_by_id": {str(d.id): compute_destination_quality(d) for d in rows},
    }


class EditorialWorkflowIn(BaseModel):
    editorial_status: str = Field(
        pattern="^(draft|review|verified|published|needs_update|archived)$"
    )
    verification_notes: str | None = Field(default=None, max_length=1000)


@router.patch("/destinations/{destination_id}/workflow")
async def admin_update_destination_workflow(
    destination_id: uuid.UUID,
    payload: EditorialWorkflowIn,
    auth: AuthContext = Depends(require_permissions("admin:destinations:write")),
    db: AsyncSession = Depends(get_db),
):
    dest = (
        await db.execute(
            select(Destination)
            .where(Destination.id == destination_id, Destination.deleted_at.is_(None))
            .options(selectinload(Destination.images))
        )
    ).scalar_one_or_none()
    if not dest:
        raise HTTPException(status_code=404, detail="Destination not found")

    if payload.editorial_status not in VALID_EDITORIAL_STATUSES:
        raise HTTPException(status_code=422, detail="Invalid editorial status")

    dest.editorial_status = payload.editorial_status
    if payload.verification_notes is not None:
        dest.verification_notes = payload.verification_notes

    if payload.editorial_status in ("verified", "published"):
        dest.verification_status = "verified"
        dest.verified_at = datetime.now(timezone.utc)
        dest.verified_by_id = auth.user.id
        if payload.editorial_status == "published":
            dest.is_published = True
    elif payload.editorial_status in ("draft", "archived", "needs_update"):
        if payload.editorial_status in ("draft", "archived"):
            dest.is_published = False
        if payload.editorial_status == "needs_update":
            dest.verification_status = "pending"

    q = compute_destination_quality(dest)
    dest.quality_score = q["score"]
    await write_audit_log(
        db,
        auth.user.id,
        "destination.workflow_updated",
        "destination",
        str(dest.id),
        {"editorial_status": dest.editorial_status, "quality_score": dest.quality_score},
    )
    await db.commit()
    await cache_service.delete(f"destination:detail:{dest.slug}")
    from app.services.mongo_sync import sync_destination_transit_to_mongo

    await sync_destination_transit_to_mongo(dest)
    return {"id": str(dest.id), "editorial_status": dest.editorial_status, "quality": q}


@router.post("/import/preview")
async def admin_preview_import(
    payload: ImportPreviewIn,
    auth: AuthContext = Depends(require_permissions("admin:destinations:write")),
    db: AsyncSession = Depends(get_db),
):
    try:
        return await preview_destination_import(db, payload.query)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/import/commit", status_code=201)
async def admin_commit_import(
    payload: ImportCommitIn,
    auth: AuthContext = Depends(require_permissions("admin:destinations:write")),
    db: AsyncSession = Depends(get_db),
):
    try:
        return await commit_destination_import(db, payload.candidate, auth.user.id)
    except KeyError as exc:
        raise HTTPException(status_code=422, detail=f"Missing required field: {exc}") from exc
    except ValueError as exc:
        msg = str(exc)
        status = 409 if "Duplicate" in msg else 422
        raise HTTPException(status_code=status, detail=msg) from exc


@router.get("/attractions")
async def admin_list_attractions(
    auth: AuthContext = Depends(require_permissions("admin:attractions:read")),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(
            select(Attraction)
            .where(Attraction.deleted_at.is_(None))
            .options(
                selectinload(Attraction.category),
                selectinload(Attraction.media_asset),
                selectinload(Attraction.data_source),
            )
            .order_by(Attraction.updated_at.desc())
        )
    ).scalars().all()
    return {
        "attractions": [to_attraction_out(a) for a in rows],
        "quality_by_id": {str(a.id): compute_attraction_quality(a) for a in rows},
    }


@router.patch("/attractions/{attraction_id}/workflow")
async def admin_update_attraction_workflow(
    attraction_id: uuid.UUID,
    payload: EditorialWorkflowIn,
    auth: AuthContext = Depends(require_permissions("admin:attractions:write")),
    db: AsyncSession = Depends(get_db),
):
    attr = (
        await db.execute(
            select(Attraction).where(Attraction.id == attraction_id, Attraction.deleted_at.is_(None))
        )
    ).scalar_one_or_none()
    if not attr:
        raise HTTPException(status_code=404, detail="Attraction not found")

    attr.editorial_status = payload.editorial_status
    if payload.verification_notes is not None:
        attr.verification_notes = payload.verification_notes

    if payload.editorial_status in ("verified", "published"):
        attr.verification_status = "verified"
        attr.verified_at = datetime.now(timezone.utc)
        attr.verified_by_id = auth.user.id
        if payload.editorial_status == "published":
            attr.is_published = True
    elif payload.editorial_status in ("draft", "archived", "needs_update"):
        if payload.editorial_status in ("draft", "archived"):
            attr.is_published = False
        if payload.editorial_status == "needs_update":
            attr.verification_status = "pending"

    q = compute_attraction_quality(attr)
    attr.quality_score = q["score"]
    await write_audit_log(
        db,
        auth.user.id,
        "attraction.workflow_updated",
        "attraction",
        str(attr.id),
        {"editorial_status": attr.editorial_status, "quality_score": attr.quality_score},
    )
    await db.commit()
    return {"id": str(attr.id), "editorial_status": attr.editorial_status, "quality": q}


@router.get("/tourism-quality")
async def admin_tourism_quality_summary(
    auth: AuthContext = Depends(require_permissions("admin:destinations:read")),
    db: AsyncSession = Depends(get_db),
):
    dests = (
        await db.execute(
            select(Destination)
            .where(Destination.deleted_at.is_(None))
            .options(selectinload(Destination.images))
        )
    ).scalars().all()
    attrs = (
        await db.execute(select(Attraction).where(Attraction.deleted_at.is_(None)))
    ).scalars().all()
    open_reports = (
        await db.execute(
            select(func.count(Report.id)).where(
                Report.status == "pending",
                Report.target_type.in_(["destination", "attraction"]),
            )
        )
    ).scalar_one()
    india = (await db.execute(select(Country).where(Country.iso_code == "IND"))).scalar_one_or_none()
    india_states = 0
    if india:
        india_states = (
            await db.execute(
                select(func.count(Region.id)).where(
                    Region.country_id == india.id,
                    Region.region_type.in_(["state", "union_territory"]),
                )
            )
        ).scalar_one()

    dest_scores = [compute_destination_quality(d)["score"] for d in dests]
    attr_scores = [compute_attraction_quality(a)["score"] for a in attrs]

    return {
        "destinations": {
            "total": len(dests),
            "published": sum(1 for d in dests if d.is_published),
            "verified": sum(1 for d in dests if d.verification_status == "verified"),
            "average_quality_score": round(sum(dest_scores) / len(dest_scores), 1) if dest_scores else 0,
        },
        "attractions": {
            "total": len(attrs),
            "published": sum(1 for a in attrs if a.is_published),
            "verified": sum(1 for a in attrs if a.verification_status == "verified"),
            "average_quality_score": round(sum(attr_scores) / len(attr_scores), 1) if attr_scores else 0,
        },
        "india_states_and_uts_indexed": india_states,
        "open_correction_reports": open_reports,
    }


@router.get("/analytics")
async def admin_analytics(
    auth: AuthContext = Depends(require_permissions("admin:analytics:read")),
    db: AsyncSession = Depends(get_db),
):
    trips = (await db.execute(select(Trip).where(Trip.deleted_at.is_(None)))).scalars().all()
    budget_dist = {"budget": 0, "moderate": 0, "luxury": 0}
    total_days = 0
    for t in trips:
        budget_dist[t.budget_tier] = budget_dist.get(t.budget_tier, 0) + 1
        total_days += t.duration_days
    avg_duration = round(total_days / len(trips), 1) if trips else 0.0

    return {
        "trips_count": len(trips),
        "avg_trip_duration_days": avg_duration,
        "budget_distribution": [
            {"tier": k, "count": v} for k, v in budget_dist.items()
        ],
    }


@router.get("/moderation/reviews")
async def admin_list_reviews(
    auth: AuthContext = Depends(require_permissions("admin:moderation:read")),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(select(Review).where(Review.deleted_at.is_(None)).order_by(Review.created_at.desc()).limit(50))
    ).scalars().all()
    return {
        "reviews": [
            {
                "id": str(r.id),
                "rating": r.rating,
                "title": r.title,
                "body": r.body,
                "moderation_status": r.moderation_status,
                "created_at": r.created_at,
            }
            for r in rows
        ]
    }


@router.patch("/moderation/reviews/{review_id}")
async def moderate_review(
    review_id: uuid.UUID,
    payload: ModerationUpdateIn,
    auth: AuthContext = Depends(require_permissions("admin:moderation:write")),
    db: AsyncSession = Depends(get_db),
):
    review = (await db.execute(select(Review).where(Review.id == review_id))).scalar_one_or_none()
    if not review:
        raise HTTPException(status_code=404, detail="Review not found")
    review.moderation_status = payload.status
    review.moderated_by_id = auth.user.id
    review.moderation_reason = payload.reason
    await write_audit_log(
        db, auth.user.id, "moderation.review_updated", "review", str(review.id),
        metadata={"status": payload.status, "reason": payload.reason},
    )
    await notify_user(
        db,
        user_id=review.user_id,
        kind="moderation_review",
        title=f"Review {payload.status}",
        body=f'Your review "{review.title}" was marked {payload.status}.',
        link_url="/notifications",
    )
    await db.commit()
    return {"moderation_status": review.moderation_status}


@router.get("/moderation/posts")
async def admin_list_community_posts(
    auth: AuthContext = Depends(require_permissions("admin:moderation:read")),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(
            select(CommunityPost)
            .where(CommunityPost.deleted_at.is_(None))
            .order_by(CommunityPost.created_at.desc())
            .limit(60)
        )
    ).scalars().all()
    return {
        "posts": [
            {
                "id": str(p.id),
                "post_type": p.post_type,
                "title": p.title,
                "body": p.body,
                "visibility": p.visibility,
                "moderation_status": p.moderation_status,
                "likes_count": p.likes_count,
                "created_at": p.created_at,
            }
            for p in rows
        ]
    }


@router.patch("/moderation/posts/{post_id}")
async def moderate_community_post(
    post_id: uuid.UUID,
    payload: ModerationUpdateIn,
    auth: AuthContext = Depends(require_permissions("admin:moderation:write")),
    db: AsyncSession = Depends(get_db),
):
    post = (
        await db.execute(select(CommunityPost).where(CommunityPost.id == post_id))
    ).scalar_one_or_none()
    if not post:
        raise HTTPException(status_code=404, detail="Community post not found")
    post.moderation_status = payload.status
    post.moderated_by_id = auth.user.id
    post.moderation_reason = payload.reason
    await write_audit_log(
        db, auth.user.id, "moderation.post_updated", "community_post", str(post.id),
        metadata={"status": payload.status, "reason": payload.reason},
    )
    await notify_user(
        db,
        user_id=post.user_id,
        kind="moderation_post",
        title=f"Community post {payload.status}",
        body=f'Your post "{post.title}" moderation status is now {payload.status}.',
        link_url="/community",
    )
    await db.commit()
    return {"moderation_status": post.moderation_status}


@router.get("/moderation/reports")
async def admin_list_reports(
    auth: AuthContext = Depends(require_permissions("admin:reports:read")),
    db: AsyncSession = Depends(get_db),
):
    rows = (await db.execute(select(Report).order_by(Report.created_at.desc()).limit(50))).scalars().all()
    return {
        "reports": [
            {
                "id": str(r.id),
                "target_type": r.target_type,
                "target_id": str(r.target_id),
                "reason": r.reason,
                "details": r.details,
                "status": r.status,
                "resolution_notes": r.resolution_notes,
                "created_at": r.created_at,
            }
            for r in rows
        ]
    }


@router.patch("/moderation/reports/{report_id}")
async def resolve_report(
    report_id: uuid.UUID,
    payload: ModerationUpdateIn,
    auth: AuthContext = Depends(require_permissions("admin:moderation:write")),
    db: AsyncSession = Depends(get_db),
):
    rep = (await db.execute(select(Report).where(Report.id == report_id))).scalar_one_or_none()
    if not rep:
        raise HTTPException(status_code=404, detail="Report not found")
    rep.status = payload.status
    rep.reviewed_by_id = auth.user.id
    rep.resolution_notes = payload.reason
    rep.resolved_at = datetime.now(timezone.utc)
    await write_audit_log(
        db, auth.user.id, "moderation.report_updated", "report", str(rep.id),
        metadata={"status": payload.status, "reason": payload.reason},
    )
    await notify_user(
        db,
        user_id=rep.reporter_id,
        kind="moderation_report",
        title=f"Report {payload.status}",
        body=f"Your report regarding {rep.target_type} was marked {payload.status}.",
        link_url="/notifications",
    )
    await db.commit()
    return {"status": rep.status}


@router.get("/providers")
async def admin_list_providers(
    auth: AuthContext = Depends(require_permissions("admin:providers:read")),
    db: AsyncSession = Depends(get_db),
):
    configs = (await db.execute(select(APIProviderConfig).order_by(APIProviderConfig.display_name))).scalars().all()
    config_status = get_provider_configuration_status()
    day_ago = datetime.now(timezone.utc) - timedelta(hours=24)

    items = []
    for cfg in configs:
        logs = (
            await db.execute(
                select(APIUsageLog).where(
                    APIUsageLog.provider_key == cfg.provider_key,
                    APIUsageLog.created_at >= day_ago,
                )
            )
        ).scalars().all()
        req_count = len(logs)
        failures = sum(1 for entry in logs if not entry.success)
        avg_lat = round(sum(entry.latency_ms for entry in logs) / req_count, 1) if req_count else None
        last_ok = max((entry.created_at for entry in logs if entry.success), default=None)
        cost = sum((float(entry.estimated_cost_usd) for entry in logs), 0.0)
        is_configured = config_status.get(cfg.provider_key, False)
        if not is_configured:
            status = "unconfigured"
        elif req_count > 0 and failures / req_count > 0.2:
            status = "degraded"
        else:
            status = "healthy"
        items.append({
            "id": str(cfg.id),
            "provider_key": cfg.provider_key,
            "display_name": cfg.display_name,
            "category": cfg.category,
            "is_enabled": cfg.is_enabled,
            "is_configured": is_configured,
            "status": status,
            "last_success_at": last_ok,
            "request_count_24h": req_count,
            "error_rate_24h": round((failures / req_count) * 100, 1) if req_count else 0.0,
            "avg_latency_ms": avg_lat,
            "estimated_cost_usd_24h": round(cost, 4),
            "notes": cfg.notes,
        })
    booking_referrals = (
        await db.execute(
            select(func.count(BookingRecord.id)).where(
                BookingRecord.status == "redirected_to_provider", BookingRecord.deleted_at.is_(None)
            )
        )
    ).scalar() or 0
    booking_searches = (await db.execute(select(func.count(BookingSearchEvent.id)))).scalar() or 0
    return {
        "providers": items,
        "booking_metrics": {
            "total_referrals": booking_referrals,
            "total_searches": booking_searches,
        },
    }


@router.patch("/providers/{provider_key}")
async def update_provider(
    provider_key: str,
    payload: ProviderPatchIn,
    auth: AuthContext = Depends(require_permissions("admin:providers:write")),
    db: AsyncSession = Depends(get_db),
):
    cfg = (
        await db.execute(select(APIProviderConfig).where(APIProviderConfig.provider_key == provider_key))
    ).scalar_one_or_none()
    if not cfg:
        raise HTTPException(status_code=404, detail="Provider not found")
    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(cfg, field, val)
    await write_audit_log(
        db, auth.user.id, "admin.provider_updated", "api_provider", provider_key,
        metadata=payload.model_dump(exclude_unset=True),
    )
    await db.commit()
    return {"provider_key": cfg.provider_key, "is_enabled": cfg.is_enabled}


@router.get("/ai-usage")
async def admin_ai_usage(
    auth: AuthContext = Depends(require_permissions("admin:ai:read")),
    db: AsyncSession = Depends(get_db),
):
    settings = get_settings()
    provider = get_ai_provider()
    flag = (
        await db.execute(select(FeatureFlag).where(FeatureFlag.key == "ai_assistant_enabled"))
    ).scalar_one_or_none()
    logs = (await db.execute(select(AIUsageLog).order_by(AIUsageLog.created_at.desc()).limit(200))).scalars().all()
    total = len(logs)
    failed = sum(1 for entry in logs if not entry.success)
    rate_limited = sum(1 for entry in logs if entry.rate_limited)
    tokens = sum(entry.total_tokens or (entry.input_tokens + entry.output_tokens) for entry in logs)
    cost = sum(float(entry.estimated_cost_usd) for entry in logs)
    avg_ms = round(sum(entry.latency_ms for entry in logs) / total, 1) if total else 0.0

    doc_count = (
        await db.execute(
            select(func.count(KnowledgeDocument.id)).where(KnowledgeDocument.deleted_at.is_(None))
        )
    ).scalar() or 0
    dest_docs = (
        await db.execute(
            select(func.count(func.distinct(KnowledgeDocument.destination_id))).where(
                KnowledgeDocument.deleted_at.is_(None),
                KnowledgeDocument.destination_id.is_not(None),
            )
        )
    ).scalar() or 0

    return {
        "total_requests": total,
        "failed_requests": failed,
        "rate_limited_requests": rate_limited,
        "total_tokens": tokens,
        "estimated_cost_usd": round(cost, 4),
        "avg_latency_ms": avg_ms,
        "provider_config": {
            "provider": settings.AI_PROVIDER,
            "model": settings.AI_MODEL,
            "is_configured": provider.is_configured,
            "ai_assistant_enabled": flag.is_enabled if flag else True,
            "daily_user_limit": settings.AI_DAILY_USER_LIMIT,
            "max_output_tokens": settings.AI_MAX_OUTPUT_TOKENS,
        },
        "knowledge_stats": {
            "total_chunks": doc_count,
            "destinations_covered": dest_docs,
        },
        "recent_logs": [
            {
                "id": str(entry.id),
                "provider": entry.provider,
                "model": entry.model,
                "input_tokens": entry.input_tokens,
                "output_tokens": entry.output_tokens,
                "total_tokens": entry.total_tokens,
                "latency_ms": entry.latency_ms,
                "success": entry.success,
                "rate_limited": entry.rate_limited,
                "error_message": entry.error_message,
                "created_at": entry.created_at,
            }
            for entry in logs[:30]
        ],
    }


@router.post("/ai/ingest")
async def admin_trigger_rag_ingest(
    auth: AuthContext = Depends(require_permissions("admin:ai:write")),
    db: AsyncSession = Depends(get_db),
):
    stats = await ingest_verified_knowledge(db)
    await write_audit_log(
        db,
        auth.user.id,
        "admin.rag_ingested",
        "knowledge_base",
        None,
        metadata=stats,
    )
    await db.commit()
    return {"status": "indexed", **stats}


@router.get("/settings")
async def admin_get_settings(
    auth: AuthContext = Depends(require_permissions("admin:audit:read")),
    db: AsyncSession = Depends(get_db),
):
    flags = (await db.execute(select(FeatureFlag).order_by(FeatureFlag.key))).scalars().all()
    return {
        "feature_flags": [
            {"key": f.key, "description": f.description, "is_enabled": f.is_enabled}
            for f in flags
        ]
    }


@router.patch("/settings/flags/{flag_key}")
async def admin_toggle_flag(
    flag_key: str,
    payload: FlagPatchIn,
    auth: AuthContext = Depends(require_permissions("admin:settings:write")),
    db: AsyncSession = Depends(get_db),
):
    flag = (await db.execute(select(FeatureFlag).where(FeatureFlag.key == flag_key))).scalar_one_or_none()
    if not flag:
        raise HTTPException(status_code=404, detail="Feature flag not found")
    flag.is_enabled = payload.is_enabled
    await write_audit_log(
        db, auth.user.id, "admin.feature_flag_updated", "feature_flag", flag_key,
        metadata={"is_enabled": payload.is_enabled},
    )
    await db.commit()
    return {"key": flag.key, "is_enabled": flag.is_enabled}


@router.get("/audit-logs")
async def admin_audit_logs(
    limit: int = Query(default=50, ge=1, le=200),
    auth: AuthContext = Depends(require_permissions("admin:audit:read")),
    db: AsyncSession = Depends(get_db),
):
    logs = (
        await db.execute(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(limit))
    ).scalars().all()
    return {
        "logs": [
            {
                "id": str(entry.id),
                "actor_id": str(entry.actor_id) if entry.actor_id else None,
                "action": entry.action,
                "resource_type": entry.resource_type,
                "resource_id": entry.resource_id,
                "ip_address": entry.ip_address,
                "metadata": json.loads(entry.metadata_json or "{}"),
                "created_at": entry.created_at,
            }
            for entry in logs
        ]
    }


class AdminConfirmOrderIn(BaseModel):
    provider_booking_reference: str = Field(min_length=3, max_length=120)
    note: str = Field(default="Verified provider confirmation recorded by operations.", max_length=300)


@router.get("/financials")
async def admin_financial_dashboard(
    payment_status: str | None = None,
    booking_status: str | None = None,
    gateway: str | None = None,
    currency: str | None = None,
    q: str | None = None,
    start_date: str | None = None,
    end_date: str | None = None,
    limit: int = Query(default=25, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    auth: AuthContext = Depends(require_permissions("admin:financials:read")),
    db: AsyncSession = Depends(get_db),
):
    order_stmt = select(Order).order_by(Order.created_at.desc())
    if payment_status:
        order_stmt = order_stmt.where(Order.payment_status == payment_status)
    if booking_status:
        order_stmt = order_stmt.where(Order.booking_status == booking_status)
    if currency:
        order_stmt = order_stmt.where(Order.currency_code == currency.upper())
    if q:
        like_q = f"%{q.strip()}%"
        order_stmt = order_stmt.where(
            or_(
                Order.order_number.ilike(like_q),
                Order.provider_name.ilike(like_q),
                Order.destination_name.ilike(like_q),
            )
        )
    if start_date:
        try:
            sd = datetime.fromisoformat(start_date).replace(tzinfo=timezone.utc)
            order_stmt = order_stmt.where(Order.created_at >= sd)
        except ValueError:
            pass
    if end_date:
        try:
            ed = datetime.fromisoformat(end_date).replace(tzinfo=timezone.utc) + timedelta(days=1)
            order_stmt = order_stmt.where(Order.created_at < ed)
        except ValueError:
            pass

    all_orders = (await db.execute(order_stmt)).scalars().all()
    if gateway:
        gw_order_ids = {
            p.order_id
            for p in (
                await db.execute(select(Payment).where(Payment.payment_gateway == gateway))
            )
            .scalars()
            .all()
        }
        all_orders = [o for o in all_orders if o.id in gw_order_ids]

    paged_orders = all_orders[offset : offset + limit]

    pay_stmt = select(Payment).order_by(Payment.created_at.desc())
    if gateway:
        pay_stmt = pay_stmt.where(Payment.payment_gateway == gateway)
    if payment_status:
        pay_stmt = pay_stmt.where(Payment.status == payment_status)
    if currency:
        pay_stmt = pay_stmt.where(Payment.currency_code == currency.upper())
    all_payments = (await db.execute(pay_stmt.limit(100))).scalars().all()

    refunds = (
        await db.execute(select(RefundRecord).order_by(RefundRecord.created_at.desc()).limit(50))
    ).scalars().all()
    cancellations = (
        await db.execute(
            select(CancellationRequest).order_by(CancellationRequest.created_at.desc()).limit(50)
        )
    ).scalars().all()
    webhooks = (
        await db.execute(
            select(PaymentWebhookEvent).order_by(PaymentWebhookEvent.created_at.desc()).limit(40)
        )
    ).scalars().all()
    reconciliations = (
        await db.execute(
            select(ReconciliationRecord).order_by(ReconciliationRecord.checked_at.desc()).limit(40)
        )
    ).scalars().all()

    settings = get_settings()
    paid_orders = [o for o in all_orders if o.payment_status == "paid"]
    failed_orders = [o for o in all_orders if o.payment_status == "failed"]
    pending_orders = [o for o in all_orders if o.payment_status in {"unpaid", "pending", "processing", "authorized"}]
    booking_failures = [o for o in all_orders if o.booking_status == "booking_failed"]
    platform_fees_by_curr: dict[str, float] = {}
    if settings.PAYMENT_PLATFORM_FEE_BPS > 0:
        for o in paid_orders:
            platform_fees_by_curr[o.currency_code] = round(
                platform_fees_by_curr.get(o.currency_code, 0.0) + float(o.platform_fee_amount), 2
            )

    return {
        "metrics": {
            "total_orders": len(all_orders),
            "successful_payments": len(paid_orders),
            "failed_payments": len(failed_orders),
            "pending_transactions": len(pending_orders),
            "booking_confirmation_failures": len(booking_failures),
            "pending_cancellations": sum(1 for c in cancellations if c.status in {"requested", "under_review"}),
            "refunds_total_count": len(refunds),
            "platform_fee_bps": settings.PAYMENT_PLATFORM_FEE_BPS,
            "platform_revenue_by_currency": platform_fees_by_curr if settings.PAYMENT_PLATFORM_FEE_BPS > 0 else None,
        },
        "gateways": list_payment_gateways_status(),
        "orders": [serialize_order(o) for o in paged_orders],
        "payments": [serialize_payment(p) for p in all_payments],
        "refunds": [serialize_refund(r) for r in refunds],
        "cancellations": [
            {
                "id": str(c.id),
                "order_id": str(c.order_id),
                "booking_record_id": str(c.booking_record_id),
                "status": c.status,
                "eligibility_status": c.eligibility_status,
                "eligible_refund_amount": float(c.eligible_refund_amount),
                "currency_code": c.currency_code,
                "reason": c.reason,
                "created_at": c.created_at.isoformat(),
            }
            for c in cancellations
        ],
        "webhooks": [
            {
                "id": str(w.id),
                "provider": w.provider,
                "event_id": w.event_id,
                "event_type": w.event_type,
                "signature_valid": w.signature_valid,
                "processing_status": w.processing_status,
                "error_message": w.error_message,
                "created_at": w.created_at.isoformat(),
            }
            for w in webhooks
        ],
        "reconciliations": [
            {
                "id": str(rc.id),
                "payment_id": str(rc.payment_id) if rc.payment_id else None,
                "payment_gateway": rc.payment_gateway,
                "reconciliation_status": rc.reconciliation_status,
                "local_status": rc.local_status,
                "gateway_status": rc.gateway_status,
                "discrepancy_note": rc.discrepancy_note,
                "checked_at": rc.checked_at.isoformat(),
            }
            for rc in reconciliations
        ],
    }


@router.get("/financials/export")
async def admin_financial_export(
    auth: AuthContext = Depends(require_permissions("admin:financials:read")),
    db: AsyncSession = Depends(get_db),
):
    orders = (await db.execute(select(Order).order_by(Order.created_at.desc()).limit(500))).scalars().all()
    lines = ["order_number,provider_key,service_category,payment_status,booking_status,total_amount,currency_code,refunded_amount,created_at"]
    for o in orders:
        lines.append(
            f"{o.order_number},{o.provider_key},{o.service_category},{o.payment_status},{o.booking_status},{o.total_amount:.2f},{o.currency_code},{o.refunded_amount:.2f},{o.created_at.isoformat()}"
        )
    await write_audit_log(db, auth.user.id, "admin.financials_exported", "order", "csv_export")
    await db.commit()
    return PlainTextResponse(
        content="\n".join(lines),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="tripora_financial_ledger.csv"'},
    )


@router.post("/financials/refunds/{refund_id}/process")
async def admin_process_refund(
    refund_id: uuid.UUID,
    payload: AdminRefundActionIn,
    auth: AuthContext = Depends(require_permissions("admin:financials:write")),
    db: AsyncSession = Depends(get_db),
):
    return await admin_process_refund_service(db, refund_id, auth.user, payload)


@router.post("/financials/payments/{payment_id}/reconcile")
async def admin_reconcile_payment(
    payment_id: uuid.UUID,
    auth: AuthContext = Depends(require_permissions("admin:financials:write")),
    db: AsyncSession = Depends(get_db),
):
    return await reconcile_payment_with_gateway(db, payment_id, auth.user)


@router.post("/financials/orders/{order_id}/confirm-provider")
async def admin_confirm_provider_booking(
    order_id: uuid.UUID,
    payload: AdminConfirmOrderIn,
    auth: AuthContext = Depends(require_permissions("admin:financials:write")),
    db: AsyncSession = Depends(get_db),
):
    order = (await db.execute(select(Order).where(Order.id == order_id))).scalar_one_or_none()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.payment_status != "paid":
        raise HTTPException(status_code=400, detail="Cannot confirm reservation before payment is verified as paid.")

    booking = (
        await db.execute(select(BookingRecord).where(BookingRecord.id == order.booking_record_id))
    ).scalar_one_or_none()
    order.booking_status = "booking_confirmed"
    order.status = "booking_confirmed"
    order.provider_booking_reference = payload.provider_booking_reference.strip()
    if booking:
        old_st = booking.status
        booking.status = "provider_confirmed"
        booking.confirmation_reference = order.provider_booking_reference
        db.add(
            BookingStatusHistory(
                booking_record_id=booking.id,
                order_id=order.id,
                from_status=old_st,
                to_status="booking_confirmed",
                actor_type="admin",
                actor_id=auth.user.id,
                note=payload.note,
            )
        )
    await notify_user(
        db,
        user_id=order.user_id,
        kind="booking_confirmed",
        title=f"Booking confirmed: {booking.title if booking else order.order_number}",
        body=f"Provider reference {order.provider_booking_reference} verified.",
        link_url="/my-bookings",
    )
    await write_audit_log(
        db, auth.user.id, "admin.order_provider_confirmed", "order", str(order.id),
        metadata={"provider_booking_reference": order.provider_booking_reference},
    )
    await db.commit()
    return {"order": serialize_order(order)}


@router.get("/mongodb/status")
async def admin_mongodb_status(
    auth: AuthContext = Depends(require_permissions("admin:settings:read")),
):
    from app.core.mongodb import get_mongo_db, ping_mongo

    health = await ping_mongo()
    collections: list[str] = []
    if health["status"] == "connected":
        mdb = get_mongo_db()
        if mdb is not None:
            collections = sorted(await mdb.list_collection_names())
    return {**health, "collections": collections}


@router.post("/mongodb/init-schema")
async def admin_mongodb_init_schema(
    auth: AuthContext = Depends(require_permissions("admin:settings:write")),
    db: AsyncSession = Depends(get_db),
):
    from app.core.mongodb import get_mongo_db
    from app.services.mongo_schema import ensure_mongo_indexes_and_validators

    mdb = get_mongo_db()
    if mdb is None:
        raise HTTPException(
            status_code=503,
            detail="MONGODB_URI is not configured in the backend environment.",
        )
    result = await ensure_mongo_indexes_and_validators(mdb)
    await write_audit_log(db, auth.user.id, "mongodb.schema_initialized", "mongodb", mdb.name, result)
    await db.commit()
    return result


@router.post("/mongodb/sync-from-sql")
async def admin_mongodb_sync_from_sql(
    auth: AuthContext = Depends(require_permissions("admin:settings:write")),
    db: AsyncSession = Depends(get_db),
):
    from app.core.mongodb import get_mongo_db
    from app.services.mongo_schema import sync_sql_to_mongo

    mdb = get_mongo_db()
    if mdb is None:
        raise HTTPException(
            status_code=503,
            detail="MONGODB_URI is not configured in the backend environment.",
        )
    counts = await sync_sql_to_mongo(db, mdb)
    await write_audit_log(db, auth.user.id, "mongodb.sql_synced", "mongodb", mdb.name, counts)
    await db.commit()
    return {"database": mdb.name, "synced": counts}


class MediaAssetUpdateIn(BaseModel):
    verification_status: str | None = Field(default=None, pattern="^(verified|pending|flagged|removed)$")
    url: str | None = Field(default=None, max_length=800)
    alt_text: str | None = Field(default=None, max_length=300)
    attribution: str | None = Field(default=None, max_length=300)
    source_page_url: str | None = Field(default=None, max_length=800)
    source_website: str | None = Field(default=None, max_length=120)
    creator_name: str | None = Field(default=None, max_length=200)
    licence_name: str | None = Field(default=None, max_length=120)
    image_category: str | None = Field(default=None, max_length=48)


@router.get("/images")
async def admin_list_images(
    status: str | None = Query(default=None),
    q: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=250),
    auth: AuthContext = Depends(require_permissions("admin:destinations:read")),
    db: AsyncSession = Depends(get_db),
):
    """List MediaAsset records with linked destination metadata for admin image verification."""
    stmt = select(MediaAsset).order_by(MediaAsset.updated_at.desc()).limit(limit)
    if status and status != "all":
        stmt = stmt.where(MediaAsset.verification_status == status)
    if q and q.strip():
        like = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                MediaAsset.alt_text.ilike(like),
                MediaAsset.country_name.ilike(like),
                MediaAsset.region_name.ilike(like),
                MediaAsset.city_name.ilike(like),
                MediaAsset.url.ilike(like),
            )
        )
    assets = list((await db.execute(stmt)).scalars().all())
    # Map asset_id -> destination names
    dest_links = (
        await db.execute(
            select(DestinationImage.media_asset_id, Destination.name, Destination.slug)
            .join(Destination, DestinationImage.destination_id == Destination.id)
        )
    ).all()
    dests_by_asset: dict[uuid.UUID, list[dict[str, str]]] = {}
    for asset_id, dname, dslug in dest_links:
        dests_by_asset.setdefault(asset_id, []).append({"name": dname, "slug": dslug})

    return {
        "total": len(assets),
        "items": [
            {
                "id": str(a.id),
                "url": a.url,
                "thumbnail_url": a.thumbnail_url or a.url,
                "alt_text": a.alt_text,
                "attribution": a.attribution,
                "source_page_url": a.source_page_url,
                "source_website": a.source_website,
                "creator_name": a.creator_name,
                "licence_name": a.licence_name,
                "image_category": a.image_category,
                "verification_status": a.verification_status,
                "last_verified_at": a.last_verified_at.isoformat() if a.last_verified_at else None,
                "country_name": a.country_name,
                "region_name": a.region_name,
                "city_name": a.city_name,
                "destinations": dests_by_asset.get(a.id, []),
            }
            for a in assets
        ],
    }


@router.patch("/images/{asset_id}")
async def admin_update_image(
    asset_id: uuid.UUID,
    payload: MediaAssetUpdateIn,
    auth: AuthContext = Depends(require_permissions("admin:destinations:write")),
    db: AsyncSession = Depends(get_db),
):
    """Approve, flag, remove, or replace a destination/attraction MediaAsset."""
    asset = (await db.execute(select(MediaAsset).where(MediaAsset.id == asset_id))).scalar_one_or_none()
    if not asset:
        raise HTTPException(status_code=404, detail="Media asset not found")

    if payload.url is not None:
        asset.url = payload.url.strip()
        asset.thumbnail_url = payload.url.strip()
    if payload.alt_text is not None:
        asset.alt_text = payload.alt_text.strip()
    if payload.attribution is not None:
        asset.attribution = payload.attribution.strip()
    if payload.source_page_url is not None:
        asset.source_page_url = payload.source_page_url.strip() or None
    if payload.source_website is not None:
        asset.source_website = payload.source_website.strip() or None
    if payload.creator_name is not None:
        asset.creator_name = payload.creator_name.strip() or None
    if payload.licence_name is not None:
        asset.licence_name = payload.licence_name.strip() or None
    if payload.image_category is not None:
        asset.image_category = payload.image_category.strip()
    if payload.verification_status is not None:
        asset.verification_status = payload.verification_status
        if payload.verification_status == "verified":
            asset.last_verified_at = datetime.now(timezone.utc)

    await write_audit_log(
        db,
        auth.user.id,
        "media.image_reviewed",
        "media_asset",
        str(asset.id),
        metadata={"verification_status": asset.verification_status, "url": asset.url},
    )
    await db.commit()
    linked_slugs = (
        await db.execute(
            select(Destination.slug)
            .join(DestinationImage, DestinationImage.destination_id == Destination.id)
            .where(DestinationImage.media_asset_id == asset.id)
        )
    ).scalars().all()
    for slug in linked_slugs:
        await cache_service.delete(f"destination:detail:{slug}")
    return {
        "id": str(asset.id),
        "url": asset.url,
        "verification_status": asset.verification_status,
        "last_verified_at": asset.last_verified_at.isoformat() if asset.last_verified_at else None,
    }
