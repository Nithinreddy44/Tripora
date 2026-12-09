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


async def test_admin_endpoints_require_auth_and_role(client: AsyncClient):
    admin_paths = [
        "/api/v1/admin/overview",
        "/api/v1/admin/users",
        "/api/v1/admin/destinations",
        "/api/v1/admin/financials",
        "/api/v1/admin/ai-usage",
        "/api/v1/admin/settings",
    ]
    for path in admin_paths:
        unauth = await client.get(path)
        assert unauth.status_code == 401, f"{path} allowed unauthenticated access"

    # Register a standard traveler account and confirm 403 Forbidden
    email = f"sec_traveler_{uuid.uuid4().hex[:8]}@tripora.dev"
    reg = await client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "StrongPassword123!", "full_name": "Sec Tester"},
    )
    assert reg.status_code == 201
    token = reg.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    for path in admin_paths:
        forbidden = await client.get(path, headers=headers)
        assert forbidden.status_code == 403, f"{path} allowed non-admin access"


async def test_booking_ledger_requires_auth(client: AsyncClient):
    client.cookies.clear()
    assert (await client.get("/api/v1/bookings")).status_code == 401
    assert (await client.get("/api/v1/my-bookings/overview")).status_code == 401
    assert (
        await client.post(
            "/api/v1/bookings/manual",
            json={
                "service_category": "accommodation",
                "provider_name": "Test Stay",
                "title": "Test Booking",
            },
        )
    ).status_code == 401
    assert (
        await client.post(
            "/api/v1/bookings/redirect",
            json={
                "service_category": "accommodation",
                "provider_name": "Test",
                "title": "Test",
                "target_url": "https://example.com",
            },
        )
    ).status_code == 401


async def test_api_input_validation(client: AsyncClient):
    bad_currency = await client.get("/api/v1/currency/rates?base=INVALID")
    assert bad_currency.status_code == 422

    bad_stay_currency = await client.get("/api/v1/stays/stay-1?currency=12")
    assert bad_stay_currency.status_code == 422

    bad_activity_currency = await client.get("/api/v1/activities/act-1?currency=USDX")
    assert bad_activity_currency.status_code == 422

    oversized_slug = "a" * 150
    bad_ai_slug = await client.get(f"/api/v1/ai/suggestions?destination_slug={oversized_slug}")
    assert bad_ai_slug.status_code == 422
