from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import cache_service
from app.core.config import get_settings
from app.integrations.base import timed_get_json


async def fetch_destination_weather(
    db: AsyncSession, destination_slug: str, latitude: float, longitude: float
) -> dict:
    cache_key = f"weather:{destination_slug}"
    cached = await cache_service.get_json(cache_key)
    if cached:
        return cached

    settings = get_settings()
    url = f"{settings.OPEN_METEO_BASE_URL.rstrip('/')}/forecast"
    params = {
        "latitude": latitude,
        "longitude": longitude,
        "current": "temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m",
        "daily": "temperature_2m_max,temperature_2m_min,precipitation_probability_max",
        "forecast_days": 5,
        "timezone": "auto",
    }
    data, error = await timed_get_json(db, "open_meteo", url, params=params, timeout=6.0)
    if not data:
        return {
            "source": "open-meteo",
            "status": "unavailable",
            "error": error or "Weather provider unreachable",
            "current": None,
            "daily": [],
        }

    current = data.get("current", {})
    daily_raw = data.get("daily", {})
    dates = daily_raw.get("time", [])
    max_t = daily_raw.get("temperature_2m_max", [])
    min_t = daily_raw.get("temperature_2m_min", [])
    rain = daily_raw.get("precipitation_probability_max", [])

    daily = [
        {
            "date": dates[i],
            "temp_max_c": max_t[i] if i < len(max_t) else None,
            "temp_min_c": min_t[i] if i < len(min_t) else None,
            "precip_prob_pct": rain[i] if i < len(rain) else None,
        }
        for i in range(len(dates))
    ]
    payload = {
        "source": "open-meteo",
        "status": "live",
        "timezone": data.get("timezone"),
        "current": {
            "temperature_c": current.get("temperature_2m"),
            "humidity_pct": current.get("relative_humidity_2m"),
            "wind_kmh": current.get("wind_speed_10m"),
            "weather_code": current.get("weather_code"),
        },
        "daily": daily,
    }
    await cache_service.set_json(cache_key, payload, ttl_seconds=1800)
    return payload
