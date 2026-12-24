import uuid
from datetime import date as DateType
from datetime import datetime
from decimal import Decimal
from typing import Any

from pydantic import BaseModel, Field, model_validator


class ItineraryStopIn(BaseModel):
    attraction_id: uuid.UUID | None = None
    title: str = Field(min_length=2, max_length=180)
    custom_activity_name: str | None = Field(default=None, max_length=180)
    stop_type: str = Field(default="attraction", pattern="^(attraction|custom|rest)$")
    time_of_day: str = Field(default="morning", pattern="^(morning|afternoon|evening)$")
    start_time: str | None = None
    end_time: str | None = None
    duration_minutes: int = Field(default=90, ge=10, le=720)
    travel_minutes_from_prev: int | None = None
    travel_distance_km: float | None = None
    transport_mode: str | None = None
    route_status: str = "unavailable"
    estimated_cost_usd: Decimal | None = None
    notes: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    order_index: int = 0


class ItineraryStopCreateIn(BaseModel):
    attraction_id: uuid.UUID | None = None
    title: str | None = Field(default=None, min_length=2, max_length=180)
    stop_type: str = Field(default="attraction", pattern="^(attraction|custom|rest)$")
    time_of_day: str = Field(default="afternoon", pattern="^(morning|afternoon|evening)$")
    start_time: str | None = None
    duration_minutes: int = Field(default=60, ge=10, le=720)
    transport_mode: str | None = Field(default=None, max_length=24)
    notes: str | None = None


class ItineraryStopPatchIn(BaseModel):
    day_id: uuid.UUID | None = None
    title: str | None = Field(default=None, min_length=2, max_length=180)
    time_of_day: str | None = Field(default=None, pattern="^(morning|afternoon|evening)$")
    start_time: str | None = None
    duration_minutes: int | None = Field(default=None, ge=10, le=720)
    transport_mode: str | None = Field(default=None, max_length=24)
    notes: str | None = None


class ItineraryStopAddIn(BaseModel):
    attraction_id: uuid.UUID
    day_number: int = Field(default=1, ge=1, le=30)
    time_of_day: str = Field(default="afternoon", pattern="^(morning|afternoon|evening)$")
    notes: str | None = None


class ItineraryReorderIn(BaseModel):
    stop_ids: list[uuid.UUID] = Field(min_length=1)


class ItineraryDayIn(BaseModel):
    day_number: int = Field(ge=1, le=30)
    date: DateType | None = None
    title: str = Field(min_length=2, max_length=180)
    summary: str | None = None
    stops: list[ItineraryStopIn] = []


class ItineraryDayCreateIn(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=180)
    summary: str | None = None
    duplicate_from_day_id: uuid.UUID | None = None


class ItineraryDayPatchIn(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=180)
    summary: str | None = None
    date: DateType | None = None


class TripCreateIn(BaseModel):
    destination_id: uuid.UUID
    title: str = Field(min_length=2, max_length=160)
    start_date: DateType | None = None
    end_date: DateType | None = None
    duration_days: int = Field(default=2, ge=1, le=21)
    travelers_count: int = Field(default=2, ge=1, le=30)
    adults_count: int = Field(default=2, ge=0, le=20)
    children_count: int = Field(default=0, ge=0, le=20)
    infants_count: int = Field(default=0, ge=0, le=10)
    budget_tier: str = Field(default="moderate", pattern="^(budget|moderate|standard|premium|luxury)$")
    currency_code: str = Field(default="USD", min_length=3, max_length=8)
    custom_budget_usd: Decimal | None = Field(default=None, ge=0)
    pace: str = Field(default="balanced", pattern="^(relaxed|balanced|packed)$")
    interests: list[str] = []
    transport_modes: list[str] = Field(default_factory=lambda: ["driving"])

    @model_validator(mode="after")
    def validate_dates_and_counts(self):
        if self.start_date and self.end_date:
            if self.end_date < self.start_date:
                raise ValueError("End date must not precede start date.")
            diff = (self.end_date - self.start_date).days + 1
            if diff > 21:
                raise ValueError("Maximum supported trip duration is 21 days.")
            self.duration_days = diff
        if self.adults_count + self.children_count + self.infants_count < 1:
            raise ValueError("At least 1 traveler is required.")
        self.travelers_count = max(self.travelers_count, self.adults_count + self.children_count)
        return self


class TripGenerateIn(BaseModel):
    destination_id: uuid.UUID
    title: str | None = Field(default=None, max_length=160)
    start_date: DateType | None = None
    end_date: DateType | None = None
    duration_days: int = Field(default=2, ge=1, le=21)
    travelers_count: int = Field(default=2, ge=1, le=30)
    adults_count: int = Field(default=2, ge=0, le=20)
    children_count: int = Field(default=0, ge=0, le=20)
    infants_count: int = Field(default=0, ge=0, le=10)
    budget_tier: str = Field(default="moderate", pattern="^(budget|moderate|standard|premium|luxury)$")
    currency_code: str = Field(default="USD", min_length=3, max_length=8)
    custom_budget_usd: Decimal | None = Field(default=None, ge=0)
    pace: str = Field(default="balanced", pattern="^(relaxed|balanced|packed)$")
    interests: list[str] = Field(default_factory=lambda: ["culture", "heritage"])
    transport_modes: list[str] = Field(default_factory=lambda: ["driving"])

    @model_validator(mode="after")
    def validate_dates_and_counts(self):
        if self.start_date and self.end_date:
            if self.end_date < self.start_date:
                raise ValueError("End date must not precede start date.")
            diff = (self.end_date - self.start_date).days + 1
            if diff > 21:
                raise ValueError("Maximum supported trip duration is 21 days.")
            self.duration_days = diff
        if self.adults_count + self.children_count + self.infants_count < 1:
            raise ValueError("At least 1 traveler is required.")
        if self.adults_count == 2 and self.children_count == 0 and self.travelers_count != 2:
            self.adults_count = self.travelers_count
        else:
            self.travelers_count = max(1, self.adults_count + self.children_count + self.infants_count)
        return self


class TripPatchIn(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=160)
    start_date: DateType | None = None
    end_date: DateType | None = None
    status: str | None = Field(
        default=None,
        pattern="^(planning|draft|planned|upcoming|ongoing|active|completed|archived)$",
    )
    pace: str | None = Field(default=None, pattern="^(relaxed|balanced|packed)$")
    budget_tier: str | None = Field(
        default=None, pattern="^(budget|moderate|standard|premium|luxury)$"
    )
    currency_code: str | None = Field(default=None, min_length=3, max_length=8)
    is_public: bool | None = None
    notes: str | None = None
    days: list[ItineraryDayIn] | None = None


class TripRegenerateIn(BaseModel):
    day_number: int | None = Field(default=None, ge=1, le=30)
    pace: str | None = Field(default=None, pattern="^(relaxed|balanced|packed)$")


class TripShareCreateIn(BaseModel):
    expires_in_hours: int | None = Field(default=None, ge=1, le=24 * 365)
    permission: str = Field(default="view", pattern="^(view|edit)$")


class ExpenseCreateIn(BaseModel):
    category: str = Field(min_length=2, max_length=48)
    title: str = Field(min_length=2, max_length=160)
    amount_usd: Decimal = Field(ge=0)
    original_currency: str = Field(default="USD", min_length=3, max_length=8)
    original_amount: Decimal | None = Field(default=None, ge=0)
    itinerary_day_id: uuid.UUID | None = None
    expense_type: str = Field(default="user_entered", pattern="^(confirmed|user_entered|estimated|unknown)$")
    notes: str | None = None


class ExpensePatchIn(BaseModel):
    category: str | None = Field(default=None, min_length=2, max_length=48)
    title: str | None = Field(default=None, min_length=2, max_length=160)
    amount_usd: Decimal | None = Field(default=None, ge=0)
    expense_type: str | None = Field(default=None, pattern="^(confirmed|user_entered|estimated|unknown)$")
    notes: str | None = None


class ExpenseOut(BaseModel):
    id: uuid.UUID
    trip_id: uuid.UUID
    itinerary_day_id: uuid.UUID | None = None
    category: str
    title: str
    amount_usd: Decimal
    original_currency: str
    original_amount: Decimal
    expense_type: str
    notes: str | None = None
    created_at: datetime


class ItineraryStopOut(BaseModel):
    id: uuid.UUID
    attraction_id: uuid.UUID | None = None
    title: str
    custom_activity_name: str | None = None
    stop_type: str = "attraction"
    time_of_day: str
    start_time: str | None = None
    end_time: str | None = None
    duration_minutes: int
    travel_minutes_from_prev: int | None = None
    travel_distance_km: float | None = None
    transport_mode: str | None = None
    route_status: str = "unavailable"
    estimated_cost_usd: Decimal | None = None
    notes: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    order_index: int


class ItineraryDayOut(BaseModel):
    id: uuid.UUID
    day_number: int
    date: DateType | None = None
    title: str
    summary: str | None = None
    estimated_cost_usd: Decimal | None = None
    stops: list[ItineraryStopOut]


class TripOut(BaseModel):
    id: uuid.UUID
    title: str
    destination_id: uuid.UUID
    destination_name: str
    destination_slug: str
    country_name: str = ""
    timezone: str | None = None
    start_date: DateType | None = None
    end_date: DateType | None = None
    duration_days: int
    travelers_count: int
    adults_count: int = 2
    children_count: int = 0
    infants_count: int = 0
    budget_tier: str
    currency_code: str = "USD"
    custom_budget_usd: Decimal | None = None
    estimated_total_usd: Decimal | None = None
    budget_breakdown: dict[str, Any] | None = None
    pace: str
    interests: list[str]
    transport_modes: list[str] = ["driving"]
    warnings: list[str] = []
    status: str
    share_token: str | None = None
    is_public: bool
    notes: str | None = None
    days: list[ItineraryDayOut]
    created_at: datetime
    updated_at: datetime


class SharedTripOut(BaseModel):
    """Sanitized read-only shared itinerary (zero owner PII exposed)."""

    id: uuid.UUID
    title: str
    destination_id: uuid.UUID
    destination_name: str
    destination_slug: str
    country_name: str = ""
    start_date: DateType | None = None
    end_date: DateType | None = None
    duration_days: int
    travelers_count: int
    budget_tier: str
    currency_code: str = "USD"
    estimated_total_usd: Decimal | None = None
    pace: str
    interests: list[str]
    days: list[ItineraryDayOut]
    expires_at: datetime | None = None


class SavedPlaceIn(BaseModel):
    destination_id: uuid.UUID | None = None
    attraction_id: uuid.UUID | None = None
    note: str | None = Field(default=None, max_length=300)
    is_favorite: bool = False


class AssistantChatIn(BaseModel):
    conversation_id: uuid.UUID | None = None
    destination_slug: str | None = None
    message: str = Field(min_length=2, max_length=2000)


class ReviewCreateIn(BaseModel):
    destination_id: uuid.UUID | None = None
    attraction_id: uuid.UUID | None = None
    rating: int = Field(ge=1, le=5)
    title: str = Field(min_length=3, max_length=160)
    body: str = Field(min_length=10, max_length=3000)
    photos: list[str] = Field(default_factory=list, max_length=6)
