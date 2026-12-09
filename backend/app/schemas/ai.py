"""Pydantic schemas for Tripora Phase 6 Structured AI Responses, Citations & Planner Actions."""

import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

AIResponseType = Literal[
    "text_answer",
    "destination_recommendations",
    "attraction_recommendations",
    "destination_comparison",
    "itinerary_suggestion",
    "budget_estimate",
    "travel_tips",
    "clarification_required",
    "insufficient_information",
]


class SourceCitation(BaseModel):
    type: Literal["destination", "attraction", "knowledge_doc", "external"]
    id: str
    name: str
    source_name: str = "Tripora Catalog"
    source_url: str | None = None
    licence_name: str | None = None
    verification_status: str = "verified"
    last_verified_at: datetime | None = None
    is_seed_data: bool = False


class DestinationRecommendationRef(BaseModel):
    id: str
    slug: str
    name: str
    country_name: str
    region_name: str | None = None
    summary: str
    best_season: str
    recommended_days_min: int
    recommended_days_max: int
    estimated_daily_budget_usd: float | None = None
    hero_image_url: str | None = None
    reason: str


class AttractionRecommendationRef(BaseModel):
    id: str
    slug: str
    destination_slug: str | None = None
    destination_name: str | None = None
    name: str
    category: str
    description: str
    image_url: str | None = None
    recommended_duration_minutes: int
    opening_hours_notes: str | None = None
    entry_fee_notes: str | None = None
    estimated_entry_fee: float | None = None
    reason: str


class BudgetEstimateSummaryOut(BaseModel):
    destination_name: str
    currency_code: str = "USD"
    confirmed_entry_fees_usd: float = 0.0
    provider_baseline_daily_usd: float | None = None
    estimated_total_usd: float | None = None
    days: int = 2
    travelers: int = 2
    budget_tier: str = "moderate"
    disclaimer: str = (
        "Estimates combine database reference baselines and verified fees where available. "
        "Not guaranteed quotes."
    )


class PlannerActionProposal(BaseModel):
    action_type: Literal[
        "generate_itinerary",
        "add_stop",
        "remove_stop",
        "relax_day",
        "adjust_budget",
        "add_rest_break",
    ]
    requires_confirmation: bool = True
    summary: str
    destination_id: str | None = None
    destination_slug: str | None = None
    trip_id: str | None = None
    day_number: int | None = None
    attraction_id: str | None = None
    attraction_slug: str | None = None
    stop_id: str | None = None
    duration_days: int | None = Field(default=None, ge=1, le=21)
    pace: str | None = None
    budget_tier: str | None = None
    interests: list[str] = []
    status: Literal["proposed", "confirmed", "failed"] = "proposed"


class ServiceRecommendationRef(BaseModel):
    id: str
    provider_key: str
    provider_name: str
    service_category: str
    name: str
    destination_slug: str | None = None
    price: float | None = None
    currency: str | None = None
    pricing_is_estimate: bool = True
    availability_status: str = "discovery_only"
    booking_url: str | None = None


class AssistantStructuredReply(BaseModel):
    response_type: AIResponseType = "text_answer"
    answer: str
    llm_configured: bool = False
    provider: str = "catalog-rag"
    model: str = "deterministic-grounded-v1"
    confidence: str = "verified-catalog-only"
    freshness_note: str | None = None
    destinations: list[DestinationRecommendationRef] = []
    attractions: list[AttractionRecommendationRef] = []
    service_recommendations: list[ServiceRecommendationRef] = []
    budget_estimate: BudgetEstimateSummaryOut | None = None
    sources: list[SourceCitation] = []
    follow_up_questions: list[str] = []
    proposed_action: PlannerActionProposal | None = None


class AIChatRequestIn(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    conversation_id: uuid.UUID | None = None
    destination_slug: str | None = Field(default=None, max_length=140)
    trip_id: uuid.UUID | None = None
    stream: bool = False


class AIConversationMessageIn(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    destination_slug: str | None = Field(default=None, max_length=140)
    trip_id: uuid.UUID | None = None


class AIActionConfirmIn(BaseModel):
    conversation_id: uuid.UUID | None = None
    message_id: uuid.UUID | None = None
    action: PlannerActionProposal
    confirmed: bool = True


class AIActionConfirmOut(BaseModel):
    executed: bool
    status: str
    message: str
    trip_id: str | None = None
    redirect_url: str | None = None
    trip: dict[str, Any] | None = None
