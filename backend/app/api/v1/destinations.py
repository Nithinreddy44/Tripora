import json
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import AuthContext, get_current_auth, require_permissions
from app.core.cache import cache_service
from app.core.database import get_db
from app.core.rate_limit import rate_limit
from app.integrations.routing import haversine_km
from app.models.community import Report
from app.models.geography import (
    Attraction,
    Country,
    Destination,
    DestinationImage,
    MediaAsset,
    Region,
)
from app.schemas.destinations import (
    AttractionOut,
    DataQualitySummaryOut,
    DestinationCreateIn,
    DestinationDetailOut,
    DestinationEventOut,
    DestinationPatchIn,
    DestinationSummaryOut,
    ExperienceItemOut,
    MediaGalleryItemOut,
    TransitDetailsOut,
)
from app.services.audit import write_audit_log
from app.services.geo_queries import query_nearby_destinations
from app.services.tourism_quality import compute_destination_quality

router = APIRouter(prefix="/destinations", tags=["destinations"])


def _safe_json_list(raw: str | None) -> list:
    if not raw:
        return []
    try:
        val = json.loads(raw)
        return val if isinstance(val, list) else []
    except Exception:
        return []


def _safe_json_dict(raw: str | None) -> dict:
    if not raw:
        return {}
    try:
        val = json.loads(raw)
        return val if isinstance(val, dict) else {}
    except Exception:
        return {}


def to_destination_summary(
    d: Destination, distance_km: float | None = None
) -> DestinationSummaryOut:
    hero_url = None
    hero_attr = None
    hero_lic = None
    hero_src = None
    hero_verified = False
    for img in sorted(d.images, key=lambda x: (not x.is_hero, x.sort_order)):
        asset = img.media_asset
        if asset and getattr(asset, "verification_status", "verified") not in ("flagged", "removed"):
            hero_url = asset.url
            hero_attr = asset.attribution
            hero_lic = asset.licence_name
            hero_src = asset.source_page_url
            hero_verified = getattr(asset, "verification_status", "verified") == "verified"
            break
    return DestinationSummaryOut(
        id=d.id,
        slug=d.slug,
        name=d.name,
        country_name=d.country.name if d.country else "",
        country_code=d.country.iso_code if d.country else "",
        continent=d.country.continent if d.country else "Global",
        region_name=d.region.name if d.region else None,
        destination_type=d.destination_type or "city",
        tagline=d.tagline,
        summary=d.summary,
        latitude=d.latitude,
        longitude=d.longitude,
        recommended_days_min=d.recommended_days_min,
        recommended_days_max=d.recommended_days_max,
        best_season=d.best_season,
        estimated_daily_budget_usd=d.estimated_daily_budget_usd,
        estimated_daily_budget_min=d.estimated_daily_budget_min,
        estimated_daily_budget_max=d.estimated_daily_budget_max,
        default_currency=d.default_currency or "USD",
        view_count=d.view_count,
        travel_styles=_safe_json_list(d.travel_styles_json),
        hero_image_url=hero_url,
        hero_image_attribution=hero_attr,
        hero_image_licence=hero_lic,
        hero_image_source_url=hero_src,
        hero_image_verified=hero_verified,
        verification_status=d.verification_status,
        is_published=d.is_published,
        is_featured=d.is_featured,
        is_seed_data=d.is_seed_data,
        source_name=d.data_source.name if d.data_source else None,
        distance_km=distance_km,
    )


def to_attraction_out(
    a: Attraction,
    distance_km: float | None = None,
    verified_rating: float | None = None,
    review_count: int = 0,
) -> AttractionOut:
    loaded_dest = a.__dict__.get("destination")
    return AttractionOut(
        id=a.id,
        destination_id=a.destination_id,
        slug=a.slug,
        name=a.name,
        category=a.category.slug if a.category else "heritage",
        description=a.description,
        latitude=a.latitude,
        longitude=a.longitude,
        recommended_duration_minutes=a.recommended_duration_minutes,
        estimated_entry_fee=a.estimated_entry_fee,
        currency_code=a.currency_code,
        entry_fee_notes=a.entry_fee_notes,
        opening_hours_notes=a.opening_hours_notes,
        website_url=a.website_url,
        accessibility_notes=a.accessibility_notes,
        image_url=a.media_asset.url if a.media_asset else None,
        image_attribution=a.media_asset.attribution if a.media_asset else None,
        verification_status=a.verification_status,
        is_published=a.is_published,
        is_seed_data=a.is_seed_data,
        source_name=a.data_source.name if a.data_source else None,
        distance_km=distance_km,
        destination_slug=loaded_dest.slug if loaded_dest else None,
        destination_name=loaded_dest.name if loaded_dest else None,
        verified_rating=verified_rating,
        review_count=review_count,
    )


def _media_to_gallery_item(asset: MediaAsset, alt_fallback: str, is_hero: bool = False) -> MediaGalleryItemOut:
    loaded_lic = asset.__dict__.get("licence")
    return MediaGalleryItemOut(
        url=asset.url,
        alt_text=asset.alt_text or alt_fallback,
        attribution=asset.attribution,
        source_page_url=asset.source_page_url,
        licence_name=loaded_lic.name if loaded_lic else None,
        licence_code=loaded_lic.code if loaded_lic else None,
        is_hero=is_hero,
    )


async def _resolve_published_destination(
    db: AsyncSession, id_or_slug: str, options: list | None = None
) -> Destination | None:
    opts = options or []
    try:
        parsed = uuid.UUID(id_or_slug)
        cond = Destination.id == parsed
    except ValueError:
        cond = Destination.slug == id_or_slug

    stmt = select(Destination).where(
        cond, Destination.deleted_at.is_(None), Destination.is_published.is_(True)
    )
    if opts:
        stmt = stmt.options(*opts)
    dest = (await db.execute(stmt)).scalar_one_or_none()
    if dest is not None:
        return dest

    # Clean short-slug alias fallback (e.g. /destinations/rameswaram -> rameswaram-india)
    if "-" not in id_or_slug:
        alias_stmt = select(Destination).where(
            Destination.slug.ilike(f"{id_or_slug}-%"),
            Destination.deleted_at.is_(None),
            Destination.is_published.is_(True),
        )
        if opts:
            alias_stmt = alias_stmt.options(*opts)
        matches = (await db.execute(alias_stmt)).scalars().all()
        if len(matches) == 1:
            return matches[0]
    return None


@router.get("/featured", response_model=list[DestinationSummaryOut])
async def list_featured_destinations(
    limit: int = Query(default=12, ge=1, le=50),
    db: AsyncSession = Depends(get_db),
):
    cache_key = f"destinations:featured:{limit}"
    cached = await cache_service.get_json(cache_key)
    if cached:
        return [DestinationSummaryOut(**item) for item in cached]

    stmt = (
        select(Destination)
        .where(
            Destination.deleted_at.is_(None),
            Destination.is_published.is_(True),
            Destination.is_featured.is_(True),
        )
        .options(
            selectinload(Destination.country),
            selectinload(Destination.region),
            selectinload(Destination.data_source),
            selectinload(Destination.images).selectinload(DestinationImage.media_asset),
        )
        .order_by(Destination.view_count.desc(), Destination.name.asc())
        .limit(limit)
    )
    rows = (await db.execute(stmt)).scalars().all()
    summaries = [to_destination_summary(d) for d in rows]
    await cache_service.set_json(cache_key, [s.model_dump(mode="json") for s in summaries], ttl_seconds=300)
    return summaries


@router.get("/trending", response_model=list[DestinationSummaryOut])
async def list_trending_destinations(
    limit: int = Query(default=12, ge=1, le=50),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(Destination)
        .where(Destination.deleted_at.is_(None), Destination.is_published.is_(True))
        .options(
            selectinload(Destination.country),
            selectinload(Destination.region),
            selectinload(Destination.data_source),
            selectinload(Destination.images).selectinload(DestinationImage.media_asset),
        )
        .order_by(Destination.view_count.desc(), Destination.is_featured.desc(), Destination.name.asc())
        .limit(limit)
    )
    rows = (await db.execute(stmt)).scalars().all()
    return [to_destination_summary(d) for d in rows]


@router.get("", response_model=list[DestinationSummaryOut])
async def list_destinations(
    q: str | None = None,
    country: str | None = None,
    continent: str | None = None,
    region: str | None = None,
    style: str | None = None,
    category: str | None = None,
    budget: str | None = None,
    duration_days: int | None = Query(default=None, ge=1, le=30),
    featured: bool | None = None,
    sort: str = Query(default="popular", pattern="^(popular|alphabetical|budget_asc|budget_desc)$"),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(Destination)
        .where(Destination.deleted_at.is_(None), Destination.is_published.is_(True))
        .options(
            selectinload(Destination.country),
            selectinload(Destination.region),
            selectinload(Destination.data_source),
            selectinload(Destination.images).selectinload(DestinationImage.media_asset),
            selectinload(Destination.attractions).selectinload(Attraction.category),
        )
    )
    if featured is not None:
        stmt = stmt.where(Destination.is_featured.is_(featured))

    rows = (await db.execute(stmt)).scalars().all()

    filtered = []
    for d in rows:
        s = to_destination_summary(d)
        if q:
            ql = q.lower().strip()
            if not (
                ql in s.name.lower()
                or ql in s.country_name.lower()
                or (s.region_name and ql in s.region_name.lower())
                or ql in s.summary.lower()
            ):
                continue
        if country:
            cl = country.lower().strip()
            if s.country_name.lower() != cl and s.country_code.lower() != cl:
                continue
        if continent:
            if s.continent.lower() != continent.lower().strip():
                continue
        if region:
            rl = region.lower().strip()
            if not s.region_name or rl not in s.region_name.lower():
                continue
        if style:
            sl = style.lower().strip()
            if not any(st.lower() == sl for st in s.travel_styles):
                continue
        if category:
            cat_l = category.lower().strip()
            has_cat = any(
                a.deleted_at is None
                and a.is_published
                and a.category
                and a.category.slug.lower() == cat_l
                for a in d.attractions
            )
            if not has_cat:
                continue
        if budget:
            bl = budget.lower().strip()
            bval = float(s.estimated_daily_budget_usd) if s.estimated_daily_budget_usd is not None else None
            if bl == "budget" and (bval is None or bval > 80):
                continue
            if bl == "moderate" and (bval is None or bval <= 80 or bval > 185):
                continue
            if bl == "luxury" and (bval is None or bval <= 185):
                continue
        if duration_days is not None:
            if not (s.recommended_days_min <= duration_days <= max(s.recommended_days_max, s.recommended_days_min + 2)):
                continue
        filtered.append(s)

    if sort == "alphabetical":
        filtered.sort(key=lambda x: x.name.lower())
    elif sort == "budget_asc":
        filtered.sort(key=lambda x: (x.estimated_daily_budget_usd is None, float(x.estimated_daily_budget_usd or 9999), x.name.lower()))
    elif sort == "budget_desc":
        filtered.sort(key=lambda x: (x.estimated_daily_budget_usd is None, -float(x.estimated_daily_budget_usd or 0), x.name.lower()))
    else:
        filtered.sort(key=lambda x: (not x.is_featured, -x.view_count, x.name.lower()))

    return filtered[offset : offset + limit]


@router.get("/{id_or_slug}/attractions")
async def list_destination_attractions(
    id_or_slug: str,
    category: str | None = None,
    max_duration: int | None = Query(default=None, ge=15, le=720),
    has_accessibility: bool | None = None,
    free_only: bool | None = None,
    sort: str = Query(default="recommended", pattern="^(recommended|nearest|alphabetical|duration)$"),
    limit: int = Query(default=24, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: AsyncSession = Depends(get_db),
):
    dest = await _resolve_published_destination(
        db,
        id_or_slug,
        options=[
            selectinload(Destination.attractions).selectinload(Attraction.category),
            selectinload(Destination.attractions).selectinload(Attraction.media_asset),
            selectinload(Destination.attractions).selectinload(Attraction.data_source),
            selectinload(Destination.events),
            selectinload(Destination.aliases),
        ],
    )
    if not dest:
        raise HTTPException(status_code=404, detail="Destination not found")

    items: list[AttractionOut] = []
    for a in dest.attractions:
        if a.deleted_at is not None or not a.is_published:
            continue
        if category and (not a.category or a.category.slug.lower() != category.lower().strip()):
            continue
        if max_duration is not None and a.recommended_duration_minutes > max_duration:
            continue
        if has_accessibility and not a.accessibility_notes:
            continue
        if free_only and a.estimated_entry_fee is not None and float(a.estimated_entry_fee) > 0:
            continue
        dist = round(haversine_km(dest.latitude, dest.longitude, a.latitude, a.longitude), 2)
        items.append(to_attraction_out(a, distance_km=dist))

    if sort == "alphabetical":
        items.sort(key=lambda x: x.name.lower())
    elif sort == "nearest":
        items.sort(key=lambda x: (x.distance_km if x.distance_km is not None else 9999.0, x.name.lower()))
    elif sort == "duration":
        items.sort(key=lambda x: (x.recommended_duration_minutes, x.name.lower()))

    return {
        "destination_slug": dest.slug,
        "total": len(items),
        "limit": limit,
        "offset": offset,
        "attractions": items[offset : offset + limit],
    }


@router.get("/{id_or_slug}/nearby", response_model=list[DestinationSummaryOut])
async def list_nearby_destinations(
    id_or_slug: str,
    limit: int = Query(default=6, ge=1, le=24),
    db: AsyncSession = Depends(get_db),
):
    dest = await _resolve_published_destination(db, id_or_slug)
    if not dest:
        raise HTTPException(status_code=404, detail="Destination not found")
    paired = await query_nearby_destinations(
        db, float(dest.latitude), float(dest.longitude), exclude_id=dest.id, limit=limit
    )
    return [to_destination_summary(d, distance_km=dist) for dist, d in paired]


@router.get("/{id_or_slug}/experiences", response_model=list[ExperienceItemOut])
async def list_destination_experiences(
    id_or_slug: str,
    db: AsyncSession = Depends(get_db),
):
    dest = await _resolve_published_destination(
        db,
        id_or_slug,
        options=[
            selectinload(Destination.country),
            selectinload(Destination.images).selectinload(DestinationImage.media_asset),
            selectinload(Destination.attractions).selectinload(Attraction.category),
            selectinload(Destination.attractions).selectinload(Attraction.media_asset),
        ],
    )
    if not dest:
        raise HTTPException(status_code=404, detail="Destination not found")

    hero_img = None
    for img in sorted(dest.images, key=lambda x: (not x.is_hero, x.sort_order)):
        if img.media_asset:
            hero_img = img.media_asset.url
            break

    experiences: list[ExperienceItemOut] = []
    # Ground experiences in published attractions and curated DB local_experiences / cuisine
    seen_titles: set[str] = set()
    for attr in [a for a in dest.attractions if a.deleted_at is None and a.is_published][:6]:
        seen_titles.add(attr.name.lower())
        experiences.append(
            ExperienceItemOut(
                id=str(attr.id),
                title=attr.name,
                category=attr.category.name if attr.category else "Experience",
                location=f"{dest.name}, {dest.country.name if dest.country else ''}".strip(", "),
                description=attr.description,
                image_url=attr.media_asset.url if attr.media_asset else hero_img,
                href=f"/attractions/{attr.slug}",
                duration=f"~{attr.recommended_duration_minutes} mins",
            )
        )
    for idx, exp in enumerate(_safe_json_list(dest.local_experiences_json)[:4]):
        if str(exp).lower() in seen_titles:
            continue
        experiences.append(
            ExperienceItemOut(
                id=f"{dest.slug}-exp-{idx}",
                title=str(exp),
                category="Local Culture",
                location=dest.name,
                description=f"Curated regional experience in {dest.name}.",
                image_url=hero_img,
                href=f"/plan-trip?destination={dest.slug}",
            )
        )
    return experiences


@router.get("/{slug}", response_model=DestinationDetailOut)
async def get_destination_by_slug(slug: str, db: AsyncSession = Depends(get_db)):
    cache_key = f"destination:detail:{slug}"
    cached = await cache_service.get_json(cache_key)
    if cached:
        return DestinationDetailOut(**cached)

    dest = await _resolve_published_destination(
        db,
        slug,
        options=[
            selectinload(Destination.country),
            selectinload(Destination.region),
            selectinload(Destination.data_source),
            selectinload(Destination.images)
            .selectinload(DestinationImage.media_asset)
            .selectinload(MediaAsset.licence),
            selectinload(Destination.attractions).selectinload(Attraction.category),
            selectinload(Destination.attractions)
            .selectinload(Attraction.media_asset)
            .selectinload(MediaAsset.licence),
            selectinload(Destination.attractions).selectinload(Attraction.data_source),
            selectinload(Destination.events),
            selectinload(Destination.aliases),
        ],
    )
    if not dest:
        raise HTTPException(status_code=404, detail="Destination not found")

    dest.view_count += 1
    await db.commit()

    paired_nearby = await query_nearby_destinations(
        db, float(dest.latitude), float(dest.longitude), exclude_id=dest.id, limit=4
    )

    summary = to_destination_summary(dest)
    published_attractions = [
        to_attraction_out(
            a,
            distance_km=round(haversine_km(dest.latitude, dest.longitude, a.latitude, a.longitude), 2),
        )
        for a in dest.attractions
        if a.deleted_at is None and a.is_published
    ]

    # Collect unique licensed gallery images from destination and its published attractions
    gallery: list[MediaGalleryItemOut] = []
    seen_urls: set[str] = set()
    for img in sorted(dest.images, key=lambda x: (not x.is_hero, x.sort_order)):
        if img.media_asset and img.media_asset.url not in seen_urls:
            seen_urls.add(img.media_asset.url)
            gallery.append(
                _media_to_gallery_item(
                    img.media_asset, f"{dest.name}, {summary.country_name}", is_hero=img.is_hero
                )
            )
    for a in dest.attractions:
        if a.deleted_at is None and a.is_published and a.media_asset and a.media_asset.url not in seen_urls:
            seen_urls.add(a.media_asset.url)
            gallery.append(_media_to_gallery_item(a.media_asset, a.name, is_hero=False))

    transit_raw = _safe_json_dict(dest.transit_modes_json)
    transit_details = TransitDetailsOut(**transit_raw) if transit_raw else TransitDetailsOut()

    detail_out = DestinationDetailOut(
        **summary.model_dump(),
        why_visit=_safe_json_list(dest.why_visit_json),
        local_experiences=_safe_json_list(dest.local_experiences_json),
        food_and_cuisine=_safe_json_list(dest.food_and_cuisine_json),
        culture_and_traditions=dest.culture_and_traditions,
        transportation_info=dest.transportation_info,
        transit_details=transit_details,
        travel_tips=_safe_json_list(dest.travel_tips_json),
        budget_assumptions=dest.budget_assumptions,
        local_language=dest.country.default_language if dest.country else None,
        local_currency=dest.country.default_currency if dest.country else (dest.default_currency or "USD"),
        timezone=dest.timezone or (dest.country.timezone_hint if dest.country else None),
        updated_at=dest.updated_at,
        gallery=gallery,
        attractions=published_attractions,
        nearby_destinations=[to_destination_summary(o, distance_km=dist) for dist, o in paired_nearby],
        faqs=_safe_json_list(dest.faqs_json),
        local_name=dest.local_name,
        aliases=_safe_json_list(dest.aliases_json) + [al.name for al in dest.aliases],
        historical_background=dest.historical_background or "",
        geography_notes=dest.geography_notes or "",
        languages_spoken=_safe_json_list(dest.languages_spoken_json),
        customs_notes=dest.customs_notes or "",
        safety_advisory=dest.safety_advisory or "",
        official_website_url=dest.official_website_url,
        population_estimate=dest.population_estimate,
        events_and_festivals=[
            DestinationEventOut(
                name=ev.name,
                season_or_months=ev.season_or_months,
                description=ev.description,
                source_url=ev.source_url,
                verification_status=ev.verification_status,
            )
            for ev in dest.events
        ],
        quality_summary=DataQualitySummaryOut(**compute_destination_quality(dest)),
    )
    await cache_service.set_json(cache_key, detail_out.model_dump(mode="json"), ttl_seconds=180)
    if dest.slug != slug:
        await cache_service.set_json(
            f"destination:detail:{dest.slug}", detail_out.model_dump(mode="json"), ttl_seconds=180
        )
    return detail_out


@router.post("", response_model=DestinationSummaryOut, status_code=status.HTTP_201_CREATED)
async def create_destination(
    payload: DestinationCreateIn,
    auth: AuthContext = Depends(require_permissions("admin:destinations:write")),
    db: AsyncSession = Depends(get_db),
):
    existing = (
        await db.execute(select(Destination).where(Destination.slug == payload.slug))
    ).scalar_one_or_none()
    if existing:
        raise HTTPException(status_code=409, detail="Destination slug already exists")

    country = (
        await db.execute(select(Country).where(Country.iso_code == payload.country_iso.upper()))
    ).scalar_one_or_none()
    if not country:
        country = Country(
            iso_code=payload.country_iso.upper(),
            name=payload.country_iso.upper(),
            continent="Global",
        )
        db.add(country)
        await db.flush()

    region_id = None
    if payload.region_name:
        r_slug = payload.region_name.lower().replace(" ", "-")
        region = (
            await db.execute(
                select(Region).where(Region.country_id == country.id, Region.slug == r_slug)
            )
        ).scalar_one_or_none()
        if not region:
            region = Region(country_id=country.id, name=payload.region_name, slug=r_slug)
            db.add(region)
            await db.flush()
        region_id = region.id

    dest = Destination(
        slug=payload.slug,
        name=payload.name,
        country_id=country.id,
        region_id=region_id,
        tagline=payload.tagline,
        summary=payload.summary,
        latitude=payload.latitude,
        longitude=payload.longitude,
        recommended_days_min=payload.recommended_days_min,
        recommended_days_max=payload.recommended_days_max,
        best_season=payload.best_season,
        estimated_daily_budget_usd=payload.estimated_daily_budget_usd,
        travel_styles_json=json.dumps(payload.travel_styles),
        is_published=payload.is_published,
        is_featured=payload.is_featured,
        verification_status="pending",
    )
    db.add(dest)
    await db.flush()
    await write_audit_log(
        db, auth.user.id, "destination.created", "destination", str(dest.id),
        metadata={"slug": dest.slug},
    )
    await db.commit()
    return await _load_summary(db, dest.id)


@router.patch("/{destination_id}", response_model=DestinationSummaryOut)
async def update_destination(
    destination_id: uuid.UUID,
    payload: DestinationPatchIn,
    auth: AuthContext = Depends(require_permissions("admin:destinations:write")),
    db: AsyncSession = Depends(get_db),
):
    dest = (
        await db.execute(
            select(Destination).where(Destination.id == destination_id, Destination.deleted_at.is_(None))
        )
    ).scalar_one_or_none()
    if not dest:
        raise HTTPException(status_code=404, detail="Destination not found")

    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(dest, field, val)
    if payload.verification_status == "verified":
        dest.verified_at = datetime.now(timezone.utc)
        dest.verified_by_id = auth.user.id

    await write_audit_log(
        db, auth.user.id, "destination.updated", "destination", str(dest.id),
        metadata=payload.model_dump(exclude_unset=True),
    )
    await db.commit()
    await cache_service.delete(f"destination:detail:{dest.slug}")
    from app.services.mongo_sync import sync_destination_transit_to_mongo

    await sync_destination_transit_to_mongo(dest)
    return await _load_summary(db, dest.id)


@router.delete("/{destination_id}")
async def archive_destination(
    destination_id: uuid.UUID,
    auth: AuthContext = Depends(require_permissions("admin:destinations:write")),
    db: AsyncSession = Depends(get_db),
):
    dest = (
        await db.execute(select(Destination).where(Destination.id == destination_id))
    ).scalar_one_or_none()
    if not dest:
        raise HTTPException(status_code=404, detail="Destination not found")
    dest.deleted_at = datetime.now(timezone.utc)
    dest.is_published = False
    await write_audit_log(db, auth.user.id, "destination.archived", "destination", str(dest.id))
    await db.commit()
    await cache_service.delete(f"destination:detail:{dest.slug}")
    return {"archived": True}


async def _load_summary(db: AsyncSession, destination_id: uuid.UUID) -> DestinationSummaryOut:
    dest = (
        await db.execute(
            select(Destination)
            .where(Destination.id == destination_id)
            .options(
                selectinload(Destination.country),
                selectinload(Destination.region),
                selectinload(Destination.data_source),
                selectinload(Destination.images).selectinload(DestinationImage.media_asset),
            )
        )
    ).scalar_one()
    return to_destination_summary(dest)


class TourismIssueReportIn(BaseModel):
    target_type: str = Field(pattern="^(destination|attraction)$")
    target_id: uuid.UUID
    reason: str = Field(min_length=5, max_length=500)


@router.post(
    "/report-issue",
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit("tourism_issue_report", max_requests=10, window_seconds=300))],
)
async def report_tourism_issue(
    payload: TourismIssueReportIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    """Allow authenticated travelers to report incorrect or outdated destination/attraction details."""
    text = payload.reason.strip()
    report = Report(
        reporter_id=auth.user.id,
        target_type=payload.target_type,
        target_id=payload.target_id,
        reason=text[:160],
        details=text,
        status="pending",
    )
    db.add(report)
    await db.commit()
    await db.refresh(report)
    return {"id": str(report.id), "status": report.status, "target_type": report.target_type}
