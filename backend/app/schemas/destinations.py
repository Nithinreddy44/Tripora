import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, Field


class MediaGalleryItemOut(BaseModel):
    url: str
    thumbnail_url: str | None = None
    alt_text: str
    attribution: str | None = None
    source_page_url: str | None = None
    source_website: str | None = None
    creator_name: str | None = None
    licence_name: str | None = None
    licence_code: str | None = None
    image_category: str = "main_destination"
    verification_status: str = "verified"
    last_verified_at: datetime | None = None
    is_hero: bool = False


class AttractionOut(BaseModel):
    id: uuid.UUID
    destination_id: uuid.UUID
    slug: str
    name: str
    category: str
    description: str
    latitude: float
    longitude: float
    recommended_duration_minutes: int
    estimated_entry_fee: Decimal | None = None
    currency_code: str | None = None
    entry_fee_notes: str | None = None
    opening_hours_notes: str | None = None
    website_url: str | None = None
    accessibility_notes: str | None = None
    image_url: str | None = None
    image_attribution: str | None = None
    verification_status: str
    is_published: bool
    is_seed_data: bool
    source_name: str | None = None
    distance_km: float | None = None
    destination_slug: str | None = None
    destination_name: str | None = None
    verified_rating: float | None = None
    review_count: int = 0


class DataQualitySummaryOut(BaseModel):
    score: int
    grade: str
    editorial_status: str = "draft"
    verification_status: str = "pending"
    missing_fields: list[str] = []
    last_updated_at: str | None = None
    verified_at: str | None = None


class DestinationEventOut(BaseModel):
    name: str
    season_or_months: str = ""
    description: str = ""
    source_url: str | None = None
    verification_status: str = "pending"


class AttractionDetailOut(AttractionOut):
    country_name: str | None = None
    category_name: str | None = None
    licence_name: str | None = None
    source_page_url: str | None = None
    travel_tips: list[str] = []
    updated_at: datetime | None = None
    gallery: list[MediaGalleryItemOut] = []
    nearby_attractions: list[AttractionOut] = []
    related_attractions: list[AttractionOut] = []
    subcategory: str | None = None
    address_text: str | None = None
    history_significance: str = ""
    best_season: str | None = None
    visitor_rules: str = ""
    photography_rules: str = ""
    facilities: list[str] = []
    safety_guidance: str = ""
    quality_summary: DataQualitySummaryOut | None = None


class DestinationSummaryOut(BaseModel):
    id: uuid.UUID
    slug: str
    name: str
    country_name: str
    country_code: str
    continent: str = "Global"
    region_name: str | None = None
    destination_type: str = "city"
    tagline: str | None = None
    summary: str
    latitude: float
    longitude: float
    recommended_days_min: int
    recommended_days_max: int
    best_season: str
    estimated_daily_budget_usd: Decimal | None = None
    estimated_daily_budget_min: int | None = None
    estimated_daily_budget_max: int | None = None
    default_currency: str = "USD"
    view_count: int = 0
    travel_styles: list[str] = []
    hero_image_url: str | None = None
    hero_image_attribution: str | None = None
    hero_image_licence: str | None = None
    hero_image_source_url: str | None = None
    hero_image_verified: bool = False
    verification_status: str
    is_published: bool
    is_featured: bool
    is_seed_data: bool
    source_name: str | None = None
    distance_km: float | None = None


class TransitModeOption(BaseModel):
    mode: str
    hub_name: str
    hub_code: str | None = None
    summary: str
    estimated_transfer: str | None = None


class TransitDetailsOut(BaseModel):
    flights: list[TransitModeOption] = []
    trains: list[TransitModeOption] = []
    buses: list[TransitModeOption] = []
    local_notes: str | None = None


class DestinationDetailOut(DestinationSummaryOut):
    why_visit: list[str] = []
    local_experiences: list[str] = []
    food_and_cuisine: list[str] = []
    culture_and_traditions: str = ""
    transportation_info: str = ""
    transit_details: TransitDetailsOut = Field(default_factory=TransitDetailsOut)
    travel_tips: list[str] = []
    budget_assumptions: str | None = None
    local_language: str | None = None
    local_currency: str | None = None
    timezone: str | None = None
    updated_at: datetime | None = None
    gallery: list[MediaGalleryItemOut] = []
    attractions: list[AttractionOut] = []
    nearby_destinations: list[DestinationSummaryOut] = []
    faqs: list[dict[str, str]] = []
    local_name: str | None = None
    aliases: list[str] = []
    historical_background: str = ""
    geography_notes: str = ""
    languages_spoken: list[str] = []
    customs_notes: str = ""
    safety_advisory: str = ""
    official_website_url: str | None = None
    population_estimate: int | None = None
    events_and_festivals: list[DestinationEventOut] = []
    quality_summary: DataQualitySummaryOut | None = None


class ExperienceItemOut(BaseModel):
    id: str
    title: str
    category: str
    location: str
    description: str
    image_url: str | None = None
    href: str
    duration: str | None = None


class DestinationCreateIn(BaseModel):
    slug: str = Field(min_length=2, max_length=140)
    name: str = Field(min_length=2, max_length=160)
    country_iso: str = Field(default="IND", min_length=2, max_length=3)
    region_name: str | None = None
    tagline: str | None = None
    summary: str = Field(min_length=10)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    recommended_days_min: int = Field(default=2, ge=1, le=30)
    recommended_days_max: int = Field(default=4, ge=1, le=30)
    best_season: str = Field(min_length=2, max_length=160)
    estimated_daily_budget_usd: Decimal | None = None
    travel_styles: list[str] = []
    is_published: bool = False
    is_featured: bool = False


class DestinationPatchIn(BaseModel):
    name: str | None = None
    tagline: str | None = None
    summary: str | None = None
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    recommended_days_min: int | None = Field(default=None, ge=1, le=30)
    recommended_days_max: int | None = Field(default=None, ge=1, le=30)
    best_season: str | None = None
    estimated_daily_budget_usd: Decimal | None = None
    verification_status: str | None = Field(default=None, pattern="^(pending|pending_review|verified|rejected|archived)$")
    is_published: bool | None = None
    is_featured: bool | None = None


class CountryRegionOut(BaseModel):
    id: uuid.UUID
    name: str
    slug: str
    region_type: str | None = None


class CountrySummaryOut(BaseModel):
    id: uuid.UUID
    iso_code: str
    iso2: str | None = None
    name: str
    official_name: str | None = None
    capital: str | None = None
    continent: str
    default_currency: str
    default_language: str
    destination_count: int = 0


class CountryDetailOut(CountrySummaryOut):
    regions: list[CountryRegionOut] = []
    destinations: list[DestinationSummaryOut] = []


class AttractionCreateIn(BaseModel):
    destination_id: uuid.UUID
    slug: str = Field(min_length=2, max_length=140)
    name: str = Field(min_length=2, max_length=180)
    category_slug: str = "heritage"
    description: str = Field(min_length=10)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    recommended_duration_minutes: int = Field(default=90, ge=15, le=720)
    entry_fee_notes: str | None = None
    opening_hours_notes: str | None = None
    accessibility_notes: str | None = None
    is_published: bool = False


class AttractionPatchIn(BaseModel):
    name: str | None = None
    description: str | None = None
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    recommended_duration_minutes: int | None = Field(default=None, ge=15, le=720)
    entry_fee_notes: str | None = None
    opening_hours_notes: str | None = None
    accessibility_notes: str | None = None
    verification_status: str | None = Field(default=None, pattern="^(pending|pending_review|verified|rejected|archived)$")
    is_published: bool | None = None
