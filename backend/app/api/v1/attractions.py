import json
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import AuthContext, require_permissions
from app.api.v1.destinations import to_attraction_out
from app.core.database import get_db
from app.core.rate_limit import rate_limit
from app.integrations.routing import haversine_km
from app.models.community import Review
from app.models.geography import (
    Attraction,
    AttractionCategory,
    Destination,
    MediaAsset,
)
from app.schemas.destinations import (
    AttractionCreateIn,
    AttractionDetailOut,
    AttractionOut,
    AttractionPatchIn,
    DataQualitySummaryOut,
    MediaGalleryItemOut,
)
from app.services.audit import write_audit_log
from app.services.geo_queries import query_nearby_attractions
from app.services.tourism_quality import compute_attraction_quality

router = APIRouter(prefix="/attractions", tags=["attractions"])


async def _resolve_published_attraction(
    db: AsyncSession, id_or_slug: str, options: list | None = None
) -> Attraction | None:
    try:
        parsed_uuid = uuid.UUID(id_or_slug)
        cond = Attraction.id == parsed_uuid
    except ValueError:
        cond = Attraction.slug == id_or_slug

    stmt = select(Attraction).where(
        cond, Attraction.deleted_at.is_(None), Attraction.is_published.is_(True)
    )
    if options:
        stmt = stmt.options(*options)
    return (await db.execute(stmt)).scalar_one_or_none()


@router.get("", response_model=list[AttractionOut])
async def list_attractions(
    q: str | None = None,
    destination_id: uuid.UUID | None = None,
    category: str | None = None,
    lat: float | None = Query(default=None, ge=-90, le=90),
    lon: float | None = Query(default=None, ge=-180, le=180),
    radius_km: float = Query(default=50.0, ge=1.0, le=500.0),
    max_duration: int | None = Query(default=None, ge=15, le=720),
    free_only: bool | None = None,
    has_accessibility: bool | None = None,
    sort: str = Query(default="recommended", pattern="^(recommended|nearest|alphabetical|duration)$"),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(Attraction)
        .where(Attraction.deleted_at.is_(None), Attraction.is_published.is_(True))
        .options(
            selectinload(Attraction.category),
            selectinload(Attraction.media_asset),
            selectinload(Attraction.data_source),
            selectinload(Attraction.destination),
        )
    )
    if destination_id:
        stmt = stmt.where(Attraction.destination_id == destination_id)
    rows = (await db.execute(stmt)).scalars().all()

    ql = q.lower().strip() if q else None
    cat_l = category.lower().strip() if category else None
    items: list[AttractionOut] = []

    for a in rows:
        if cat_l and (not a.category or a.category.slug.lower() != cat_l):
            continue
        if ql and ql not in a.name.lower() and ql not in a.description.lower():
            continue
        if max_duration is not None and a.recommended_duration_minutes > max_duration:
            continue
        if has_accessibility and not a.accessibility_notes:
            continue
        if free_only and a.estimated_entry_fee is not None and float(a.estimated_entry_fee) > 0:
            continue

        dist: float | None = None
        if lat is not None and lon is not None:
            dist = round(haversine_km(lat, lon, float(a.latitude), float(a.longitude)), 2)
            if dist > radius_km:
                continue
        items.append(to_attraction_out(a, distance_km=dist))

    if sort == "nearest" and lat is not None and lon is not None:
        items.sort(key=lambda x: (x.distance_km if x.distance_km is not None else 9999.0, x.name.lower()))
    elif sort == "alphabetical":
        items.sort(key=lambda x: x.name.lower())
    elif sort == "duration":
        items.sort(key=lambda x: (x.recommended_duration_minutes, x.name.lower()))

    return items[offset : offset + limit]


@router.get("/categories")
async def list_attraction_categories(db: AsyncSession = Depends(get_db)):
    cats = (await db.execute(select(AttractionCategory).order_by(AttractionCategory.name.asc()))).scalars().all()
    return {
        "categories": [
            {"slug": c.slug, "name": c.name, "icon_name": c.icon_name, "description": c.description}
            for c in cats
        ]
    }


@router.get("/nearby", response_model=list[AttractionOut], dependencies=[Depends(rate_limit("attractions_nearby", 60, 60))])
async def list_nearby_attractions(
    lat: float = Query(ge=-90, le=90),
    lon: float = Query(ge=-180, le=180),
    radius_km: float = Query(default=25.0, ge=1.0, le=500.0),
    category: str | None = None,
    limit: int = Query(default=24, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    paired = await query_nearby_attractions(
        db, latitude=lat, longitude=lon, radius_km=radius_km, category=category, limit=limit
    )
    return [to_attraction_out(a, distance_km=dist) for dist, a in paired]


@router.get("/{id_or_slug}/related", response_model=list[AttractionOut])
async def list_related_attractions(
    id_or_slug: str,
    limit: int = Query(default=6, ge=1, le=20),
    db: AsyncSession = Depends(get_db),
):
    attr = await _resolve_published_attraction(db, id_or_slug)
    if not attr:
        raise HTTPException(status_code=404, detail="Attraction not found")

    stmt = (
        select(Attraction)
        .where(
            Attraction.id != attr.id,
            Attraction.deleted_at.is_(None),
            Attraction.is_published.is_(True),
            Attraction.destination_id == attr.destination_id,
        )
        .options(
            selectinload(Attraction.category),
            selectinload(Attraction.media_asset),
            selectinload(Attraction.data_source),
            selectinload(Attraction.destination),
        )
    )
    peers = (await db.execute(stmt)).scalars().all()
    paired = []
    for p in peers:
        same_cat = 0 if p.category_id == attr.category_id else 1
        dist = round(haversine_km(attr.latitude, attr.longitude, p.latitude, p.longitude), 2)
        paired.append((same_cat, dist, p))
    paired.sort(key=lambda t: (t[0], t[1]))
    return [to_attraction_out(p, distance_km=dist) for _, dist, p in paired[:limit]]


@router.get("/{id_or_slug}", response_model=AttractionDetailOut)
async def get_attraction(id_or_slug: str, db: AsyncSession = Depends(get_db)):
    attr = await _resolve_published_attraction(
        db,
        id_or_slug,
        options=[
            selectinload(Attraction.category),
            selectinload(Attraction.media_asset).selectinload(MediaAsset.licence),
            selectinload(Attraction.data_source),
            selectinload(Attraction.destination).selectinload(Destination.country),
        ],
    )
    if not attr:
        raise HTTPException(status_code=404, detail="Attraction not found")

    # Verified rating only from approved reviews (never fabricated)
    rev_rows = (
        await db.execute(
            select(Review.rating).where(
                Review.attraction_id == attr.id,
                Review.moderation_status == "approved",
                Review.deleted_at.is_(None),
            )
        )
    ).scalars().all()
    verified_rating = round(sum(rev_rows) / len(rev_rows), 1) if rev_rows else None

    nearby_paired = await query_nearby_attractions(
        db,
        latitude=float(attr.latitude),
        longitude=float(attr.longitude),
        radius_km=30.0,
        limit=6,
        exclude_id=attr.id,
    )

    related_stmt = (
        select(Attraction)
        .where(
            Attraction.id != attr.id,
            Attraction.destination_id == attr.destination_id,
            Attraction.deleted_at.is_(None),
            Attraction.is_published.is_(True),
        )
        .options(
            selectinload(Attraction.category),
            selectinload(Attraction.media_asset),
            selectinload(Attraction.data_source),
            selectinload(Attraction.destination),
        )
        .limit(6)
    )
    related_rows = (await db.execute(related_stmt)).scalars().all()

    gallery: list[MediaGalleryItemOut] = []
    if attr.media_asset:
        lic = attr.media_asset.__dict__.get("licence")
        gallery.append(
            MediaGalleryItemOut(
                url=attr.media_asset.url,
                alt_text=attr.media_asset.alt_text or attr.name,
                attribution=attr.media_asset.attribution,
                source_page_url=attr.media_asset.source_page_url,
                licence_name=lic.name if lic else None,
                licence_code=lic.code if lic else None,
                is_hero=True,
            )
        )

    base = to_attraction_out(attr, verified_rating=verified_rating, review_count=len(rev_rows))
    dest_obj = attr.__dict__.get("destination")
    country_obj = dest_obj.__dict__.get("country") if dest_obj else None
    tips = []
    if attr.accessibility_notes:
        tips.append(attr.accessibility_notes)
    if attr.opening_hours_notes:
        tips.append(f"Reported hours: {attr.opening_hours_notes}")

    return AttractionDetailOut(
        **base.model_dump(),
        country_name=country_obj.name if country_obj else None,
        category_name=attr.category.name if attr.category else None,
        licence_name=(
            attr.media_asset.licence.name
            if attr.media_asset and attr.media_asset.__dict__.get("licence")
            else None
        ),
        source_page_url=attr.media_asset.source_page_url if attr.media_asset else None,
        travel_tips=tips,
        updated_at=attr.updated_at,
        gallery=gallery,
        nearby_attractions=[to_attraction_out(n, distance_km=d) for d, n in nearby_paired],
        related_attractions=[
            to_attraction_out(
                r,
                distance_km=round(haversine_km(attr.latitude, attr.longitude, r.latitude, r.longitude), 2),
            )
            for r in related_rows
        ],
        subcategory=attr.subcategory,
        address_text=attr.address_text,
        history_significance=attr.history_significance or "",
        best_season=attr.best_season,
        visitor_rules=attr.visitor_rules or "",
        photography_rules=attr.photography_rules or "",
        facilities=(
            json.loads(attr.facilities_json)
            if attr.facilities_json and attr.facilities_json.startswith("[")
            else []
        ),
        safety_guidance=attr.safety_guidance or "",
        quality_summary=DataQualitySummaryOut(**compute_attraction_quality(attr)),
    )


@router.post("", response_model=AttractionOut, status_code=status.HTTP_201_CREATED)
async def create_attraction(
    payload: AttractionCreateIn,
    auth: AuthContext = Depends(require_permissions("admin:attractions:write")),
    db: AsyncSession = Depends(get_db),
):
    existing = (
        await db.execute(select(Attraction).where(Attraction.slug == payload.slug))
    ).scalar_one_or_none()
    if existing:
        raise HTTPException(status_code=409, detail="Attraction slug already exists")

    cat = (
        await db.execute(select(AttractionCategory).where(AttractionCategory.slug == payload.category_slug))
    ).scalar_one_or_none()
    if not cat:
        cat = AttractionCategory(slug=payload.category_slug, name=payload.category_slug.title())
        db.add(cat)
        await db.flush()

    attr = Attraction(
        destination_id=payload.destination_id,
        category_id=cat.id,
        slug=payload.slug,
        name=payload.name,
        description=payload.description,
        latitude=payload.latitude,
        longitude=payload.longitude,
        recommended_duration_minutes=payload.recommended_duration_minutes,
        entry_fee_notes=payload.entry_fee_notes,
        opening_hours_notes=payload.opening_hours_notes,
        accessibility_notes=payload.accessibility_notes,
        is_published=payload.is_published,
        verification_status="pending",
    )
    db.add(attr)
    await db.flush()
    await write_audit_log(
        db, auth.user.id, "attraction.created", "attraction", str(attr.id),
        metadata={"slug": attr.slug},
    )
    await db.commit()
    return await _load_attr(db, attr.id)


@router.patch("/{attraction_id}", response_model=AttractionOut)
async def update_attraction(
    attraction_id: uuid.UUID,
    payload: AttractionPatchIn,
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

    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(attr, field, val)
    if payload.verification_status == "verified":
        attr.verified_at = datetime.now(timezone.utc)
        attr.verified_by_id = auth.user.id

    await write_audit_log(
        db, auth.user.id, "attraction.updated", "attraction", str(attr.id),
        metadata=payload.model_dump(exclude_unset=True),
    )
    await db.commit()
    return await _load_attr(db, attr.id)


@router.delete("/{attraction_id}")
async def archive_attraction(
    attraction_id: uuid.UUID,
    auth: AuthContext = Depends(require_permissions("admin:attractions:write")),
    db: AsyncSession = Depends(get_db),
):
    attr = (await db.execute(select(Attraction).where(Attraction.id == attraction_id))).scalar_one_or_none()
    if not attr:
        raise HTTPException(status_code=404, detail="Attraction not found")
    attr.deleted_at = datetime.now(timezone.utc)
    attr.is_published = False
    await write_audit_log(db, auth.user.id, "attraction.archived", "attraction", str(attr.id))
    await db.commit()
    return {"archived": True}


async def _load_attr(db: AsyncSession, attraction_id: uuid.UUID) -> AttractionOut:
    attr = (
        await db.execute(
            select(Attraction)
            .where(Attraction.id == attraction_id)
            .options(
                selectinload(Attraction.category),
                selectinload(Attraction.media_asset),
                selectinload(Attraction.data_source),
                selectinload(Attraction.destination),
            )
        )
    ).scalar_one()
    return to_attraction_out(attr)
