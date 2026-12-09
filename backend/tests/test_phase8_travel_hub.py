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


async def test_unified_travel_search_hyderabad_to_rameswaram(client: AsyncClient):
    email = f"travel_hub_{uuid.uuid4().hex[:8]}@tripora.dev"
    reg = await client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "StrongPassword123!", "full_name": "Travel Tester"},
    )
    assert reg.status_code == 201
    token = reg.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Invalid return date (before departure) must fail validation
    bad_dates = await client.post(
        "/api/v1/travel/search",
        headers=headers,
        json={
            "origin_query": "Hyderabad, Telangana",
            "destination_slug": "rameswaram-india",
            "departure_date": "2027-01-25",
            "return_date": "2027-01-20",
            "is_round_trip": True,
            "adults": 2,
            "currency": "INR",
        },
    )
    assert bad_dates.status_code == 422

    # Valid Hyderabad -> Rameswaram scenario
    res = await client.post(
        "/api/v1/travel/search",
        headers=headers,
        json={
            "origin_query": "Hyderabad, Telangana",
            "destination_slug": "rameswaram-india",
            "departure_date": "2027-01-20",
            "return_date": "2027-01-25",
            "is_round_trip": True,
            "adults": 2,
            "children": 0,
            "rooms": 1,
            "accommodation_category": "hostel_or_budget",
            "preferred_transport": "all",
            "budget_per_person": 15000,
            "currency": "INR",
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["destination_slug"] == "rameswaram-india"
    assert body["search_id"] is not None
    assert len(body["outbound_trains"]) >= 1
    assert len(body["return_trains"]) >= 1
    assert body["outbound_trains"][0]["direction"] == "outbound"
    assert body["return_trains"][0]["direction"] == "return"
    assert body["outbound_trains"][0]["travel_date"] == "2027-01-20"
    assert body["return_trains"][0]["travel_date"] == "2027-01-25"
    assert body["outbound_trains"][0]["availability_status"] == "enquiry_unavailable"
    assert len(body["outbound_buses"]) >= 1
    assert len(body["return_buses"]) >= 1
    assert body["outbound_buses"][0]["seat_map_available"] is False
    assert len(body["local_transport"]) >= 2
    assert body["cost_estimate"]["confirmed_total"] == 0.0
    assert body["cost_estimate"]["estimated_total"] > 0
    assert len(body["cost_estimate"]["combinations"]) == 3

    # Saved search retrieval + cross-user isolation
    saved = await client.get(f"/api/v1/travel/searches/{body['search_id']}", headers=headers)
    assert saved.status_code == 200
    assert saved.json()["origin_query"] == "Hyderabad, Telangana"

    other_email = f"travel_other_{uuid.uuid4().hex[:8]}@tripora.dev"
    reg2 = await client.post(
        "/api/v1/auth/register",
        json={"email": other_email, "password": "StrongPassword123!", "full_name": "Other User"},
    )
    assert reg2.status_code == 201
    other_headers = {"Authorization": f"Bearer {reg2.json()['access_token']}"}
    assert (
        await client.get(f"/api/v1/travel/searches/{body['search_id']}", headers=other_headers)
    ).status_code == 404


async def test_trains_buses_local_cost_and_alerts_endpoints(client: AsyncClient):
    t_res = await client.post(
        "/api/v1/travel/trains/search?direction=return",
        json={
            "origin_query": "Hyderabad",
            "destination_slug": "rameswaram-india",
            "travel_date": "2027-01-25",
            "passengers": 2,
            "currency": "INR",
        },
    )
    assert t_res.status_code == 200
    assert t_res.json()["results"][0]["direction"] == "return"

    b_seats = await client.get("/api/v1/travel/buses/bus-1/seats")
    assert b_seats.status_code == 200
    assert b_seats.json()["seat_map_available"] is False

    l_res = await client.post(
        "/api/v1/local-transport/search",
        json={"destination_slug": "rameswaram-india", "currency": "INR"},
    )
    assert l_res.status_code == 200
    assert len(l_res.json()["results"]) >= 2

    c_res = await client.post(
        "/api/v1/travel/cost-estimate",
        json={
            "destination_slug": "rameswaram-india",
            "nights": 5,
            "adults": 2,
            "confirmed_total": 1200,
            "currency": "INR",
        },
    )
    assert c_res.status_code == 200
    assert c_res.json()["confirmed_total"] == 1200.0
    assert c_res.json()["estimated_total"] > 0

    p_res = await client.get("/api/v1/travel/providers/status")
    assert p_res.status_code == 200
    assert len(p_res.json()["providers"]) >= 4
