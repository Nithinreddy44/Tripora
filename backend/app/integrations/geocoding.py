"""Geocoding & Places adapter implementing GeocodingProvider and PlacesProvider."""

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import cache_service
from app.core.config import get_settings
from app.integrations.base import timed_get_json
from app.integrations.protocols import NormalizedGeoCandidate, NormalizedPlaceCandidate

_GEOAPIFY_CATEGORY_MAP: dict[str, str] = {
    "tourism.sights": "historical",
    "tourism.attraction": "cultural",
    "heritage": "historical",
    "religion": "religious",
    "entertainment.museum": "museum",
    "natural": "nature",
    "beach": "beach",
    "catering": "food",
    "commercial": "shopping",
    "entertainment": "entertainment",
    "building": "architecture",
    "leisure.park": "nature",
}


def _map_geoapify_categories(raw_cats: list[str]) -> str:
    for cat in raw_cats:
        for prefix, slug in _GEOAPIFY_CATEGORY_MAP.items():
            if cat.startswith(prefix):
                return slug
    return "cultural"


class GeoapifyPlacesAdapter:
    """Geoapify geocoding & places search with safe coordinate parsing and Wikimedia geosearch fallback."""

    GEOCODE_URL = "https://api.geoapify.com/v1/geocode/search"
    PLACES_URL = "https://api.geoapify.com/v2/places"
    WIKI_GEOSEARCH_URL = "https://en.wikipedia.org/w/api.php"

    async def geocode(
        self, db: AsyncSession, query: str, limit: int = 5
    ) -> list[NormalizedGeoCandidate]:
        cleaned = query.strip()
        settings = get_settings()
        if not settings.GEOAPIFY_API_KEY or len(cleaned) < 2:
            return []

        cache_key = f"geoapify_geocode:{cleaned.lower()}:{limit}"
        cached = await cache_service.get_json(cache_key)
        if cached:
            return [NormalizedGeoCandidate(**item) for item in cached]

        data, err = await timed_get_json(
            db,
            "geoapify",
            self.GEOCODE_URL,
            params={"text": cleaned, "limit": limit, "apiKey": settings.GEOAPIFY_API_KEY},
            timeout=6.0,
        )
        if not data or err:
            return []

        results: list[NormalizedGeoCandidate] = []
        for feat in data.get("features", []):
            props = feat.get("properties", {})
            lat = props.get("lat")
            lon = props.get("lon")
            if lat is None or lon is None:
                continue
            raw_type = props.get("result_type") or "city"
            dest_type = raw_type if raw_type in {"city", "region", "country", "town", "village"} else "city"
            results.append(
                NormalizedGeoCandidate(
                    label=props.get("formatted", cleaned),
                    latitude=float(lat),
                    longitude=float(lon),
                    country=props.get("country"),
                    country_code=(props.get("country_code") or "").upper() or None,
                    region=props.get("state") or props.get("county"),
                    city=props.get("city") or props.get("name"),
                    destination_type=dest_type,
                    provider="geoapify",
                    external_id=str(props.get("place_id") or ""),
                )
            )
        await cache_service.set_json(cache_key, [r.__dict__ for r in results], ttl_seconds=3600)
        return results

    async def search_nearby_places(
        self,
        db: AsyncSession,
        latitude: float,
        longitude: float,
        radius_meters: int = 15000,
        limit: int = 10,
    ) -> list[NormalizedPlaceCandidate]:
        settings = get_settings()
        if settings.GEOAPIFY_API_KEY:
            data, err = await timed_get_json(
                db,
                "geoapify",
                self.PLACES_URL,
                params={
                    "categories": "tourism.sights,tourism.attraction,heritage,religion,natural,entertainment.museum,beach",
                    "filter": f"circle:{longitude},{latitude},{radius_meters}",
                    "bias": f"proximity:{longitude},{latitude}",
                    "limit": min(max(limit, 1), 20),
                    "apiKey": settings.GEOAPIFY_API_KEY,
                },
                timeout=7.0,
            )
            if data and not err:
                places: list[NormalizedPlaceCandidate] = []
                for feat in data.get("features", []):
                    props = feat.get("properties", {})
                    name = (props.get("name") or "").strip()
                    lat = props.get("lat")
                    lon = props.get("lon")
                    if not name or lat is None or lon is None:
                        continue
                    raw_cats = props.get("categories") or []
                    ds = props.get("datasource", {})
                    raw = ds.get("raw", {}) if isinstance(ds, dict) else {}
                    places.append(
                        NormalizedPlaceCandidate(
                            name=name,
                            category_slug=_map_geoapify_categories(raw_cats),
                            latitude=float(lat),
                            longitude=float(lon),
                            description=props.get("formatted") or f"Landmark in {props.get('city') or 'destination'}.",
                            address=props.get("address_line2") or props.get("formatted"),
                            website_url=raw.get("website") or props.get("website"),
                            opening_hours=raw.get("opening_hours"),
                            provider="geoapify",
                            external_id=str(props.get("place_id") or ""),
                            source_url="https://www.geoapify.com",
                        )
                    )
                if places:
                    return places

        # Fallback: Wikipedia GeoSearch for nearby verified notable landmarks (no API key required)
        wiki_data, wiki_err = await timed_get_json(
            db,
            "wikipedia",
            self.WIKI_GEOSEARCH_URL,
            params={
                "action": "query",
                "list": "geosearch",
                "gscoord": f"{latitude}|{longitude}",
                "gsradius": min(radius_meters, 10000),
                "gslimit": min(max(limit, 1), 12),
                "format": "json",
            },
            timeout=6.0,
        )
        if not wiki_data or wiki_err:
            return []

        fallback_places: list[NormalizedPlaceCandidate] = []
        for item in (wiki_data.get("query") or {}).get("geosearch", []):
            title = (item.get("title") or "").strip()
            lat = item.get("lat")
            lon = item.get("lon")
            if not title or lat is None or lon is None:
                continue
            pageid = item.get("pageid")
            fallback_places.append(
                NormalizedPlaceCandidate(
                    name=title,
                    category_slug="historical",
                    latitude=float(lat),
                    longitude=float(lon),
                    description=f"Notable landmark documented on Wikipedia near ({latitude:.3f}, {longitude:.3f}).",
                    provider="wikipedia",
                    external_id=str(pageid) if pageid else None,
                    source_url=f"https://en.wikipedia.org/?curid={pageid}" if pageid else "https://en.wikipedia.org",
                )
            )
        return fallback_places


geoapify_adapter = GeoapifyPlacesAdapter()


async def geocode_place(db: AsyncSession, query: str, limit: int = 5) -> list[dict]:
    """Backwards-compatible wrapper returning plain dicts for search router."""
    candidates = await geoapify_adapter.geocode(db, query=query, limit=limit)
    return [
        {
            "label": c.label,
            "country": c.country,
            "country_code": c.country_code,
            "region": c.region,
            "destination_type": c.destination_type,
            "latitude": c.latitude,
            "longitude": c.longitude,
            "provider": c.provider,
        }
        for c in candidates
    ]
