import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select

from app.core.database import AsyncSessionLocal, Base, engine
from app.main import app
from app.models.geography import Attraction, Destination
from app.services.seed import ensure_seed_data
from app.services.tourism_quality import compute_attraction_quality, compute_destination_quality


@pytest.fixture(scope="module")
async def client():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    async with AsyncSessionLocal() as db:
        await ensure_seed_data(db)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as ac:
        yield ac


async def test_destination_and_attraction_quality_scoring(client: AsyncClient):
    async with AsyncSessionLocal() as db:
        dest = (
            await db.execute(select(Destination).where(Destination.slug == "rameswaram-india"))
        ).scalar_one()
        dq = compute_destination_quality(dest)
        assert 0 <= dq["score"] <= 100
        assert dq["grade"] in {"A", "B", "C", "D"}
        assert isinstance(dq["checks"], list)

        attr = (
            await db.execute(select(Attraction).where(Attraction.destination_id == dest.id))
        ).scalars().first()
        assert attr is not None
        aq = compute_attraction_quality(attr)
        assert 0 <= aq["score"] <= 100
        assert aq["grade"] in {"A", "B", "C", "D"}


async def test_destination_and_attraction_detail_include_knowledge_and_quality(client: AsyncClient):
    d_res = await client.get("/api/v1/destinations/rameswaram-india")
    assert d_res.status_code == 200
    d_body = d_res.json()
    assert d_body["quality_summary"] is not None
    assert "score" in d_body["quality_summary"]
    assert "events_and_festivals" in d_body

    first_attr = d_body["attractions"][0]
    a_res = await client.get(f"/api/v1/attractions/{first_attr['slug']}")
    assert a_res.status_code == 200
    a_body = a_res.json()
    assert a_body["quality_summary"] is not None
    assert "facilities" in a_body
    assert "visitor_rules" in a_body
    assert "photography_rules" in a_body


async def test_report_tourism_issue_and_admin_workflow_protection(client: AsyncClient):
    d_res = await client.get("/api/v1/destinations/rameswaram-india")
    dest_id = d_res.json()["id"]

    # Unauthenticated report must reject with 401
    unauth_rep = await client.post(
        "/api/v1/destinations/report-issue",
        json={
            "target_type": "destination",
            "target_id": dest_id,
            "reason": "Temple evening darshan timing needs seasonal verification.",
        },
    )
    assert unauth_rep.status_code == 401

    # Unauthenticated admin workflow & quality endpoints must reject with 401
    wf_res = await client.patch(
        f"/api/v1/admin/destinations/{dest_id}/workflow",
        json={"editorial_status": "verified"},
    )
    assert wf_res.status_code == 401

    q_res = await client.get("/api/v1/admin/tourism-quality")
    assert q_res.status_code == 401


async def test_global_country_rollout_roadmap(client: AsyncClient):
    res = await client.get("/api/v1/countries/rollout-roadmap")
    assert res.status_code == 200
    body = res.json()
    assert body["india_states_and_uts_indexed"] == 36
    assert body["countries_indexed"] >= 1
    india_items = [item for item in body["items"] if item["iso_code"] == "IND"]
    assert len(india_items) == 1
    assert india_items[0]["rollout_stage"] == "phase_a_india_primary"
    assert india_items[0]["default_currency"] == "INR"
