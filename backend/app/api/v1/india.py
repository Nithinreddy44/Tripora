import json
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import AuthContext, require_permissions
from app.core.cache import cache_service
from app.core.database import get_db
from app.core.rate_limit import rate_limit
from app.integrations.geocoding import geoapify_adapter
from app.integrations.knowledge import wikipedia_adapter
from app.models.geography import (
    Attraction,
    AttractionCategory,
    Country,
    Destination,
    MediaAsset,
    Region,
    TourismCircuit,
    TourismIngestionJob,
)
from app.services.audit import write_audit_log

router = APIRouter(tags=["india-tourism"])


class IndiaIngestIn(BaseModel):
    state_slug: str = Field(min_length=2, max_length=120)
    district: str | None = Field(default=None, max_length=120)
    source_name: str = Field(default="openstreetmap", max_length=80)


async def _get_india_country(db: AsyncSession) -> Country:
    india = (await db.execute(select(Country).where(Country.iso_code == "IND"))).scalar_one_or_none()
    if not india:
        raise HTTPException(status_code=404, detail="India country record not initialized")
    return india


async def _build_state_coverage(db: AsyncSession, india_id: uuid.UUID) -> list[dict]:
    regions = (
        await db.execute(
            select(Region)
            .where(
                Region.country_id == india_id,
                Region.region_type.in_(["state", "union_territory"]),
            )
            .order_by(Region.name.asc())
        )
    ).scalars().all()

    districts = (
        await db.execute(
            select(Region).where(Region.country_id == india_id, Region.region_type == "district")
        )
    ).scalars().all()
    districts_by_parent: dict[uuid.UUID, int] = {}
    for d in districts:
        if d.parent_region_id:
            districts_by_parent[d.parent_region_id] = districts_by_parent.get(d.parent_region_id, 0) + 1

    destinations = (
        await db.execute(
            select(Destination).where(
                Destination.country_id == india_id,
                Destination.deleted_at.is_(None),
            )
        )
    ).scalars().all()
    dest_by_region: dict[uuid.UUID, list[Destination]] = {}
    for dest in destinations:
        if dest.region_id:
            dest_by_region.setdefault(dest.region_id, []).append(dest)

    attractions = (
        await db.execute(
            select(Attraction, Destination.region_id)
            .join(Destination, Destination.id == Attraction.destination_id)
            .where(Destination.country_id == india_id, Attraction.deleted_at.is_(None))
        )
    ).all()

    stats_by_region: dict[uuid.UUID, dict] = {}
    for attr, reg_id in attractions:
        if not reg_id:
            continue
        bucket = stats_by_region.setdefault(
            reg_id,
            {
                "total": 0,
                "verified": 0,
                "unverified": 0,
                "with_coords": 0,
                "with_images": 0,
            },
        )
        bucket["total"] += 1
        if attr.verification_status == "verified":
            bucket["verified"] += 1
        else:
            bucket["unverified"] += 1
        if attr.latitude is not None and attr.longitude is not None:
            bucket["with_coords"] += 1
        if attr.media_asset_id is not None:
            bucket["with_images"] += 1

    out: list[dict] = []
    for r in regions:
        st = stats_by_region.get(
            r.id,
            {"total": 0, "verified": 0, "unverified": 0, "with_coords": 0, "with_images": 0},
        )
        out.append(
            {
                "id": str(r.id),
                "slug": r.slug,
                "name": r.name,
                "region_type": r.region_type,
                "iso_code": r.iso_code,
                "local_name": r.local_name,
                "capital": r.capital,
                "latitude": r.latitude,
                "longitude": r.longitude,
                "districts_count": districts_by_parent.get(r.id, 0),
                "destinations_count": len(dest_by_region.get(r.id, [])),
                "total_places": st["total"],
                "verified_places": st["verified"],
                "unverified_places": st["unverified"],
                "places_with_coordinates": st["with_coords"],
                "places_with_images": st["with_images"],
                "last_refreshed_at": r.updated_at.isoformat(),
            }
        )
    return out


@router.get(
    "/india/states",
    dependencies=[Depends(rate_limit("india_states", max_requests=90, window_seconds=60))],
)
async def list_india_states(db: AsyncSession = Depends(get_db)):
    india = await _get_india_country(db)
    states = await _build_state_coverage(db, india.id)
    return {
        "country": "India",
        "states_count": sum(1 for s in states if s["region_type"] == "state"),
        "union_territories_count": sum(1 for s in states if s["region_type"] == "union_territory"),
        "items": states,
    }


@router.get(
    "/india/states/{state_slug}",
    dependencies=[Depends(rate_limit("india_state_detail", max_requests=90, window_seconds=60))],
)
async def get_india_state_detail(state_slug: str, db: AsyncSession = Depends(get_db)):
    india = await _get_india_country(db)
    state_reg = (
        await db.execute(
            select(Region).where(
                Region.country_id == india.id,
                Region.slug == state_slug,
                Region.region_type.in_(["state", "union_territory"]),
            )
        )
    ).scalar_one_or_none()
    if not state_reg:
        raise HTTPException(status_code=404, detail="Indian state or union territory not found")

    districts = (
        await db.execute(
            select(Region)
            .where(Region.parent_region_id == state_reg.id, Region.region_type == "district")
            .order_by(Region.name.asc())
        )
    ).scalars().all()

    destinations = (
        await db.execute(
            select(Destination)
            .where(
                Destination.country_id == india.id,
                Destination.region_id == state_reg.id,
                Destination.deleted_at.is_(None),
            )
            .order_by(Destination.name.asc())
        )
    ).scalars().all()

    dest_ids = [d.id for d in destinations]
    attractions_rows = []
    if dest_ids:
        attractions_rows = (
            await db.execute(
                select(Attraction, AttractionCategory.slug, AttractionCategory.name, MediaAsset.url)
                .join(AttractionCategory, AttractionCategory.id == Attraction.category_id)
                .outerjoin(MediaAsset, MediaAsset.id == Attraction.media_asset_id)
                .where(
                    Attraction.destination_id.in_(dest_ids),
                    Attraction.deleted_at.is_(None),
                    Attraction.is_published.is_(True),
                )
                .order_by(Attraction.name.asc())
            )
        ).all()

    circuits = (await db.execute(select(TourismCircuit))).scalars().all()
    matching_circuits = []
    for c in circuits:
        try:
            states_list = json.loads(c.states_json or "[]")
        except Exception:
            states_list = []
        if state_slug in states_list:
            matching_circuits.append(
                {
                    "slug": c.slug,
                    "name": c.name,
                    "circuit_type": c.circuit_type,
                    "is_official_designation": c.is_official_designation,
                    "summary": c.summary,
                    "best_season": c.best_season,
                    "recommended_days": c.recommended_days,
                    "stops": json.loads(c.stops_json or "[]"),
                }
            )

    return {
        "state": {
            "id": str(state_reg.id),
            "slug": state_reg.slug,
            "name": state_reg.name,
            "region_type": state_reg.region_type,
            "iso_code": state_reg.iso_code,
            "local_name": state_reg.local_name,
            "capital": state_reg.capital,
            "latitude": state_reg.latitude,
            "longitude": state_reg.longitude,
        },
        "coverage_note": (
            f"Tripora currently indexes {len(destinations)} destinations and "
            f"{len(attractions_rows)} published attractions in {state_reg.name}. "
            "Fields without verified official records are marked 'Information not currently verified'."
        ),
        "districts": [{"id": str(d.id), "slug": d.slug, "name": d.name} for d in districts],
        "destinations": [
            {
                "id": str(d.id),
                "slug": d.slug,
                "name": d.name,
                "tagline": d.tagline,
                "best_season": d.best_season,
                "estimated_daily_budget_usd": float(d.estimated_daily_budget_usd)
                if d.estimated_daily_budget_usd is not None
                else None,
                "latitude": d.latitude,
                "longitude": d.longitude,
            }
            for d in destinations
        ],
        "attractions": [
            {
                "id": str(a.id),
                "slug": a.slug,
                "name": a.name,
                "local_name": a.local_name,
                "category_slug": cat_slug,
                "category_name": cat_name,
                "description": a.description,
                "latitude": a.latitude,
                "longitude": a.longitude,
                "recommended_duration_minutes": a.recommended_duration_minutes,
                "opening_hours_notes": a.opening_hours_notes or "Information not currently verified",
                "entry_fee_notes": a.entry_fee_notes or "Information not currently verified",
                "verification_status": a.verification_status,
                "is_hidden_gem": a.is_hidden_gem,
                "image_url": img_url,
            }
            for a, cat_slug, cat_name, img_url in attractions_rows
        ],
        "circuits": matching_circuits,
    }


@router.get(
    "/india/states/{state_slug}/places",
    dependencies=[Depends(rate_limit("india_state_places", max_requests=60, window_seconds=60))],
)
async def discover_india_state_places(
    state_slug: str,
    district: str | None = Query(default=None, max_length=120),
    db: AsyncSession = Depends(get_db),
):
    """Discover real tourist place locations in an Indian state or district using Wikipedia GeoSearch / Geoapify."""
    india = await _get_india_country(db)
    state_reg = (
        await db.execute(
            select(Region).where(
                Region.country_id == india.id,
                Region.slug == state_slug,
                Region.region_type.in_(["state", "union_territory"]),
            )
        )
    ).scalar_one_or_none()
    if not state_reg:
        raise HTTPException(status_code=404, detail="Indian state or union territory not found")

    cleaned_district = (district or "").strip() or None
    cache_key = f"india_state_places:v2:{state_slug}:{(cleaned_district or 'all').lower()}"
    cached = await cache_service.get_json(cache_key)
    if cached:
        return cached

    districts = (
        await db.execute(
            select(Region)
            .where(Region.parent_region_id == state_reg.id, Region.region_type == "district")
            .order_by(Region.name.asc())
        )
    ).scalars().all()

    hub_names: list[str] = []
    if cleaned_district:
        hub_names = [cleaned_district]
    else:
        hub_names = [d.name for d in districts[:1]]
        if not hub_names and state_reg.capital:
            hub_names = [state_reg.capital.split("/")[0].strip()]

    places: list[dict] = []
    seen_names: set[str] = set()
    center_lat = state_reg.latitude or 20.5937
    center_lon = state_reg.longitude or 78.9629
    center_resolved = False

    # Include verified published attractions in this state first when viewing the state overview
    if not cleaned_district:
        state_attr_rows = (
            await db.execute(
                select(Attraction, AttractionCategory.slug, Destination.name)
                .join(Destination, Destination.id == Attraction.destination_id)
                .join(AttractionCategory, AttractionCategory.id == Attraction.category_id)
                .where(
                    Destination.country_id == india.id,
                    Destination.region_id == state_reg.id,
                    Destination.deleted_at.is_(None),
                    Attraction.deleted_at.is_(None),
                    Attraction.is_published.is_(True),
                )
                .order_by(Attraction.name.asc())
                .limit(12)
            )
        ).all()
        for attr, cat_slug, dest_name in state_attr_rows:
            norm = attr.name.strip().lower()
            if norm in seen_names:
                continue
            seen_names.add(norm)
            places.append(
                {
                    "name": attr.name,
                    "category_slug": cat_slug,
                    "latitude": attr.latitude,
                    "longitude": attr.longitude,
                    "description": attr.description,
                    "provider": "tripora-verified",
                    "source_url": attr.website_url,
                    "district": attr.district_name or dest_name,
                }
            )

    for hub in hub_names:
        summary = await wikipedia_adapter.fetch_summary(db, f"{hub}, {state_reg.name}, India")
        if not summary or summary.latitude is None or summary.longitude is None:
            summary = await wikipedia_adapter.fetch_summary(db, f"{hub}, India")
        lat = summary.latitude if summary and summary.latitude is not None else None
        lon = summary.longitude if summary and summary.longitude is not None else None
        if lat is None or lon is None:
            geo = await geoapify_adapter.geocode(db, f"{hub}, {state_reg.name}, India", limit=1)
            if geo:
                lat, lon = geo[0].latitude, geo[0].longitude
        if lat is None or lon is None:
            continue

        if not center_resolved:
            center_lat, center_lon = lat, lon
            center_resolved = True

        candidates = await geoapify_adapter.search_nearby_places(
            db,
            latitude=lat,
            longitude=lon,
            radius_meters=10000,
            limit=8 if not cleaned_district else 12,
        )
        for c in candidates:
            norm = c.name.strip().lower()
            if not norm or norm in seen_names:
                continue
            seen_names.add(norm)
            places.append(
                {
                    "name": c.name,
                    "category_slug": c.category_slug,
                    "latitude": c.latitude,
                    "longitude": c.longitude,
                    "description": c.description or f"Tourist landmark in {hub}, {state_reg.name}.",
                    "provider": c.provider,
                    "source_url": c.source_url,
                    "district": hub,
                }
            )

    if not places and state_reg.latitude is not None and state_reg.longitude is not None:
        fallback = await geoapify_adapter.search_nearby_places(
            db,
            latitude=state_reg.latitude,
            longitude=state_reg.longitude,
            radius_meters=10000,
            limit=12,
        )
        for c in fallback:
            norm = c.name.strip().lower()
            if not norm or norm in seen_names:
                continue
            seen_names.add(norm)
            places.append(
                {
                    "name": c.name,
                    "category_slug": c.category_slug,
                    "latitude": c.latitude,
                    "longitude": c.longitude,
                    "description": c.description or f"Landmark in {state_reg.name}.",
                    "provider": c.provider,
                    "source_url": c.source_url,
                    "district": state_reg.capital or state_reg.name,
                }
            )

    payload = {
        "state_slug": state_slug,
        "district": cleaned_district,
        "center": {"latitude": center_lat, "longitude": center_lon},
        "places": places,
    }
    if places:
        await cache_service.set_json(cache_key, payload, ttl_seconds=3600)
    return payload


@router.get(
    "/india/search",
    dependencies=[Depends(rate_limit("india_search", max_requests=90, window_seconds=60))],
)
async def search_india_places(
    q: str = Query(default="", max_length=120),
    state: str | None = Query(default=None, max_length=120),
    district: str | None = Query(default=None, max_length=120),
    category: str | None = Query(default=None, max_length=64),
    hidden_gems_only: bool = False,
    verified_only: bool = False,
    limit: int = Query(default=30, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: AsyncSession = Depends(get_db),
):
    india = await _get_india_country(db)
    stmt = (
        select(Attraction, AttractionCategory.slug, AttractionCategory.name, Destination.slug, Destination.name, Region.slug, Region.name)
        .join(Destination, Destination.id == Attraction.destination_id)
        .join(AttractionCategory, AttractionCategory.id == Attraction.category_id)
        .outerjoin(Region, Region.id == Destination.region_id)
        .where(
            Destination.country_id == india.id,
            Attraction.deleted_at.is_(None),
            Attraction.is_published.is_(True),
        )
    )
    if q.strip():
        like_q = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                Attraction.name.ilike(like_q),
                Attraction.local_name.ilike(like_q),
                Attraction.description.ilike(like_q),
                Attraction.aliases_json.ilike(like_q),
                Destination.name.ilike(like_q),
                Region.name.ilike(like_q),
            )
        )
    if state:
        stmt = stmt.where(or_(Region.slug == state, Attraction.state_slug == state))
    if district:
        stmt = stmt.where(Attraction.district_name.ilike(f"%{district.strip()}%"))
    if category:
        stmt = stmt.where(AttractionCategory.slug == category)
    if hidden_gems_only:
        stmt = stmt.where(Attraction.is_hidden_gem.is_(True))
    if verified_only:
        stmt = stmt.where(Attraction.verification_status == "verified")

    rows = (await db.execute(stmt.order_by(Attraction.name.asc()).offset(offset).limit(limit))).all()
    return {
        "total": len(rows),
        "limit": limit,
        "offset": offset,
        "items": [
            {
                "id": str(a.id),
                "slug": a.slug,
                "name": a.name,
                "local_name": a.local_name,
                "category_slug": cat_slug,
                "category_name": cat_name,
                "destination_slug": dest_slug,
                "destination_name": dest_name,
                "state_slug": reg_slug,
                "state_name": reg_name,
                "latitude": a.latitude,
                "longitude": a.longitude,
                "verification_status": a.verification_status,
                "is_hidden_gem": a.is_hidden_gem,
            }
            for a, cat_slug, cat_name, dest_slug, dest_name, reg_slug, reg_name in rows
        ],
    }


@router.get(
    "/india/circuits",
    dependencies=[Depends(rate_limit("india_circuits", max_requests=90, window_seconds=60))],
)
async def list_india_circuits(db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(TourismCircuit).order_by(TourismCircuit.name.asc()))).scalars().all()
    return [
        {
            "id": str(c.id),
            "slug": c.slug,
            "name": c.name,
            "circuit_type": c.circuit_type,
            "is_official_designation": c.is_official_designation,
            "designation_label": (
                "Official Tourism Circuit" if c.is_official_designation else "Tripora Curated Route"
            ),
            "summary": c.summary,
            "best_season": c.best_season,
            "recommended_days": c.recommended_days,
            "stops": json.loads(c.stops_json or "[]"),
            "states": json.loads(c.states_json or "[]"),
        }
        for c in rows
    ]


@router.get("/admin/india/coverage")
async def admin_india_coverage(
    auth: AuthContext = Depends(require_permissions("admin:destinations:read")),
    db: AsyncSession = Depends(get_db),
):
    india = await _get_india_country(db)
    states = await _build_state_coverage(db, india.id)
    total_places = sum(s["total_places"] for s in states)
    verified_places = sum(s["verified_places"] for s in states)
    total_districts = sum(s["districts_count"] for s in states)
    return {
        "states_and_uts": len(states),
        "total_districts_indexed": total_districts,
        "total_places": total_places,
        "verified_places": verified_places,
        "unverified_places": total_places - verified_places,
        "states": states,
    }


@router.post("/admin/india/ingest", status_code=status.HTTP_202_ACCEPTED)
async def admin_trigger_india_ingestion(
    payload: IndiaIngestIn,
    auth: AuthContext = Depends(require_permissions("admin:destinations:write")),
    db: AsyncSession = Depends(get_db),
):
    india = await _get_india_country(db)
    state_reg = (
        await db.execute(
            select(Region).where(
                Region.country_id == india.id,
                Region.slug == payload.state_slug,
                Region.region_type.in_(["state", "union_territory"]),
            )
        )
    ).scalar_one_or_none()
    if not state_reg:
        raise HTTPException(status_code=404, detail="Target Indian state/UT not found")

    job = TourismIngestionJob(
        requested_by_user_id=auth.user.id,
        scope_type="district" if payload.district else "state",
        target_state_slug=state_reg.slug,
        target_district=payload.district,
        source_name=payload.source_name,
        status="queued",
    )
    db.add(job)
    await write_audit_log(
        db,
        auth.user.id,
        "india.ingestion.queued",
        "tourism_ingestion_job",
        state_reg.slug,
        {"district": payload.district, "source": payload.source_name},
    )
    await db.commit()
    await db.refresh(job)
    return {
        "job_id": str(job.id),
        "status": job.status,
        "target_state_slug": job.target_state_slug,
        "target_district": job.target_district,
        "source_name": job.source_name,
    }


@router.get("/admin/india/jobs")
async def admin_list_india_ingestion_jobs(
    auth: AuthContext = Depends(require_permissions("admin:destinations:read")),
    db: AsyncSession = Depends(get_db),
):
    jobs = (
        await db.execute(
            select(TourismIngestionJob).order_by(TourismIngestionJob.created_at.desc()).limit(50)
        )
    ).scalars().all()
    return [
        {
            "id": str(j.id),
            "scope_type": j.scope_type,
            "target_state_slug": j.target_state_slug,
            "target_district": j.target_district,
            "source_name": j.source_name,
            "status": j.status,
            "discovered_count": j.discovered_count,
            "imported_count": j.imported_count,
            "duplicate_skipped_count": j.duplicate_skipped_count,
            "created_at": j.created_at.isoformat(),
        }
        for j in jobs
    ]
