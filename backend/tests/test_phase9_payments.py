import hashlib
import hmac
import json
import uuid
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from unittest.mock import patch

import httpx
import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select

from app.core.config import get_settings
from app.core.database import AsyncSessionLocal, Base, engine
from app.core.rate_limit import _MEMORY_BUCKETS
from app.integrations.payment_providers import from_minor_units, to_minor_units
from app.main import app
from app.models.auth import User
from app.models.bookings import BookingRecord
from app.services.seed import ensure_seed_data


@pytest.fixture(scope="module")
async def client():
    _MEMORY_BUCKETS.clear()
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    async with AsyncSessionLocal() as db:
        await ensure_seed_data(db)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as ac:
        yield ac


_TOKENS: dict[str, dict[str, str]] = {}


async def _login(client: AsyncClient, email: str, password: str) -> dict[str, str]:
    if email not in _TOKENS:
        res = await client.post("/api/v1/auth/login", json={"email": email, "password": password})
        assert res.status_code == 200
        _TOKENS[email] = {"Authorization": f"Bearer {res.json()['access_token']}"}
        client.cookies.clear()
    return _TOKENS[email]


async def _create_direct_booking(
    email: str,
    *,
    amount: Decimal = Decimal("120.00"),
    currency: str = "USD",
    provider_key: str = "amadeus",
    provider_name: str = "Amadeus Self-Service",
    title: str = "Rameswaram Heritage Bay Stay",
    is_refundable: bool = True,
    travelers: int = 2,
    days_ahead: int = 10,
) -> uuid.UUID:
    async with AsyncSessionLocal() as db:
        user = (await db.execute(select(User).where(User.email == email))).scalar_one()
        rec = BookingRecord(
            user_id=user.id,
            service_category="accommodation",
            provider_key=provider_key,
            provider_name=provider_name,
            provider_listing_id=f"offer-{uuid.uuid4().hex[:8]}",
            title=title,
            destination_slug="rameswaram-india",
            destination_name="Rameswaram",
            status="pending_payment",
            fulfilment_mode="direct_checkout",
            travelers_count=travelers,
            booking_reference=f"TRP-BK-{uuid.uuid4().hex[:8].upper()}",
            cancellation_policy_summary="Free cancellation up to 48 hours before arrival.",
            is_refundable=is_refundable,
            provider_support_contact="support@amadeus-partner.example",
            check_in_date=date.today() + timedelta(days=days_ahead),
            check_out_date=date.today() + timedelta(days=days_ahead + 2),
            amount=amount,
            currency_code=currency,
            pricing_is_estimate=False,
        )
        db.add(rec)
        await db.commit()
        return rec.id


def _mock_gateway_httpx(*, post_fn=None, get_fn=None):
    class _FakeClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, url, **kwargs):
            if post_fn:
                return await post_fn(self, url, **kwargs)
            return httpx.Response(404, json={})

        async def get(self, url, **kwargs):
            if get_fn:
                return await get_fn(self, url, **kwargs)
            return httpx.Response(404, json={})

    return patch("app.integrations.payment_providers.httpx.AsyncClient", new=_FakeClient)


def _sign_stripe_webhook(raw_body: bytes, secret: str) -> str:
    ts = str(int(datetime.now(timezone.utc).timestamp()))
    signed = f"{ts}.".encode("utf-8") + raw_body
    sig = hmac.new(secret.encode("utf-8"), signed, hashlib.sha256).hexdigest()
    return f"t={ts},v1={sig}"


def _sign_razorpay_webhook(raw_body: bytes, secret: str) -> str:
    return hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()


async def test_phase9_decimal_minor_units_and_unconfigured_gateways(client: AsyncClient):
    assert to_minor_units(Decimal("129.99"), "USD") == 12999
    assert to_minor_units(Decimal("1500"), "JPY") == 1500
    assert from_minor_units(12999, "USD") == Decimal("129.99")

    gw_res = await client.get("/api/v1/payments/gateways")
    assert gw_res.status_code == 200
    gateways = gw_res.json()["gateways"]
    assert {g["provider_key"] for g in gateways} == {"stripe", "razorpay"}
    assert all("secret" not in json.dumps(g).lower() or "credentials_required" in g for g in gateways)
    assert all(g["configured"] is False for g in gateways)

    headers = await _login(client, "traveler@tripora.dev", "TriporaTravel2026!")
    booking_id = await _create_direct_booking("traveler@tripora.dev")

    # Checkout initialization MUST fail honestly with 503 when payment keys aren't configured
    init_res = await client.post(
        "/api/v1/checkout",
        headers=headers,
        json={"booking_id": str(booking_id), "payment_gateway": "stripe", "terms_accepted": True},
    )
    assert init_res.status_code == 503

    # External referral booking MUST be rejected from Tripora checkout
    ref_res = await client.post(
        "/api/v1/bookings/redirect",
        headers=headers,
        json={
            "service_category": "accommodation",
            "provider_key": "booking_partner",
            "provider_name": "Booking.com",
            "title": "Partner Referral Property",
            "booking_url": "https://www.booking.com/searchresults.html?ss=Rameswaram",
        },
    )
    assert ref_res.status_code == 200
    ref_booking_id = ref_res.json()["booking_id"]

    ctx_ref = await client.get(f"/api/v1/checkout/booking/{ref_booking_id}", headers=headers)
    assert ctx_ref.status_code == 200
    assert ctx_ref.json()["eligible_for_checkout"] is False

    ref_checkout = await client.post(
        "/api/v1/checkout",
        headers=headers,
        json={"booking_id": ref_booking_id, "payment_gateway": "stripe", "terms_accepted": True},
    )
    assert ref_checkout.status_code == 400


async def test_phase9_stripe_checkout_webhooks_dedup_out_of_order_and_ownership(
    client: AsyncClient, monkeypatch
):
    settings = get_settings()
    monkeypatch.setattr(settings, "STRIPE_SECRET_KEY", "sk_test_mock_phase9")
    monkeypatch.setattr(settings, "STRIPE_WEBHOOK_SECRET", "whsec_test_phase9")

    traveler_headers = await _login(client, "traveler@tripora.dev", "TriporaTravel2026!")
    admin_headers = await _login(client, "admin@tripora.dev", "TriporaAdmin2026!")

    booking_id = await _create_direct_booking("traveler@tripora.dev", amount=Decimal("180.00"), currency="USD")

    # Amount/currency tampering via PATCH /bookings/{id} MUST be forbidden for direct_checkout
    tamper = await client.patch(
        f"/api/v1/bookings/{booking_id}",
        headers=traveler_headers,
        json={"amount": 1.00, "status": "provider_confirmed"},
    )
    assert tamper.status_code == 403

    # Cross-user ownership guard: admin@tripora.dev cannot open traveler's checkout
    other_ctx = await client.get(f"/api/v1/checkout/booking/{booking_id}", headers=admin_headers)
    assert other_ctx.status_code == 404

    ctx = await client.get(f"/api/v1/checkout/booking/{booking_id}", headers=traveler_headers)
    assert ctx.status_code == 200
    order_data = ctx.json()["order"]
    assert Decimal(str(order_data["breakdown"]["total_amount"])) == Decimal("180.00")

    session_id = f"cs_test_{uuid.uuid4().hex[:8]}"
    pi_id = f"pi_test_{uuid.uuid4().hex[:8]}"

    async def _mock_stripe_post(self_client, url, **kwargs):
        if "/checkout/sessions" in str(url):
            return httpx.Response(
                200,
                json={
                    "id": session_id,
                    "payment_intent": pi_id,
                    "url": f"https://checkout.stripe.com/pay/{session_id}",
                    "mode": "payment",
                    "payment_status": "unpaid",
                },
            )
        return httpx.Response(404, json={})

    idem_key = f"idem-stripe-{uuid.uuid4().hex[:8]}"
    with _mock_gateway_httpx(post_fn=_mock_stripe_post):
        init_res = await client.post(
            "/api/v1/checkout",
            headers=traveler_headers,
            json={
                "booking_id": str(booking_id),
                "payment_gateway": "stripe",
                "terms_accepted": True,
                "idempotency_key": idem_key,
            },
        )
        assert init_res.status_code == 200
        pay_body = init_res.json()
        assert pay_body["idempotent_replay"] is False
        assert pay_body["payment"]["gateway_session_id"] == session_id

        # Duplicate checkout request with same idempotency_key replays safely
        replay_res = await client.post(
            "/api/v1/checkout",
            headers=traveler_headers,
            json={
                "booking_id": str(booking_id),
                "payment_gateway": "stripe",
                "terms_accepted": True,
                "idempotency_key": idem_key,
            },
        )
        assert replay_res.status_code == 200
        assert replay_res.json()["idempotent_replay"] is True

    # Invalid webhook signature MUST fail with 401
    bad_payload = json.dumps({"id": "evt_bad", "type": "checkout.session.completed"}).encode("utf-8")
    bad_wh = await client.post(
        "/api/v1/webhooks/payments/stripe",
        content=bad_payload,
        headers={"Stripe-Signature": "t=1700000000,v1=invalid"},
    )
    assert bad_wh.status_code == 401

    # Valid signed Stripe webhook marks payment PAID, issues receipt, keeps external booking PENDING
    evt_id = f"evt_stripe_{uuid.uuid4().hex[:8]}"
    wh_payload = json.dumps(
        {
            "id": evt_id,
            "type": "checkout.session.completed",
            "data": {
                "object": {
                    "id": session_id,
                    "payment_intent": pi_id,
                    "amount_total": 18000,
                    "currency": "usd",
                    "metadata": {"order_id": order_data["id"]},
                }
            },
        }
    ).encode("utf-8")
    wh_res = await client.post(
        "/api/v1/webhooks/payments/stripe",
        content=wh_payload,
        headers={"Stripe-Signature": _sign_stripe_webhook(wh_payload, "whsec_test_phase9")},
    )
    assert wh_res.status_code == 200
    assert wh_res.json()["processing_status"] == "processed"
    # Crucial: External booking is NOT marked confirmed just because payment succeeded!
    assert wh_res.json()["order_status"] == "booking_pending"

    # Duplicate webhook event MUST be deduplicated cleanly
    dup_wh = await client.post(
        "/api/v1/webhooks/payments/stripe",
        content=wh_payload,
        headers={"Stripe-Signature": _sign_stripe_webhook(wh_payload, "whsec_test_phase9")},
    )
    assert dup_wh.status_code == 200
    assert dup_wh.json()["duplicate"] is True
    assert dup_wh.json()["processing_status"] == "ignored_duplicate"

    # Out-of-order older `amount_capturable_updated` (authorized) after `paid` MUST be ignored safely
    ooo_payload = json.dumps(
        {
            "id": f"evt_ooo_{uuid.uuid4().hex[:8]}",
            "type": "payment_intent.amount_capturable_updated",
            "data": {
                "object": {
                    "id": pi_id,
                    "amount": 18000,
                    "currency": "usd",
                    "metadata": {"order_id": order_data["id"]},
                }
            },
        }
    ).encode("utf-8")
    ooo_wh = await client.post(
        "/api/v1/webhooks/payments/stripe",
        content=ooo_payload,
        headers={"Stripe-Signature": _sign_stripe_webhook(ooo_payload, "whsec_test_phase9")},
    )
    assert ooo_wh.status_code == 200
    assert ooo_wh.json()["processing_status"] == "ignored_out_of_order"

    # Truthful Payment Receipt issued (NOT Tax Invoice when BUSINESS_TAX_ID unset)
    invs = await client.get("/api/v1/invoices", headers=traveler_headers)
    assert invs.status_code == 200
    matching_inv = [i for i in invs.json()["invoices"] if i["order_id"] == order_data["id"]]
    assert len(matching_inv) == 1
    assert matching_inv[0]["document_type"] == "payment_receipt"
    assert matching_inv[0]["issuer_tax_id"] is None

    dl = await client.get(f"/api/v1/invoices/{matching_inv[0]['id']}/download", headers=traveler_headers)
    assert dl.status_code == 200
    assert "Payment Receipt" in dl.text

    # AI Assistant returns accurate booking status scoped to traveler, and never exposes secrets
    ai_res = await client.post(
        "/api/v1/ai/chat",
        headers=traveler_headers,
        json={"message": "What is the status of my booking?", "stream": False},
    )
    assert ai_res.status_code == 200
    assert "booking_pending" in ai_res.json()["answer"] or "paid" in ai_res.json()["answer"]
    assert "sk_test_mock_phase9" not in ai_res.json()["answer"]

    # Admin records verified provider confirmation reference -> booking_confirmed
    conf_res = await client.post(
        f"/api/v1/admin/financials/orders/{order_data['id']}/confirm-provider",
        headers=admin_headers,
        json={"provider_booking_reference": "AMAD-PNR-9921"},
    )
    assert conf_res.status_code == 200
    assert conf_res.json()["order"]["booking_status"] == "booking_confirmed"


async def test_phase9_razorpay_verification_booking_failure_cancellation_and_refunds(
    client: AsyncClient, monkeypatch
):
    settings = get_settings()
    monkeypatch.setattr(settings, "RAZORPAY_KEY_ID", "rzp_test_mock_id")
    monkeypatch.setattr(settings, "RAZORPAY_KEY_SECRET", "rzp_test_secret_123")
    monkeypatch.setattr(settings, "RAZORPAY_WEBHOOK_SECRET", "rzp_wh_secret_123")

    traveler_headers = await _login(client, "traveler@tripora.dev", "TriporaTravel2026!")
    admin_headers = await _login(client, "admin@tripora.dev", "TriporaAdmin2026!")

    # 1. Test Razorpay payment success -> downstream external booking failure -> recovery refund
    booking_fail_id = await _create_direct_booking(
        "traveler@tripora.dev", amount=Decimal("4500.00"), currency="INR", title="Madurai Coastal Retreat"
    )
    pl_id = f"plink_{uuid.uuid4().hex[:8]}"
    rzp_ord = f"order_{uuid.uuid4().hex[:8]}"
    rzp_pay = f"pay_{uuid.uuid4().hex[:8]}"

    async def _mock_rzp_post(self_client, url, **kwargs):
        u = str(url)
        if "/payment_links" in u:
            return httpx.Response(
                200,
                json={"id": pl_id, "order_id": rzp_ord, "short_url": f"https://rzp.io/i/{pl_id}"},
            )
        if "/refund" in u:
            return httpx.Response(
                200,
                json={"id": f"rfnd_{uuid.uuid4().hex[:8]}", "status": "processed"},
            )
        return httpx.Response(404, json={})

    async def _mock_rzp_get(self_client, url, **kwargs):
        if f"/payments/{rzp_pay}" in str(url):
            return httpx.Response(
                200,
                json={
                    "id": rzp_pay,
                    "order_id": rzp_ord,
                    "status": "captured",
                    "amount": 450000,
                    "currency": "INR",
                    "method": "upi",
                },
            )
        return httpx.Response(404, json={})

    with _mock_gateway_httpx(post_fn=_mock_rzp_post, get_fn=_mock_rzp_get):
        init_r = await client.post(
            "/api/v1/checkout",
            headers=traveler_headers,
            json={"booking_id": str(booking_fail_id), "payment_gateway": "razorpay", "terms_accepted": True},
        )
        assert init_r.status_code == 200
        pay_id = init_r.json()["payment"]["id"]

        # Valid Razorpay HMAC signature + simulated external inventory booking failure
        cb_sig = hmac.new(
            b"rzp_test_secret_123", f"{rzp_ord}|{rzp_pay}".encode("utf-8"), hashlib.sha256
        ).hexdigest()
        ver_r = await client.post(
            f"/api/v1/payments/{pay_id}/verify",
            headers=traveler_headers,
            json={
                "gateway_order_id": rzp_ord,
                "gateway_payment_id": rzp_pay,
                "gateway_signature": cb_sig,
                "simulate_provider_booking_failure": True,
            },
        )
        assert ver_r.status_code == 200
        assert ver_r.json()["order"]["booking_status"] == "booking_failed"
        assert ver_r.json()["order"]["payment_status"] == "refunded"

    # 2. Test Partial Refund + Cancellation Workflow + Unauthorized Refund Protection
    booking_cancel_id = await _create_direct_booking(
        "traveler@tripora.dev", amount=Decimal("6000.00"), currency="INR", title="Rameswaram Yacht Charter", days_ahead=1
    )
    rzp_ord2 = f"order_{uuid.uuid4().hex[:8]}"
    rzp_pay2 = f"pay_{uuid.uuid4().hex[:8]}"

    async def _mock_rzp_post_2(self_client, url, **kwargs):
        u = str(url)
        if "/payment_links" in u:
            return httpx.Response(
                200,
                json={"id": f"plink_{uuid.uuid4().hex[:6]}", "order_id": rzp_ord2, "short_url": "https://rzp.io/i/demo2"},
            )
        if "/refund" in u:
            return httpx.Response(
                200,
                json={"id": f"rfnd_{uuid.uuid4().hex[:8]}", "status": "processed"},
            )
        return httpx.Response(404, json={})

    async def _mock_rzp_get_2(self_client, url, **kwargs):
        if f"/payments/{rzp_pay2}" in str(url) or f"/orders/{rzp_ord2}" in str(url):
            return httpx.Response(
                200,
                json={"id": rzp_pay2, "order_id": rzp_ord2, "status": "captured", "amount": 600000, "currency": "INR", "method": "card"},
            )
        return httpx.Response(404, json={})

    with _mock_gateway_httpx(post_fn=_mock_rzp_post_2, get_fn=_mock_rzp_get_2):
        init_2 = await client.post(
            "/api/v1/checkout",
            headers=traveler_headers,
            json={"booking_id": str(booking_cancel_id), "payment_gateway": "razorpay", "terms_accepted": True},
        )
        assert init_2.status_code == 200
        p2_id = init_2.json()["payment"]["id"]

        # Verify via signed webhook
        rzp_wh_body = json.dumps(
            {
                "event": "payment.captured",
                "payload": {
                    "payment": {
                        "entity": {
                            "id": rzp_pay2,
                            "order_id": rzp_ord2,
                            "amount": 600000,
                            "currency": "INR",
                        }
                    }
                },
            }
        ).encode("utf-8")
        rzp_wh = await client.post(
            "/api/v1/webhooks/payments/razorpay",
            content=rzp_wh_body,
            headers={
                "X-Razorpay-Signature": _sign_razorpay_webhook(rzp_wh_body, "rzp_wh_secret_123"),
                "X-Razorpay-Event-Id": f"rzp_evt_{uuid.uuid4().hex[:6]}",
            },
        )
        assert rzp_wh.status_code == 200
        assert rzp_wh.json()["processing_status"] == "processed"

        # Request cancellation within 48h -> eligible_partial (50% = INR 3000.00)
        cancel_res = await client.post(
            f"/api/v1/bookings/{booking_cancel_id}/cancel",
            headers=traveler_headers,
            json={"reason": "Flight rescheduled, need to cancel stay."},
        )
        assert cancel_res.status_code == 200
        c_data = cancel_res.json()
        assert c_data["booking_status"] == "cancellation_requested"
        assert c_data["eligibility"]["eligibility_status"] == "eligible_partial"
        refund_id = c_data["refund"]["id"]

        # Customer CANNOT approve/execute own refund via admin route (403)
        unauth_ref = await client.post(
            f"/api/v1/admin/financials/refunds/{refund_id}/process",
            headers=traveler_headers,
            json={"approve": True, "review_note": "Self approve"},
        )
        assert unauth_ref.status_code == 403

        # Admin approves partial refund
        proc_ref = await client.post(
            f"/api/v1/admin/financials/refunds/{refund_id}/process",
            headers=admin_headers,
            json={"approve": True, "review_note": "Approved 50% partial refund per 48h policy"},
        )
        assert proc_ref.status_code == 200
        assert proc_ref.json()["order"]["payment_status"] == "partially_refunded"

        # Admin reconciles payment against Razorpay API
        rec_res = await client.post(
            f"/api/v1/admin/financials/payments/{p2_id}/reconcile",
            headers=admin_headers,
        )
        assert rec_res.status_code == 200
        assert rec_res.json()["reconciliation_status"] == "matched"

    # Admin dashboard & CSV export verification
    fin_res = await client.get("/api/v1/admin/financials?gateway=razorpay", headers=admin_headers)
    assert fin_res.status_code == 200
    assert fin_res.json()["metrics"]["total_orders"] >= 2

    csv_res = await client.get("/api/v1/admin/financials/export", headers=admin_headers)
    assert csv_res.status_code == 200
    assert "order_number" in csv_res.text


async def test_phase9_payment_timeout_failure_and_retry_flow(client: AsyncClient, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "STRIPE_SECRET_KEY", "sk_test_timeout")

    traveler_headers = await _login(client, "traveler@tripora.dev", "TriporaTravel2026!")
    booking_id = await _create_direct_booking("traveler@tripora.dev", amount=Decimal("95.00"), currency="USD")

    async def _mock_timeout(*args, **kwargs):
        raise httpx.ReadTimeout("Stripe timeout")

    with _mock_gateway_httpx(post_fn=_mock_timeout):
        res = await client.post(
            "/api/v1/checkout",
            headers=traveler_headers,
            json={"booking_id": str(booking_id), "payment_gateway": "stripe", "terms_accepted": True},
        )
        assert res.status_code == 200
        assert res.json()["payment"]["status"] == "failed"
        assert res.json()["order"]["status"] == "payment_failed"
        order_id = res.json()["order"]["id"]

    cs_retry = f"cs_retry_{uuid.uuid4().hex[:8]}"
    pi_retry = f"pi_retry_{uuid.uuid4().hex[:8]}"

    async def _mock_ok(self_client, url, **kwargs):
        return httpx.Response(
            200,
            json={
                "id": cs_retry,
                "payment_intent": pi_retry,
                "url": f"https://checkout.stripe.com/pay/{cs_retry}",
                "mode": "payment",
            },
        )

    with _mock_gateway_httpx(post_fn=_mock_ok):
        retry = await client.post(
            f"/api/v1/checkout/{order_id}/retry",
            headers=traveler_headers,
            json={"payment_gateway": "stripe", "terms_accepted": True},
        )
        assert retry.status_code == 200
        assert retry.json()["payment"]["status"] == "pending"
        assert retry.json()["order"]["status"] == "pending_payment"


async def test_phase9_amount_mismatch_fx_and_ai_unauth_guard(client: AsyncClient, monkeypatch):
    # Unauthenticated caller asking AI about personal bookings gets prompted cleanly without data leak
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as anon_client:
        anon_ai = await anon_client.post(
            "/api/v1/ai/chat",
            json={"message": "What is my refund status?", "stream": False},
        )
        assert anon_ai.status_code == 200
        assert "sign in" in anon_ai.json()["answer"].lower()

    # FX Decimal conversion metadata verification
    with patch(
        "app.services.financial_service.get_exchange_rates",
        return_value={"rates": {"INR": 84.5}, "source": "Test FX Feed"},
    ):
        from app.services.financial_service import compute_order_breakdown

        async with AsyncSessionLocal() as db:
            fx = await compute_order_breakdown(
                db,
                provider_unit_amount=Decimal("100.00"),
                quantity=2,
                provider_currency="USD",
                target_currency="INR",
            )
            assert fx["currency_code"] == "INR"
            assert fx["total_amount"] == Decimal("16900.00")
            assert fx["original_provider_amount"] == Decimal("200.00")
            assert fx["original_provider_currency"] == "USD"
            assert fx["pricing_is_estimate"] is True

    # Gateway amount mismatch during verification rejects capture & marks payment failed
    settings = get_settings()
    monkeypatch.setattr(settings, "STRIPE_SECRET_KEY", "sk_test_mismatch")
    traveler_headers = await _login(client, "traveler@tripora.dev", "TriporaTravel2026!")
    booking_id = await _create_direct_booking("traveler@tripora.dev", amount=Decimal("200.00"), currency="USD")

    cs_mm = f"cs_mm_{uuid.uuid4().hex[:8]}"
    pi_mm = f"pi_mm_{uuid.uuid4().hex[:8]}"

    async def _mock_post(self_client, url, **kwargs):
        return httpx.Response(
            200,
            json={"id": cs_mm, "payment_intent": pi_mm, "url": f"https://checkout.stripe.com/pay/{cs_mm}"},
        )

    async def _mock_get_tampered(self_client, url, **kwargs):
        return httpx.Response(
            200,
            json={"id": cs_mm, "payment_intent": pi_mm, "status": "complete", "payment_status": "paid", "amount_total": 100, "currency": "usd"},
        )

    with _mock_gateway_httpx(post_fn=_mock_post, get_fn=_mock_get_tampered):
        init_r = await client.post(
            "/api/v1/checkout",
            headers=traveler_headers,
            json={"booking_id": str(booking_id), "payment_gateway": "stripe", "terms_accepted": True},
        )
        assert init_r.status_code == 200
        pay_id = init_r.json()["payment"]["id"]

        ver = await client.post(
            f"/api/v1/payments/{pay_id}/verify",
            headers=traveler_headers,
            json={"gateway_session_id": cs_mm},
        )
        assert ver.status_code == 400
        assert "does not match" in ver.json()["detail"].lower()

