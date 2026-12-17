from functools import lru_cache
from typing import List

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "Tripora"
    APP_ENV: str = "development"
    APP_URL: str = "http://localhost:3000"
    API_URL: str = "http://localhost:8000"
    API_V1_PREFIX: str = "/api/v1"

    JWT_SECRET_KEY: str = "dev-only-change-before-production-secret-key-64chars-minimum"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 15
    REFRESH_TOKEN_EXPIRE_DAYS: int = 14
    CSRF_SECRET: str = "dev-only-csrf-secret-change-in-production"
    COOKIE_SECURE: bool = False
    COOKIE_SAMESITE: str = "lax"
    GOOGLE_OAUTH_CLIENT_ID: str = ""
    GOOGLE_OAUTH_CLIENT_SECRET: str = ""
    GOOGLE_OAUTH_REDIRECT_URI: str = ""

    DATABASE_URL: str = "sqlite+aiosqlite:///./tripora_dev.db"
    MONGODB_URI: str = ""
    MONGODB_DATABASE: str = "tripora"
    REDIS_URL: str = ""
    CORS_ORIGINS: str = "http://localhost:3000,http://127.0.0.1:3000"

    GEOAPIFY_API_KEY: str = ""
    OPENROUTESERVICE_API_KEY: str = ""
    OPEN_METEO_BASE_URL: str = "https://api.open-meteo.com/v1"
    CURRENCY_API_KEY: str = ""
    CURRENCY_API_BASE_URL: str = "https://open.er-api.com/v6"

    # Official Travel Booking & Service Providers (Server-side only)
    AMADEUS_CLIENT_ID: str = ""
    AMADEUS_CLIENT_SECRET: str = ""
    AMADEUS_ENV: str = "test"
    EXPEDIA_API_KEY: str = ""
    BOOKING_PARTNER_TOKEN: str = ""
    VIATOR_API_KEY: str = ""

    # Phase 9 Payment Gateways & Merchant Configuration (Server-side secrets ONLY)
    STRIPE_SECRET_KEY: str = ""
    STRIPE_PUBLISHABLE_KEY: str = ""
    STRIPE_WEBHOOK_SECRET: str = ""
    STRIPE_ENV: str = "test"
    RAZORPAY_KEY_ID: str = ""
    RAZORPAY_KEY_SECRET: str = ""
    RAZORPAY_WEBHOOK_SECRET: str = ""
    RAZORPAY_ENV: str = "test"
    PAYMENT_PLATFORM_FEE_BPS: int = 0
    BUSINESS_LEGAL_NAME: str = "Tripora Travel Discovery Platform"
    BUSINESS_TAX_ID: str = ""

    AI_PROVIDER: str = "disabled"
    AI_API_KEY: str = ""
    AI_BASE_URL: str = ""
    AI_MODEL: str = "gemini-2.5-flash"
    AI_TIMEOUT_SECONDS: float = 20.0
    AI_MAX_OUTPUT_TOKENS: int = 2048
    AI_MAX_TOKENS_PER_REQUEST: int = 2048
    AI_DAILY_USER_LIMIT: int = 120
    AI_DAILY_BUDGET_USD: float = 10.0

    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM_EMAIL: str = "noreply@tripora.dev"
    UPLOAD_DIR: str = "uploads"
    MAX_UPLOAD_BYTES: int = 5 * 1024 * 1024

    LOG_LEVEL: str = "INFO"

    @property
    def is_postgres(self) -> bool:
        return self.DATABASE_URL.startswith("postgresql")

    @property
    def cors_origin_list(self) -> List[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @field_validator("COOKIE_SAMESITE")
    @classmethod
    def validate_samesite(cls, value: str) -> str:
        lowered = value.lower()
        if lowered not in {"lax", "strict", "none"}:
            return "lax"
        return lowered


@lru_cache
def get_settings() -> Settings:
    return Settings()
