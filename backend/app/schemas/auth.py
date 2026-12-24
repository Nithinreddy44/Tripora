import uuid
from datetime import datetime

from pydantic import BaseModel, EmailStr, Field


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    country: str | None = Field(default=None, max_length=80)
    terms_accepted: bool = True


class LoginRequest(BaseModel):
    email: EmailStr
    password: str
    totp_code: str | None = None


class ForgotPasswordIn(BaseModel):
    email: EmailStr


class ResetPasswordIn(BaseModel):
    token: str = Field(min_length=16, max_length=256)
    new_password: str = Field(min_length=8, max_length=128)


class VerifyEmailIn(BaseModel):
    token: str | None = Field(default=None, min_length=16, max_length=256)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    csrf_token: str
    user: "UserOut"


class UserProfilePatch(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    avatar_url: str | None = Field(default=None, max_length=500)
    bio: str | None = Field(default=None, max_length=500)
    home_country_code: str | None = Field(default=None, max_length=4)
    home_city: str | None = Field(default=None, max_length=120)
    profile_visibility: str | None = Field(default=None, pattern="^(private|public)$")


class UserPreferencePatch(BaseModel):
    preferred_language: str | None = Field(default=None, max_length=10)
    preferred_currency: str | None = Field(default=None, max_length=8)
    unit_system: str | None = Field(default=None, pattern="^(metric|imperial)$")
    travel_interests: list[str] | None = None
    default_budget_tier: str | None = Field(default=None, pattern="^(budget|moderate|luxury)$")
    default_pace: str | None = Field(default=None, pattern="^(relaxed|balanced|packed)$")
    preferred_transportation: str | None = Field(default=None, max_length=48)
    preferred_accommodation: str | None = Field(default=None, max_length=48)
    travel_style: str | None = Field(default=None, max_length=64)
    allow_location_services: bool | None = None
    marketing_opt_in: bool | None = None
    track_activity: bool | None = None


class UserOut(BaseModel):
    id: uuid.UUID
    email: str
    full_name: str
    avatar_url: str | None = None
    bio: str | None = None
    home_country_code: str | None = None
    home_city: str | None = None
    profile_visibility: str = "private"
    roles: list[str]
    permissions: list[str] = []
    is_verified: bool
    is_active: bool
    totp_enabled: bool = False
    preferred_language: str = "en"
    preferred_currency: str = "USD"
    unit_system: str = "metric"
    travel_interests: list[str] = []
    default_budget_tier: str = "moderate"
    default_pace: str = "balanced"
    preferred_transportation: str | None = None
    preferred_accommodation: str | None = None
    travel_style: str | None = None
    allow_location_services: bool = False
    track_activity: bool = True
    created_at: datetime


class SessionOut(BaseModel):
    id: uuid.UUID
    user_agent: str | None = None
    ip_address: str | None = None
    created_at: datetime
    expires_at: datetime
