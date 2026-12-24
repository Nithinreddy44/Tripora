import pytest
from httpx import ASGITransport, AsyncClient

from app.core.database import AsyncSessionLocal, Base, engine
from app.main import app
from app.services.seed import ensure_seed_data
from app.services.verified_media_registry import VERIFIED_MEDIA_REGISTRY


@pytest.fixture(scope="module")
async def client():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    async with AsyncSessionLocal() as db:
        await ensure_seed_data(db)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as ac:
        yield ac


def test_india_destinations_have_distinct_verified_images():
    india_keys = [
        "rameswaram-india",
        "jaipur-india",
        "new-delhi-india",
        "amritsar-india",
        "leh-pangong-india",
        "shirdi-india",
        "vijayawada-amaravati-india",
        "warangal-ramappa-india",
    ]
    urls = [VERIFIED_MEDIA_REGISTRY[k]["url"] for k in india_keys]
    assert len(urls) == len(set(urls)), "Indian destinations must not reuse duplicate images"
    for k in india_keys:
        assert VERIFIED_MEDIA_REGISTRY[k]["source_website"] == "Wikimedia Commons"
        assert VERIFIED_MEDIA_REGISTRY[k]["licence_name"]


async def test_destination_summary_exposes_verified_wikimedia_metadata(client: AsyncClient):
    res = await client.get("/api/v1/destinations", params={"q": "India Gate", "limit": 5})
    assert res.status_code == 200
    items = res.json()
    delhi = next((d for d in items if d["slug"] == "new-delhi-india"), None)
    assert delhi is not None
    assert "wikimedia.org" in (delhi["hero_image_url"] or "")
    assert delhi["hero_image_verified"] is True
    assert delhi["hero_image_licence"]


async def test_international_unverified_country_returns_null_not_wrong_photo(client: AsyncClient):
    fr_res = await client.get("/api/v1/international/countries/france")
    assert fr_res.status_code == 200
    assert "wikimedia.org" in (fr_res.json()["hero_image_url"] or "")
    assert fr_res.json()["image_verified"] is True

    my_res = await client.get("/api/v1/international/countries/malaysia")
    assert my_res.status_code == 200
    assert my_res.json()["hero_image_url"] is None
    assert my_res.json()["image_verified"] is False


async def test_admin_image_review_requires_auth_and_works_for_admin(client: AsyncClient):
    unauth = await client.get("/api/v1/admin/images")
    assert unauth.status_code == 401

    login = await client.post(
        "/api/v1/auth/login",
        json={"email": "admin@tripora.dev", "password": "TriporaAdmin2026!"},
    )
    assert login.status_code == 200
    token = login.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    res = await client.get("/api/v1/admin/images", headers=headers)
    assert res.status_code == 200
    body = res.json()
    assert body["total"] >= 10
    first_id = body["items"][0]["id"]

    patch_res = await client.patch(
        f"/api/v1/admin/images/{first_id}",
        headers=headers,
        json={"verification_status": "verified"},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["verification_status"] == "verified"
