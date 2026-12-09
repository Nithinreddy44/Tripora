"""Provider-independent protocols and normalized DTOs for Tripora external integrations."""

from dataclasses import dataclass, field
from typing import Any, Protocol

from sqlalchemy.ext.asyncio import AsyncSession


@dataclass
class NormalizedGeoCandidate:
    label: str
    latitude: float
    longitude: float
    country: str | None = None
    country_code: str | None = None
    region: str | None = None
    city: str | None = None
    destination_type: str = "city"
    provider: str = "geoapify"
    external_id: str | None = None


@dataclass
class NormalizedPlaceCandidate:
    name: str
    category_slug: str
    latitude: float
    longitude: float
    description: str = ""
    address: str | None = None
    website_url: str | None = None
    opening_hours: str | None = None
    provider: str = "geoapify"
    external_id: str | None = None
    source_url: str | None = None


@dataclass
class NormalizedKnowledgeSummary:
    title: str
    summary: str
    description: str | None = None
    wikipedia_url: str | None = None
    wikidata_id: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    thumbnail_url: str | None = None
    source_name: str = "Wikipedia"
    licence_name: str = "CC BY-SA 4.0"


@dataclass
class NormalizedMediaCandidate:
    url: str
    thumbnail_url: str
    title: str
    creator: str | None = None
    licence_name: str = "Wikimedia Commons"
    licence_code: str = "CC-BY-SA"
    attribution_text: str = ""
    source_url: str | None = None
    width: int | None = None
    height: int | None = None
    metadata: dict[str, Any] = field(default_factory=dict)


class GeocodingProvider(Protocol):
    async def geocode(
        self, db: AsyncSession, query: str, limit: int = 5
    ) -> list[NormalizedGeoCandidate]: ...


class PlacesProvider(Protocol):
    async def search_nearby_places(
        self,
        db: AsyncSession,
        latitude: float,
        longitude: float,
        radius_meters: int = 12000,
        limit: int = 12,
    ) -> list[NormalizedPlaceCandidate]: ...


class DestinationKnowledgeProvider(Protocol):
    async def fetch_summary(
        self, db: AsyncSession, query: str
    ) -> NormalizedKnowledgeSummary | None: ...


class ImageProvider(Protocol):
    async def search_images(
        self, db: AsyncSession, query: str, limit: int = 5
    ) -> list[NormalizedMediaCandidate]: ...


class WeatherProvider(Protocol):
    async def get_forecast(
        self, db: AsyncSession, destination_slug: str, latitude: float, longitude: float
    ) -> dict[str, Any]: ...


class RoutingProvider(Protocol):
    async def get_route(
        self,
        db: AsyncSession,
        origin_lat: float,
        origin_lon: float,
        dest_lat: float,
        dest_lon: float,
        profile: str = "driving-car",
    ) -> dict[str, Any]: ...
