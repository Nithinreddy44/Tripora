"""Phase 8 Normalized Travel Services, Search, Comparison & Booking Schemas."""

import uuid
from datetime import date
from decimal import Decimal

from pydantic import BaseModel, Field


class NormalizedTravelService(BaseModel):
    id: str
    provider_key: str
    provider_name: str
    provider_listing_id: str
    service_category: str
    subcategory: str | None = None
    name: str
    description: str = ""
    destination_slug: str | None = None
    destination_name: str | None = None
    location_label: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    distance_km: float | None = None
    price: Decimal | None = None
    currency: str | None = None
    taxes_and_fees: Decimal | None = None
    total_price: Decimal | None = None
    converted_price: Decimal | None = None
    converted_currency: str | None = None
    exchange_rate_source: str | None = None
    exchange_rate_timestamp: str | None = None
    pricing_is_estimate: bool = True
    availability_status: str = "discovery_only"
    rating: float | None = None
    rating_source: str | None = None
    images: list[str] = Field(default_factory=list)
    amenities: list[str] = Field(default_factory=list)
    cancellation_policy: str | None = None
    is_refundable: bool = False
    supports_direct_checkout: bool = False
    fulfilment_mode: str = "external_referral"
    duration_minutes: int | None = None
    departure_info: str | None = None
    arrival_info: str | None = None
    timezone_note: str | None = None
    stops: int | None = None
    baggage_info: str | None = None
    booking_url: str | None = None
    data_source: str = "Tripora Provider Network"
    data_freshness: str = "live"
    last_updated: str


class ProviderNotice(BaseModel):
    provider_key: str
    provider_name: str
    status: str
    message: str


class ServiceSearchResponse(BaseModel):
    service_category: str
    total: int
    limit: int
    offset: int
    has_live_inventory: bool
    partial_failure: bool = False
    pricing_disclaimer: str
    provider_notices: list[ProviderNotice] = Field(default_factory=list)
    items: list[NormalizedTravelService] = Field(default_factory=list)


class StaysSearchIn(BaseModel):
    destination_slug: str | None = None
    query: str | None = Field(default=None, max_length=160)
    check_in: date | None = None
    check_out: date | None = None
    adults: int = Field(default=2, ge=1, le=12)
    children: int = Field(default=0, ge=0, le=8)
    rooms: int = Field(default=1, ge=1, le=8)
    category: str | None = Field(default=None, pattern="^(budget|mid_range|luxury)$")
    property_type: str | None = None
    min_price: Decimal | None = Field(default=None, ge=0)
    max_price: Decimal | None = Field(default=None, ge=0)
    min_rating: float | None = Field(default=None, ge=0, le=5)
    amenities: list[str] = Field(default_factory=list)
    currency: str = Field(default="USD", min_length=3, max_length=8)
    sort: str = Field(default="recommended", pattern="^(recommended|price_asc|price_desc|rating_desc|distance_asc)$")
    limit: int = Field(default=20, ge=1, le=50)
    offset: int = Field(default=0, ge=0)


class FlightsSearchIn(BaseModel):
    origin: str = Field(min_length=2, max_length=64)
    destination: str = Field(min_length=2, max_length=64)
    departure_date: date | None = None
    return_date: date | None = None
    trip_type: str = Field(default="one_way", pattern="^(one_way|round_trip)$")
    passengers: int = Field(default=1, ge=1, le=9)
    cabin_class: str = Field(default="ECONOMY", pattern="^(ECONOMY|PREMIUM_ECONOMY|BUSINESS|FIRST)$")
    currency: str = Field(default="USD", min_length=3, max_length=8)
    sort: str = Field(default="recommended", pattern="^(recommended|price_asc|duration_asc)$")


class TransportSearchIn(BaseModel):
    destination_slug: str | None = None
    origin_query: str | None = Field(default=None, max_length=160)
    mode: str = Field(default="all", pattern="^(all|train|bus|local_transit|taxi|car_rental|flight_hub)$")
    currency: str = Field(default="USD", min_length=3, max_length=8)


class ActivitiesSearchIn(BaseModel):
    destination_slug: str | None = None
    q: str | None = Field(default=None, max_length=160)
    category: str | None = None
    max_price: Decimal | None = Field(default=None, ge=0)
    family_friendly: bool = False
    currency: str = Field(default="USD", min_length=3, max_length=8)
    sort: str = Field(default="recommended", pattern="^(recommended|price_asc|duration_asc)$")
    limit: int = Field(default=24, ge=1, le=60)
    offset: int = Field(default=0, ge=0)


class ServicesCompareIn(BaseModel):
    items: list[NormalizedTravelService] = Field(min_length=1, max_length=6)
    target_currency: str = Field(default="USD", min_length=3, max_length=8)


class BookingRedirectIn(BaseModel):
    service_category: str = Field(min_length=2, max_length=48)
    provider_key: str = Field(min_length=2, max_length=64)
    provider_name: str = Field(min_length=2, max_length=120)
    provider_listing_id: str | None = None
    title: str = Field(min_length=2, max_length=200)
    destination_slug: str | None = None
    destination_name: str | None = None
    booking_url: str = Field(min_length=8, max_length=800)
    amount: Decimal | None = Field(default=None, ge=0)
    currency_code: str = Field(default="USD", min_length=3, max_length=8)
    pricing_is_estimate: bool = True
    trip_id: uuid.UUID | None = None
    check_in_date: date | None = None
    check_out_date: date | None = None


class ManualBookingIn(BaseModel):
    service_category: str = Field(min_length=2, max_length=48)
    provider_name: str = Field(min_length=2, max_length=120)
    title: str = Field(min_length=2, max_length=200)
    destination_slug: str | None = None
    destination_name: str | None = None
    confirmation_reference: str | None = Field(default=None, max_length=120)
    check_in_date: date | None = None
    check_out_date: date | None = None
    amount: Decimal | None = Field(default=None, ge=0)
    currency_code: str = Field(default="USD", min_length=3, max_length=8)
    pricing_is_estimate: bool = False
    trip_id: uuid.UUID | None = None
    notes: str | None = Field(default=None, max_length=1500)


class BookingPatchIn(BaseModel):
    status: str | None = Field(
        default=None,
        pattern="^(search_viewed|redirected_to_provider|user_recorded|provider_confirmed|cancelled)$",
    )
    confirmation_reference: str | None = Field(default=None, max_length=120)
    check_in_date: date | None = None
    check_out_date: date | None = None
    amount: Decimal | None = Field(default=None, ge=0)
    currency_code: str | None = Field(default=None, min_length=3, max_length=8)
    notes: str | None = Field(default=None, max_length=1500)
    trip_id: uuid.UUID | None = None


class BookingAttachTripIn(BaseModel):
    trip_id: uuid.UUID
    expense_category: str = Field(default="accommodation", min_length=2, max_length=48)
    mark_as_confirmed: bool = False
