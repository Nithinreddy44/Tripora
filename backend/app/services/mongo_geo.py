"""GeoJSON validation and 2dsphere geospatial queries for MongoDB Atlas."""

from typing import Any

from pymongo.asynchronous.collection import AsyncCollection


def validate_coordinates(latitude: float, longitude: float) -> tuple[float, float]:
    """Validate WGS84 coordinates and reject Null Island (0, 0)."""
    lat = float(latitude)
    lon = float(longitude)
    if not (-90.0 <= lat <= 90.0) or not (-180.0 <= lon <= 180.0):
        raise ValueError(f"Coordinates ({lat}, {lon}) out of valid WGS84 bounds.")
    if abs(lat) < 1e-6 and abs(lon) < 1e-6:
        raise ValueError("Null-island (0, 0) coordinates rejected.")
    return lat, lon


def build_geojson_point(latitude: float, longitude: float) -> dict[str, Any]:
    """Return a GeoJSON Point with [longitude, latitude] ordering for MongoDB 2dsphere."""
    lat, lon = validate_coordinates(latitude, longitude)
    return {"type": "Point", "coordinates": [lon, lat]}


async def find_nearby_documents(
    collection: AsyncCollection,
    latitude: float,
    longitude: float,
    max_distance_meters: int = 50_000,
    limit: int = 12,
    filters: dict[str, Any] | None = None,
    projection: dict[str, Any] | None = None,
) -> list[dict[str, Any]]:
    """Query nearby documents ordered by spherical distance using 2dsphere $nearSphere."""
    point = build_geojson_point(latitude, longitude)
    query: dict[str, Any] = {
        "location": {
            "$nearSphere": {
                "$geometry": point,
                "$maxDistance": max(100, int(max_distance_meters)),
            }
        }
    }
    if filters:
        query.update(filters)
    cursor = collection.find(query, projection or {"_id": 0}).limit(min(max(limit, 1), 100))
    return [doc async for doc in cursor]


async def find_within_bounding_box(
    collection: AsyncCollection,
    min_lat: float,
    max_lat: float,
    min_lon: float,
    max_lon: float,
    limit: int = 50,
    filters: dict[str, Any] | None = None,
    projection: dict[str, Any] | None = None,
) -> list[dict[str, Any]]:
    """Query documents inside a map viewport bounding box using $geoWithin $box."""
    validate_coordinates(min_lat, min_lon)
    validate_coordinates(max_lat, max_lon)
    query: dict[str, Any] = {
        "location": {
            "$geoWithin": {
                "$box": [
                    [float(min_lon), float(min_lat)],
                    [float(max_lon), float(max_lat)],
                ]
            }
        }
    }
    if filters:
        query.update(filters)
    cursor = collection.find(query, projection or {"_id": 0}).limit(min(max(limit, 1), 200))
    return [doc async for doc in cursor]
