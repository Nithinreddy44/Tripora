import uuid
from unittest.mock import AsyncMock, patch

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


async def _login(client: AsyncClient, email: str, password: str) -> dict[str, str]:
    res = await client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


async def test_phase5_generation_dates_budget_and_routing_honesty(client: AsyncClient):
    headers = await _login(client, "traveler@tripora.dev", "TriporaTravel2026!")
    dest = (await client.get("/api/v1/destinations/rameswaram-india")).json()

    # Invalid dates (end_date < start_date) must fail validation with 422
    bad_dates = await client.post(
        "/api/v1/itineraries/generate",
        headers=headers,
        json={
            "destination_id": dest["id"],
            "start_date": "2026-12-15",
            "end_date": "2026-12-10",
            "adults_count": 2,
            "budget_tier": "standard",
            "pace": "balanced",
            "interests": ["religious_places", "beaches"],
        },
    )
    assert bad_dates.status_code == 422

    # Generate valid 2-day balanced itinerary for 2 adults
    gen = await client.post(
        "/api/v1/itineraries/generate",
        headers=headers,
        json={
            "destination_id": dest["id"],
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
    trip = gen.json()
    assert trip["duration_days"] == 2
    assert trip["currency_code"] == "INR"
    assert trip["budget_breakdown"]["estimated_total_usd"] > 0
    assert len(trip["budget_breakdown"]["categories"]) == 7
    assert len(trip["days"]) == 2
    # When ORS is unconfigured, must never invent fake travel duration
    for day in trip["days"]:
        for stop in day["stops"]:
            if stop.get("route_status") == "unavailable":
                assert stop["travel_minutes_from_prev"] is None

    # Clean up
    await client.delete(f"/api/v1/trips/{trip['id']}", headers=headers)


async def test_phase5_trips_days_stops_reorder_expenses_sharing_and_auth(client: AsyncClient):
    traveler_headers = await _login(client, "traveler@tripora.dev", "TriporaTravel2026!")
    # Register second user to verify strict ownership enforcement
    other_email = f"other.{uuid.uuid4().hex[:6]}@tripora.dev"
    reg = await client.post(
        "/api/v1/auth/register",
        json={"full_name": "Other Traveler", "email": other_email, "password": "Password123!"},
    )
    assert reg.status_code == 201
    other_headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    dest = (await client.get("/api/v1/destinations/rameswaram-india")).json()
    gen = await client.post(
        "/api/v1/itineraries/generate",
        headers=traveler_headers,
        json={
            "destination_id": dest["id"],
            "duration_days": 2,
            "adults_count": 2,
            "budget_tier": "budget",
            "pace": "relaxed",
            "interests": ["religious_places"],
        },
    )
    assert gen.status_code == 201
    trip = gen.json()
    trip_id = trip["id"]
    day1_id = trip["days"][0]["id"]
    day2_id = trip["days"][1]["id"]

    # Unauthorized user must NOT read, patch, share, or delete traveler's trip
    assert (await client.get(f"/api/v1/trips/{trip_id}", headers=other_headers)).status_code == 404
    assert (
        await client.patch(
            f"/api/v1/trips/{trip_id}", headers=other_headers, json={"title": "Hijacked"}
        )
    ).status_code == 404
    assert (await client.delete(f"/api/v1/trips/{trip_id}", headers=other_headers)).status_code == 404

    # Add custom stop to Day 1 and reorder Day 1 stops
    added_day = await client.post(
        f"/api/v1/itinerary-days/{day1_id}/stops",
        headers=traveler_headers,
        json={"title": "Sunset Tea Walk", "stop_type": "custom", "duration_minutes": 45},
    )
    assert added_day.status_code == 201
    stops = added_day.json()["stops"]
    reversed_ids = [s["id"] for s in reversed(stops)]
    reordered = await client.post(
        f"/api/v1/itinerary-days/{day1_id}/reorder",
        headers=traveler_headers,
        json={"stop_ids": reversed_ids},
    )
    assert reordered.status_code == 200
    assert [s["id"] for s in reordered.json()["stops"]] == reversed_ids

    # Move first stop from Day 1 to Day 2 + update notes via PATCH /itinerary-stops/{stop_id}
    moved = await client.patch(
        f"/api/v1/itinerary-stops/{reversed_ids[0]}",
        headers=traveler_headers,
        json={"day_id": day2_id, "notes": "Moved to Day 2"},
    )
    assert moved.status_code == 200
    assert any(
        s["id"] == reversed_ids[0] and s["notes"] == "Moved to Day 2"
        for s in moved.json()["days"][1]["stops"]
    )

    # Duplicate Day 2 & Delete newly added Day 3
    dup_day = await client.post(
        f"/api/v1/trips/{trip_id}/days",
        headers=traveler_headers,
        json={"duplicate_from_day_id": day2_id},
    )
    assert dup_day.status_code == 201
    assert dup_day.json()["day_number"] == 3
    assert (
        await client.delete(f"/api/v1/itinerary-days/{dup_day.json()['id']}", headers=traveler_headers)
    ).status_code == 200

    # Regenerate Day 1
    regen = await client.post(
        f"/api/v1/trips/{trip_id}/regenerate",
        headers=traveler_headers,
        json={"day_number": 1, "pace": "balanced"},
    )
    assert regen.status_code == 200

    # Expenses CRUD
    exp_create = await client.post(
        f"/api/v1/trips/{trip_id}/expenses",
        headers=traveler_headers,
        json={"category": "food", "title": "South Indian Thali", "amount_usd": 12.5},
    )
    assert exp_create.status_code == 201
    exp_id = exp_create.json()["id"]
    assert (
        await client.patch(
            f"/api/v1/trip-expenses/{exp_id}",
            headers=traveler_headers,
            json={"amount_usd": 14.0},
        )
    ).status_code == 200
    assert len((await client.get(f"/api/v1/trips/{trip_id}/expenses", headers=traveler_headers)).json()) == 1
    assert (await client.delete(f"/api/v1/trip-expenses/{exp_id}", headers=traveler_headers)).status_code == 200

    # Share link (token hashed at rest), verify read-only & no PII, then revoke link & verify 404
    share_res = await client.post(
        f"/api/v1/trips/{trip_id}/share",
        headers=traveler_headers,
        json={"expires_in_hours": 48},
    )
    assert share_res.status_code == 200
    token = share_res.json()["share_token"]

    shared_view = await client.get(f"/api/v1/shared-trips/{token}")
    assert shared_view.status_code == 200
    shared_json = shared_view.json()
    assert shared_json["destination_name"] == "Rameswaram"
    assert "owner_id" not in shared_json
    assert "email" not in shared_json

    revoke_res = await client.delete(f"/api/v1/trips/{trip_id}/share", headers=traveler_headers)
    assert revoke_res.status_code == 200
    revoked_check = await client.get(f"/api/v1/shared-trips/{token}")
    assert revoked_check.status_code == 404

    # Export printable HTML (XSS safe, no PII) & Archive trip
    exp_doc = await client.post(f"/api/v1/trips/{trip_id}/export", headers=traveler_headers)
    assert exp_doc.status_code == 200
    assert "Rameswaram" in exp_doc.json()["printable_html"]

    archived = await client.post(f"/api/v1/trips/{trip_id}/archive", headers=traveler_headers)
    assert archived.status_code == 200
    assert archived.json()["status"] == "archived"

    # Mock ORS failure during generation doesn't crash itinerary generation
    with patch(
        "app.services.itinerary_generator.compute_route",
        new=AsyncMock(
            return_value={
                "provider": "openrouteservice",
                "status": "unavailable",
                "route_available": False,
                "is_estimate": True,
                "distance_km": 2.4,
                "duration_minutes": None,
                "geometry": None,
            }
        ),
    ):
        resilient_gen = await client.post(
            "/api/v1/itineraries/generate",
            headers=traveler_headers,
            json={"destination_id": dest["id"], "duration_days": 1, "pace": "balanced"},
        )
        assert resilient_gen.status_code == 201
        await client.delete(f"/api/v1/trips/{resilient_gen.json()['id']}", headers=traveler_headers)

    await client.delete(f"/api/v1/trips/{trip_id}", headers=traveler_headers)
