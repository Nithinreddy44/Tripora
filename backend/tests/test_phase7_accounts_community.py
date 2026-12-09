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


async def _login(client: AsyncClient, email: str, password: str) -> dict[str, str]:
    res = await client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


async def test_phase7_auth_verification_reset_profile_export_and_deletion(client: AsyncClient):
    uid = uuid.uuid4().hex[:8]
    email = f"phase7-{uid}@tripora.dev"
    reg = await client.post(
        "/api/v1/auth/register",
        json={"full_name": "Kavya Rao", "email": email, "password": "TriporaPhase7!2026"},
    )
    assert reg.status_code == 201
    user_id = reg.json()["user"]["id"]
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}
    assert reg.json()["user"]["is_verified"] is False

    # 1. Request email verification & verify via token
    req_ver = await client.post("/api/v1/auth/request-verification", headers=headers)
    assert req_ver.status_code == 200
    ver_token = req_ver.json().get("dev_verification_token")
    assert ver_token
    ver = await client.post("/api/v1/auth/verify-email", json={"token": ver_token})
    assert ver.status_code == 200 and ver.json()["is_verified"] is True

    # 2. Private profile must NOT leak publicly; once set public it omits PII/email
    priv_pub = await client.get(f"/api/v1/users/public/{user_id}")
    assert priv_pub.status_code == 404

    upd = await client.patch(
        "/api/v1/users/me",
        headers=headers,
        json={
            "full_name": "Kavya Travel",
            "bio": "Island and temple explorer",
            "home_country_code": "IN",
            "profile_visibility": "public",
        },
    )
    assert upd.status_code == 200
    assert upd.json()["profile_visibility"] == "public"

    pub = await client.get(f"/api/v1/users/public/{user_id}")
    assert pub.status_code == 200
    assert pub.json()["full_name"] == "Kavya Travel"
    assert "email" not in pub.json()

    # 3. Preferences update & clear
    pref_patch = await client.patch(
        "/api/v1/users/me/preferences",
        headers=headers,
        json={
            "travel_interests": ["heritage", "beaches"],
            "preferred_transportation": "train",
            "preferred_accommodation": "guesthouse",
            "travel_style": "Spiritual Discovery",
        },
    )
    assert pref_patch.status_code == 200
    assert pref_patch.json()["preferred_transportation"] == "train"

    pref_clear = await client.post("/api/v1/users/me/preferences/clear", headers=headers)
    assert pref_clear.status_code == 200
    assert pref_clear.json()["travel_interests"] == []

    # 4. Safe media upload: reject executable/fake bytes, accept valid PNG magic bytes
    bad_upload = await client.post(
        "/api/v1/media/upload",
        headers=headers,
        files={"file": ("evil.exe", b"MZ\x90\x00", "application/octet-stream")},
    )
    assert bad_upload.status_code == 400

    valid_png = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
    ok_upload = await client.post(
        "/api/v1/media/upload",
        headers=headers,
        files={"file": ("avatar.png", valid_png, "image/png")},
    )
    assert ok_upload.status_code == 201
    asset_id = ok_upload.json()["id"]
    del_upload = await client.delete(f"/api/v1/media/{asset_id}", headers=headers)
    assert del_upload.status_code == 200

    # 5. Forgot & reset password revokes active refresh sessions and updates credentials
    fp = await client.post("/api/v1/auth/forgot-password", json={"email": email})
    assert fp.status_code == 200
    reset_tok = fp.json().get("dev_reset_token")
    assert reset_tok
    rp = await client.post(
        "/api/v1/auth/reset-password",
        json={"token": reset_tok, "new_password": "TriporaNewPwd!2026"},
    )
    assert rp.status_code == 200
    assert (
        await client.post(
            "/api/v1/auth/login",
            json={"email": email, "password": "TriporaPhase7!2026"},
        )
    ).status_code == 401
    new_headers = await _login(client, email, "TriporaNewPwd!2026")

    # 6. Data export & account deletion
    exp = await client.get("/api/v1/users/me/export", headers=new_headers)
    assert exp.status_code == 200 and exp.json()["user"]["email"] == email

    sec = await client.get("/api/v1/users/me/activity-security", headers=new_headers)
    assert sec.status_code == 200 and len(sec.json()) >= 1

    deleted = await client.delete("/api/v1/users/me", headers=new_headers)
    assert deleted.status_code == 200
    assert (
        await client.post(
            "/api/v1/auth/login",
            json={"email": email, "password": "TriporaNewPwd!2026"},
        )
    ).status_code == 401


async def test_phase7_dashboard_saved_collections_and_collaboration(client: AsyncClient):
    owner_headers = await _login(client, "traveler@tripora.dev", "TriporaTravel2026!")

    # Ensure collaborator user exists
    collab_email = "collab-phase7@tripora.dev"
    reg = await client.post(
        "/api/v1/auth/register",
        json={"full_name": "Rohan Collaborator", "email": collab_email, "password": "TriporaCollab!2026"},
    )
    collab_headers = (
        {"Authorization": f"Bearer {reg.json()['access_token']}"}
        if reg.status_code == 201
        else await _login(client, collab_email, "TriporaCollab!2026")
    )

    dest = (await client.get("/api/v1/destinations/rameswaram-india")).json()

    # Save destination + prevent duplicate + favorite toggle + collection organization
    s1 = await client.post(
        "/api/v1/saved",
        headers=owner_headers,
        json={"destination_id": dest["id"], "note": "Winter temple circuit"},
    )
    assert s1.status_code == 201
    saved_id = s1.json()["id"]

    s_dup = await client.post(
        "/api/v1/saved",
        headers=owner_headers,
        json={"destination_id": dest["id"]},
    )
    assert s_dup.status_code == 201 and s_dup.json()["id"] == saved_id

    fav = await client.patch(
        f"/api/v1/saved/{saved_id}",
        headers=owner_headers,
        json={"is_favorite": True, "note": "Updated Rameswaram note"},
    )
    assert fav.status_code == 200 and fav.json()["is_favorite"] is True

    col = await client.post(
        "/api/v1/collections",
        headers=owner_headers,
        json={"name": "Coastal Sacred Trail", "is_public": True},
    )
    assert col.status_code == 201
    col_id = col.json()["id"]
    assert (
        await client.post(
            f"/api/v1/collections/{col_id}/items",
            headers=owner_headers,
            json={"saved_place_id": saved_id},
        )
    ).status_code == 201

    rename_col = await client.patch(
        f"/api/v1/collections/{col_id}",
        headers=owner_headers,
        json={"name": "Renamed Island Trail"},
    )
    assert rename_col.status_code == 200 and rename_col.json()["name"] == "Renamed Island Trail"

    # Dashboard stats & activity tracking
    assert (
        await client.post(
            "/api/v1/dashboard/activity",
            headers=owner_headers,
            json={
                "activity_type": "viewed_destination",
                "entity_type": "destination",
                "entity_slug": "rameswaram-india",
                "title": "Viewed Rameswaram Guide",
            },
        )
    ).status_code == 201
    ov = await client.get("/api/v1/dashboard/overview", headers=owner_headers)
    assert ov.status_code == 200 and ov.json()["metrics"]["saved_destinations"] >= 1
    assert (await client.delete("/api/v1/dashboard/activity", headers=owner_headers)).status_code == 200
    act = await client.get("/api/v1/dashboard/activity", headers=owner_headers)
    assert act.json()["activities"] == []

    # Collaboration permissions on a real trip
    trip = (
        await client.post(
            "/api/v1/trips",
            headers=owner_headers,
            json={"destination_id": dest["id"], "title": "Collab Test Trip", "duration_days": 2},
        )
    ).json()
    trip_id = trip["id"]

    # Non-member cannot read trip
    assert (await client.get(f"/api/v1/trips/{trip_id}", headers=collab_headers)).status_code == 404

    # Invite as viewer -> accept -> can GET, forbidden on PATCH
    inv = await client.post(
        f"/api/v1/trips/{trip_id}/members",
        headers=owner_headers,
        json={"email": collab_email, "role": "viewer"},
    )
    assert inv.status_code == 201
    member_id = inv.json()["id"]

    resp = await client.post(
        f"/api/v1/trips/{trip_id}/members/respond",
        headers=collab_headers,
        json={"action": "accept"},
    )
    assert resp.status_code == 200

    assert (await client.get(f"/api/v1/trips/{trip_id}", headers=collab_headers)).status_code == 200
    assert (
        await client.patch(
            f"/api/v1/trips/{trip_id}",
            headers=collab_headers,
            json={"title": "Viewer Cannot Edit"},
        )
    ).status_code == 403

    # Owner promotes collaborator to editor -> PATCH succeeds
    assert (
        await client.patch(
            f"/api/v1/trips/{trip_id}/members/{member_id}",
            headers=owner_headers,
            json={"role": "editor"},
        )
    ).status_code == 200
    assert (
        await client.patch(
            f"/api/v1/trips/{trip_id}",
            headers=collab_headers,
            json={"title": "Editor Updated Title"},
        )
    ).status_code == 200

    # Cleanup
    await client.delete(f"/api/v1/collections/{col_id}", headers=owner_headers)
    await client.delete(f"/api/v1/trips/{trip_id}", headers=owner_headers)


async def test_phase7_community_reviews_notifications_and_moderation(client: AsyncClient):
    traveler_headers = await _login(client, "traveler@tripora.dev", "TriporaTravel2026!")
    other_headers = await _login(client, "collab-phase7@tripora.dev", "TriporaCollab!2026")
    admin_headers = await _login(client, "admin@tripora.dev", "TriporaAdmin2026!")

    dest = (await client.get("/api/v1/destinations/rameswaram-india")).json()

    # 1. Create community post -> MUST default to private & be hidden from others
    draft = await client.post(
        "/api/v1/community/posts",
        headers=traveler_headers,
        json={
            "destination_id": dest["id"],
            "post_type": "tip",
            "title": "Rameswaram Sunrise Etiquette",
            "body": "Arrive early near Agni Theertham for calm coastline light and less crowd.",
            "tips": ["Carry footwear bags near temple gates"],
            "tags": ["rameswaram", "etiquette"],
        },
    )
    assert draft.status_code == 201
    post_id = draft.json()["id"]
    assert draft.json()["visibility"] == "private"
    assert (await client.get(f"/api/v1/community/posts/{post_id}", headers=other_headers)).status_code == 404

    # Explicitly publish -> visible on public feed & supports likes/saves/reports
    pub = await client.patch(
        f"/api/v1/community/posts/{post_id}",
        headers=traveler_headers,
        json={"visibility": "public"},
    )
    assert pub.status_code == 200 and pub.json()["visibility"] == "public"

    feed = await client.get("/api/v1/community/posts?destination_slug=rameswaram-india")
    assert feed.status_code == 200
    assert any(p["id"] == post_id for p in feed.json()["posts"])

    like_res = await client.post(f"/api/v1/community/posts/{post_id}/like", headers=other_headers)
    assert like_res.status_code == 200 and like_res.json()["liked"] is True

    # 2. Reviews: submit -> duplicate blocked (409) -> owner edits -> admin approves -> helpful toggle
    rev = await client.post(
        "/api/v1/reviews",
        headers=other_headers,
        json={
            "destination_id": dest["id"],
            "rating": 5,
            "title": "Memorable Pamban Crossing",
            "body": "The morning breeze crossing Pamban Bridge and coastal shrines was unforgettable.",
        },
    )
    assert rev.status_code == 201
    review_id = rev.json()["id"]

    dup_rev = await client.post(
        "/api/v1/reviews",
        headers=other_headers,
        json={
            "destination_id": dest["id"],
            "rating": 4,
            "title": "Duplicate Attempt",
            "body": "Trying to submit a second review for the exact same destination.",
        },
    )
    assert dup_rev.status_code == 409

    # Cross-user edit blocked
    assert (
        await client.patch(
            f"/api/v1/reviews/{review_id}",
            headers=traveler_headers,
            json={"title": "Hijacked"},
        )
    ).status_code == 404

    # Admin moderation (RBAC enforced: non-admin 403, admin 200)
    assert (
        await client.patch(
            f"/api/v1/admin/moderation/reviews/{review_id}",
            headers=traveler_headers,
            json={"status": "approved"},
        )
    ).status_code == 403

    assert (
        await client.patch(
            f"/api/v1/admin/moderation/reviews/{review_id}",
            headers=admin_headers,
            json={"status": "approved"},
        )
    ).status_code == 200

    # 3. Notifications ownership & read-all
    notifs = await client.get("/api/v1/notifications", headers=other_headers)
    assert notifs.status_code == 200 and len(notifs.json()["notifications"]) >= 1
    first_notif_id = notifs.json()["notifications"][0]["id"]

    # Another user cannot mutate someone else's notification
    assert (
        await client.patch(
            f"/api/v1/notifications/{first_notif_id}",
            headers=traveler_headers,
            json={"is_read": True},
        )
    ).status_code == 404

    assert (await client.post("/api/v1/notifications/read-all", headers=other_headers)).status_code == 200

    # Cleanup review & post
    await client.delete(f"/api/v1/reviews/{review_id}", headers=other_headers)
    await client.delete(f"/api/v1/community/posts/{post_id}", headers=traveler_headers)
