"""Phase 8 Booking Referrals, User-Recorded Reservations & Service Search Audit Models."""

import uuid
from datetime import date
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    Date,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.base import SoftDeleteMixin, TimestampMixin, UUIDPrimaryKeyMixin


class BookingRecord(Base, UUIDPrimaryKeyMixin, TimestampMixin, SoftDeleteMixin):
    __tablename__ = "booking_records"

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    trip_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("trips.id", ondelete="SET NULL"), index=True, nullable=True
    )
    service_category: Mapped[str] = mapped_column(String(48), index=True, nullable=False)
    provider_key: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    provider_name: Mapped[str] = mapped_column(String(120), nullable=False)
    provider_listing_id: Mapped[str | None] = mapped_column(String(160), nullable=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    destination_slug: Mapped[str | None] = mapped_column(String(160), nullable=True)
    destination_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    status: Mapped[str] = mapped_column(
        String(36), default="redirected_to_provider", server_default="redirected_to_provider", index=True, nullable=False
    )
    confirmation_reference: Mapped[str | None] = mapped_column(String(120), nullable=True)
    check_in_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    check_out_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    amount: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    currency_code: Mapped[str] = mapped_column(String(8), default="USD", server_default="USD", nullable=False)
    estimated_amount_usd: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    pricing_is_estimate: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default="1", nullable=False
    )
    redirect_url: Mapped[str | None] = mapped_column(String(800), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    fulfilment_mode: Mapped[str] = mapped_column(
        String(32), default="external_referral", server_default="external_referral", index=True, nullable=False
    )
    travelers_count: Mapped[int] = mapped_column(Integer, default=1, server_default="1", nullable=False)
    booking_reference: Mapped[str | None] = mapped_column(String(48), unique=True, nullable=True)
    cancellation_policy_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_refundable: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="0", nullable=False
    )
    provider_support_contact: Mapped[str | None] = mapped_column(String(240), nullable=True)


class BookingSearchEvent(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "booking_search_events"

    user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), index=True, nullable=True
    )
    service_category: Mapped[str] = mapped_column(String(48), index=True, nullable=False)
    query_summary: Mapped[str] = mapped_column(String(240), nullable=False)
    providers_queried_json: Mapped[str] = mapped_column(Text, default="[]", server_default="[]", nullable=False)
    result_count: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)
    partial_failure: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="0", nullable=False
    )


class TravelSearchRecord(Base, UUIDPrimaryKeyMixin, TimestampMixin, SoftDeleteMixin):
    __tablename__ = "travel_searches"

    user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), index=True, nullable=True
    )
    origin_query: Mapped[str] = mapped_column(String(160), nullable=False)
    destination_slug: Mapped[str] = mapped_column(String(160), index=True, nullable=False)
    departure_date: Mapped[date] = mapped_column(Date, nullable=False)
    return_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    is_round_trip: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default="1", nullable=False
    )
    flexible_dates: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="0", nullable=False
    )
    adults: Mapped[int] = mapped_column(Integer, default=2, server_default="2", nullable=False)
    children: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)
    rooms: Mapped[int] = mapped_column(Integer, default=1, server_default="1", nullable=False)
    accommodation_category: Mapped[str] = mapped_column(
        String(48), default="budget_hotel", server_default="budget_hotel", nullable=False
    )
    preferred_transport: Mapped[str] = mapped_column(
        String(32), default="all", server_default="all", nullable=False
    )
    budget_per_person: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    currency_code: Mapped[str] = mapped_column(
        String(8), default="INR", server_default="INR", nullable=False
    )
    summary_snapshot_json: Mapped[str] = mapped_column(
        Text, default="{}", server_default="{}", nullable=False
    )
