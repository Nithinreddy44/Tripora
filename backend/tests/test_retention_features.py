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


async def test_saved_trips_share_save_and_pdf_export(client: AsyncClient):
    # User A registers and generates a trip
    email_a = f"ret_a_{uuid.uuid4().hex[:8]}@tripora.dev"
    reg_a = await client.post(
        "/api/v1/auth/register",
        json={"email": email_a, "password": "StrongPassword123!", "full_name": "User A"},
    )
    assert reg_a.status_code == 201
    token_a = reg_a.json()["access_token"]
    headers_a = {"Authorization": f"Bearer {token_a}"}

    dest_res = await client.get("/api/v1/destinations/rameswaram-india")
    assert dest_res.status_code == 200
    dest_id = dest_res.json()["id"]

    gen = await client.post(
        "/api/v1/itineraries/generate",
        headers=headers_a,
        json={
            "destination_id": dest_id,
            "start_date": "2026-12-20",
            "end_date": "2026-12-21",
            "adults_count": 2,
            "children_count": 0,
            "infants_count": 0,
            "budget_tier": "standard",
            "currency_code": "INR",
            "pace": "balanced",
            "interests": ["religious_places", "beaches"],
            "transport_modes": ["driving"],
        },
    )
    assert gen.status_code == 201
    trip_id = gen.json()["id"]

    # User A lists their saved trips
    list_a = await client.get("/api/v1/trips", headers=headers_a)
    assert list_a.status_code == 200
    assert any(t["id"] == trip_id for t in list_a.json())

    # User A generates a public share link
    share = await client.post(f"/api/v1/trips/{trip_id}/share", headers=headers_a, json={})
    assert share.status_code == 200
    share_token = share.json()["share_token"]
    assert share_token

    # Unauthenticated visitor can read the shared trip
    client.cookies.clear()
    public_view = await client.get(f"/api/v1/shared-trips/{share_token}")
    assert public_view.status_code == 200
    assert public_view.json()["id"] == trip_id

    # PDF / Printable HTML export works for owner
    export_res = await client.post(f"/api/v1/trips/{trip_id}/export", headers=headers_a)
    assert export_res.status_code == 200
    assert "printable_html" in export_res.json()
    assert "<html" in export_res.json()["printable_html"].lower()

    # User B registers, cannot see User A's private trip list, and saves shared trip to their own account
    email_b = f"ret_b_{uuid.uuid4().hex[:8]}@tripora.dev"
    reg_b = await client.post(
        "/api/v1/auth/register",
        json={"email": email_b, "password": "StrongPassword123!", "full_name": "User B"},
    )
    assert reg_b.status_code == 201
    token_b = reg_b.json()["access_token"]
    headers_b = {"Authorization": f"Bearer {token_b}"}

    list_b_before = await client.get("/api/v1/trips", headers=headers_b)
    assert list_b_before.status_code == 200
    assert not any(t["id"] == trip_id for t in list_b_before.json())

    save_shared = await client.post(f"/api/v1/shared-trips/{share_token}/save", headers=headers_b)
    assert save_shared.status_code == 201
    saved_id = save_shared.json()["id"]
    assert saved_id != trip_id

    list_b_after = await client.get("/api/v1/trips", headers=headers_b)
    assert any(t["id"] == saved_id for t in list_b_after.json())
