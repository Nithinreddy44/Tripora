import json
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import AuthContext, get_current_auth, get_optional_auth
from app.core.database import get_db
from app.core.rate_limit import rate_limit
from app.models.auth import User
from app.models.community import Report, Review, ReviewHelpfulVote
from app.schemas.community import CommunityReportIn, ReviewPatchIn
from app.schemas.trips import ReviewCreateIn

router = APIRouter(tags=["reviews-and-reports"])


class ReportCreateIn(BaseModel):
    target_type: str = Field(pattern="^(destination|attraction|review|trip|post)$")
    target_id: uuid.UUID
    reason: str = Field(min_length=3, max_length=160)
    details: str | None = Field(default=None, max_length=1000)


def _safe_photos(raw: str | None) -> list[str]:
    if not raw:
        return []
    try:
        v = json.loads(raw)
        return [str(x) for x in v] if isinstance(v, list) else []
    except Exception:
        return []


@router.get("/reviews")
async def list_reviews(
    destination_id: uuid.UUID | None = None,
    attraction_id: uuid.UUID | None = None,
    include_mine: bool = False,
    limit: int = Query(default=20, ge=1, le=50),
    offset: int = Query(default=0, ge=0),
    auth: AuthContext | None = Depends(get_optional_auth),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Review).where(Review.deleted_at.is_(None))
    if include_mine and auth:
        stmt = stmt.where(
            or_(Review.moderation_status == "approved", Review.user_id == auth.user.id)
        )
    else:
        stmt = stmt.where(Review.moderation_status == "approved")

    if destination_id:
        stmt = stmt.where(Review.destination_id == destination_id)
    if attraction_id:
        stmt = stmt.where(Review.attraction_id == attraction_id)

    total = (
        await db.execute(select(func.count()).select_from(stmt.subquery()))
    ).scalar() or 0

    rows = (
        await db.execute(stmt.order_by(Review.created_at.desc()).offset(offset).limit(limit))
    ).scalars().all()

    user_ids = {r.user_id for r in rows}
    users = {}
    if user_ids:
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

    helpful_ids: set[uuid.UUID] = set()
    if auth and rows:
        helpful_ids = set(
            (
                await db.execute(
                    select(ReviewHelpfulVote.review_id).where(
                        ReviewHelpfulVote.user_id == auth.user.id,
                        ReviewHelpfulVote.review_id.in_([r.id for r in rows]),
                    )
                )
            )
            .scalars()
            .all()
        )

    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "reviews": [
            {
                "id": str(r.id),
                "rating": r.rating,
                "title": r.title,
                "body": r.body,
                "photos": _safe_photos(r.photos_json),
                "helpful_count": r.helpful_count,
                "viewer_helpful": r.id in helpful_ids,
                "is_verified_visit": r.is_verified_visit,
                "moderation_status": r.moderation_status,
                "is_owner": bool(auth and r.user_id == auth.user.id),
                "author_name": (
                    users[r.user_id].profile.full_name
                    if r.user_id in users and users[r.user_id].profile
                    else "Tripora Traveler"
                ),
                "created_at": r.created_at,
            }
            for r in rows
        ],
    }


@router.post(
    "/reviews",
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit("reviews_create", max_requests=15, window_seconds=60))],
)
async def create_review(
    payload: ReviewCreateIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    if not payload.destination_id and not payload.attraction_id:
        raise HTTPException(status_code=400, detail="Provide destination_id or attraction_id")

    dup_stmt = select(Review).where(
        Review.user_id == auth.user.id,
        Review.deleted_at.is_(None),
        Review.destination_id == payload.destination_id,
        Review.attraction_id == payload.attraction_id,
    )
    existing = (await db.execute(dup_stmt)).scalar_one_or_none()
    if existing:
        raise HTTPException(
            status_code=409,
            detail="You already reviewed this place. Please edit your existing review instead.",
        )

    review = Review(
        user_id=auth.user.id,
        destination_id=payload.destination_id,
        attraction_id=payload.attraction_id,
        rating=payload.rating,
        title=payload.title.strip(),
        body=payload.body.strip(),
        photos_json=json.dumps(payload.photos),
        moderation_status="pending",
    )
    db.add(review)
    await db.commit()
    await db.refresh(review)
    return {
        "id": str(review.id),
        "rating": review.rating,
        "title": review.title,
        "body": review.body,
        "moderation_status": review.moderation_status,
    }


@router.patch("/reviews/{review_id}")
async def update_review(
    review_id: uuid.UUID,
    payload: ReviewPatchIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    review = (
        await db.execute(
            select(Review).where(
                Review.id == review_id,
                Review.user_id == auth.user.id,
                Review.deleted_at.is_(None),
            )
        )
    ).scalar_one_or_none()
    if not review:
        raise HTTPException(status_code=404, detail="Review not found")

    if payload.rating is not None:
        review.rating = payload.rating
    if payload.title is not None:
        review.title = payload.title.strip()
    if payload.body is not None:
        review.body = payload.body.strip()
    if payload.photos is not None:
        review.photos_json = json.dumps(payload.photos)
    review.moderation_status = "pending"
    await db.commit()
    return {
        "id": str(review.id),
        "rating": review.rating,
        "title": review.title,
        "body": review.body,
        "moderation_status": review.moderation_status,
    }


@router.delete("/reviews/{review_id}")
async def delete_review(
    review_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    review = (
        await db.execute(
            select(Review).where(
                Review.id == review_id,
                Review.user_id == auth.user.id,
                Review.deleted_at.is_(None),
            )
        )
    ).scalar_one_or_none()
    if not review:
        raise HTTPException(status_code=404, detail="Review not found")
    review.deleted_at = datetime.now(timezone.utc)
    await db.commit()
    return {"deleted": True}


@router.post("/reviews/{review_id}/helpful")
async def toggle_review_helpful(
    review_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    review = (
        await db.execute(
            select(Review).where(Review.id == review_id, Review.deleted_at.is_(None))
        )
    ).scalar_one_or_none()
    if not review:
        raise HTTPException(status_code=404, detail="Review not found")

    existing = (
        await db.execute(
            select(ReviewHelpfulVote).where(
                ReviewHelpfulVote.review_id == review.id,
                ReviewHelpfulVote.user_id == auth.user.id,
            )
        )
    ).scalar_one_or_none()
    if existing:
        await db.delete(existing)
        review.helpful_count = max(0, review.helpful_count - 1)
        voted = False
    else:
        db.add(ReviewHelpfulVote(review_id=review.id, user_id=auth.user.id))
        review.helpful_count += 1
        voted = True
    await db.commit()
    return {"helpful": voted, "helpful_count": review.helpful_count}


@router.post("/reviews/{review_id}/report", status_code=status.HTTP_201_CREATED)
async def report_review(
    review_id: uuid.UUID,
    payload: CommunityReportIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    rep = Report(
        reporter_id=auth.user.id,
        target_type="review",
        target_id=review_id,
        reason=payload.reason.strip(),
        details=payload.details,
        status="pending",
    )
    db.add(rep)
    await db.commit()
    return {"id": str(rep.id), "status": "pending"}


@router.post("/reports", status_code=status.HTTP_201_CREATED)
async def create_report(
    payload: ReportCreateIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    rep = Report(
        reporter_id=auth.user.id,
        target_type=payload.target_type,
        target_id=payload.target_id,
        reason=payload.reason,
        details=payload.details,
        status="pending",
    )
    db.add(rep)
    await db.commit()
    return {"id": str(rep.id), "status": "pending"}
