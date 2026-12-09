import asyncio
import os
import sys
from pathlib import Path

from fastapi import Request

BACKEND_ROOT = str(Path(__file__).resolve().parent.parent)
if BACKEND_ROOT not in sys.path:
    sys.path.insert(0, BACKEND_ROOT)

if os.environ.get("VERCEL"):
    os.environ.setdefault("DATABASE_URL", "sqlite+aiosqlite:////tmp/tripora_dev.db")
    os.environ.setdefault("UPLOAD_DIR", "/tmp/uploads")
    os.environ.setdefault("APP_ENV", "production")
    os.environ.setdefault("COOKIE_SECURE", "true")

from app.core.database import AsyncSessionLocal, Base, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.services.seed import ensure_seed_data  # noqa: E402

_init_lock = asyncio.Lock()
_initialized = False


async def _ensure_cold_start_ready() -> None:
    global _initialized
    if _initialized:
        return
    async with _init_lock:
        if _initialized:
            return
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        async with AsyncSessionLocal() as db:
            await ensure_seed_data(db)
        _initialized = True


@app.middleware("http")
async def vercel_cold_start_middleware(request: Request, call_next):
    await _ensure_cold_start_ready()
    return await call_next(request)
