import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import (
    SoftDeleteMixin,
    TimestampMixin,
    UUIDPrimaryKeyMixin,
    VerificationTrackingMixin,
)


class DataSource(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "data_sources"

    name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    source_type: Mapped[str] = mapped_column(String(50), nullable=False)
    base_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    licence_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    content_type: Mapped[str | None] = mapped_column(String(64), nullable=True)
    retrieved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)


class MediaLicence(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "media_licences"

    code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    requires_attribution: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class MediaAsset(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "media_assets"

    url: Mapped[str] = mapped_column(String(800), nullable=False)
    alt_text: Mapped[str] = mapped_column(String(300), nullable=False)
    attribution: Mapped[str | None] = mapped_column(String(300), nullable=True)
    source_page_url: Mapped[str | None] = mapped_column(String(800), nullable=True)
    width: Mapped[int | None] = mapped_column(Integer, nullable=True)
    height: Mapped[int | None] = mapped_column(Integer, nullable=True)
    thumbnail_url: Mapped[str | None] = mapped_column(String(800), nullable=True)
    source_website: Mapped[str | None] = mapped_column(String(120), nullable=True)
    creator_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    licence_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    image_category: Mapped[str] = mapped_column(
        String(48), default="main_destination", server_default="main_destination", nullable=False
    )
    verification_status: Mapped[str] = mapped_column(
        String(32), default="verified", server_default="verified", index=True, nullable=False
    )
    last_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    country_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    region_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    city_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    attraction_name: Mapped[str | None] = mapped_column(String(180), nullable=True)
    licence_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("media_licences.id", ondelete="SET NULL"), nullable=True
    )
    data_source_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("data_sources.id", ondelete="SET NULL"), nullable=True
    )

    licence: Mapped["MediaLicence | None"] = relationship()


class Country(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "countries"

    iso_code: Mapped[str] = mapped_column(String(3), unique=True, nullable=False)
    iso2: Mapped[str | None] = mapped_column(String(2), index=True, nullable=True)
    name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    official_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    capital: Mapped[str | None] = mapped_column(String(120), nullable=True)
    continent: Mapped[str] = mapped_column(String(64), nullable=False)
    default_currency: Mapped[str] = mapped_column(String(8), default="USD", nullable=False)
    default_language: Mapped[str] = mapped_column(String(10), default="en", nullable=False)
    timezone_hint: Mapped[str | None] = mapped_column(String(64), nullable=True)

    regions: Mapped[list["Region"]] = relationship(back_populates="country")


class Region(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "regions"
    __table_args__ = (UniqueConstraint("country_id", "slug", name="uq_region_country_slug"),)

    country_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("countries.id", ondelete="CASCADE"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    slug: Mapped[str] = mapped_column(String(120), nullable=False)
    region_type: Mapped[str] = mapped_column(String(48), default="state_or_province", server_default="state_or_province", nullable=False)
    parent_region_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("regions.id", ondelete="SET NULL"), nullable=True
    )
    iso_code: Mapped[str | None] = mapped_column(String(16), nullable=True)
    local_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    capital: Mapped[str | None] = mapped_column(String(120), nullable=True)
    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)

    country: Mapped["Country"] = relationship(back_populates="regions")


class Destination(
    Base, UUIDPrimaryKeyMixin, TimestampMixin, SoftDeleteMixin, VerificationTrackingMixin
):
    __tablename__ = "destinations"

    slug: Mapped[str] = mapped_column(String(140), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(160), index=True, nullable=False)
    country_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("countries.id", ondelete="RESTRICT"), nullable=False
    )
    region_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("regions.id", ondelete="SET NULL"), nullable=True
    )
    parent_destination_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("destinations.id", ondelete="SET NULL"), nullable=True
    )
    data_source_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("data_sources.id", ondelete="SET NULL"), nullable=True
    )

    tagline: Mapped[str | None] = mapped_column(String(240), nullable=True)
    local_name: Mapped[str | None] = mapped_column(String(180), nullable=True)
    aliases_json: Mapped[str] = mapped_column(Text, default="[]", server_default="[]", nullable=False)
    destination_type: Mapped[str] = mapped_column(String(48), default="city", server_default="city", nullable=False)
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    historical_background: Mapped[str] = mapped_column(Text, default="", server_default="", nullable=False)
    geography_notes: Mapped[str] = mapped_column(Text, default="", server_default="", nullable=False)
    languages_spoken_json: Mapped[str] = mapped_column(Text, default="[]", server_default="[]", nullable=False)
    customs_notes: Mapped[str] = mapped_column(Text, default="", server_default="", nullable=False)
    safety_advisory: Mapped[str] = mapped_column(Text, default="", server_default="", nullable=False)
    official_website_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    population_estimate: Mapped[int | None] = mapped_column(Integer, nullable=True)
    timezone: Mapped[str | None] = mapped_column(String(64), nullable=True)
    why_visit_json: Mapped[str] = mapped_column(Text, default="[]", nullable=False)
    local_experiences_json: Mapped[str] = mapped_column(Text, default="[]", nullable=False)
    food_and_cuisine_json: Mapped[str] = mapped_column(Text, default="[]", nullable=False)
    culture_and_traditions: Mapped[str] = mapped_column(Text, default="", nullable=False)
    transportation_info: Mapped[str] = mapped_column(Text, default="", nullable=False)
    transit_modes_json: Mapped[str] = mapped_column(Text, default="{}", server_default="{}", nullable=False)
    travel_tips_json: Mapped[str] = mapped_column(Text, default="[]", nullable=False)
    faqs_json: Mapped[str] = mapped_column(Text, default="[]", nullable=False)
    travel_styles_json: Mapped[str] = mapped_column(Text, default="[]", nullable=False)

    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    recommended_days_min: Mapped[int] = mapped_column(Integer, default=2, nullable=False)
    recommended_days_max: Mapped[int] = mapped_column(Integer, default=4, nullable=False)
    best_season: Mapped[str] = mapped_column(String(160), nullable=False)
    estimated_daily_budget_usd: Mapped[Decimal | None] = mapped_column(
        Numeric(10, 2), nullable=True
    )
    estimated_daily_budget_min: Mapped[Decimal | None] = mapped_column(
        Numeric(10, 2), nullable=True
    )
    estimated_daily_budget_max: Mapped[Decimal | None] = mapped_column(
        Numeric(10, 2), nullable=True
    )
    default_currency: Mapped[str] = mapped_column(String(8), default="USD", server_default="USD", nullable=False)
    budget_assumptions: Mapped[str | None] = mapped_column(Text, nullable=True)
    seo_title: Mapped[str | None] = mapped_column(String(180), nullable=True)
    seo_description: Mapped[str | None] = mapped_column(String(320), nullable=True)

    editorial_status: Mapped[str] = mapped_column(
        String(32), default="draft", server_default="draft", index=True, nullable=False
    )
    verification_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    quality_score: Mapped[int] = mapped_column(Integer, default=50, server_default="50", nullable=False)
    is_published: Mapped[bool] = mapped_column(Boolean, default=False, index=True, nullable=False)
    is_featured: Mapped[bool] = mapped_column(Boolean, default=False, index=True, nullable=False)
    is_seed_data: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    view_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    country: Mapped["Country"] = relationship()
    region: Mapped["Region | None"] = relationship()
    data_source: Mapped["DataSource | None"] = relationship()
    images: Mapped[list["DestinationImage"]] = relationship(
        back_populates="destination", cascade="all, delete-orphan"
    )
    attractions: Mapped[list["Attraction"]] = relationship(
        back_populates="destination", cascade="all, delete-orphan"
    )
    aliases: Mapped[list["DestinationAlias"]] = relationship(
        back_populates="destination", cascade="all, delete-orphan"
    )
    events: Mapped[list["DestinationEvent"]] = relationship(
        back_populates="destination", cascade="all, delete-orphan"
    )


class DestinationImage(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "destination_images"

    destination_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("destinations.id", ondelete="CASCADE"), nullable=False
    )
    media_asset_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("media_assets.id", ondelete="CASCADE"), nullable=False
    )
    is_hero: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    destination: Mapped["Destination"] = relationship(back_populates="images")
    media_asset: Mapped["MediaAsset"] = relationship()


class AttractionCategory(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "attraction_categories"

    slug: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    description: Mapped[str | None] = mapped_column(String(280), nullable=True)
    icon_name: Mapped[str | None] = mapped_column(String(64), nullable=True)


class Attraction(
    Base, UUIDPrimaryKeyMixin, TimestampMixin, SoftDeleteMixin, VerificationTrackingMixin
):
    __tablename__ = "attractions"
    __table_args__ = (UniqueConstraint("destination_id", "slug", name="uq_attraction_dest_slug"),)

    destination_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("destinations.id", ondelete="CASCADE"), index=True, nullable=False
    )
    category_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("attraction_categories.id", ondelete="RESTRICT"), nullable=False
    )
    media_asset_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("media_assets.id", ondelete="SET NULL"), nullable=True
    )
    data_source_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("data_sources.id", ondelete="SET NULL"), nullable=True
    )

    slug: Mapped[str] = mapped_column(String(140), nullable=False)
    name: Mapped[str] = mapped_column(String(180), index=True, nullable=False)
    subcategory: Mapped[str | None] = mapped_column(String(80), nullable=True)
    address_text: Mapped[str | None] = mapped_column(String(320), nullable=True)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    history_significance: Mapped[str] = mapped_column(Text, default="", server_default="", nullable=False)
    best_season: Mapped[str | None] = mapped_column(String(120), nullable=True)
    visitor_rules: Mapped[str] = mapped_column(Text, default="", server_default="", nullable=False)
    photography_rules: Mapped[str] = mapped_column(Text, default="", server_default="", nullable=False)
    facilities_json: Mapped[str] = mapped_column(Text, default="[]", server_default="[]", nullable=False)
    safety_guidance: Mapped[str] = mapped_column(Text, default="", server_default="", nullable=False)
    editorial_status: Mapped[str] = mapped_column(
        String(32), default="draft", server_default="draft", index=True, nullable=False
    )
    verification_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    recommended_duration_minutes: Mapped[int] = mapped_column(Integer, default=90, nullable=False)
    estimated_entry_fee: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    currency_code: Mapped[str | None] = mapped_column(String(8), nullable=True)
    entry_fee_notes: Mapped[str | None] = mapped_column(String(240), nullable=True)
    opening_hours_notes: Mapped[str | None] = mapped_column(String(240), nullable=True)
    website_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    accessibility_notes: Mapped[str | None] = mapped_column(String(280), nullable=True)
    local_name: Mapped[str | None] = mapped_column(String(180), nullable=True)
    aliases_json: Mapped[str] = mapped_column(Text, default="[]", server_default="[]", nullable=False)
    district_name: Mapped[str | None] = mapped_column(String(120), index=True, nullable=True)
    state_slug: Mapped[str | None] = mapped_column(String(120), index=True, nullable=True)
    is_hidden_gem: Mapped[bool] = mapped_column(Boolean, default=False, server_default="0", nullable=False)
    quality_score: Mapped[int] = mapped_column(Integer, default=50, server_default="50", nullable=False)
    is_published: Mapped[bool] = mapped_column(Boolean, default=False, index=True, nullable=False)
    is_seed_data: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    destination: Mapped["Destination"] = relationship(back_populates="attractions")
    category: Mapped["AttractionCategory"] = relationship()
    media_asset: Mapped["MediaAsset | None"] = relationship()
    data_source: Mapped["DataSource | None"] = relationship()


class SearchHistory(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "search_history"

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    query: Mapped[str] = mapped_column(String(160), nullable=False)
    destination_slug: Mapped[str | None] = mapped_column(String(140), nullable=True)


class TourismCircuit(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "tourism_circuits"

    slug: Mapped[str] = mapped_column(String(140), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(180), nullable=False)
    circuit_type: Mapped[str] = mapped_column(String(48), nullable=False)
    is_official_designation: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="0", nullable=False
    )
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    best_season: Mapped[str | None] = mapped_column(String(120), nullable=True)
    recommended_days: Mapped[int] = mapped_column(Integer, default=5, server_default="5", nullable=False)
    stops_json: Mapped[str] = mapped_column(Text, default="[]", server_default="[]", nullable=False)
    states_json: Mapped[str] = mapped_column(Text, default="[]", server_default="[]", nullable=False)


class TourismIngestionJob(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "tourism_ingestion_jobs"

    requested_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    scope_type: Mapped[str] = mapped_column(String(32), default="state", server_default="state", nullable=False)
    target_state_slug: Mapped[str] = mapped_column(String(120), index=True, nullable=False)
    target_district: Mapped[str | None] = mapped_column(String(120), nullable=True)
    source_name: Mapped[str] = mapped_column(String(80), default="openstreetmap", nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="queued", server_default="queued", nullable=False)
    discovered_count: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)
    imported_count: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)
    duplicate_skipped_count: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)


class DestinationAlias(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "destination_aliases"
    __table_args__ = (
        UniqueConstraint("destination_id", "language_code", "name", name="uq_dest_alias_lang_name"),
    )

    destination_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("destinations.id", ondelete="CASCADE"), index=True, nullable=False
    )
    language_code: Mapped[str] = mapped_column(String(12), default="en", nullable=False)
    name: Mapped[str] = mapped_column(String(180), index=True, nullable=False)
    is_primary: Mapped[bool] = mapped_column(Boolean, default=False, server_default="0", nullable=False)

    destination: Mapped["Destination"] = relationship(back_populates="aliases")


class DestinationEvent(Base, UUIDPrimaryKeyMixin, TimestampMixin, VerificationTrackingMixin):
    __tablename__ = "destination_events"

    destination_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("destinations.id", ondelete="CASCADE"), index=True, nullable=False
    )
    name: Mapped[str] = mapped_column(String(180), nullable=False)
    season_or_months: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    source_url: Mapped[str | None] = mapped_column(String(500), nullable=True)

    destination: Mapped["Destination"] = relationship(back_populates="events")
