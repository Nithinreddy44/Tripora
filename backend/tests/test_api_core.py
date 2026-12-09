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


async def test_health_check(client: AsyncClient):
    res = await client.get("/api/v1/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["database"] == "connected"


async def test_rameswaram_destination_and_search(client: AsyncClient):
    res = await client.get("/api/v1/destinations/rameswaram-india")
    assert res.status_code == 200
    data = res.json()
    assert data["name"] == "Rameswaram"
    assert data["country_name"] == "India"
    assert data["is_seed_data"] is True
    assert len(data["attractions"]) >= 7
    assert len(data["transit_details"]["flights"]) >= 1
    assert len(data["transit_details"]["trains"]) >= 1
    assert len(data["transit_details"]["buses"]) >= 1

    europe_res = await client.get("/api/v1/destinations?continent=Europe")
    assert europe_res.status_code == 200
    assert len(europe_res.json()) >= 3

    search_res = await client.get("/api/v1/search?q=Rameswaram")
    assert search_res.status_code == 200
    assert any(d["slug"] == "rameswaram-india" for d in search_res.json()["destinations"])


async def test_auth_rbac_and_itinerary_flow(client: AsyncClient):
    unique_email = f"priya.{uuid.uuid4().hex[:8]}@tripora.dev"
    # Register new customer
    reg = await client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Priya Nair",
            "email": unique_email,
            "password": "StrongPassword123",
        },
    )
    assert reg.status_code == 201
    dup = await client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Priya Nair",
            "email": unique_email,
            "password": "StrongPassword123",
        },
    )
    assert dup.status_code == 409
    token = reg.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Customer must be denied admin overview
    forbidden = await client.get("/api/v1/admin/overview", headers=headers)
    assert forbidden.status_code == 403

    # Fetch Rameswaram ID and generate itinerary
    dest = (await client.get("/api/v1/destinations/rameswaram-india")).json()
    gen = await client.post(
        "/api/v1/itineraries/generate",
        headers=headers,
        json={
            "destination_id": dest["id"],
            "duration_days": 2,
            "travelers_count": 2,
            "budget_tier": "moderate",
            "pace": "balanced",
            "interests": ["spiritual", "beaches"],
        },
    )
    assert gen.status_code == 201
    trip = gen.json()
    assert trip["duration_days"] == 2
    assert len(trip["days"]) == 2
    assert len(trip["days"][0]["stops"]) >= 1

    # Share itinerary
    share = await client.post(f"/api/v1/itineraries/{trip['id']}/share", headers=headers)
    assert share.status_code == 200
    share_token = share.json()["share_token"]

    public_trip = await client.get(f"/api/v1/itineraries/shared/{share_token}")
    assert public_trip.status_code == 200
    assert public_trip.json()["id"] == trip["id"]

    # Grounded AI chat
    chat = await client.post(
        "/api/v1/assistant/chat",
        headers=headers,
        json={"destination_slug": "rameswaram-india", "message": "How many days in Rameswaram?"},
    )
    assert chat.status_code == 200
    assert "Rameswaram" in chat.json()["answer"]
    assert len(chat.json()["sources"]) >= 1


async def test_admin_permissions_and_audit_log(client: AsyncClient):
    login = await client.post(
        "/api/v1/auth/login",
        json={"email": "admin@tripora.dev", "password": "TriporaAdmin2026!"},
    )
    assert login.status_code == 200
    admin_token = login.json()["access_token"]
    headers = {"Authorization": f"Bearer {admin_token}"}

    overview = await client.get("/api/v1/admin/overview", headers=headers)
    assert overview.status_code == 200
    assert overview.json()["metrics"]["total_destinations"] >= 4

    providers = await client.get("/api/v1/admin/providers", headers=headers)
    assert providers.status_code == 200
    assert len(providers.json()["providers"]) >= 5

    audit = await client.get("/api/v1/admin/audit-logs", headers=headers)
    assert audit.status_code == 200
    assert len(audit.json()["logs"]) >= 1
