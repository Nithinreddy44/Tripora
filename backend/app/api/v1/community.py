"""Phase 7 Travel Community Feed, Destination Tips & Discussions API."""

import json
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import AuthContext, get_current_auth, get_optional_auth
from app.core.database import get_db
from app.core.rate_limit import rate_limit
from app.models.auth import User
from app.models.community import CommunityPost, PostLike, PostSave, Report
from app.models.geography import Destination
from app.schemas.community import CommunityPostCreateIn, CommunityPostPatchIn, CommunityReportIn
from app.services.audit import write_audit_log
from app.services.notification_service import notify_user

router = APIRouter(prefix="/community", tags=["community"])


def _safe_list(raw: str | None) -> list[str]:
    if not raw:
        return []
    try:
        v = json.loads(raw)
        return [str(x) for x in v] if isinstance(v, list) else []
    except Exception:
        return []


async def _serialize_posts(
    db: AsyncSession,
    posts: list[CommunityPost],
    viewer_id: uuid.UUID | None,
) -> list[dict]:
    if not posts:
        return []
    user_ids = {p.user_id for p in posts}
    dest_ids = {p.destination_id for p in posts if p.destination_id}
    post_ids = [p.id for p in posts]

    users = {
        u.id: u
        for u in (
            await db.execute(
                select(User).where(User.id.in_(user_ids)).options(selectinload(User.profile))
            )
        )
        .scalars()
        .all()
    }
    dests = {}
    if dest_ids:
        dests = {
            d.id: d
            for d in (
                await db.execute(select(Destination).where(Destination.id.in_(dest_ids)))
            )
            .scalars()
            .all()
        }

    liked_ids: set[uuid.UUID] = set()
    saved_ids: set[uuid.UUID] = set()
    if viewer_id:
        liked_ids = set(
            (
                await db.execute(
                    select(PostLike.post_id).where(
                        PostLike.user_id == viewer_id, PostLike.post_id.in_(post_ids)
                    )
                )
            )
            .scalars()
            .all()
        )
        saved_ids = set(
            (
                await db.execute(
                    select(PostSave.post_id).where(
                        PostSave.user_id == viewer_id, PostSave.post_id.in_(post_ids)
                    )
                )
            )
            .scalars()
            .all()
        )

    out = []
    for p in posts:
        author = users.get(p.user_id)
        prof = author.profile if author else None
        dest = dests.get(p.destination_id) if p.destination_id else None
        is_public_profile = bool(prof and prof.profile_visibility == "public")
        out.append(
            {
                "id": str(p.id),
                "post_type": p.post_type,
                "title": p.title,
                "body": p.body,
                "tips": _safe_list(p.tips_json),
                "tags": _safe_list(p.tags_json),
                "photos": _safe_list(p.photos_json),
                "visibility": p.visibility,
                "moderation_status": p.moderation_status,
                "likes_count": p.likes_count,
                "saves_count": p.saves_count,
                "viewer_liked": p.id in liked_ids,
                "viewer_saved": p.id in saved_ids,
                "is_owner": bool(viewer_id and p.user_id == viewer_id),
                "is_verified_tripora": False,
                "contribution_label": "Community Contribution — Unverified",
                "trip_id": str(p.trip_id) if p.trip_id else None,
                "destination": (
                    {"id": str(dest.id), "slug": dest.slug, "name": dest.name} if dest else None
                ),
                "author": {
                    "id": str(author.id) if is_public_profile and author else None,
                    "display_name": prof.full_name if prof else "Tripora Traveler",
                    "avatar_url": prof.avatar_url if prof else None,
                    "public_profile_enabled": is_public_profile,
                },
                "created_at": p.created_at,
                "updated_at": p.updated_at,
            }
        )
    return out


@router.get("/posts")
async def list_community_posts(
    q: str | None = None,
    destination_slug: str | None = None,
    post_type: str | None = None,
    mine: bool = False,
    saved_only: bool = False,
    limit: int = Query(default=20, ge=1, le=50),
    offset: int = Query(default=0, ge=0),
    auth: AuthContext | None = Depends(get_optional_auth),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(CommunityPost).where(CommunityPost.deleted_at.is_(None))
    if mine:
        if not auth:
            raise HTTPException(status_code=401, detail="Authentication required for own posts")
        stmt = stmt.where(CommunityPost.user_id == auth.user.id)
    elif saved_only:
        if not auth:
            raise HTTPException(status_code=401, detail="Authentication required for saved posts")
        stmt = stmt.join(PostSave, PostSave.post_id == CommunityPost.id).where(
            PostSave.user_id == auth.user.id,
            or_(
                CommunityPost.user_id == auth.user.id,
                (
                    (CommunityPost.visibility == "public")
                    & (CommunityPost.moderation_status == "approved")
                ),
            ),
        )
    else:
        stmt = stmt.where(
            CommunityPost.visibility == "public",
            CommunityPost.moderation_status == "approved",
        )

    if destination_slug:
        dest = (
            await db.execute(select(Destination).where(Destination.slug == destination_slug))
        ).scalar_one_or_none()
        if not dest:
            return {"total": 0, "limit": limit, "offset": offset, "posts": []}
        stmt = stmt.where(CommunityPost.destination_id == dest.id)

    if post_type:
        stmt = stmt.where(CommunityPost.post_type == post_type)

    if q and q.strip():
        pat = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                CommunityPost.title.ilike(pat),
                CommunityPost.body.ilike(pat),
                CommunityPost.tags_json.ilike(pat),
            )
        )

    total = (
        await db.execute(select(func.count()).select_from(stmt.subquery()))
    ).scalar() or 0
    rows = (
        await db.execute(stmt.order_by(CommunityPost.created_at.desc()).offset(offset).limit(limit))
    ).scalars().all()

    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "posts": await _serialize_posts(db, list(rows), auth.user.id if auth else None),
    }


@router.post(
    "/posts",
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit("community_create", max_requests=20, window_seconds=60))],
)
async def create_community_post(
    payload: CommunityPostCreateIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    post = CommunityPost(
        user_id=auth.user.id,
        destination_id=payload.destination_id,
        trip_id=payload.trip_id,
        post_type=payload.post_type,
        title=payload.title.strip(),
        body=payload.body.strip(),
        tips_json=json.dumps([t.strip() for t in payload.tips if t.strip()]),
        tags_json=json.dumps([t.strip().lower() for t in payload.tags if t.strip()]),
        photos_json=json.dumps(payload.photos),
        visibility=payload.visibility,  # Defaults to 'private' unless user explicitly chooses 'public'
        moderation_status="approved",
    )
    db.add(post)
    await write_audit_log(db, auth.user.id, "community.post_created", "community_post", str(post.id))
    await db.commit()
    await db.refresh(post)
    return (await _serialize_posts(db, [post], auth.user.id))[0]


@router.get("/posts/{post_id}")
async def get_community_post(
    post_id: uuid.UUID,
    auth: AuthContext | None = Depends(get_optional_auth),
    db: AsyncSession = Depends(get_db),
):
    post = (
        await db.execute(
            select(CommunityPost).where(
                CommunityPost.id == post_id, CommunityPost.deleted_at.is_(None)
            )
        )
    ).scalar_one_or_none()
    if not post:
        raise HTTPException(status_code=404, detail="Post not found")
    is_owner = bool(auth and post.user_id == auth.user.id)
    if (post.visibility != "public" or post.moderation_status != "approved") and not is_owner:
        raise HTTPException(status_code=404, detail="Post not found")
    return (await _serialize_posts(db, [post], auth.user.id if auth else None))[0]


@router.patch("/posts/{post_id}")
async def update_community_post(
    post_id: uuid.UUID,
    payload: CommunityPostPatchIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    post = (
        await db.execute(
            select(CommunityPost).where(
                CommunityPost.id == post_id,
                CommunityPost.user_id == auth.user.id,
                CommunityPost.deleted_at.is_(None),
            )
        )
    ).scalar_one_or_none()
    if not post:
        raise HTTPException(status_code=404, detail="Post not found")

    if payload.destination_id is not None:
        post.destination_id = payload.destination_id
    if payload.trip_id is not None:
        post.trip_id = payload.trip_id
    if payload.post_type is not None:
        post.post_type = payload.post_type
    if payload.title is not None:
        post.title = payload.title.strip()
    if payload.body is not None:
        post.body = payload.body.strip()
    if payload.tips is not None:
        post.tips_json = json.dumps([t.strip() for t in payload.tips if t.strip()])
    if payload.tags is not None:
        post.tags_json = json.dumps([t.strip().lower() for t in payload.tags if t.strip()])
    if payload.photos is not None:
        post.photos_json = json.dumps(payload.photos)
    if payload.visibility is not None:
        post.visibility = payload.visibility

    await write_audit_log(db, auth.user.id, "community.post_updated", "community_post", str(post.id))
    await db.commit()
    await db.refresh(post)
    return (await _serialize_posts(db, [post], auth.user.id))[0]


@router.delete("/posts/{post_id}")
async def delete_community_post(
    post_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    post = (
        await db.execute(
            select(CommunityPost).where(
                CommunityPost.id == post_id,
                CommunityPost.user_id == auth.user.id,
                CommunityPost.deleted_at.is_(None),
            )
        )
    ).scalar_one_or_none()
    if not post:
        raise HTTPException(status_code=404, detail="Post not found")
    post.deleted_at = datetime.now(timezone.utc)
    await write_audit_log(db, auth.user.id, "community.post_deleted", "community_post", str(post.id))
    await db.commit()
    return {"deleted": True}


@router.post("/posts/{post_id}/like")
async def toggle_post_like(
    post_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    post = (
        await db.execute(
            select(CommunityPost).where(
                CommunityPost.id == post_id,
                CommunityPost.deleted_at.is_(None),
                or_(CommunityPost.visibility == "public", CommunityPost.user_id == auth.user.id),
            )
        )
    ).scalar_one_or_none()
    if not post:
        raise HTTPException(status_code=404, detail="Post not found")

    existing = (
        await db.execute(
            select(PostLike).where(PostLike.post_id == post.id, PostLike.user_id == auth.user.id)
        )
    ).scalar_one_or_none()
    if existing:
        await db.delete(existing)
        post.likes_count = max(0, post.likes_count - 1)
        liked = False
    else:
        db.add(PostLike(post_id=post.id, user_id=auth.user.id))
        post.likes_count += 1
        liked = True
        if post.user_id != auth.user.id:
            await notify_user(
                db,
                user_id=post.user_id,
                kind="community_like",
                title="Someone liked your travel story",
                body=f'Your post "{post.title}" received a new like.',
                link_url="/community",
            )
    await db.commit()
    return {"liked": liked, "likes_count": post.likes_count}


@router.post("/posts/{post_id}/save")
async def toggle_post_save(
    post_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    post = (
        await db.execute(
            select(CommunityPost).where(
                CommunityPost.id == post_id,
                CommunityPost.deleted_at.is_(None),
                or_(CommunityPost.visibility == "public", CommunityPost.user_id == auth.user.id),
            )
        )
    ).scalar_one_or_none()
    if not post:
        raise HTTPException(status_code=404, detail="Post not found")

    existing = (
        await db.execute(
            select(PostSave).where(PostSave.post_id == post.id, PostSave.user_id == auth.user.id)
        )
    ).scalar_one_or_none()
    if existing:
        await db.delete(existing)
        post.saves_count = max(0, post.saves_count - 1)
        saved = False
    else:
        db.add(PostSave(post_id=post.id, user_id=auth.user.id))
        post.saves_count += 1
        saved = True
    await db.commit()
    return {"saved": saved, "saves_count": post.saves_count}


@router.post(
    "/posts/{post_id}/report",
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit("community_report", max_requests=15, window_seconds=60))],
)
async def report_community_post(
    post_id: uuid.UUID,
    payload: CommunityReportIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    post = (
        await db.execute(
            select(CommunityPost).where(
                CommunityPost.id == post_id, CommunityPost.deleted_at.is_(None)
            )
        )
    ).scalar_one_or_none()
    if not post:
        raise HTTPException(status_code=404, detail="Post not found")
    rep = Report(
        reporter_id=auth.user.id,
        target_type="post",
        target_id=post.id,
        reason=payload.reason.strip(),
        details=payload.details,
        status="pending",
    )
    db.add(rep)
    await db.commit()
    return {"id": str(rep.id), "status": "pending"}
