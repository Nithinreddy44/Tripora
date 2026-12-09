from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import cache_service
from app.core.config import get_settings
from app.integrations.base import timed_get_json


async def get_exchange_rates(db: AsyncSession, base_currency: str = "USD") -> dict:
    base = base_currency.upper()[:3]
    cache_key = f"fx:{base}"
    cached = await cache_service.get_json(cache_key)
    if cached:
        return cached

    settings = get_settings()
    url = f"{settings.CURRENCY_API_BASE_URL.rstrip('/')}/latest/{base}"
    data, error = await timed_get_json(db, "currency_fx", url, timeout=6.0)
    if not data or "rates" not in data:
        return {
            "base": base,
            "status": "unavailable",
            "error": error or "Currency provider unreachable",
            "rates": {base: 1.0},
        }

    payload = {
        "base": base,
        "status": "live",
        "rates": data["rates"],
    }
    await cache_service.set_json(cache_key, payload, ttl_seconds=3600)
    return payload
