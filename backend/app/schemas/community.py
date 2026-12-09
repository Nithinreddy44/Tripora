"""Phase 7 Pydantic schemas for Saved Collections, Community, Reviews, Collaboration, and Notifications."""

import uuid
from datetime import datetime

from pydantic import BaseModel, EmailStr, Field


class SavedItemPatchIn(BaseModel):
    note: str | None = Field(default=None, max_length=300)
    is_favorite: bool | None = None


class CollectionCreateIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=300)
    is_public: bool = False


class CollectionPatchIn(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=300)
    is_public: bool | None = None


class CollectionItemAddIn(BaseModel):
    saved_place_id: uuid.UUID


class CommunityPostCreateIn(BaseModel):
    destination_id: uuid.UUID | None = None
    trip_id: uuid.UUID | None = None
    post_type: str = Field(default="experience", pattern="^(experience|tip|discussion)$")
    title: str = Field(min_length=3, max_length=180)
    body: str = Field(min_length=10, max_length=4000)
    tips: list[str] = Field(default_factory=list, max_length=12)
    tags: list[str] = Field(default_factory=list, max_length=12)
    photos: list[str] = Field(default_factory=list, max_length=6)
    visibility: str = Field(default="private", pattern="^(private|public)$")


class CommunityPostPatchIn(BaseModel):
    destination_id: uuid.UUID | None = None
    trip_id: uuid.UUID | None = None
    post_type: str | None = Field(default=None, pattern="^(experience|tip|discussion)$")
    title: str | None = Field(default=None, min_length=3, max_length=180)
    body: str | None = Field(default=None, min_length=10, max_length=4000)
    tips: list[str] | None = Field(default=None, max_length=12)
    tags: list[str] | None = Field(default=None, max_length=12)
    photos: list[str] | None = Field(default=None, max_length=6)
    visibility: str | None = Field(default=None, pattern="^(private|public)$")


class CommunityReportIn(BaseModel):
    reason: str = Field(min_length=3, max_length=160)
    details: str | None = Field(default=None, max_length=1000)


class ReviewPatchIn(BaseModel):
    rating: int | None = Field(default=None, ge=1, le=5)
    title: str | None = Field(default=None, min_length=3, max_length=160)
    body: str | None = Field(default=None, min_length=10, max_length=2500)
    photos: list[str] | None = Field(default=None, max_length=6)


class NotificationPatchIn(BaseModel):
    is_read: bool


class NotificationPreferencePatchIn(BaseModel):
    in_app_enabled: bool | None = None
    email_enabled: bool | None = None
    trip_updates: bool | None = None
    community_interactions: bool | None = None
    moderation_updates: bool | None = None
    security_alerts: bool | None = None


class TripMemberInviteIn(BaseModel):
    email: EmailStr
    role: str = Field(default="viewer", pattern="^(editor|viewer)$")


class TripMemberRolePatchIn(BaseModel):
    role: str = Field(pattern="^(editor|viewer)$")


class TripMemberRespondIn(BaseModel):
    action: str = Field(pattern="^(accept|decline)$")


class ActivityCreateIn(BaseModel):
    activity_type: str = Field(pattern="^(viewed_destination|viewed_attraction|edited_trip|saved_item|ai_query)$")
    entity_type: str = Field(max_length=32)
    entity_id: str | None = Field(default=None, max_length=64)
    entity_slug: str | None = Field(default=None, max_length=160)
    title: str = Field(min_length=1, max_length=200)


class NotificationOut(BaseModel):
    id: uuid.UUID
    kind: str
    title: str
    body: str
    link_url: str | None = None
    is_read: bool
    created_at: datetime
