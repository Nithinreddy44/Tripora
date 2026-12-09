import math
import time

import httpx
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.integrations.base import record_api_usage


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


async def compute_route(
    db: AsyncSession,
    origin_lat: float,
    origin_lon: float,
    dest_lat: float,
    dest_lon: float,
    profile: str = "driving-car",
) -> dict:
    settings = get_settings()
    distance_km = round(haversine_km(origin_lat, origin_lon, dest_lat, dest_lon), 2)

    if not settings.OPENROUTESERVICE_API_KEY:
        return {
            "provider": "openrouteservice",
            "status": "unavailable",
            "route_available": False,
            "is_estimate": True,
            "profile": profile,
            "distance_km": distance_km,
            "duration_minutes": None,
            "message": "Routing service is not configured; showing direct geodesic distance only.",
            "geometry": None,
        }

    url = f"https://api.openrouteservice.org/v2/directions/{profile}/geojson"
    started = time.perf_counter()
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.post(
                url,
                headers={"Authorization": settings.OPENROUTESERVICE_API_KEY},
                json={"coordinates": [[origin_lon, origin_lat], [dest_lon, dest_lat]]},
            )
            latency = int((time.perf_counter() - started) * 1000)
            if resp.status_code >= 400:
                await record_api_usage(
                    db,
                    "openrouteservice",
                    url,
                    resp.status_code,
                    latency,
                    False,
                    error_message=f"HTTP {resp.status_code}",
                )
            else:
                await record_api_usage(
                    db, "openrouteservice", url, resp.status_code, latency, True
                )
                body = resp.json()
                feat = body["features"][0]
                summary = feat["properties"]["summary"]
                return {
                    "provider": "openrouteservice",
                    "status": "live",
                    "route_available": True,
                    "is_estimate": False,
                    "profile": profile,
                    "distance_km": round(summary["distance"] / 1000.0, 2),
                    "duration_minutes": max(1, round(summary["duration"] / 60.0)),
                    "message": None,
                    "geometry": feat["geometry"],
                }
    except Exception as exc:
        latency = int((time.perf_counter() - started) * 1000)
        await record_api_usage(
            db, "openrouteservice", url, 0, latency, False, error_message=str(exc)
        )

    return {
        "provider": "openrouteservice",
        "status": "unavailable",
        "route_available": False,
        "is_estimate": True,
        "profile": profile,
        "distance_km": distance_km,
        "duration_minutes": None,
        "message": "Routing provider temporarily unavailable; showing direct geodesic distance only.",
        "geometry": None,
    }
