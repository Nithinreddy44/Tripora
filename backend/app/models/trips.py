import uuid
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    Date,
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
from app.models.base import SoftDeleteMixin, TimestampMixin, UUIDPrimaryKeyMixin


class Trip(Base, UUIDPrimaryKeyMixin, TimestampMixin, SoftDeleteMixin):
    __tablename__ = "trips"

    owner_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    destination_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("destinations.id", ondelete="RESTRICT"), index=True, nullable=False
    )
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    start_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    end_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    duration_days: Mapped[int] = mapped_column(Integer, default=2, nullable=False)
    travelers_count: Mapped[int] = mapped_column(Integer, default=2, nullable=False)
    adults_count: Mapped[int] = mapped_column(Integer, default=2, server_default="2", nullable=False)
    children_count: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)
    infants_count: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)
    budget_tier: Mapped[str] = mapped_column(String(24), default="moderate", nullable=False)
    currency_code: Mapped[str] = mapped_column(String(8), default="USD", server_default="USD", nullable=False)
    custom_budget_usd: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    estimated_total_usd: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    budget_breakdown_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    pace: Mapped[str] = mapped_column(String(24), default="balanced", nullable=False)
    interests_json: Mapped[str] = mapped_column(Text, default="[]", nullable=False)
    warnings_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(24), default="planned", nullable=False)
    share_token: Mapped[str | None] = mapped_column(String(64), unique=True, nullable=True)
    is_public: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    archived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    days: Mapped[list["ItineraryDay"]] = relationship(
        back_populates="trip", cascade="all, delete-orphan", order_by="ItineraryDay.day_number"
    )
    members: Mapped[list["TripMember"]] = relationship(
        back_populates="trip", cascade="all, delete-orphan"
    )
    expenses: Mapped[list["Expense"]] = relationship(
        back_populates="trip", cascade="all, delete-orphan"
    )
    preference: Mapped["TripPreference | None"] = relationship(
        back_populates="trip", uselist=False, cascade="all, delete-orphan"
    )
    shares: Mapped[list["TripShare"]] = relationship(
        back_populates="trip", cascade="all, delete-orphan", order_by="TripShare.created_at.desc()"
    )


class TripPreference(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "trip_preferences"

    trip_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("trips.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    interests_json: Mapped[str] = mapped_column(Text, default="[]", server_default="[]", nullable=False)
    travel_pace: Mapped[str] = mapped_column(String(24), default="balanced", server_default="balanced", nullable=False)
    transport_preferences_json: Mapped[str] = mapped_column(Text, default='["mixed"]', server_default='["mixed"]', nullable=False)
    budget_range: Mapped[str | None] = mapped_column(String(48), nullable=True)
    additional_preferences_json: Mapped[str | None] = mapped_column(Text, nullable=True)

    trip: Mapped["Trip"] = relationship(back_populates="preference")


class TripShare(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "trip_shares"

    trip_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("trips.id", ondelete="CASCADE"), index=True, nullable=False
    )
    secure_token_hash: Mapped[str] = mapped_column(String(128), unique=True, index=True, nullable=False)
    permission: Mapped[str] = mapped_column(
        String(16), default="view", server_default="view", nullable=False
    )
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    trip: Mapped["Trip"] = relationship(back_populates="shares")


class TripMember(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "trip_members"
    __table_args__ = (UniqueConstraint("trip_id", "user_id", name="uq_trip_member"),)

    trip_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("trips.id", ondelete="CASCADE"), nullable=False
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    role: Mapped[str] = mapped_column(String(24), default="viewer", nullable=False)
    invitation_status: Mapped[str] = mapped_column(
        String(24), default="accepted", server_default="accepted", nullable=False
    )

    trip: Mapped["Trip"] = relationship(back_populates="members")


class ItineraryDay(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "itinerary_days"
    __table_args__ = (UniqueConstraint("trip_id", "day_number", name="uq_trip_day_number"),)

    trip_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("trips.id", ondelete="CASCADE"), nullable=False
    )
    day_number: Mapped[int] = mapped_column(Integer, nullable=False)
    trip_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    estimated_cost_usd: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)

    trip: Mapped["Trip"] = relationship(back_populates="days")
    stops: Mapped[list["ItineraryStop"]] = relationship(
        back_populates="day", cascade="all, delete-orphan", order_by="ItineraryStop.order_index"
    )


class ItineraryStop(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "itinerary_stops"

    day_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("itinerary_days.id", ondelete="CASCADE"), nullable=False
    )
    attraction_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("attractions.id", ondelete="SET NULL"), nullable=True
    )
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    custom_activity_name: Mapped[str | None] = mapped_column(String(180), nullable=True)
    stop_type: Mapped[str] = mapped_column(String(24), default="attraction", server_default="attraction", nullable=False)
    time_of_day: Mapped[str] = mapped_column(String(24), default="morning", nullable=False)
    start_time: Mapped[str | None] = mapped_column(String(16), nullable=True)
    end_time: Mapped[str | None] = mapped_column(String(16), nullable=True)
    duration_minutes: Mapped[int] = mapped_column(Integer, default=90, nullable=False)
    travel_minutes_from_prev: Mapped[int | None] = mapped_column(Integer, nullable=True)
    travel_distance_km: Mapped[float | None] = mapped_column(Float, nullable=True)
    transport_mode: Mapped[str | None] = mapped_column(String(24), nullable=True)
    route_status: Mapped[str] = mapped_column(String(24), default="unavailable", server_default="unavailable", nullable=False)
    route_geometry_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    estimated_cost_usd: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    order_index: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    day: Mapped["ItineraryDay"] = relationship(back_populates="stops")


class SavedPlace(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "saved_places"

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    destination_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("destinations.id", ondelete="CASCADE"), nullable=True
    )
    attraction_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("attractions.id", ondelete="CASCADE"), nullable=True
    )
    note: Mapped[str | None] = mapped_column(String(300), nullable=True)
    is_favorite: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="0", nullable=False
    )


class SavedCollection(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "saved_collections"

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str | None] = mapped_column(String(300), nullable=True)
    is_public: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="0", nullable=False
    )

    items: Mapped[list["SavedCollectionItem"]] = relationship(
        back_populates="collection", cascade="all, delete-orphan"
    )


class SavedCollectionItem(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "saved_collection_items"
    __table_args__ = (
        UniqueConstraint("collection_id", "saved_place_id", name="uq_collection_saved_place"),
    )

    collection_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("saved_collections.id", ondelete="CASCADE"), index=True, nullable=False
    )
    saved_place_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("saved_places.id", ondelete="CASCADE"), index=True, nullable=False
    )

    collection: Mapped["SavedCollection"] = relationship(back_populates="items")


class Expense(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "expenses"

    trip_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("trips.id", ondelete="CASCADE"), index=True, nullable=False
    )
    itinerary_day_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("itinerary_days.id", ondelete="SET NULL"), nullable=True
    )
    category: Mapped[str] = mapped_column(String(48), nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    amount_usd: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    original_currency: Mapped[str] = mapped_column(String(8), default="USD", nullable=False)
    original_amount: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    expense_type: Mapped[str] = mapped_column(String(24), default="user_entered", server_default="user_entered", nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    incurred_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    trip: Mapped["Trip"] = relationship(back_populates="expenses")


class TravelAlert(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "travel_alerts"

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    destination_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("destinations.id", ondelete="CASCADE"), index=True, nullable=False
    )
    trip_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("trips.id", ondelete="SET NULL"), nullable=True
    )
    alert_type: Mapped[str] = mapped_column(String(24), default="both", server_default="both", nullable=False)
    target_daily_budget_usd: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    weather_condition: Mapped[str | None] = mapped_column(String(32), nullable=True)
    target_start_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    target_end_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    email_override: Mapped[str | None] = mapped_column(String(255), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default="1", nullable=False)
    last_checked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_triggered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
