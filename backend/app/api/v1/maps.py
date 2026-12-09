from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.v1.destinations import to_attraction_out, to_destination_summary
from app.core.database import get_db
from app.core.rate_limit import rate_limit
from app.integrations.routing import compute_route
from app.models.geography import Attraction, Destination, DestinationImage
from app.services.geo_queries import query_nearby_attractions

router = APIRouter(prefix="/maps", tags=["maps"])


@router.get("/destinations")
async def map_destinations(db: AsyncSession = Depends(get_db)):
    dests = (
        await db.execute(
            select(Destination)
            .where(Destination.is_published.is_(True), Destination.deleted_at.is_(None))
            .options(
                selectinload(Destination.country),
                selectinload(Destination.region),
                selectinload(Destination.data_source),
                selectinload(Destination.images).selectinload(DestinationImage.media_asset),
            )
        )
    ).scalars().all()
    return {"destinations": [to_destination_summary(d) for d in dests]}


@router.get(
    "/nearby",
    dependencies=[Depends(rate_limit("maps_nearby", max_requests=90, window_seconds=60))],
)
async def nearby_attractions(
    lat: float | None = Query(default=None, ge=-90, le=90),
    lon: float | None = Query(default=None, ge=-180, le=180),
    latitude: float | None = Query(default=None, ge=-90, le=90),
    longitude: float | None = Query(default=None, ge=-180, le=180),
    radius_km: float | None = Query(default=None, ge=1.0, le=500.0),
    radius: float | None = Query(default=None, ge=1.0, le=500.0),
    category: str | None = None,
    limit: int = Query(default=40, ge=1, le=120),
    db: AsyncSession = Depends(get_db),
):
    resolved_lat = lat if lat is not None else latitude
    resolved_lon = lon if lon is not None else longitude
    if resolved_lat is None or resolved_lon is None:
        raise HTTPException(
            status_code=422,
            detail="Both latitude (lat/latitude) and longitude (lon/longitude) are required.",
        )
    resolved_radius = radius_km if radius_km is not None else (radius if radius is not None else 25.0)

    paired = await query_nearby_attractions(
        db,
        latitude=resolved_lat,
        longitude=resolved_lon,
        radius_km=resolved_radius,
        category=category,
        limit=limit,
    )
    return {
        "center": {"latitude": resolved_lat, "longitude": resolved_lon},
        "radius_km": resolved_radius,
        "count": len(paired),
        "attractions": [to_attraction_out(a, distance_km=dist) for dist, a in paired],
    }


@router.get(
    "/attractions",
    dependencies=[Depends(rate_limit("maps_attractions", max_requests=90, window_seconds=60))],
)
async def map_viewport_attractions(
    min_lat: float | None = Query(default=None, ge=-90, le=90),
    max_lat: float | None = Query(default=None, ge=-90, le=90),
    min_lon: float | None = Query(default=None, ge=-180, le=180),
    max_lon: float | None = Query(default=None, ge=-180, le=180),
    destination_slug: str | None = None,
    category: str | None = None,
    q: str | None = None,
    limit: int = Query(default=80, ge=1, le=150),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(Attraction)
        .where(Attraction.is_published.is_(True), Attraction.deleted_at.is_(None))
        .options(
            selectinload(Attraction.category),
            selectinload(Attraction.media_asset),
            selectinload(Attraction.data_source),
            selectinload(Attraction.destination),
        )
    )
    if None not in (min_lat, max_lat, min_lon, max_lon):
        if min_lat > max_lat:
            raise HTTPException(status_code=422, detail="min_lat must be <= max_lat")
        stmt = stmt.where(
            Attraction.latitude.between(min_lat, max_lat),
            Attraction.longitude.between(min_lon, max_lon),
        )

    rows = (await db.execute(stmt.limit(limit * 2))).scalars().all()
    cat_l = category.lower().strip() if category else None
    ql = q.lower().strip() if q else None

    filtered = []
    for a in rows:
        if destination_slug and (
            not a.destination or a.destination.slug != destination_slug
        ):
            continue
        if cat_l and (not a.category or a.category.slug.lower() != cat_l):
            continue
        if ql and ql not in a.name.lower() and ql not in a.description.lower():
            continue
        filtered.append(to_attraction_out(a))
        if len(filtered) >= limit:
            break

    return {"count": len(filtered), "attractions": filtered}


@router.get(
    "/route",
    dependencies=[Depends(rate_limit("maps_route", max_requests=45, window_seconds=60))],
)
async def route_between_points(
    origin_lat: float = Query(ge=-90, le=90),
    origin_lon: float = Query(ge=-180, le=180),
    dest_lat: float = Query(ge=-90, le=90),
    dest_lon: float = Query(ge=-180, le=180),
    profile: str = Query(
        default="driving-car",
        pattern="^(driving-car|foot-walking|cycling-regular)$",
    ),
    db: AsyncSession = Depends(get_db),
):
    return await compute_route(db, origin_lat, origin_lon, dest_lat, dest_lon, profile=profile)
