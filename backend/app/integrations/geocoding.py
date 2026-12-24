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

        # Primary free lifelong source (no API key required): OpenStreetMap Overpass API
        osm_places = await self._search_overpass_places(
            latitude=latitude,
            longitude=longitude,
            radius_meters=min(radius_meters, 20000),
            limit=limit,
        )
        if osm_places:
            return osm_places

        # Fallback: Filtered Wikipedia GeoSearch (excluding districts, constituencies, stations, battles)
        wiki_data, wiki_err = await timed_get_json(
            db,
            "wikipedia",
            self.WIKI_GEOSEARCH_URL,
            params={
                "action": "query",
                "list": "geosearch",
                "gscoord": f"{latitude}|{longitude}",
                "gsradius": min(radius_meters, 10000),
                "gslimit": 25,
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
            if _is_non_tourist_wiki_title(title):
                continue
            pageid = item.get("pageid")
            fallback_places.append(
                NormalizedPlaceCandidate(
                    name=title,
                    category_slug="historical",
                    latitude=float(lat),
                    longitude=float(lon),
                    description=f"Verified landmark documented on Wikipedia.",
                    provider="wikipedia",
                    external_id=str(pageid) if pageid else None,
                    source_url=f"https://en.wikipedia.org/?curid={pageid}" if pageid else "https://en.wikipedia.org",
                )
            )
            if len(fallback_places) >= limit:
                break
        return fallback_places

    async def _search_overpass_places(
        self,
        latitude: float,
        longitude: float,
        radius_meters: int = 15000,
        limit: int = 12,
    ) -> list[NormalizedPlaceCandidate]:
        """Lifelong free OpenStreetMap Overpass query for real tourist attractions, temples, forts, and nature spots."""
        import httpx

        query = (
            f"[out:json][timeout:10];"
            f"("
            f'nwr["tourism"~"attraction|museum|viewpoint|theme_park|zoo"]["name"](around:{radius_meters},{latitude},{longitude});'
            f'nwr["historic"~"monument|fort|temple|palace|archaeological_site|memorial|castle"]["name"](around:{radius_meters},{latitude},{longitude});'
            f'nwr["natural"~"waterfall|peak|beach|cave_entrance"]["name"](around:{radius_meters},{latitude},{longitude});'
            f'nwr["amenity"="place_of_worship"]["name"](around:{min(radius_meters, 12000)},{latitude},{longitude});'
            f");"
            f"out center {min(max(limit * 3, 24), 60)};"
        )
        try:
            async with httpx.AsyncClient(timeout=10.0, headers={"User-Agent": "TriporaTravelAtlas/1.0"}) as client:
                resp = await client.post(
                    "https://overpass-api.de/api/interpreter",
                    data={"data": query},
                )
                if resp.status_code != 200:
                    return []
                data = resp.json()
        except Exception:
            return []

        results: list[NormalizedPlaceCandidate] = []
        seen: set[str] = set()
        for el in data.get("elements", []):
            tags = el.get("tags") or {}
            name = (tags.get("name:en") or tags.get("name") or "").strip()
            if not name:
                continue
            norm = name.lower()
            if norm in seen:
                continue
            seen.add(norm)
            lat = el.get("lat") or (el.get("center") or {}).get("lat")
            lon = el.get("lon") or (el.get("center") or {}).get("lon")
            if lat is None or lon is None:
                continue

            tourism = tags.get("tourism", "")
            historic = tags.get("historic", "")
            natural = tags.get("natural", "")
            amenity = tags.get("amenity", "")

            if amenity == "place_of_worship" or historic == "temple":
                cat = "religious"
                kind = tags.get("religion", "spiritual").title() + " place of worship"
            elif tourism == "museum":
                cat = "museum"
                kind = "Museum"
            elif natural in ("waterfall", "peak", "cave_entrance"):
                cat = "nature"
                kind = natural.replace("_", " ").title()
            elif natural == "beach":
                cat = "beach"
                kind = "Beach"
            elif historic:
                cat = "historical"
                kind = historic.replace("_", " ").title()
            else:
                cat = "cultural"
                kind = tourism.replace("_", " ").title() or "Tourist attraction"

            osm_type = el.get("type", "node")
            osm_id = el.get("id")
            results.append(
                NormalizedPlaceCandidate(
                    name=name,
                    category_slug=cat,
                    latitude=float(lat),
                    longitude=float(lon),
                    description=tags.get("description") or f"{kind} mapped on OpenStreetMap.",
                    address=tags.get("addr:full") or tags.get("addr:city"),
                    website_url=tags.get("website"),
                    opening_hours=tags.get("opening_hours"),
                    provider="openstreetmap",
                    external_id=f"{osm_type}/{osm_id}" if osm_id else None,
                    source_url=f"https://www.openstreetmap.org/{osm_type}/{osm_id}" if osm_id else "https://www.openstreetmap.org",
                )
            )
            if len(results) >= limit:
                break
        return results


_NON_TOURIST_WIKI_TOKENS = (
    "district",
    "constituency",
    "lok sabha",
    "vidhan sabha",
    "taluka",
    "tehsil",
    "railway station",
    "airport",
    "siege of",
    "battle of",
    "municipal",
    "municipality",
    "census",
    "election",
    "highway",
    "expressway",
    "ward ",
    "hospital",
    "medical college",
    "university",
)


def _is_non_tourist_wiki_title(title: str) -> bool:
    low = title.lower()
    return any(tok in low for tok in _NON_TOURIST_WIKI_TOKENS)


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
