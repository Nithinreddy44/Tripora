"""Lightweight Redis/in-memory sliding window rate limiting dependency."""

import time
from collections import defaultdict

from fastapi import HTTPException, Request, status

from app.core.cache import cache_service

_MEMORY_BUCKETS: dict[str, list[float]] = defaultdict(list)


def rate_limit(scope: str, max_requests: int = 60, window_seconds: int = 60):
    """Enforce per-IP request limits for public geospatial & routing endpoints."""

    async def _dependency(request: Request) -> None:
        client_host = request.client.host if request.client else "unknown"
        key = f"rl:{scope}:{client_host}"
        now = time.time()
        cutoff = now - window_seconds

        if cache_service._redis is not None:
            try:
                pipe = cache_service._redis.pipeline()
                pipe.zremrangebyscore(key, 0, cutoff)
                pipe.zcard(key)
                pipe.zadd(key, {f"{now}": now})
                pipe.expire(key, window_seconds + 5)
                _, current_count, _, _ = await pipe.execute()
                if int(current_count) >= max_requests:
                    raise HTTPException(
                        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                        detail="Rate limit exceeded. Please wait briefly before retrying.",
                    )
                return
            except HTTPException:
                raise
            except Exception:
                pass

        bucket = [ts for ts in _MEMORY_BUCKETS[key] if ts > cutoff]
        if len(bucket) >= max_requests:
            _MEMORY_BUCKETS[key] = bucket
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Rate limit exceeded. Please wait briefly before retrying.",
            )
        bucket.append(now)
        _MEMORY_BUCKETS[key] = bucket

    return _dependency
