import pytest
from httpx import ASGITransport, AsyncClient

from app.core.config import get_settings
from app.core.database import AsyncSessionLocal, Base, engine
from app.core.mongodb import is_mongo_configured, ping_mongo
from app.main import app
from app.services.mongo_geo import build_geojson_point
from app.services.mongo_schema import COLLECTION_VALIDATORS, TRIPORA_COLLECTIONS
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


def test_geojson_point_validation_and_coordinate_order():
    pt = build_geojson_point(9.2876, 79.3129)
    assert pt["type"] == "Point"
    # Longitude first, latitude second per GeoJSON / MongoDB 2dsphere spec
    assert pt["coordinates"] == [79.3129, 9.2876]

    with pytest.raises(ValueError):
        build_geojson_point(0.0, 0.0)

    with pytest.raises(ValueError):
        build_geojson_point(95.0, 79.0)

    with pytest.raises(ValueError):
        build_geojson_point(12.0, 190.0)


def test_mongodb_collections_and_validators_defined():
    assert len(TRIPORA_COLLECTIONS) == 32
    for required in ("countries", "states", "districts", "destinations", "attractions", "trips", "users"):
        assert required in TRIPORA_COLLECTIONS
    assert "destinations" in COLLECTION_VALIDATORS
    assert "attractions" in COLLECTION_VALIDATORS


async def test_mongodb_health_and_admin_protection(client: AsyncClient):
    res = await client.get("/api/v1/health/mongodb")
    assert res.status_code == 200
    body = res.json()
    assert body["database"] == (get_settings().MONGODB_DATABASE or "tripora")
    if is_mongo_configured():
        assert body["status"] in {"connected", "error"}
    else:
        assert body["status"] == "not_configured"
        assert "MONGODB_URI" in body["detail"]

    # Admin MongoDB management endpoints require authentication
    assert (await client.get("/api/v1/admin/mongodb/status")).status_code == 401
    assert (await client.post("/api/v1/admin/mongodb/init-schema")).status_code == 401
    assert (await client.post("/api/v1/admin/mongodb/sync-from-sql")).status_code == 401


async def test_mongodb_live_ping_when_configured():
    if not is_mongo_configured():
        pytest.skip("MONGODB_URI not set in environment; skipping live Atlas ping.")
    res = await ping_mongo()
    assert res["status"] == "connected"
