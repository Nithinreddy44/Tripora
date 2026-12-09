"""Phase 9 Provider-Independent Payment Gateway Interface & Adapters (Stripe & Razorpay)."""

from __future__ import annotations

import hashlib
import hmac
import json
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from decimal import ROUND_HALF_UP, Decimal
from typing import Any, Protocol

import httpx
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.integrations.base import record_api_usage

ZERO_DECIMAL_CURRENCIES = {"JPY", "KRW", "VND", "CLP", "ISK", "UGX"}


def to_minor_units(amount: Decimal, currency: str) -> int:
    curr = currency.upper()
    factor = Decimal("1") if curr in ZERO_DECIMAL_CURRENCIES else Decimal("100")
    return int((amount * factor).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def from_minor_units(minor: int | str, currency: str) -> Decimal:
    curr = currency.upper()
    factor = Decimal("1") if curr in ZERO_DECIMAL_CURRENCIES else Decimal("100")
    return (Decimal(str(minor)) / factor).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


PAYMENT_GATEWAY_MATRIX: list[dict[str, Any]] = [
    {
        "provider_key": "stripe",
        "display_name": "Stripe Checkout",
        "supported_countries": ["US", "GB", "EU", "SG", "AU", "JP", "CA"],
        "supported_currencies": ["USD", "EUR", "GBP", "SGD", "AUD", "JPY", "INR"],
        "payment_capabilities": [
            "hosted_checkout",
            "payment_intents",
            "authorize_and_capture",
            "webhook_verification",
        ],
        "refund_capabilities": ["full_refund", "partial_refund"],
        "supports_webhooks": True,
        "supports_partial_refund": True,
        "supports_manual_capture": True,
        "credentials_required": [
            "STRIPE_SECRET_KEY",
            "STRIPE_PUBLISHABLE_KEY",
            "STRIPE_WEBHOOK_SECRET",
        ],
        "sandbox_tested": False,
        "live_tested": False,
        "approval_requirements": "Stripe merchant account & KYB verification; live keys required for real charges.",
        "refund_timeline_note": "Typically 5-10 business days via card network once initiated.",
    },
    {
        "provider_key": "razorpay",
        "display_name": "Razorpay",
        "supported_countries": ["IN"],
        "supported_currencies": ["INR", "USD", "EUR", "GBP", "SGD"],
        "payment_capabilities": [
            "orders_and_payment_links",
            "upi_cards_netbanking",
            "authorize_and_capture",
            "webhook_and_signature_verification",
        ],
        "refund_capabilities": ["full_refund", "partial_refund"],
        "supports_webhooks": True,
        "supports_partial_refund": True,
        "supports_manual_capture": True,
        "credentials_required": [
            "RAZORPAY_KEY_ID",
            "RAZORPAY_KEY_SECRET",
            "RAZORPAY_WEBHOOK_SECRET",
        ],
        "sandbox_tested": False,
        "live_tested": False,
        "approval_requirements": "Eligible Indian merchant account & KYC; international currencies require Razorpay approval.",
        "refund_timeline_note": "Standard bank/UPI/card settlement takes 5-7 business days.",
    },
]


@dataclass
class GatewayResult:
    ok: bool
    provider_key: str
    error_code: str | None = None
    error_message: str | None = None
    gateway_order_id: str | None = None
    gateway_session_id: str | None = None
    gateway_payment_id: str | None = None
    gateway_refund_id: str | None = None
    checkout_url: str | None = None
    status: str = "pending"
    amount: Decimal | None = None
    currency_code: str | None = None
    payment_method_type: str | None = None
    raw_summary: dict[str, Any] = field(default_factory=dict)


@dataclass
class VerifiedWebhookEvent:
    signature_valid: bool
    provider_key: str
    event_id: str | None
    event_type: str
    normalized_status: str | None
    gateway_order_id: str | None
    gateway_session_id: str | None
    gateway_payment_id: str | None
    gateway_refund_id: str | None
    amount: Decimal | None
    currency_code: str | None
    error_message: str | None = None
    payload_summary: str = ""


class PaymentGatewayAdapter(Protocol):
    provider_key: str
    display_name: str

    @property
    def is_configured(self) -> bool: ...

    async def create_checkout_session(
        self,
        db: AsyncSession,
        *,
        order_number: str,
        order_id: str,
        amount: Decimal,
        currency: str,
        description: str,
        customer_email: str,
        success_url: str,
        cancel_url: str,
        idempotency_key: str,
    ) -> GatewayResult: ...

    async def create_payment_intent(
        self,
        db: AsyncSession,
        *,
        order_number: str,
        order_id: str,
        amount: Decimal,
        currency: str,
        customer_email: str,
        idempotency_key: str,
        capture_method: str = "automatic",
    ) -> GatewayResult: ...

    async def verify_payment(
        self,
        db: AsyncSession,
        *,
        gateway_session_id: str | None = None,
        gateway_order_id: str | None = None,
        gateway_payment_id: str | None = None,
        gateway_signature: str | None = None,
        expected_amount: Decimal | None = None,
        expected_currency: str | None = None,
    ) -> GatewayResult: ...

    async def capture_payment(
        self,
        db: AsyncSession,
        *,
        gateway_payment_id: str,
        amount: Decimal,
        currency: str,
        idempotency_key: str,
    ) -> GatewayResult: ...

    async def refund_payment(
        self,
        db: AsyncSession,
        *,
        gateway_payment_id: str,
        amount: Decimal,
        currency: str,
        reason: str,
        idempotency_key: str,
    ) -> GatewayResult: ...

    def verify_webhook(
        self, raw_body: bytes, headers: dict[str, str]
    ) -> VerifiedWebhookEvent: ...

    async def retrieve_payment_status(
        self,
        db: AsyncSession,
        *,
        gateway_session_id: str | None = None,
        gateway_payment_id: str | None = None,
        gateway_order_id: str | None = None,
    ) -> GatewayResult: ...


class StripePaymentGateway:
    provider_key = "stripe"
    display_name = "Stripe Checkout"
    base_url = "https://api.stripe.com/v1"

    @property
    def is_configured(self) -> bool:
        s = get_settings()
        return bool(s.STRIPE_SECRET_KEY)

    def _headers(self, idempotency_key: str | None = None) -> dict[str, str]:
        s = get_settings()
        headers = {"Authorization": f"Bearer {s.STRIPE_SECRET_KEY}"}
        if idempotency_key:
            headers["Idempotency-Key"] = idempotency_key
        return headers

    @staticmethod
    def _normalize_status(stripe_status: str | None, payment_status: str | None = None) -> str:
        st = (stripe_status or "").lower()
        ps = (payment_status or "").lower()
        if ps == "paid" or st == "succeeded":
            return "paid"
        if st == "requires_capture":
            return "authorized"
        if st in {"processing", "requires_action"}:
            return "processing"
        if st in {"expired", "canceled", "requires_payment_method"}:
            return "failed"
        return "pending"

    async def create_checkout_session(
        self,
        db: AsyncSession,
        *,
        order_number: str,
        order_id: str,
        amount: Decimal,
        currency: str,
        description: str,
        customer_email: str,
        success_url: str,
        cancel_url: str,
        idempotency_key: str,
    ) -> GatewayResult:
        if not self.is_configured:
            return GatewayResult(
                ok=False,
                provider_key=self.provider_key,
                error_code="provider_unconfigured",
                error_message="Stripe credentials (STRIPE_SECRET_KEY) are not configured on the server.",
            )
        minor = to_minor_units(amount, currency)
        payload = {
            "mode": "payment",
            "customer_email": customer_email,
            "client_reference_id": order_id,
            "success_url": success_url,
            "cancel_url": cancel_url,
            "line_items[0][quantity]": "1",
            "line_items[0][price_data][currency]": currency.lower(),
            "line_items[0][price_data][unit_amount]": str(minor),
            "line_items[0][price_data][product_data][name]": description[:120],
            "metadata[order_id]": order_id,
            "metadata[order_number]": order_number,
        }
        started = time.perf_counter()
        url = f"{self.base_url}/checkout/sessions"
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(url, data=payload, headers=self._headers(idempotency_key))
            latency = int((time.perf_counter() - started) * 1000)
            if resp.status_code >= 400:
                await record_api_usage(
                    db, self.provider_key, "/v1/checkout/sessions", resp.status_code, latency, False,
                    error_message=f"Stripe HTTP {resp.status_code}",
                )
                return GatewayResult(
                    ok=False,
                    provider_key=self.provider_key,
                    error_code=f"stripe_http_{resp.status_code}",
                    error_message="Unable to initialize Stripe hosted checkout session.",
                )
            data = resp.json()
            await record_api_usage(db, self.provider_key, "/v1/checkout/sessions", resp.status_code, latency, True)
            return GatewayResult(
                ok=True,
                provider_key=self.provider_key,
                gateway_session_id=data.get("id"),
                gateway_payment_id=data.get("payment_intent"),
                checkout_url=data.get("url"),
                status="pending",
                amount=amount,
                currency_code=currency.upper(),
                raw_summary={"mode": data.get("mode"), "payment_status": data.get("payment_status")},
            )
        except Exception as exc:
            latency = int((time.perf_counter() - started) * 1000)
            await record_api_usage(
                db, self.provider_key, "/v1/checkout/sessions", 0, latency, False, error_message=str(exc)
            )
            return GatewayResult(
                ok=False,
                provider_key=self.provider_key,
                error_code="stripe_network_error",
                error_message="Payment gateway timeout or network error while creating checkout session.",
            )

    async def create_payment_intent(
        self,
        db: AsyncSession,
        *,
        order_number: str,
        order_id: str,
        amount: Decimal,
        currency: str,
        customer_email: str,
        idempotency_key: str,
        capture_method: str = "automatic",
    ) -> GatewayResult:
        if not self.is_configured:
            return GatewayResult(
                ok=False,
                provider_key=self.provider_key,
                error_code="provider_unconfigured",
                error_message="Stripe credentials are not configured on the server.",
            )
        payload = {
            "amount": str(to_minor_units(amount, currency)),
            "currency": currency.lower(),
            "capture_method": capture_method,
            "receipt_email": customer_email,
            "metadata[order_id]": order_id,
            "metadata[order_number]": order_number,
        }
        started = time.perf_counter()
        url = f"{self.base_url}/payment_intents"
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(url, data=payload, headers=self._headers(idempotency_key))
            latency = int((time.perf_counter() - started) * 1000)
            if resp.status_code >= 400:
                await record_api_usage(
                    db, self.provider_key, "/v1/payment_intents", resp.status_code, latency, False,
                    error_message=f"Stripe HTTP {resp.status_code}",
                )
                return GatewayResult(
                    ok=False,
                    provider_key=self.provider_key,
                    error_code=f"stripe_http_{resp.status_code}",
                    error_message="Stripe rejected payment intent creation.",
                )
            data = resp.json()
            await record_api_usage(db, self.provider_key, "/v1/payment_intents", resp.status_code, latency, True)
            return GatewayResult(
                ok=True,
                provider_key=self.provider_key,
                gateway_payment_id=data.get("id"),
                status=self._normalize_status(data.get("status")),
                amount=amount,
                currency_code=currency.upper(),
            )
        except Exception as exc:
            latency = int((time.perf_counter() - started) * 1000)
            await record_api_usage(
                db, self.provider_key, "/v1/payment_intents", 0, latency, False, error_message=str(exc)
            )
            return GatewayResult(
                ok=False,
                provider_key=self.provider_key,
                error_code="stripe_network_error",
                error_message="Payment gateway timeout while creating payment intent.",
            )

    async def verify_payment(
        self,
        db: AsyncSession,
        *,
        gateway_session_id: str | None = None,
        gateway_order_id: str | None = None,
        gateway_payment_id: str | None = None,
        gateway_signature: str | None = None,
        expected_amount: Decimal | None = None,
        expected_currency: str | None = None,
    ) -> GatewayResult:
        res = await self.retrieve_payment_status(
            db,
            gateway_session_id=gateway_session_id,
            gateway_payment_id=gateway_payment_id,
            gateway_order_id=gateway_order_id,
        )
        if not res.ok:
            return res
        if expected_amount is not None and res.amount is not None and res.amount != expected_amount:
            return GatewayResult(
                ok=False,
                provider_key=self.provider_key,
                error_code="amount_mismatch",
                error_message="Verified gateway amount does not match server order total.",
                status="failed",
            )
        if (
            expected_currency
            and res.currency_code
            and res.currency_code.upper() != expected_currency.upper()
        ):
            return GatewayResult(
                ok=False,
                provider_key=self.provider_key,
                error_code="currency_mismatch",
                error_message="Verified gateway currency does not match order currency.",
                status="failed",
            )
        return res

    async def capture_payment(
        self,
        db: AsyncSession,
        *,
        gateway_payment_id: str,
        amount: Decimal,
        currency: str,
        idempotency_key: str,
    ) -> GatewayResult:
        if not self.is_configured:
            return GatewayResult(
                ok=False,
                provider_key=self.provider_key,
                error_code="provider_unconfigured",
                error_message="Stripe credentials are not configured on the server.",
            )
        started = time.perf_counter()
        url = f"{self.base_url}/payment_intents/{gateway_payment_id}/capture"
        payload = {"amount_to_capture": str(to_minor_units(amount, currency))}
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(url, data=payload, headers=self._headers(idempotency_key))
            latency = int((time.perf_counter() - started) * 1000)
            if resp.status_code >= 400:
                await record_api_usage(
                    db, self.provider_key, "/v1/payment_intents/capture", resp.status_code, latency, False,
                    error_message=f"Stripe HTTP {resp.status_code}",
                )
                return GatewayResult(
                    ok=False,
                    provider_key=self.provider_key,
                    error_code=f"stripe_http_{resp.status_code}",
                    error_message="Stripe capture failed.",
                )
            data = resp.json()
            await record_api_usage(db, self.provider_key, "/v1/payment_intents/capture", resp.status_code, latency, True)
            return GatewayResult(
                ok=True,
                provider_key=self.provider_key,
                gateway_payment_id=data.get("id"),
                status=self._normalize_status(data.get("status")),
                amount=amount,
                currency_code=currency.upper(),
            )
        except Exception as exc:
            latency = int((time.perf_counter() - started) * 1000)
            await record_api_usage(
                db, self.provider_key, "/v1/payment_intents/capture", 0, latency, False, error_message=str(exc)
            )
            return GatewayResult(
                ok=False,
                provider_key=self.provider_key,
                error_code="stripe_network_error",
                error_message="Stripe capture timed out.",
            )

    async def refund_payment(
        self,
        db: AsyncSession,
        *,
        gateway_payment_id: str,
        amount: Decimal,
        currency: str,
        reason: str,
        idempotency_key: str,
    ) -> GatewayResult:
        if not self.is_configured:
            return GatewayResult(
                ok=False,
                provider_key=self.provider_key,
                error_code="provider_unconfigured",
                error_message="Stripe credentials are not configured; refund requires manual or configured gateway action.",
            )
        started = time.perf_counter()
        url = f"{self.base_url}/refunds"
        payload = {
            "payment_intent": gateway_payment_id,
            "amount": str(to_minor_units(amount, currency)),
            "reason": "requested_by_customer",
            "metadata[reason_note]": reason[:200],
        }
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(url, data=payload, headers=self._headers(idempotency_key))
            latency = int((time.perf_counter() - started) * 1000)
            if resp.status_code >= 400:
                await record_api_usage(
                    db, self.provider_key, "/v1/refunds", resp.status_code, latency, False,
                    error_message=f"Stripe HTTP {resp.status_code}",
                )
                return GatewayResult(
                    ok=False,
                    provider_key=self.provider_key,
                    error_code=f"stripe_http_{resp.status_code}",
                    error_message="Stripe refund request rejected.",
                )
            data = resp.json()
            await record_api_usage(db, self.provider_key, "/v1/refunds", resp.status_code, latency, True)
            st = (data.get("status") or "").lower()
            mapped = "succeeded" if st == "succeeded" else ("failed" if st in {"failed", "canceled"} else "refund_pending")
            return GatewayResult(
                ok=True,
                provider_key=self.provider_key,
                gateway_refund_id=data.get("id"),
                gateway_payment_id=gateway_payment_id,
                status=mapped,
                amount=amount,
                currency_code=currency.upper(),
            )
        except Exception as exc:
            latency = int((time.perf_counter() - started) * 1000)
            await record_api_usage(
                db, self.provider_key, "/v1/refunds", 0, latency, False, error_message=str(exc)
            )
            return GatewayResult(
                ok=False,
                provider_key=self.provider_key,
                error_code="stripe_network_error",
                error_message="Stripe refund call timed out.",
            )

    def verify_webhook(self, raw_body: bytes, headers: dict[str, str]) -> VerifiedWebhookEvent:
        secret = get_settings().STRIPE_WEBHOOK_SECRET
        sig_header = headers.get("stripe-signature") or headers.get("Stripe-Signature") or ""
        if not secret or not sig_header:
            return VerifiedWebhookEvent(
                signature_valid=False,
                provider_key=self.provider_key,
                event_id=None,
                event_type="unknown",
                normalized_status=None,
                gateway_order_id=None,
                gateway_session_id=None,
                gateway_payment_id=None,
                gateway_refund_id=None,
                amount=None,
                currency_code=None,
                error_message="Missing Stripe webhook secret or Stripe-Signature header.",
            )

        parts: dict[str, list[str]] = {}
        for item in sig_header.split(","):
            if "=" in item:
                k, v = item.strip().split("=", 1)
                parts.setdefault(k, []).append(v)

        ts_list = parts.get("t", [])
        v1_list = parts.get("v1", [])
        if not ts_list or not v1_list:
            return VerifiedWebhookEvent(
                signature_valid=False,
                provider_key=self.provider_key,
                event_id=None,
                event_type="unknown",
                normalized_status=None,
                gateway_order_id=None,
                gateway_session_id=None,
                gateway_payment_id=None,
                gateway_refund_id=None,
                amount=None,
                currency_code=None,
                error_message="Malformed Stripe-Signature header.",
            )

        ts_str = ts_list[0]
        try:
            ts_int = int(ts_str)
        except ValueError:
            ts_int = 0
        if abs(int(datetime.now(timezone.utc).timestamp()) - ts_int) > 300:
            return VerifiedWebhookEvent(
                signature_valid=False,
                provider_key=self.provider_key,
                event_id=None,
                event_type="unknown",
                normalized_status=None,
                gateway_order_id=None,
                gateway_session_id=None,
                gateway_payment_id=None,
                gateway_refund_id=None,
                amount=None,
                currency_code=None,
                error_message="Stripe webhook timestamp outside replay tolerance.",
            )

        signed_payload = f"{ts_str}.".encode("utf-8") + raw_body
        expected_sig = hmac.new(secret.encode("utf-8"), signed_payload, hashlib.sha256).hexdigest()
        if not any(hmac.compare_digest(expected_sig, cand) for cand in v1_list):
            return VerifiedWebhookEvent(
                signature_valid=False,
                provider_key=self.provider_key,
                event_id=None,
                event_type="unknown",
                normalized_status=None,
                gateway_order_id=None,
                gateway_session_id=None,
                gateway_payment_id=None,
                gateway_refund_id=None,
                amount=None,
                currency_code=None,
                error_message="Invalid Stripe webhook HMAC signature.",
            )

        data = json.loads(raw_body.decode("utf-8"))
        event_id = data.get("id")
        event_type = str(data.get("type") or "unknown")
        obj = (data.get("data") or {}).get("object") or {}
        curr = (obj.get("currency") or "USD").upper()
        amt_raw = obj.get("amount_total") or obj.get("amount_received") or obj.get("amount")
        amt = from_minor_units(amt_raw, curr) if amt_raw is not None else None

        norm_status = None
        if event_type in {"checkout.session.completed", "payment_intent.succeeded", "charge.succeeded"}:
            norm_status = "paid"
        elif event_type in {"payment_intent.amount_capturable_updated"}:
            norm_status = "authorized"
        elif event_type in {"payment_intent.payment_failed", "checkout.session.expired"}:
            norm_status = "failed"
        elif event_type in {"charge.refunded", "refund.updated"}:
            norm_status = "refunded"

        gw_session = obj.get("id") if event_type.startswith("checkout.session.") else None
        gw_payment = (
            obj.get("payment_intent")
            if event_type.startswith("checkout.session.") or event_type.startswith("charge.")
            else (obj.get("id") if event_type.startswith("payment_intent.") else obj.get("payment_intent"))
        )
        gw_refund = obj.get("id") if event_type.startswith("refund.") else None
        order_ref = (obj.get("metadata") or {}).get("order_id") or obj.get("client_reference_id")

        return VerifiedWebhookEvent(
            signature_valid=True,
            provider_key=self.provider_key,
            event_id=str(event_id) if event_id else None,
            event_type=event_type,
            normalized_status=norm_status,
            gateway_order_id=str(order_ref) if order_ref else None,
            gateway_session_id=str(gw_session) if gw_session else None,
            gateway_payment_id=str(gw_payment) if gw_payment else None,
            gateway_refund_id=str(gw_refund) if gw_refund else None,
            amount=amt,
            currency_code=curr,
            payload_summary=json.dumps({"event_type": event_type, "object_id": obj.get("id")})[:480],
        )

    async def retrieve_payment_status(
        self,
        db: AsyncSession,
        *,
        gateway_session_id: str | None = None,
        gateway_payment_id: str | None = None,
        gateway_order_id: str | None = None,
    ) -> GatewayResult:
        if not self.is_configured:
            return GatewayResult(
                ok=False,
                provider_key=self.provider_key,
                error_code="provider_unconfigured",
                error_message="Stripe credentials are not configured on the server.",
            )
        if gateway_session_id:
            path = f"/checkout/sessions/{gateway_session_id}"
        elif gateway_payment_id:
            path = f"/payment_intents/{gateway_payment_id}"
        else:
            return GatewayResult(
                ok=False,
                provider_key=self.provider_key,
                error_code="missing_reference",
                error_message="Missing Stripe session or payment_intent identifier.",
            )

        started = time.perf_counter()
        url = f"{self.base_url}{path}"
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get(url, headers=self._headers())
            latency = int((time.perf_counter() - started) * 1000)
            if resp.status_code >= 400:
                await record_api_usage(
                    db, self.provider_key, path, resp.status_code, latency, False,
                    error_message=f"Stripe HTTP {resp.status_code}",
                )
                return GatewayResult(
                    ok=False,
                    provider_key=self.provider_key,
                    error_code=f"stripe_http_{resp.status_code}",
                    error_message="Failed to retrieve payment status from Stripe.",
                )
            data = resp.json()
            await record_api_usage(db, self.provider_key, path, resp.status_code, latency, True)
            curr = (data.get("currency") or "USD").upper()
            amt_raw = data.get("amount_total") or data.get("amount_received") or data.get("amount")
            amt = from_minor_units(amt_raw, curr) if amt_raw is not None else None
            return GatewayResult(
                ok=True,
                provider_key=self.provider_key,
                gateway_session_id=data.get("id") if gateway_session_id else None,
                gateway_payment_id=data.get("payment_intent") or (data.get("id") if gateway_payment_id else None),
                status=self._normalize_status(data.get("status"), data.get("payment_status")),
                amount=amt,
                currency_code=curr,
                payment_method_type=((data.get("payment_method_types") or [None])[0]),
            )
        except Exception as exc:
            latency = int((time.perf_counter() - started) * 1000)
            await record_api_usage(db, self.provider_key, path, 0, latency, False, error_message=str(exc))
            return GatewayResult(
                ok=False,
                provider_key=self.provider_key,
                error_code="stripe_network_error",
                error_message="Stripe verification request timed out.",
            )


class RazorpayPaymentGateway:
    provider_key = "razorpay"
    display_name = "Razorpay"
    base_url = "https://api.razorpay.com/v1"

    @property
    def is_configured(self) -> bool:
        s = get_settings()
        return bool(s.RAZORPAY_KEY_ID and s.RAZORPAY_KEY_SECRET)

    def _auth(self) -> tuple[str, str]:
        s = get_settings()
        return (s.RAZORPAY_KEY_ID, s.RAZORPAY_KEY_SECRET)

    @staticmethod
    def _normalize_status(rzp_status: str | None) -> str:
        st = (rzp_status or "").lower()
        if st == "captured" or st == "paid":
            return "paid"
        if st == "authorized":
            return "authorized"
        if st == "created" or st == "attempted":
            return "pending"
        if st == "failed":
            return "failed"
        if st == "refunded":
            return "refunded"
        return "pending"

    async def create_checkout_session(
        self,
        db: AsyncSession,
        *,
        order_number: str,
        order_id: str,
        amount: Decimal,
        currency: str,
        description: str,
        customer_email: str,
        success_url: str,
        cancel_url: str,
        idempotency_key: str,
    ) -> GatewayResult:
        if not self.is_configured:
            return GatewayResult(
                ok=False,
                provider_key=self.provider_key,
                error_code="provider_unconfigured",
                error_message="Razorpay credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured on the server.",
            )
        minor = to_minor_units(amount, currency)
        payload = {
            "amount": minor,
            "currency": currency.upper(),
            "description": description[:240],
            "reference_id": order_number[:40],
            "customer": {"email": customer_email},
            "callback_url": success_url,
            "callback_method": "get",
            "notes": {"order_id": order_id, "order_number": order_number},
        }
        started = time.perf_counter()
        url = f"{self.base_url}/payment_links"
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(url, json=payload, auth=self._auth())
            latency = int((time.perf_counter() - started) * 1000)
            if resp.status_code >= 400:
                await record_api_usage(
                    db, self.provider_key, "/v1/payment_links", resp.status_code, latency, False,
                    error_message=f"Razorpay HTTP {resp.status_code}",
                )
                return GatewayResult(
                    ok=False,
                    provider_key=self.provider_key,
                    error_code=f"razorpay_http_{resp.status_code}",
                    error_message="Razorpay rejected payment link creation.",
                )
            data = resp.json()
            await record_api_usage(db, self.provider_key, "/v1/payment_links", resp.status_code, latency, True)
            return GatewayResult(
                ok=True,
                provider_key=self.provider_key,
                gateway_order_id=data.get("order_id") or data.get("id"),
                gateway_session_id=data.get("id"),
                checkout_url=data.get("short_url"),
                status="pending",
                amount=amount,
                currency_code=currency.upper(),
            )
        except Exception as exc:
            latency = int((time.perf_counter() - started) * 1000)
            await record_api_usage(
                db, self.provider_key, "/v1/payment_links", 0, latency, False, error_message=str(exc)
            )
            return GatewayResult(
                ok=False,
                provider_key=self.provider_key,
                error_code="razorpay_network_error",
                error_message="Razorpay payment link creation timed out.",
            )

    async def create_payment_intent(
        self,
        db: AsyncSession,
        *,
        order_number: str,
        order_id: str,
        amount: Decimal,
        currency: str,
        customer_email: str,
        idempotency_key: str,
        capture_method: str = "automatic",
    ) -> GatewayResult:
        if not self.is_configured:
            return GatewayResult(
                ok=False,
                provider_key=self.provider_key,
                error_code="provider_unconfigured",
                error_message="Razorpay credentials are not configured on the server.",
            )
        payload = {
            "amount": to_minor_units(amount, currency),
            "currency": currency.upper(),
            "receipt": order_number[:40],
            "payment_capture": 1 if capture_method == "automatic" else 0,
            "notes": {"order_id": order_id, "customer_email": customer_email},
        }
        started = time.perf_counter()
        url = f"{self.base_url}/orders"
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(url, json=payload, auth=self._auth())
            latency = int((time.perf_counter() - started) * 1000)
            if resp.status_code >= 400:
                await record_api_usage(
                    db, self.provider_key, "/v1/orders", resp.status_code, latency, False,
                    error_message=f"Razorpay HTTP {resp.status_code}",
                )
                return GatewayResult(
                    ok=False,
                    provider_key=self.provider_key,
                    error_code=f"razorpay_http_{resp.status_code}",
                    error_message="Razorpay rejected order creation.",
                )
            data = resp.json()
            await record_api_usage(db, self.provider_key, "/v1/orders", resp.status_code, latency, True)
            return GatewayResult(
                ok=True,
                provider_key=self.provider_key,
                gateway_order_id=data.get("id"),
                status="pending",
                amount=amount,
                currency_code=currency.upper(),
            )
        except Exception as exc:
            latency = int((time.perf_counter() - started) * 1000)
            await record_api_usage(db, self.provider_key, "/v1/orders", 0, latency, False, error_message=str(exc))
            return GatewayResult(
                ok=False,
                provider_key=self.provider_key,
                error_code="razorpay_network_error",
                error_message="Razorpay order request timed out.",
            )

    async def verify_payment(
        self,
        db: AsyncSession,
        *,
        gateway_session_id: str | None = None,
        gateway_order_id: str | None = None,
        gateway_payment_id: str | None = None,
        gateway_signature: str | None = None,
        expected_amount: Decimal | None = None,
        expected_currency: str | None = None,
    ) -> GatewayResult:
        s = get_settings()
        if gateway_signature and gateway_order_id and gateway_payment_id and s.RAZORPAY_KEY_SECRET:
            msg = f"{gateway_order_id}|{gateway_payment_id}".encode("utf-8")
            expected_sig = hmac.new(s.RAZORPAY_KEY_SECRET.encode("utf-8"), msg, hashlib.sha256).hexdigest()
            if not hmac.compare_digest(expected_sig, gateway_signature):
                return GatewayResult(
                    ok=False,
                    provider_key=self.provider_key,
                    error_code="invalid_signature",
                    error_message="Razorpay payment signature verification failed.",
                    status="failed",
                )
        res = await self.retrieve_payment_status(
            db,
            gateway_session_id=gateway_session_id,
            gateway_payment_id=gateway_payment_id,
            gateway_order_id=gateway_order_id,
        )
        if not res.ok:
            return res
        if expected_amount is not None and res.amount is not None and res.amount != expected_amount:
            return GatewayResult(
                ok=False,
                provider_key=self.provider_key,
                error_code="amount_mismatch",
                error_message="Razorpay verified amount does not match server order total.",
                status="failed",
            )
        if (
            expected_currency
            and res.currency_code
            and res.currency_code.upper() != expected_currency.upper()
        ):
            return GatewayResult(
                ok=False,
                provider_key=self.provider_key,
                error_code="currency_mismatch",
                error_message="Razorpay verified currency does not match order currency.",
                status="failed",
            )
        return res

    async def capture_payment(
        self,
        db: AsyncSession,
        *,
        gateway_payment_id: str,
        amount: Decimal,
        currency: str,
        idempotency_key: str,
    ) -> GatewayResult:
        if not self.is_configured:
            return GatewayResult(
                ok=False,
                provider_key=self.provider_key,
                error_code="provider_unconfigured",
                error_message="Razorpay credentials are not configured on the server.",
            )
        started = time.perf_counter()
        url = f"{self.base_url}/payments/{gateway_payment_id}/capture"
        payload = {"amount": to_minor_units(amount, currency), "currency": currency.upper()}
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(url, json=payload, auth=self._auth())
            latency = int((time.perf_counter() - started) * 1000)
            if resp.status_code >= 400:
                await record_api_usage(
                    db, self.provider_key, "/v1/payments/capture", resp.status_code, latency, False,
                    error_message=f"Razorpay HTTP {resp.status_code}",
                )
                return GatewayResult(
                    ok=False,
                    provider_key=self.provider_key,
                    error_code=f"razorpay_http_{resp.status_code}",
                    error_message="Razorpay capture rejected.",
                )
            data = resp.json()
            await record_api_usage(db, self.provider_key, "/v1/payments/capture", resp.status_code, latency, True)
            return GatewayResult(
                ok=True,
                provider_key=self.provider_key,
                gateway_payment_id=data.get("id"),
                status=self._normalize_status(data.get("status")),
                amount=amount,
                currency_code=currency.upper(),
            )
        except Exception as exc:
            latency = int((time.perf_counter() - started) * 1000)
            await record_api_usage(
                db, self.provider_key, "/v1/payments/capture", 0, latency, False, error_message=str(exc)
            )
            return GatewayResult(
                ok=False,
                provider_key=self.provider_key,
                error_code="razorpay_network_error",
                error_message="Razorpay capture timed out.",
            )

    async def refund_payment(
        self,
        db: AsyncSession,
        *,
        gateway_payment_id: str,
        amount: Decimal,
        currency: str,
        reason: str,
        idempotency_key: str,
    ) -> GatewayResult:
        if not self.is_configured:
            return GatewayResult(
                ok=False,
                provider_key=self.provider_key,
                error_code="provider_unconfigured",
                error_message="Razorpay credentials are not configured on the server.",
            )
        started = time.perf_counter()
        url = f"{self.base_url}/payments/{gateway_payment_id}/refund"
        payload = {
            "amount": to_minor_units(amount, currency),
            "speed": "normal",
            "notes": {"reason": reason[:200], "idempotency_key": idempotency_key},
        }
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(url, json=payload, auth=self._auth())
            latency = int((time.perf_counter() - started) * 1000)
            if resp.status_code >= 400:
                await record_api_usage(
                    db, self.provider_key, "/v1/payments/refund", resp.status_code, latency, False,
                    error_message=f"Razorpay HTTP {resp.status_code}",
                )
                return GatewayResult(
                    ok=False,
                    provider_key=self.provider_key,
                    error_code=f"razorpay_http_{resp.status_code}",
                    error_message="Razorpay refund rejected.",
                )
            data = resp.json()
            await record_api_usage(db, self.provider_key, "/v1/payments/refund", resp.status_code, latency, True)
            st = (data.get("status") or "").lower()
            mapped = "succeeded" if st == "processed" else ("failed" if st == "failed" else "refund_pending")
            return GatewayResult(
                ok=True,
                provider_key=self.provider_key,
                gateway_refund_id=data.get("id"),
                gateway_payment_id=gateway_payment_id,
                status=mapped,
                amount=amount,
                currency_code=currency.upper(),
            )
        except Exception as exc:
            latency = int((time.perf_counter() - started) * 1000)
            await record_api_usage(
                db, self.provider_key, "/v1/payments/refund", 0, latency, False, error_message=str(exc)
            )
            return GatewayResult(
                ok=False,
                provider_key=self.provider_key,
                error_code="razorpay_network_error",
                error_message="Razorpay refund timed out.",
            )

    def verify_webhook(self, raw_body: bytes, headers: dict[str, str]) -> VerifiedWebhookEvent:
        secret = get_settings().RAZORPAY_WEBHOOK_SECRET
        sig = headers.get("x-razorpay-signature") or headers.get("X-Razorpay-Signature") or ""
        event_id = headers.get("x-razorpay-event-id") or headers.get("X-Razorpay-Event-Id")
        if not secret or not sig:
            return VerifiedWebhookEvent(
                signature_valid=False,
                provider_key=self.provider_key,
                event_id=event_id,
                event_type="unknown",
                normalized_status=None,
                gateway_order_id=None,
                gateway_session_id=None,
                gateway_payment_id=None,
                gateway_refund_id=None,
                amount=None,
                currency_code=None,
                error_message="Missing Razorpay webhook secret or X-Razorpay-Signature header.",
            )
        expected = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
        if not hmac.compare_digest(expected, sig):
            return VerifiedWebhookEvent(
                signature_valid=False,
                provider_key=self.provider_key,
                event_id=event_id,
                event_type="unknown",
                normalized_status=None,
                gateway_order_id=None,
                gateway_session_id=None,
                gateway_payment_id=None,
                gateway_refund_id=None,
                amount=None,
                currency_code=None,
                error_message="Invalid Razorpay webhook HMAC signature.",
            )

        data = json.loads(raw_body.decode("utf-8"))
        event_type = str(data.get("event") or "unknown")
        payload = data.get("payload") or {}
        payment_entity = (payload.get("payment") or {}).get("entity") or {}
        refund_entity = (payload.get("refund") or {}).get("entity") or {}
        curr = (payment_entity.get("currency") or refund_entity.get("currency") or "INR").upper()
        amt_raw = refund_entity.get("amount") or payment_entity.get("amount")
        amt = from_minor_units(amt_raw, curr) if amt_raw is not None else None

        norm_status = None
        if event_type in {"payment.captured", "order.paid", "payment_link.paid"}:
            norm_status = "paid"
        elif event_type == "payment.authorized":
            norm_status = "authorized"
        elif event_type == "payment.failed":
            norm_status = "failed"
        elif event_type in {"refund.processed", "refund.created"}:
            norm_status = "refunded" if event_type == "refund.processed" else "refund_pending"

        derived_id = event_id or f"rzp:{event_type}:{payment_entity.get('id') or refund_entity.get('id') or ''}"
        return VerifiedWebhookEvent(
            signature_valid=True,
            provider_key=self.provider_key,
            event_id=derived_id,
            event_type=event_type,
            normalized_status=norm_status,
            gateway_order_id=payment_entity.get("order_id"),
            gateway_session_id=None,
            gateway_payment_id=payment_entity.get("id") or refund_entity.get("payment_id"),
            gateway_refund_id=refund_entity.get("id"),
            amount=amt,
            currency_code=curr,
            payload_summary=json.dumps({"event": event_type, "payment_id": payment_entity.get("id")})[:480],
        )

    async def retrieve_payment_status(
        self,
        db: AsyncSession,
        *,
        gateway_session_id: str | None = None,
        gateway_payment_id: str | None = None,
        gateway_order_id: str | None = None,
    ) -> GatewayResult:
        if not self.is_configured:
            return GatewayResult(
                ok=False,
                provider_key=self.provider_key,
                error_code="provider_unconfigured",
                error_message="Razorpay credentials are not configured on the server.",
            )
        if gateway_payment_id:
            path = f"/payments/{gateway_payment_id}"
        elif gateway_order_id:
            path = f"/orders/{gateway_order_id}"
        else:
            return GatewayResult(
                ok=False,
                provider_key=self.provider_key,
                error_code="missing_reference",
                error_message="Missing Razorpay order or payment identifier.",
            )
        started = time.perf_counter()
        url = f"{self.base_url}{path}"
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get(url, auth=self._auth())
            latency = int((time.perf_counter() - started) * 1000)
            if resp.status_code >= 400:
                await record_api_usage(
                    db, self.provider_key, path, resp.status_code, latency, False,
                    error_message=f"Razorpay HTTP {resp.status_code}",
                )
                return GatewayResult(
                    ok=False,
                    provider_key=self.provider_key,
                    error_code=f"razorpay_http_{resp.status_code}",
                    error_message="Failed to retrieve payment status from Razorpay.",
                )
            data = resp.json()
            await record_api_usage(db, self.provider_key, path, resp.status_code, latency, True)
            curr = (data.get("currency") or "INR").upper()
            amt_raw = data.get("amount") or data.get("amount_paid")
            amt = from_minor_units(amt_raw, curr) if amt_raw is not None else None
            return GatewayResult(
                ok=True,
                provider_key=self.provider_key,
                gateway_order_id=data.get("order_id") or (data.get("id") if gateway_order_id and not gateway_payment_id else None),
                gateway_payment_id=data.get("id") if gateway_payment_id else None,
                status=self._normalize_status(data.get("status")),
                amount=amt,
                currency_code=curr,
                payment_method_type=data.get("method"),
            )
        except Exception as exc:
            latency = int((time.perf_counter() - started) * 1000)
            await record_api_usage(db, self.provider_key, path, 0, latency, False, error_message=str(exc))
            return GatewayResult(
                ok=False,
                provider_key=self.provider_key,
                error_code="razorpay_network_error",
                error_message="Razorpay verification request timed out.",
            )


def get_payment_gateway(provider_key: str) -> PaymentGatewayAdapter:
    key = provider_key.strip().lower()
    if key == "stripe":
        return StripePaymentGateway()
    if key == "razorpay":
        return RazorpayPaymentGateway()
    raise ValueError(f"Unsupported payment gateway: {provider_key}")


def list_payment_gateways_status() -> list[dict[str, Any]]:
    s = get_settings()
    out: list[dict[str, Any]] = []
    for row in PAYMENT_GATEWAY_MATRIX:
        item = dict(row)
        if row["provider_key"] == "stripe":
            item["configured"] = bool(s.STRIPE_SECRET_KEY)
            item["webhook_secret_configured"] = bool(s.STRIPE_WEBHOOK_SECRET)
            item["environment"] = s.STRIPE_ENV
        elif row["provider_key"] == "razorpay":
            item["configured"] = bool(s.RAZORPAY_KEY_ID and s.RAZORPAY_KEY_SECRET)
            item["webhook_secret_configured"] = bool(s.RAZORPAY_WEBHOOK_SECRET)
            item["environment"] = s.RAZORPAY_ENV
        out.append(item)
    return out
