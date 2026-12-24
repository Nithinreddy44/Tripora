import pytest
from sqlalchemy import delete, select

from app.core.database import AsyncSessionLocal, Base, engine
from app.core.rate_limit import _MEMORY_BUCKETS
from app.models.auth import User
from app.models.operations import AIUsageLog


@pytest.fixture(autouse=True, scope="module")
async def reset_rate_limit_buckets_per_module():
    """Keep per-module API tests isolated from prior modules' in-memory rate-limit counters."""
    _MEMORY_BUCKETS.clear()
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    async with AsyncSessionLocal() as db:
        seed_ids = (
            await db.execute(
                select(User.id).where(User.email.in_(["admin@tripora.dev", "traveler@tripora.dev"]))
            )
        ).scalars().all()
        if seed_ids:
            await db.execute(delete(AIUsageLog).where(AIUsageLog.user_id.in_(seed_ids)))
            await db.commit()
    yield
