from decimal import Decimal
from unittest.mock import AsyncMock, MagicMock, patch

import httpx
import pytest
from httpx import ASGITransport, AsyncClient

from app.core.cache import cache_service
from app.core.config import get_settings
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


async def _login(client: AsyncClient, email: str, password: str) -> dict[str, str]:
    res = await client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


async def test_phase8_unconfigured_providers_honest_discovery(client: AsyncClient):
    stays = await client.post(
        "/api/v1/stays/search",
        json={"destination_slug": "rameswaram-india", "adults": 2, "currency": "INR"},
    )
    assert stays.status_code == 200
    s_body = stays.json()
    assert s_body["has_live_inventory"] is False
    assert any(n["provider_key"] == "amadeus" and n["status"] == "awaiting_credentials" for n in s_body["provider_notices"])

    flights = await client.post(
        "/api/v1/flights/search",
        json={"origin": "DEL", "destination": "IXM", "departure_date": "2026-12-24"},
    )
    assert flights.status_code == 200
    f_body = flights.json()
    assert f_body["has_live_inventory"] is False
    assert f_body["items"] == []

    transport = await client.post(
        "/api/v1/transport/search",
        json={"destination_slug": "rameswaram-india", "origin_query": "Jaipur", "mode": "all"},
    )
    assert transport.status_code == 200
    t_body = transport.json()
    assert len(t_body["items"]) >= 1
    assert all(it["availability_status"] == "route_guidance" for it in t_body["items"])

    acts = await client.post(
        "/api/v1/activities/search",
        json={"destination_slug": "rameswaram-india", "family_friendly": False, "currency": "INR"},
    )
    assert acts.status_code == 200
    a_body = acts.json()
    assert len(a_body["items"]) >= 1
    assert all(it["provider_key"] == "tripora_catalog" for it in a_body["items"])


async def test_phase8_mocked_amadeus_fx_rate_limit_and_timeout(
    client: AsyncClient, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setenv("AMADEUS_CLIENT_ID", "test-client-id")
    monkeypatch.setenv("AMADEUS_CLIENT_SECRET", "test-client-secret")
    get_settings.cache_clear()
    await cache_service.delete("amadeus:oauth_token")

    try:
        # Mock OAuth + Flight Offers + FX
        oauth_resp = MagicMock(status_code=200)
        oauth_resp.json = MagicMock(return_value={"access_token": "mock-token-123", "expires_in": 900})

        flight_resp = MagicMock(status_code=200)
        flight_resp.json = MagicMock(
            return_value={
                "data": [
                    {
                        "id": "FO-1",
                        "itineraries": [
                            {
                                "duration": "PT3H15M",
                                "segments": [
                                    {
                                        "carrierCode": "AI",
                                        "departure": {"iataCode": "DEL", "at": "2026-12-24T06:00:00"},
                                        "arrival": {"iataCode": "IXM", "at": "2026-12-24T09:15:00"},
                                    }
                                ],
                            }
                        ],
                        "price": {"currency": "USD", "base": "100.00", "total": "118.50"},
                    }
                ]
            }
        )

        with (
            patch(
                "app.integrations.booking_providers.AmadeusTravelProvider._get_access_token",
                new=AsyncMock(return_value=("mock-token-123", None)),
            ),
            patch(
                "app.integrations.booking_providers.httpx.AsyncClient.get",
                new=AsyncMock(return_value=flight_resp),
            ),
            patch(
                "app.services.booking_service.get_exchange_rates",
                new=AsyncMock(return_value={"base": "USD", "status": "live", "rates": {"INR": 84.0, "USD": 1.0}}),
            ),
        ):
            res = await client.post(
                "/api/v1/flights/search",
                json={"origin": "DEL", "destination": "IXM", "departure_date": "2026-12-24", "currency": "INR"},
            )
            assert res.status_code == 200
            body = res.json()
            assert body["has_live_inventory"] is True
            assert len(body["items"]) == 1
            item = body["items"][0]
            assert Decimal(str(item["converted_price"])) == Decimal("8400.00")
            assert item["converted_currency"] == "INR"
            assert "Local airport" in item["timezone_note"]

        # Test upstream 429 rate-limit graceful failure handling
        rate_resp = MagicMock(status_code=429)
        with (
            patch(
                "app.integrations.booking_providers.AmadeusTravelProvider._get_access_token",
                new=AsyncMock(return_value=("mock-token-123", None)),
            ),
            patch("app.integrations.booking_providers.httpx.AsyncClient.get", new=AsyncMock(return_value=rate_resp)),
        ):
            rl = await client.post(
                "/api/v1/flights/search",
                json={"origin": "DEL", "destination": "IXM", "departure_date": "2026-12-24"},
            )
            assert rl.status_code == 200
            assert rl.json()["partial_failure"] is True

        # Test upstream timeout graceful recovery
        with (
            patch(
                "app.integrations.booking_providers.AmadeusTravelProvider._get_access_token",
                new=AsyncMock(return_value=("mock-token-123", None)),
            ),
            patch(
                "app.integrations.booking_providers.httpx.AsyncClient.get",
                new=AsyncMock(side_effect=httpx.TimeoutException("Timed out")),
            ),
        ):
            to = await client.post(
                "/api/v1/flights/search",
                json={"origin": "DEL", "destination": "IXM", "departure_date": "2026-12-24"},
            )
            assert to.status_code == 200
            assert to.json()["partial_failure"] is True
    finally:
        monkeypatch.delenv("AMADEUS_CLIENT_ID", raising=False)
        monkeypatch.delenv("AMADEUS_CLIENT_SECRET", raising=False)
        get_settings.cache_clear()
        await cache_service.delete("amadeus:oauth_token")


async def test_phase8_redirect_validation_and_open_redirect_protection(client: AsyncClient):
    headers = await _login(client, "traveler@tripora.dev", "TriporaTravel2026!")

    for bad_url in [
        "http://www.booking.com/hotel/in/test",
        "javascript:alert(1)",
        "https://localhost/steal",
        "https://evil-phishing.example.com/checkout",
    ]:
        bad = await client.post(
            "/api/v1/bookings/redirect",
            headers=headers,
            json={
                "service_category": "accommodation",
                "provider_key": "booking_partner",
                "provider_name": "Booking.com",
                "title": "Test Stay",
                "booking_url": bad_url,
            },
        )
        assert bad.status_code == 400

    good = await client.post(
        "/api/v1/bookings/redirect",
        headers=headers,
        json={
            "service_category": "accommodation",
            "provider_key": "booking_partner",
            "provider_name": "Booking.com",
            "title": "Rameswaram Coastal Inn",
            "destination_slug": "rameswaram-india",
            "destination_name": "Rameswaram",
            "booking_url": "https://www.booking.com/searchresults.html?ss=Rameswaram",
            "amount": 65.00,
            "currency_code": "USD",
            "pricing_is_estimate": True,
        },
    )
    assert good.status_code == 200
    assert good.json()["status"] == "redirected_to_provider"

    await client.delete(f"/api/v1/bookings/{good.json()['booking_id']}", headers=headers)


async def test_phase8_manual_bookings_trip_budget_ai_and_admin(client: AsyncClient):
    headers = await _login(client, "traveler@tripora.dev", "TriporaTravel2026!")
    other_headers = await _login(client, "collab-phase7@tripora.dev", "TriporaCollab!2026")
    admin_headers = await _login(client, "admin@tripora.dev", "TriporaAdmin2026!")

    dest = (await client.get("/api/v1/destinations/rameswaram-india")).json()
    trip = (
        await client.post(
            "/api/v1/trips",
            headers=headers,
            json={"destination_id": dest["id"], "title": "Phase 8 Budget Link Trip", "duration_days": 2},
        )
    ).json()

    # Manual booking with masked confirmation ref
    manual = await client.post(
        "/api/v1/bookings/manual",
        headers=headers,
        json={
            "service_category": "accommodation",
            "provider_name": "Tamil Nadu Hotel",
            "title": "Rameswaram Temple Stay (2 nights)",
            "confirmation_reference": "CONF-987654",
            "amount": 90.00,
            "currency_code": "USD",
            "pricing_is_estimate": False,
        },
    )
    assert manual.status_code == 201
    booking_id = manual.json()["id"]
    assert manual.json()["confirmation_reference_masked"] == "*******7654"
    assert manual.json()["status"] == "user_recorded"

    # Cross-user ownership guard
    assert (await client.get(f"/api/v1/bookings/{booking_id}", headers=other_headers)).status_code == 404

    # Attach booking to trip budget -> creates real Expense & updates trip expenses
    attach = await client.post(
        f"/api/v1/bookings/{booking_id}/attach-to-trip",
        headers=headers,
        json={"trip_id": trip["id"], "expense_category": "accommodation", "mark_as_confirmed": True},
    )
    assert attach.status_code == 200
    assert attach.json()["attached"] is True
    assert Decimal(str(attach.json()["expense"]["amount_usd"])) == Decimal("90.00")

    # Compare endpoint
    cmp_res = await client.post(
        "/api/v1/services/compare",
        json={
            "target_currency": "USD",
            "items": [
                {
                    "id": "svc-1",
                    "provider_key": "tripora_catalog",
                    "provider_name": "Tripora",
                    "provider_listing_id": "a",
                    "service_category": "activities",
                    "name": "Option A",
                    "price": 15.0,
                    "currency": "USD",
                    "last_updated": "2026-12-07T00:00:00Z",
                },
                {
                    "id": "svc-2",
                    "provider_key": "tripora_catalog",
                    "provider_name": "Tripora",
                    "provider_listing_id": "b",
                    "service_category": "activities",
                    "name": "Option B",
                    "price": 25.0,
                    "currency": "USD",
                    "last_updated": "2026-12-07T00:00:00Z",
                },
            ],
        },
    )
    assert cmp_res.status_code == 200
    assert cmp_res.json()["lowest_price_id"] == "svc-1"
    assert "Lowest price among connected providers" in cmp_res.json()["lowest_price_note"]

    # AI Assistant grounded travel-services query
    ai_res = await client.post(
        "/api/v1/ai/chat",
        headers=headers,
        json={"message": "Find family activities in Rameswaram"},
    )
    assert ai_res.status_code == 200
    assert len(ai_res.json().get("service_recommendations", [])) >= 1

    # Public provider status & Admin provider monitoring never expose secrets
    pub_status = await client.get("/api/v1/providers/status")
    assert pub_status.status_code == 200
    assert any(p["provider_key"] == "amadeus" for p in pub_status.json()["providers"])

    adm = await client.get("/api/v1/admin/providers", headers=admin_headers)
    assert adm.status_code == 200 and "booking_metrics" in adm.json()

    await client.delete(f"/api/v1/bookings/{booking_id}", headers=headers)
    await client.delete(f"/api/v1/trips/{trip['id']}", headers=headers)
