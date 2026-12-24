import uuid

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


async def test_international_overview_and_regions(client: AsyncClient):
    res = await client.get("/api/v1/international/overview")
    assert res.status_code == 200
    body = res.json()
    assert len(body["regions"]) == 7
    assert body["total_countries"] >= 44
    assert body["last_verified"] == "2026-12-24"
    region_names = {r["name"] for r in body["regions"]}
    assert {"Asia", "Europe", "Middle East", "Africa", "North America", "South America", "Oceania"} <= region_names


async def test_international_countries_filter_and_detail(client: AsyncClient):
    res = await client.get("/api/v1/international/countries", params={"region": "Asia"})
    assert res.status_code == 200
    asia_items = res.json()["items"]
    assert any(c["slug"] == "japan" for c in asia_items)

    detail_res = await client.get("/api/v1/international/countries/japan")
    assert detail_res.status_code == 200
    japan = detail_res.json()
    assert japan["name"] == "Japan"
    assert japan["default_currency"] == "JPY"
    assert japan["currency_info"]["local_currency"] == "JPY"
    assert japan["last_verified"] == "2026-12-24"
    assert len(japan["destinations"]) >= 1


async def test_international_search_filters(client: AsyncClient):
    res = await client.get("/api/v1/international/search", params={"region": "Europe", "q": "Italy"})
    assert res.status_code == 200
    body = res.json()
    assert any(c["slug"] == "italy" for c in body["countries"])
    assert any(d["country_name"] == "Italy" for d in body["destinations"])


async def test_register_with_country_and_terms(client: AsyncClient):
    unique_email = f"tripora-{uuid.uuid4().hex[:10]}@example.com"
    bad_res = await client.post(
        "/api/v1/auth/register",
        json={
            "email": unique_email,
            "password": "Password123!",
            "full_name": "Test Traveler",
            "country": "India",
            "terms_accepted": False,
        },
    )
    assert bad_res.status_code == 400

    ok_res = await client.post(
        "/api/v1/auth/register",
        json={
            "email": unique_email,
            "password": "Password123!",
            "full_name": "Test Traveler",
            "country": "India",
            "terms_accepted": True,
        },
    )
    assert ok_res.status_code == 201
    user_data = ok_res.json()
    assert user_data["user"]["email"] == unique_email
