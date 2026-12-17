from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import cache_service
from app.core.database import get_db
from app.core.mongodb import ping_mongo

router = APIRouter(tags=["health"])


@router.get("/health")
async def health_check(db: AsyncSession = Depends(get_db)):
    db_ok = False
    try:
        await db.execute(text("SELECT 1"))
        db_ok = True
    except Exception:
        db_ok = False
    cache_ok = await cache_service.ping()
    mongo_status = await ping_mongo()
    return {
        "status": "ok" if db_ok else "degraded",
        "database": "connected" if db_ok else "error",
        "mongodb": mongo_status["status"],
        "mongodb_database": mongo_status["database"],
        "cache_backend": cache_service.backend_name,
        "cache": "connected" if cache_ok else "degraded",
    }


@router.get("/health/mongodb")
async def mongodb_health_check():
    """Return live MongoDB Atlas connection health and latency without exposing secrets."""
    return await ping_mongo()
