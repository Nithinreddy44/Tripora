import uuid
from unittest.mock import AsyncMock, patch

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select

from app.core.database import AsyncSessionLocal, Base, engine
from app.integrations.protocols import (
    NormalizedGeoCandidate,
    NormalizedKnowledgeSummary,
    NormalizedMediaCandidate,
    NormalizedPlaceCandidate,
)
from app.main import app
from app.models.geography import Destination
from app.services.import_pipeline import validate_coordinates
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


async def _login(client: AsyncClient, email: str, password: str) -> dict[str, str]:
    res = await client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


async def test_countries_and_attractions_endpoints(client: AsyncClient):
    countries_res = await client.get("/api/v1/countries")
    assert countries_res.status_code == 200
    countries = countries_res.json()
    assert any(c["iso_code"] == "IND" and c["iso2"] == "IN" for c in countries)

    india_res = await client.get("/api/v1/countries/IN")
    assert india_res.status_code == 200
    india = india_res.json()
    assert india["name"] == "India"
    assert any(d["slug"] == "rameswaram-india" for d in india["destinations"])

    cats_res = await client.get("/api/v1/attractions/categories")
    assert cats_res.status_code == 200
    cat_slugs = {c["slug"] for c in cats_res.json()["categories"]}
    for required in {
        "historical",
        "cultural",
        "nature",
        "beach",
        "adventure",
        "religious",
        "museum",
        "food",
        "shopping",
        "entertainment",
        "architecture",
        "wildlife",
    }:
        assert required in cat_slugs

    attr_res = await client.get("/api/v1/attractions/ramanathaswamy-temple")
    assert attr_res.status_code == 200
    attr = attr_res.json()
    assert attr["source_name"] == "Tripora Verified Reference Seed"

    # Also verify UUID lookup still works
    attr_uuid_res = await client.get(f"/api/v1/attractions/{attr['id']}")
    assert attr_uuid_res.status_code == 200


async def test_featured_trending_pagination_and_filters(client: AsyncClient):
    feat = await client.get("/api/v1/destinations/featured?limit=4")
    assert feat.status_code == 200
    assert len(feat.json()) <= 4

    trending = await client.get("/api/v1/destinations/trending?limit=5")
    assert trending.status_code == 200
    assert len(trending.json()) >= 1

    page1 = await client.get("/api/v1/destinations?sort=alphabetical&limit=3&offset=0")
    page2 = await client.get("/api/v1/destinations?sort=alphabetical&limit=3&offset=3")
    assert page1.status_code == 200 and page2.status_code == 200
    slugs1 = {d["slug"] for d in page1.json()}
    slugs2 = {d["slug"] for d in page2.json()}
    assert len(slugs1) == 3
    assert slugs1.isdisjoint(slugs2)

    dest_attrs = await client.get("/api/v1/destinations/rameswaram-india/attractions?limit=3&offset=0")
    assert dest_attrs.status_code == 200
    assert dest_attrs.json()["total"] >= 7
    assert len(dest_attrs.json()["attractions"]) == 3


async def test_search_relevance_typos_and_history(client: AsyncClient):
    # Typo tolerant query
    typo_res = await client.get("/api/v1/search?q=Rameshwarm")
    assert typo_res.status_code == 200
    assert any(d["slug"] == "rameswaram-india" for d in typo_res.json()["destinations"])

    sugg_res = await client.get("/api/v1/search/suggestions?q=Rameswaram")
    assert sugg_res.status_code == 200
    top = sugg_res.json()["suggestions"][0]
    assert top["slug"] == "rameswaram-india"
    assert top["image_url"] is not None
    assert top["destination_type"]

    popular_res = await client.get("/api/v1/search/popular?limit=5")
    assert popular_res.status_code == 200
    assert len(popular_res.json()["popular"]) >= 1

    # Anonymous DELETE /search/recent must be rejected
    anon_del = await client.delete("/api/v1/search/recent")
    assert anon_del.status_code == 401

    # Authenticated search records SearchHistory
    headers = await _login(client, "traveler@tripora.dev", "TriporaTravel2026!")
    await client.get("/api/v1/search?q=Kyoto", headers=headers)
    recent_res = await client.get("/api/v1/search/recent", headers=headers)
    assert recent_res.status_code == 200
    assert any(r["query"] == "Kyoto" for r in recent_res.json()["recent"])

    cleared = await client.delete("/api/v1/search/recent", headers=headers)
    assert cleared.status_code == 200
    after_clear = await client.get("/api/v1/search/recent", headers=headers)
    assert after_clear.json()["recent"] == []


async def test_coordinate_validation_and_provider_failures(client: AsyncClient):
    with pytest.raises(ValueError):
        validate_coordinates(95.0, 10.0)
    with pytest.raises(ValueError):
        validate_coordinates(0.0, 0.0)

    admin_headers = await _login(client, "admin@tripora.dev", "TriporaAdmin2026!")

    # Graceful handling when external providers return nothing / fail
    with (
        patch("app.services.import_pipeline.geoapify_adapter.geocode", new=AsyncMock(return_value=[])),
        patch("app.services.import_pipeline.wikipedia_adapter.fetch_summary", new=AsyncMock(return_value=None)),
    ):
        preview_fail = await client.post(
            "/api/v1/admin/import/preview",
            headers=admin_headers,
            json={"query": "NonexistentNowhereCityXYZ"},
        )
        assert preview_fail.status_code == 200
        assert preview_fail.json()["found"] is False


async def test_admin_import_preview_commit_deduplication_and_rbac(client: AsyncClient):
    customer_headers = await _login(client, "traveler@tripora.dev", "TriporaTravel2026!")
    forbidden = await client.post(
        "/api/v1/admin/import/preview",
        headers=customer_headers,
        json={"query": "Madurai"},
    )
    assert forbidden.status_code == 403

    admin_headers = await _login(client, "admin@tripora.dev", "TriporaAdmin2026!")
    unique_suffix = uuid.uuid4().hex[:6]
    city_name = f"Thanjavur {unique_suffix}"

    fake_geo = [
        NormalizedGeoCandidate(
            label=f"{city_name}, Tamil Nadu, India",
            latitude=10.7870,
            longitude=79.1378,
            country="India",
            country_code="IN",
            region="Tamil Nadu",
            city=city_name,
            destination_type="city",
        )
    ]
    fake_wiki = NormalizedKnowledgeSummary(
        title=city_name,
        summary=f"{city_name} is renowned for Chola temple architecture and heritage bronze craft.",
        description="Historic cultural center in Tamil Nadu, India",
        wikipedia_url="https://en.wikipedia.org/wiki/Thanjavur",
        wikidata_id="Q200016",
        latitude=10.7870,
        longitude=79.1378,
    )
    fake_media = [
        NormalizedMediaCandidate(
            url="https://upload.wikimedia.org/wikipedia/commons/thumb/a/a7/Brihadeeswarar_Temple.jpg/800px-Brihadeeswarar_Temple.jpg",
            thumbnail_url="https://upload.wikimedia.org/wikipedia/commons/thumb/a/a7/Brihadeeswarar_Temple.jpg/800px-Brihadeeswarar_Temple.jpg",
            title="Brihadisvara Temple",
            creator="Wikimedia Photographer",
            licence_name="CC BY-SA 4.0",
            licence_code="CC-BY-SA-4.0",
            attribution_text="Photo by Wikimedia Photographer (CC BY-SA 4.0)",
            source_url="https://commons.wikimedia.org/wiki/File:Brihadeeswarar_Temple.jpg",
        )
    ]
    fake_places = [
        NormalizedPlaceCandidate(
            name=f"Brihadisvara Temple {unique_suffix}",
            category_slug="historical",
            latitude=10.7828,
            longitude=79.1318,
            description="Chola era granite temple landmark.",
            opening_hours=None,  # Must stay null/unverified when unknown
        )
    ]

    with (
        patch("app.services.import_pipeline.geoapify_adapter.geocode", new=AsyncMock(return_value=fake_geo)),
        patch("app.services.import_pipeline.wikipedia_adapter.fetch_summary", new=AsyncMock(return_value=fake_wiki)),
        patch("app.services.import_pipeline.wikimedia_image_adapter.search_images", new=AsyncMock(return_value=fake_media)),
        patch("app.services.import_pipeline.geoapify_adapter.search_nearby_places", new=AsyncMock(return_value=fake_places)),
    ):
        preview = await client.post(
            "/api/v1/admin/import/preview",
            headers=admin_headers,
            json={"query": city_name},
        )
        assert preview.status_code == 200
        body = preview.json()
        assert body["found"] is True
        assert body["candidate"]["verification_status"] == "pending_review"
        assert body["candidate"]["is_published"] is False

        # Commit import -> strictly pending_review & unpublished
        committed = await client.post(
            "/api/v1/admin/import/commit",
            headers=admin_headers,
            json={"candidate": body["candidate"]},
        )
        assert committed.status_code == 201
        c_data = committed.json()
        assert c_data["verification_status"] == "pending_review"
        assert c_data["is_published"] is False
        assert c_data["attractions_imported"] == 1

        # Public destination endpoint must NOT serve unpublished imported record
        public_res = await client.get(f"/api/v1/destinations/{c_data['slug']}")
        assert public_res.status_code == 404

        # Attempting duplicate commit must fail with 409
        dup_commit = await client.post(
            "/api/v1/admin/import/commit",
            headers=admin_headers,
            json={"candidate": body["candidate"]},
        )
        assert dup_commit.status_code == 409

        # Cleanup imported test row so dev DB remains pristine
        async with AsyncSessionLocal() as db:
            imported_row = (
                await db.execute(select(Destination).where(Destination.slug == c_data["slug"]))
            ).scalar_one_or_none()
            if imported_row:
                await db.delete(imported_row)
                await db.commit()
