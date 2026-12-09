import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app


@pytest.fixture(scope="module")
async def client():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as ac:
        yield ac


async def test_analytics_events_accept_and_validate(client: AsyncClient):
    for event_name in ("search", "plan_trip_start", "ai_question", "booking_click"):
        res = await client.post(
            "/api/v1/analytics/events",
            json={
                "event_name": event_name,
                "path": "/explore",
                "properties": {"query": "Rameswaram"},
            },
        )
        assert res.status_code == 202
        assert res.json()["accepted"] is True

    invalid = await client.post(
        "/api/v1/analytics/events",
        json={"event_name": "unknown_event", "path": "/"},
    )
    assert invalid.status_code == 422
