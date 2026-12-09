from datetime import date, datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, model_validator

from app.schemas.bookings import NormalizedTravelService, ProviderNotice

FreshnessStatus = Literal[
    "live_checked",
    "recently_checked",
    "scheduled_information",
    "cached",
    "estimated",
    "unavailable",
    "provider_error",
]

TrainAvailabilityStatus = Literal[
    "available",
    "limited_availability",
    "rac",
    "waitlisted",
    "not_available",
    "enquiry_unavailable",
]


class TravelSearchRequestIn(BaseModel):
    origin_query: str = Field(min_length=2, max_length=160)
    destination_slug: str = Field(min_length=2, max_length=160)
    departure_date: date
    return_date: date | None = None
    is_round_trip: bool = True
    flexible_dates: bool = False
    adults: int = Field(default=2, ge=1, le=12)
    children: int = Field(default=0, ge=0, le=10)
    rooms: int = Field(default=1, ge=1, le=8)
    accommodation_category: str = Field(default="hostel_or_budget", max_length=48)
    preferred_transport: Literal["all", "train", "bus", "flight"] = "all"
    budget_per_person: Decimal | None = Field(default=None, ge=0, le=10000000)
    currency: str = Field(default="INR", min_length=3, max_length=3, pattern="^[A-Za-z]{3}$")

    @model_validator(mode="after")
    def validate_dates(self):
        if self.is_round_trip:
            if not self.return_date:
                raise ValueError("return_date is required for round-trip searches")
            if self.return_date <= self.departure_date:
                raise ValueError("return_date must be after departure_date")
        elif self.return_date and self.return_date <= self.departure_date:
            raise ValueError("return_date must be after departure_date")
        return self


class TrainSearchIn(BaseModel):
    origin_query: str = Field(min_length=2, max_length=160)
    destination_slug: str = Field(min_length=2, max_length=160)
    travel_date: date
    passengers: int = Field(default=2, ge=1, le=12)
    travel_class: str | None = Field(default=None, max_length=24)
    sort_by: Literal[
        "earliest_departure",
        "earliest_arrival",
        "shortest_duration",
        "lowest_fare",
        "best_availability",
    ] = "earliest_departure"
    currency: str = Field(default="INR", min_length=3, max_length=3, pattern="^[A-Za-z]{3}$")


class TrainResultOut(BaseModel):
    id: str
    provider_id: str
    provider_name: str
    direction: Literal["outbound", "return"]
    travel_date: date
    train_number: str | None = None
    train_name: str
    departure_station: str
    departure_station_code: str | None = None
    arrival_station: str
    arrival_station_code: str | None = None
    departure_time: str | None = None
    arrival_time: str | None = None
    duration_minutes: int | None = None
    stops_count: int | None = None
    travel_classes: list[str] = Field(default_factory=list)
    running_days: list[str] = Field(default_factory=list)
    availability_status: TrainAvailabilityStatus = "enquiry_unavailable"
    fare_amount: float | None = None
    currency: str = "INR"
    price_type: Literal["confirmed", "live", "estimated", "unavailable"] = "unavailable"
    freshness_status: FreshnessStatus = "scheduled_information"
    is_overnight: bool | None = None
    platform_number: str | None = None
    booking_url: str | None = None
    summary: str
    retrieved_at: datetime


class BusSearchIn(BaseModel):
    origin_query: str = Field(min_length=2, max_length=160)
    destination_slug: str = Field(min_length=2, max_length=160)
    travel_date: date
    passengers: int = Field(default=2, ge=1, le=12)
    bus_category: str | None = Field(default=None, max_length=48)
    currency: str = Field(default="INR", min_length=3, max_length=3, pattern="^[A-Za-z]{3}$")


class BusResultOut(BaseModel):
    id: str
    provider_id: str
    provider_name: str
    direction: Literal["outbound", "return"]
    travel_date: date
    operator_name: str
    service_name: str
    bus_type: str
    is_ac: bool | None = None
    is_sleeper: bool | None = None
    is_government_rtc: bool = False
    departure_time: str | None = None
    arrival_time: str | None = None
    duration_minutes: int | None = None
    boarding_points: list[str] = Field(default_factory=list)
    dropping_points: list[str] = Field(default_factory=list)
    seats_available: int | None = None
    seat_map_available: bool = False
    fare_amount: float | None = None
    currency: str = "INR"
    price_type: Literal["confirmed", "live", "estimated", "unavailable"] = "unavailable"
    freshness_status: FreshnessStatus = "scheduled_information"
    cancellation_policy: str | None = None
    booking_url: str | None = None
    summary: str
    retrieved_at: datetime


class LocalTransportSearchIn(BaseModel):
    destination_slug: str = Field(min_length=2, max_length=160)
    origin_label: str = Field(default="Railway Station / City Center", max_length=160)
    currency: str = Field(default="INR", min_length=3, max_length=3, pattern="^[A-Za-z]{3}$")


class LocalTransportOptionOut(BaseModel):
    id: str
    category: str
    title: str
    pickup_location: str
    destination_label: str
    estimated_distance_km: float | None = None
    estimated_duration_minutes: int | None = None
    estimated_fare: float | None = None
    currency: str = "INR"
    is_estimate: bool = True
    notes: str
    booking_url: str | None = None


class TravelCombinationOption(BaseModel):
    option_id: str
    label: str
    transport_mode: str
    accommodation_tier: str
    estimated_total: float
    estimated_per_person: float
    currency: str
    tradeoff_summary: str
    is_estimate: bool = True


class TravelCostEstimateIn(BaseModel):
    destination_slug: str = Field(min_length=2, max_length=160)
    nights: int = Field(default=4, ge=1, le=30)
    adults: int = Field(default=2, ge=1, le=12)
    children: int = Field(default=0, ge=0, le=10)
    outbound_fare_total: float = Field(default=0, ge=0)
    return_fare_total: float = Field(default=0, ge=0)
    accommodation_total: float = Field(default=0, ge=0)
    local_transport_total: float = Field(default=0, ge=0)
    activities_total: float = Field(default=0, ge=0)
    user_other_expenses: float = Field(default=0, ge=0)
    confirmed_total: float = Field(default=0, ge=0)
    live_provider_total: float = Field(default=0, ge=0)
    currency: str = Field(default="INR", min_length=3, max_length=3, pattern="^[A-Za-z]{3}$")


class TravelCostEstimateOut(BaseModel):
    currency: str
    exchange_rate_source: str
    last_checked_at: datetime
    confirmed_total: float
    live_provider_total: float
    estimated_total: float
    user_entered_total: float
    cost_per_person: float
    cost_per_day: float
    breakdown: dict[str, float]
    combinations: list[TravelCombinationOption] = Field(default_factory=list)
    disclaimer: str


class TravelRecommendationOut(BaseModel):
    title: str
    reason: str
    category: Literal["transport", "accommodation", "combination", "timing"]
    evidence_status: Literal["verified_data", "estimated"] = "verified_data"


class UnifiedTravelSearchResponse(BaseModel):
    search_id: UUID | None = None
    origin_query: str
    destination_slug: str
    destination_name: str
    departure_date: date
    return_date: date | None = None
    is_round_trip: bool
    travelers_total: int
    currency: str
    outbound_trains: list[TrainResultOut] = Field(default_factory=list)
    return_trains: list[TrainResultOut] = Field(default_factory=list)
    outbound_buses: list[BusResultOut] = Field(default_factory=list)
    return_buses: list[BusResultOut] = Field(default_factory=list)
    outbound_flights: list[NormalizedTravelService] = Field(default_factory=list)
    return_flights: list[NormalizedTravelService] = Field(default_factory=list)
    stays: list[NormalizedTravelService] = Field(default_factory=list)
    local_transport: list[LocalTransportOptionOut] = Field(default_factory=list)
    activities: list[NormalizedTravelService] = Field(default_factory=list)
    cost_estimate: TravelCostEstimateOut
    recommendations: list[TravelRecommendationOut] = Field(default_factory=list)
    provider_notices: list[ProviderNotice] = Field(default_factory=list)


class TravelAlertCreateIn(BaseModel):
    destination_id: UUID
    trip_id: UUID | None = None
    alert_type: Literal["price_drop", "weather_window", "both"] = "both"
    target_daily_budget_usd: Decimal | None = Field(default=None, ge=0, le=50000)
    weather_condition: str | None = Field(default=None, max_length=32)
    target_start_date: date | None = None
    target_end_date: date | None = None
    email_override: str | None = Field(default=None, max_length=255)


class TravelAlertOut(BaseModel):
    id: UUID
    destination_id: UUID
    destination_name: str | None = None
    trip_id: UUID | None = None
    alert_type: str
    target_daily_budget_usd: float | None = None
    weather_condition: str | None = None
    target_start_date: date | None = None
    target_end_date: date | None = None
    email_override: str | None = None
    is_active: bool
    last_checked_at: datetime | None = None
    last_triggered_at: datetime | None = None
    created_at: datetime
