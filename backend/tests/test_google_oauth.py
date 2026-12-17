import pytest
from httpx import ASGITransport, AsyncClient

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


async def test_google_oauth_status_and_unconfigured_redirect(client: AsyncClient):
    res = await client.get("/api/v1/auth/google/status")
    assert res.status_code == 200
    assert "enabled" in res.json()

    login_res = await client.get("/api/v1/auth/google/login?next=/dashboard", follow_redirects=False)
    assert login_res.status_code == 302
    assert "google_not_configured" in login_res.headers["location"]


async def test_google_oauth_configured_login_and_state_validation(
    client: AsyncClient, monkeypatch: pytest.MonkeyPatch
):
    settings = get_settings()
    monkeypatch.setattr(settings, "GOOGLE_OAUTH_CLIENT_ID", "test-client-id.apps.googleusercontent.com")
    monkeypatch.setattr(settings, "GOOGLE_OAUTH_CLIENT_SECRET", "test-client-secret")

    status_res = await client.get("/api/v1/auth/google/status")
    assert status_res.status_code == 200
    assert status_res.json()["enabled"] is True

    login_res = await client.get("/api/v1/auth/google/login?next=/trips", follow_redirects=False)
    assert login_res.status_code == 302
    loc = login_res.headers["location"]
    assert loc.startswith("https://accounts.google.com/o/oauth2/v2/auth")
    assert "test-client-id.apps.googleusercontent.com" in loc
    assert "tripora_oauth_state" in login_res.headers.get("set-cookie", "")

    # Callback with mismatched state must reject cleanly
    cb_res = await client.get(
        "/api/v1/auth/google/callback?code=fake&state=wrong-state",
        follow_redirects=False,
    )
    assert cb_res.status_code == 302
    assert "google_invalid_state" in cb_res.headers["location"]
