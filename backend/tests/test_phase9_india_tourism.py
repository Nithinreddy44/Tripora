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


async def test_all_28_states_and_8_uts_seeded(client: AsyncClient):
    res = await client.get("/api/v1/india/states")
    assert res.status_code == 200
    body = res.json()
    assert body["states_count"] == 28
    assert body["union_territories_count"] == 8
    assert len(body["items"]) == 36
    slugs = {s["slug"] for s in body["items"]}
    for expected in ("andhra-pradesh", "tamil-nadu", "kerala", "karnataka", "ladakh", "delhi", "meghalaya"):
        assert expected in slugs


async def test_state_directory_search_and_circuits_honesty(client: AsyncClient):
    ap = await client.get("/api/v1/india/states/andhra-pradesh")
    assert ap.status_code == 200
    ap_data = ap.json()
    assert ap_data["state"]["name"] == "Andhra Pradesh"
    assert len(ap_data["districts"]) >= 3
    assert "coverage_note" in ap_data

    tn = await client.get("/api/v1/india/states/tamil-nadu")
    assert tn.status_code == 200
    tn_data = tn.json()
    assert len(tn_data["destinations"]) >= 1

    search_res = await client.get("/api/v1/india/search?q=Rameswaram&verified_only=true")
    assert search_res.status_code == 200
    assert search_res.json()["total"] >= 1

    circuits_res = await client.get("/api/v1/india/circuits")
    assert circuits_res.status_code == 200
    circuits = circuits_res.json()
    assert len(circuits) >= 4
    assert any(c["is_official_designation"] is True for c in circuits)
    assert any(c["is_official_designation"] is False for c in circuits)


async def test_admin_india_coverage_and_ingest_rbac(client: AsyncClient):
    client.cookies.clear()
    assert (await client.get("/api/v1/admin/india/coverage")).status_code == 401
    assert (
        await client.post("/api/v1/admin/india/ingest", json={"state_slug": "andhra-pradesh"})
    ).status_code == 401

    email = f"india_cust_{uuid.uuid4().hex[:8]}@tripora.dev"
    reg = await client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "StrongPassword123!", "full_name": "Customer"},
    )
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}
    assert (await client.get("/api/v1/admin/india/coverage", headers=headers)).status_code == 403
