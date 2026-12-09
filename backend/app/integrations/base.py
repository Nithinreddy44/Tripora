import time
from decimal import Decimal

import httpx
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.models.operations import APIUsageLog


async def record_api_usage(
    db: AsyncSession,
    provider_key: str,
    endpoint: str,
    status_code: int,
    latency_ms: int,
    success: bool,
    estimated_cost_usd: Decimal = Decimal("0.000000"),
    error_message: str | None = None,
) -> None:
    try:
        db.add(
            APIUsageLog(
                provider_key=provider_key,
                endpoint=endpoint,
                status_code=status_code,
                latency_ms=latency_ms,
                success=success,
                estimated_cost_usd=estimated_cost_usd,
                error_message=error_message[:390] if error_message else None,
            )
        )
        await db.commit()
    except Exception:
        await db.rollback()


async def timed_get_json(
    db: AsyncSession,
    provider_key: str,
    url: str,
    params: dict | None = None,
    timeout: float = 8.0,
    headers: dict[str, str] | None = None,
) -> tuple[dict | None, str | None]:
    started = time.perf_counter()
    req_headers = {"User-Agent": "Tripora/1.0 (+https://tripora.travel)", **(headers or {})}
    try:
        async with httpx.AsyncClient(timeout=timeout, headers=req_headers) as client:
            resp = await client.get(url, params=params)
            latency_ms = int((time.perf_counter() - started) * 1000)
            if resp.status_code >= 400:
                await record_api_usage(
                    db, provider_key, url.split("?")[0], resp.status_code, latency_ms, False,
                    error_message=f"HTTP {resp.status_code}",
                )
                return None, f"Upstream HTTP {resp.status_code}"
            await record_api_usage(db, provider_key, url.split("?")[0], resp.status_code, latency_ms, True)
            return resp.json(), None
    except Exception as exc:
        latency_ms = int((time.perf_counter() - started) * 1000)
        await record_api_usage(
            db, provider_key, url.split("?")[0], 0, latency_ms, False, error_message=str(exc)
        )
        return None, str(exc)


def get_provider_configuration_status() -> dict[str, bool]:
    settings = get_settings()
    return {
        "geoapify": bool(settings.GEOAPIFY_API_KEY),
        "openrouteservice": bool(settings.OPENROUTESERVICE_API_KEY),
        "open_meteo": True,
        "maplibre_tiles": True,
        "ai_llm": settings.AI_PROVIDER != "disabled" and bool(settings.AI_API_KEY),
        "currency_fx": True,
        "wikimedia": True,
        "wikipedia": True,
        "amadeus": bool(settings.AMADEUS_CLIENT_ID and settings.AMADEUS_CLIENT_SECRET),
        "expedia_rapid": bool(settings.EXPEDIA_API_KEY),
        "booking_partner": bool(settings.BOOKING_PARTNER_TOKEN),
        "viator": bool(settings.VIATOR_API_KEY),
        "regional_transit": True,
        "stripe": bool(settings.STRIPE_SECRET_KEY),
        "razorpay": bool(settings.RAZORPAY_KEY_ID and settings.RAZORPAY_KEY_SECRET),
    }
