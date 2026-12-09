import pytest
from httpx import ASGITransport, AsyncClient

from app.core.database import AsyncSessionLocal, Base, engine
from app.main import app
from app.services.seed import ensure_seed_data


@pytest.fixture(scope="module")
async def client():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    async with AsyncSessionLocal() as db:
        await ensure_seed_data(db)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as ac:
        yield ac


async def test_expanded_india_destinations_follow_template(client: AsyncClient):
    for slug in ("hyderabad-india", "hampi-india", "coorg-india"):
        res = await client.get(f"/api/v1/destinations/{slug}")
        assert res.status_code == 200, f"Missing expanded India destination: {slug}"
        data = res.json()
        assert data["country_name"] == "India"
        assert data["best_season"]
        assert data["estimated_daily_budget_usd"] is not None
        assert len(data["attractions"]) >= 3
        assert data["transit_details"]
        assert data["transit_details"]["flights"]
        assert data["transit_details"]["trains"]
        assert data["transit_details"]["buses"]
