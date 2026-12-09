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


async def test_destination_detail_alias_nearby_and_experiences(client: AsyncClient):
    # Verify short-slug alias (/destinations/rameswaram -> rameswaram-india)
    alias_res = await client.get("/api/v1/destinations/rameswaram")
    assert alias_res.status_code == 200
    body = alias_res.json()
    assert body["slug"] == "rameswaram-india"
    assert body["local_currency"] == "INR"
    assert body["local_language"] == "en"
    assert body["timezone"]
    assert len(body["gallery"]) >= 1
    assert all(d.get("distance_km") is not None for d in body["nearby_destinations"])

    nearby_res = await client.get("/api/v1/destinations/rameswaram-india/nearby?limit=3")
    assert nearby_res.status_code == 200
    nearby = nearby_res.json()
    assert len(nearby) <= 3
    distances = [n["distance_km"] for n in nearby]
    assert distances == sorted(distances)

    exp_res = await client.get("/api/v1/destinations/rameswaram-india/experiences")
    assert exp_res.status_code == 200
    assert len(exp_res.json()) >= 4

    attr_res = await client.get(
        "/api/v1/destinations/rameswaram-india/attractions?category=spiritual&sort=nearest&limit=3"
    )
    assert attr_res.status_code == 200
    assert len(attr_res.json()["attractions"]) >= 1


async def test_attraction_detail_related_nearby_and_filters(client: AsyncClient):
    detail_res = await client.get("/api/v1/attractions/ramanathaswamy-temple")
    assert detail_res.status_code == 200
    detail = detail_res.json()
    assert detail["name"] == "Sri Arulmigu Ramanathaswamy Temple"
    assert detail["destination_slug"] == "rameswaram-india"
    assert detail["verified_rating"] is None  # Never fabricated when no approved reviews exist
    assert len(detail["nearby_attractions"]) >= 1
    assert len(detail["related_attractions"]) >= 1

    related_res = await client.get("/api/v1/attractions/ramanathaswamy-temple/related?limit=4")
    assert related_res.status_code == 200
    assert len(related_res.json()) <= 4

    nearby_res = await client.get("/api/v1/attractions/nearby?lat=9.2876&lon=79.3129&radius_km=25")
    assert nearby_res.status_code == 200
    assert any(a["slug"] == "ramanathaswamy-temple" for a in nearby_res.json())

    # Filtering & sorting on /attractions
    sorted_res = await client.get(
        "/api/v1/attractions?lat=9.2876&lon=79.3129&radius_km=30&sort=duration&limit=5&offset=0"
    )
    assert sorted_res.status_code == 200
    durations = [a["recommended_duration_minutes"] for a in sorted_res.json()]
    assert durations == sorted(durations)


async def test_maps_nearby_viewport_bbox_and_route_fallback(client: AsyncClient):
    # Support both lat/lon and latitude/longitude aliases + invalid coords rejection
    bad_coords = await client.get("/api/v1/maps/nearby?lat=120&lon=79")
    assert bad_coords.status_code == 422

    bad_radius = await client.get("/api/v1/maps/nearby?lat=9.28&lon=79.31&radius_km=9999")
    assert bad_radius.status_code == 422

    nearby_res = await client.get("/api/v1/maps/nearby?latitude=9.2876&longitude=79.3129&radius=25&limit=10")
    assert nearby_res.status_code == 200
    assert nearby_res.json()["count"] >= 3

    bbox_res = await client.get(
        "/api/v1/maps/attractions?min_lat=9.1&max_lat=9.5&min_lon=79.1&max_lon=79.5&category=spiritual"
    )
    assert bbox_res.status_code == 200
    assert bbox_res.json()["count"] >= 1

    # When ORS is not configured or fails, do not invent confirmed route time
    route_unconfigured = await client.get(
        "/api/v1/maps/route?origin_lat=9.2876&origin_lon=79.3129&dest_lat=9.2881&dest_lon=79.3174&profile=foot-walking"
    )
    assert route_unconfigured.status_code == 200
    r_data = route_unconfigured.json()
    assert r_data["distance_km"] >= 0
    assert r_data["route_available"] is False
    assert r_data["duration_minutes"] is None

    # Mock ORS network failure gracefully
    fake_settings = type("FakeSettings", (), {"OPENROUTESERVICE_API_KEY": "test-key"})()
    with patch("app.integrations.routing.get_settings", return_value=fake_settings), patch(
        "httpx.AsyncClient.post", new=AsyncMock(side_effect=RuntimeError("ORS timeout"))
    ):
        failed_route = await client.get(
            "/api/v1/maps/route?origin_lat=9.2876&origin_lon=79.3129&dest_lat=9.2881&dest_lon=79.3174"
        )
        assert failed_route.status_code == 200
        assert failed_route.json()["status"] == "unavailable"
        assert failed_route.json()["duration_minutes"] is None


async def test_saved_places_and_add_stop_to_trip_authorization(client: AsyncClient):
    # Unauthenticated save / trip mutation must return 401
    unauth_save = await client.post("/api/v1/saved-places", json={"note": "test"})
    assert unauth_save.status_code == 401

    headers = await _login(client, "traveler@tripora.dev", "TriporaTravel2026!")
    dest = (await client.get("/api/v1/destinations/rameswaram-india")).json()
    attr = (await client.get("/api/v1/attractions/ramanathaswamy-temple")).json()

    # Save and unsave destination
    saved = await client.post(
        "/api/v1/saved-places", headers=headers, json={"destination_id": dest["id"]}
    )
    assert saved.status_code == 201
    saved_id = saved.json()["id"]

    listed = await client.get("/api/v1/saved-places", headers=headers)
    assert any(item["id"] == saved_id for item in listed.json())

    deleted = await client.delete(f"/api/v1/saved-places/{saved_id}", headers=headers)
    assert deleted.status_code == 200

    # Generate trip and add attraction stop via POST /itineraries/{id}/stops
    gen = await client.post(
        "/api/v1/itineraries/generate",
        headers=headers,
        json={
            "destination_id": dest["id"],
            "duration_days": 2,
            "travelers_count": 2,
            "budget_tier": "moderate",
            "pace": "balanced",
            "interests": ["spiritual"],
        },
    )
    assert gen.status_code == 201
    trip_id = gen.json()["id"]

    add_stop = await client.post(
        f"/api/v1/itineraries/{trip_id}/stops",
        headers=headers,
        json={"attraction_id": attr["id"], "day_number": 2, "time_of_day": "evening"},
    )
    assert add_stop.status_code == 200
    day2 = next(d for d in add_stop.json()["days"] if d["day_number"] == 2)
    assert any(s["attraction_id"] == attr["id"] for s in day2["stops"])

    # Clean up created trip
    await client.delete(f"/api/v1/itineraries/{trip_id}", headers=headers)
