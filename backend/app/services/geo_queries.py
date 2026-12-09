"""Geospatial nearby query helpers supporting PostGIS on PostgreSQL and Haversine fallback on SQLite."""

import math
from typing import Sequence

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.integrations.routing import haversine_km
from app.models.geography import Attraction, Destination, DestinationImage


async def query_nearby_attractions(
    db: AsyncSession,
    latitude: float,
    longitude: float,
    radius_km: float = 25.0,
    category: str | None = None,
    limit: int = 50,
    exclude_id=None,
) -> list[tuple[float, Attraction]]:
    """
    Query published attractions within radius_km sorted by ascending distance.
    Uses SQL bounding-box prefilter on all engines and PostGIS ST_DWithin when running on PostgreSQL.
    """
    lat_delta = radius_km / 111.0
    cos_lat = max(0.1, abs(math.cos(math.radians(latitude))))
    lon_delta = min(180.0, radius_km / (111.0 * cos_lat))

    stmt = (
        select(Attraction)
        .where(
            Attraction.is_published.is_(True),
            Attraction.deleted_at.is_(None),
            Attraction.latitude.between(latitude - lat_delta, latitude + lat_delta),
            Attraction.longitude.between(longitude - lon_delta, longitude + lon_delta),
        )
        .options(
            selectinload(Attraction.category),
            selectinload(Attraction.media_asset),
            selectinload(Attraction.data_source),
            selectinload(Attraction.destination),
        )
    )
    if exclude_id is not None:
        stmt = stmt.where(Attraction.id != exclude_id)

    bind = db.get_bind()
    if bind is not None and bind.dialect.name == "postgresql":
        # Enforce exact geodesic distance via PostGIS ST_DWithin on geography cast
        point_expr = func.ST_SetSRID(func.ST_MakePoint(longitude, latitude), 4326)
        attr_point = func.ST_SetSRID(
            func.ST_MakePoint(Attraction.longitude, Attraction.latitude), 4326
        )
        stmt = stmt.where(
            func.ST_DWithin(
                func.cast(attr_point, type_=None),
                func.cast(point_expr, type_=None),
                radius_km * 1000.0,
                True,
            )
        )

    rows: Sequence[Attraction] = (await db.execute(stmt)).scalars().all()
    results: list[tuple[float, Attraction]] = []
    cat_l = category.lower().strip() if category else None
    for a in rows:
        if cat_l and (not a.category or a.category.slug.lower() != cat_l):
            continue
        dist = round(haversine_km(latitude, longitude, float(a.latitude), float(a.longitude)), 2)
        if dist <= radius_km:
            results.append((dist, a))
    results.sort(key=lambda item: (item[0], item[1].name))
    return results[:limit]


async def query_nearby_destinations(
    db: AsyncSession,
    latitude: float,
    longitude: float,
    exclude_id=None,
    limit: int = 6,
) -> list[tuple[float, Destination]]:
    stmt = (
        select(Destination)
        .where(Destination.is_published.is_(True), Destination.deleted_at.is_(None))
        .options(
            selectinload(Destination.country),
            selectinload(Destination.region),
            selectinload(Destination.data_source),
            selectinload(Destination.images).selectinload(DestinationImage.media_asset),
        )
    )
    if exclude_id is not None:
        stmt = stmt.where(Destination.id != exclude_id)
    others = (await db.execute(stmt)).scalars().all()
    paired = [
        (round(haversine_km(latitude, longitude, float(o.latitude), float(o.longitude)), 1), o)
        for o in others
    ]
    paired.sort(key=lambda pair: pair[0])
    return paired[:limit]
