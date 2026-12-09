import json
import time
from typing import Any

from redis.asyncio import Redis

from app.core.config import get_settings


class CacheService:
    """Unified cache abstraction backed by Redis when configured, or in-memory TTL store in local dev."""

    def __init__(self) -> None:
        self._settings = get_settings()
        self._memory: dict[str, tuple[float, str]] = {}
        self._redis: Redis | None = None
        if self._settings.REDIS_URL:
            self._redis = Redis.from_url(self._settings.REDIS_URL, decode_responses=True)

    @property
    def backend_name(self) -> str:
        return "redis" if self._redis is not None else "memory"

    async def ping(self) -> bool:
        if self._redis is not None:
            try:
                return bool(await self._redis.ping())
            except Exception:
                return False
        return True

    async def get_json(self, key: str) -> Any | None:
        if self._redis is not None:
            try:
                raw = await self._redis.get(key)
                return json.loads(raw) if raw else None
            except Exception:
                pass
        entry = self._memory.get(key)
        if not entry:
            return None
        expires_at, raw = entry
        if expires_at < time.time():
            self._memory.pop(key, None)
            return None
        return json.loads(raw)

    async def set_json(self, key: str, value: Any, ttl_seconds: int = 300) -> None:
        serialized = json.dumps(value, default=str)
        if self._redis is not None:
            try:
                await self._redis.set(key, serialized, ex=ttl_seconds)
                return
            except Exception:
                pass
        self._memory[key] = (time.time() + ttl_seconds, serialized)

    async def delete(self, key: str) -> None:
        if self._redis is not None:
            try:
                await self._redis.delete(key)
            except Exception:
                pass
        self._memory.pop(key, None)


cache_service = CacheService()
