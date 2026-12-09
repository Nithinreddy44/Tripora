"""Phase 9 Payment Lifecycle, Checkout, Webhook Processing, Cancellation, Refund & Reconciliation Service."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.config import get_settings
from app.integrations.booking_providers import AmadeusTravelProvider
from app.integrations.payment_providers import (
    get_payment_gateway,
    list_payment_gateways_status,
)
from app.models.auth import User
from app.models.bookings import BookingRecord
from app.models.geography import Attraction, Destination
from app.models.payments import (
    BookingStatusHistory,
    CancellationRequest,
    InvoiceRecord,
    Order,
    OrderItem,
    Payment,
    PaymentAttempt,
    PaymentWebhookEvent,
    ReconciliationRecord,
    RefundRecord,
)
from app.schemas.payments import (
    AdminRefundActionIn,
    CancelBookingIn,
    CheckoutInitIn,
    CheckoutRetryIn,
    PaymentVerifyIn,
    PrepareCheckoutIn,
    RefundRequestIn,
)
from app.services.audit import write_audit_log
from app.services.financial_service import (
    compute_order_breakdown,
    create_or_update_invoice_for_order,
    evaluate_cancellation_eligibility,
    round_money,
)
from app.services.notification_service import notify_user, record_user_activity

# Explicit valid state transition map for Payment.status
_PAYMENT_TRANSITIONS: dict[str, set[str]] = {
    "created": {"pending", "processing", "authorized", "paid", "failed", "cancelled"},
    "pending": {"processing", "authorized", "paid", "failed", "cancelled"},
    "processing": {"authorized", "paid", "failed", "cancelled"},
    "authorized": {"paid", "failed", "cancelled"},
    "paid": {"refund_pending", "partially_refunded", "refunded"},
    "failed": {"pending", "processing", "cancelled"},
    "cancelled": set(),
    "refund_pending": {"partially_refunded", "refunded", "paid"},
    "partially_refunded": {"refund_pending", "refunded"},
    "refunded": set(),
}


def _can_transition_payment(current: str, target: str) -> bool:
    if current == target:
        return True
    return target in _PAYMENT_TRANSITIONS.get(current, set())


async def _append_history(
    db: AsyncSession,
    *,
    booking_record_id: uuid.UUID,
    order_id: uuid.UUID | None,
    from_status: str | None,
    to_status: str,
    actor_type: str,
    actor_id: uuid.UUID | None,
    note: str | None = None,
) -> None:
    db.add(
        BookingStatusHistory(
            booking_record_id=booking_record_id,
            order_id=order_id,
            from_status=from_status,
            to_status=to_status,
            actor_type=actor_type,
            actor_id=actor_id,
            note=note[:400] if note else None,
        )
    )


def serialize_order(order: Order) -> dict[str, Any]:
    return {
        "id": str(order.id),
        "order_number": order.order_number,
        "booking_record_id": str(order.booking_record_id),
        "trip_id": str(order.trip_id) if order.trip_id else None,
        "status": order.status,
        "payment_status": order.payment_status,
        "booking_status": order.booking_status,
        "fulfilment_model": order.fulfilment_model,
        "merchant_of_record": order.merchant_of_record,
        "provider_key": order.provider_key,
        "provider_name": order.provider_name,
        "service_category": order.service_category,
        "destination_slug": order.destination_slug,
        "destination_name": order.destination_name,
        "travel_start_date": order.travel_start_date.isoformat() if order.travel_start_date else None,
        "travel_end_date": order.travel_end_date.isoformat() if order.travel_end_date else None,
        "travelers_count": order.travelers_count,
        "breakdown": {
            "base_amount": float(order.base_amount),
            "taxes_amount": float(order.taxes_amount),
            "provider_fee_amount": float(order.provider_fee_amount),
            "platform_fee_amount": float(order.platform_fee_amount),
            "discount_amount": float(order.discount_amount),
            "total_amount": float(order.total_amount),
            "refunded_amount": float(order.refunded_amount),
            "currency_code": order.currency_code,
            "original_provider_amount": float(order.original_provider_amount)
            if order.original_provider_amount is not None
            else None,
            "original_provider_currency": order.original_provider_currency,
            "fx_rate_used": float(order.fx_rate_used) if order.fx_rate_used is not None else None,
            "fx_rate_source": order.fx_rate_source,
            "fx_rate_timestamp": order.fx_rate_timestamp.isoformat() if order.fx_rate_timestamp else None,
            "pricing_is_estimate": order.pricing_is_estimate,
        },
        "cancellation_policy": order.cancellation_policy,
        "is_refundable": order.is_refundable,
        "terms_accepted": order.terms_accepted,
        "offer_expires_at": order.offer_expires_at.isoformat() if order.offer_expires_at else None,
        "provider_booking_reference": order.provider_booking_reference,
        "failure_reason": order.failure_reason,
        "created_at": order.created_at.isoformat() if order.created_at else None,
        "updated_at": order.updated_at.isoformat() if order.updated_at else None,
    }


def serialize_payment(p: Payment) -> dict[str, Any]:
    return {
        "id": str(p.id),
        "order_id": str(p.order_id),
        "payment_gateway": p.payment_gateway,
        "status": p.status,
        "amount": float(p.amount),
        "currency_code": p.currency_code,
        "authorized_amount": float(p.authorized_amount) if p.authorized_amount is not None else None,
        "captured_amount": float(p.captured_amount) if p.captured_amount is not None else None,
        "gateway_order_id": p.gateway_order_id,
        "gateway_session_id": p.gateway_session_id,
        "gateway_payment_id": p.gateway_payment_id,
        "checkout_url": p.checkout_url,
        "payment_method_type": p.payment_method_type,
        "verified_at": p.verified_at.isoformat() if p.verified_at else None,
        "failure_code": p.failure_code,
        "failure_message": p.failure_message,
        "created_at": p.created_at.isoformat() if p.created_at else None,
    }


def serialize_refund(r: RefundRecord) -> dict[str, Any]:
    return {
        "id": str(r.id),
        "order_id": str(r.order_id),
        "payment_id": str(r.payment_id),
        "cancellation_request_id": str(r.cancellation_request_id) if r.cancellation_request_id else None,
        "payment_gateway": r.payment_gateway,
        "gateway_refund_id": r.gateway_refund_id,
        "refund_type": r.refund_type,
        "amount": float(r.amount),
        "currency_code": r.currency_code,
        "status": r.status,
        "reason": r.reason,
        "processed_at": r.processed_at.isoformat() if r.processed_at else None,
        "failure_message": r.failure_message,
        "created_at": r.created_at.isoformat() if r.created_at else None,
    }


async def _resolve_verified_offer_for_prepare(
    db: AsyncSession, payload: PrepareCheckoutIn
) -> dict[str, Any]:
    """Strictly resolve transactable service & authoritative price from backend/provider data."""
    pkey = payload.provider_key.strip().lower()
    if pkey in {"booking_partner", "expedia_rapid", "geoapify", "regional_transit"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="External referral and directory listings complete booking on the partner site, not via Tripora checkout.",
        )

    if pkey == "tripora_catalog":
        # Strictly verify priced attraction exists in catalog with non-zero verified fee
        try:
            attr_uuid = uuid.UUID(payload.service_id.replace("catalog-", ""))
        except ValueError:
            attr_uuid = None
        stmt = select(Attraction).where(Attraction.is_published.is_(True), Attraction.deleted_at.is_(None))
        if attr_uuid:
            stmt = stmt.where(Attraction.id == attr_uuid)
        else:
            stmt = stmt.where(Attraction.slug == payload.service_id)
        attr = (await db.execute(stmt)).scalar_one_or_none()
        if not attr or attr.estimated_entry_fee is None or attr.estimated_entry_fee <= Decimal("0"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="This catalog attraction is free or paid on-site; Tripora does not charge checkout fees for public monuments.",
            )
        dest = (
            await db.execute(select(Destination).where(Destination.id == attr.destination_id))
        ).scalar_one_or_none()
        return {
            "provider_key": "tripora_catalog",
            "provider_name": "Tripora Verified Experience Pass",
            "listing_id": str(attr.id),
            "title": attr.name,
            "destination_slug": dest.slug if dest else payload.destination_slug,
            "destination_name": dest.name if dest else None,
            "unit_amount": Decimal(str(attr.estimated_entry_fee)),
            "currency": attr.currency_code or "USD",
            "tax_amount": Decimal("0.00"),
            "cancellation_policy": "Free cancellation up to 48 hours before scheduled visit.",
            "is_refundable": True,
            "fulfilment_model": "external_inventory",
            "support_contact": attr.website_url or "support@tripora.travel",
        }

    if pkey == "amadeus":
        amadeus = AmadeusTravelProvider()
        if not amadeus.is_configured:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Amadeus live offer validation requires configured Amadeus credentials.",
            )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Live Amadeus offer re-validation must be invoked via an active priced booking record.",
        )

    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="Selected provider does not support direct Tripora checkout.",
    )


async def prepare_checkout_from_service(
    db: AsyncSession, user_id: uuid.UUID, payload: PrepareCheckoutIn
) -> dict[str, Any]:
    offer = await _resolve_verified_offer_for_prepare(db, payload)
    booking = BookingRecord(
        user_id=user_id,
        service_category=payload.service_category,
        provider_key=offer["provider_key"],
        provider_name=offer["provider_name"],
        provider_listing_id=offer["listing_id"],
        title=offer["title"],
        destination_slug=offer["destination_slug"],
        destination_name=offer["destination_name"],
        status="pending_payment",
        fulfilment_mode="direct_checkout",
        travelers_count=payload.travelers_count,
        booking_reference=f"TRP-BK-{uuid.uuid4().hex[:8].upper()}",
        cancellation_policy_summary=offer["cancellation_policy"],
        is_refundable=offer["is_refundable"],
        provider_support_contact=offer["support_contact"],
        check_in_date=payload.check_in_date,
        check_out_date=payload.check_out_date,
        amount=offer["unit_amount"] * payload.travelers_count,
        currency_code=offer["currency"],
        pricing_is_estimate=False,
    )
    db.add(booking)
    await db.flush()

    order = await get_or_create_order_for_booking(
        db,
        booking=booking,
        user_id=user_id,
        unit_amount=offer["unit_amount"],
        provider_currency=offer["currency"],
        tax_amount=offer["tax_amount"],
        target_currency=payload.target_currency,
    )
    await db.commit()
    return {
        "booking_id": str(booking.id),
        "checkout_path": f"/checkout/{booking.id}",
        "order": serialize_order(order),
    }


async def get_or_create_order_for_booking(
    db: AsyncSession,
    *,
    booking: BookingRecord,
    user_id: uuid.UUID,
    unit_amount: Decimal | None = None,
    provider_currency: str | None = None,
    tax_amount: Decimal | None = None,
    target_currency: str | None = None,
) -> Order:
    if booking.fulfilment_mode == "external_referral" or booking.provider_key in {
        "booking_partner",
        "expedia_rapid",
        "geoapify",
        "regional_transit",
    }:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Referral-only bookings cannot enter Tripora checkout; payment is handled directly by the external provider.",
        )

    if booking.fulfilment_mode == "manual_record":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This reservation was recorded after external purchase and does not require Tripora checkout.",
        )

    existing_order = (
        await db.execute(
            select(Order)
            .where(Order.booking_record_id == booking.id, Order.user_id == user_id)
            .order_by(Order.created_at.desc())
        )
    ).scalars().first()
    if existing_order:
        return existing_order

    if unit_amount is None:
        if booking.amount is None or booking.amount <= Decimal("0"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Booking does not have a verified server-side offer price for checkout.",
            )
        qty = max(1, booking.travelers_count or 1)
        unit_amount = round_money(Decimal(str(booking.amount)) / Decimal(str(qty)))
    curr = (provider_currency or booking.currency_code or "USD").upper()
    breakdown = await compute_order_breakdown(
        db,
        provider_unit_amount=unit_amount,
        quantity=max(1, booking.travelers_count or 1),
        provider_currency=curr,
        tax_amount_from_provider=tax_amount,
        target_currency=target_currency,
    )
    settings = get_settings()
    order = Order(
        order_number=f"TRP-ORD-{uuid.uuid4().hex[:8].upper()}",
        user_id=user_id,
        booking_record_id=booking.id,
        trip_id=booking.trip_id,
        status="pending_payment",
        payment_status="unpaid",
        booking_status="awaiting_payment",
        fulfilment_model="external_inventory" if booking.provider_key != "tripora_direct" else "tripora_mediated",
        merchant_of_record=f"{booking.provider_name} (via {settings.BUSINESS_LEGAL_NAME})",
        provider_key=booking.provider_key,
        provider_name=booking.provider_name,
        service_category=booking.service_category,
        destination_slug=booking.destination_slug,
        destination_name=booking.destination_name,
        travel_start_date=booking.check_in_date,
        travel_end_date=booking.check_out_date,
        travelers_count=max(1, booking.travelers_count or 1),
        base_amount=breakdown["base_amount"],
        taxes_amount=breakdown["taxes_amount"],
        provider_fee_amount=breakdown["provider_fee_amount"],
        platform_fee_amount=breakdown["platform_fee_amount"],
        discount_amount=breakdown["discount_amount"],
        total_amount=breakdown["total_amount"],
        refunded_amount=Decimal("0.00"),
        currency_code=breakdown["currency_code"],
        original_provider_amount=breakdown["original_provider_amount"],
        original_provider_currency=breakdown["original_provider_currency"],
        fx_rate_used=breakdown["fx_rate_used"],
        fx_rate_source=breakdown["fx_rate_source"],
        fx_rate_timestamp=breakdown["fx_rate_timestamp"],
        pricing_is_estimate=breakdown["pricing_is_estimate"],
        cancellation_policy=booking.cancellation_policy_summary or "Subject to provider cancellation policy.",
        is_refundable=booking.is_refundable,
        offer_expires_at=datetime.now(timezone.utc) + timedelta(minutes=30),
    )
    db.add(order)
    await db.flush()
    db.add(
        OrderItem(
            order_id=order.id,
            service_id=booking.provider_listing_id or str(booking.id),
            provider_key=booking.provider_key,
            title=booking.title,
            service_category=booking.service_category,
            quantity=order.travelers_count,
            unit_amount=unit_amount,
            tax_amount=breakdown["taxes_amount"],
            fee_amount=round_money(breakdown["provider_fee_amount"] + breakdown["platform_fee_amount"]),
            discount_amount=breakdown["discount_amount"],
            total_amount=breakdown["total_amount"],
            currency_code=breakdown["currency_code"],
        )
    )
    await _append_history(
        db,
        booking_record_id=booking.id,
        order_id=order.id,
        from_status=booking.status,
        to_status="pending_payment",
        actor_type="system",
        actor_id=user_id,
        note="Server-calculated order initialized for checkout.",
    )
    return order


async def load_checkout_context_for_booking(
    db: AsyncSession, booking_id: uuid.UUID, user_id: uuid.UUID
) -> dict[str, Any]:
    booking = (
        await db.execute(
            select(BookingRecord).where(
                BookingRecord.id == booking_id,
                BookingRecord.user_id == user_id,
                BookingRecord.deleted_at.is_(None),
            )
        )
    ).scalar_one_or_none()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking record not found.")

    gateways = list_payment_gateways_status()
    if booking.fulfilment_mode == "external_referral" or booking.provider_key in {
        "booking_partner",
        "expedia_rapid",
        "geoapify",
        "regional_transit",
    }:
        return {
            "eligible_for_checkout": False,
            "ineligible_reason": "External referral listing: complete payment directly on the official partner website. Tripora does not collect payment for referral-only listings.",
            "booking": booking,
            "order": None,
            "payments": [],
            "gateways": gateways,
        }
    if booking.fulfilment_mode == "manual_record":
        return {
            "eligible_for_checkout": False,
            "ineligible_reason": "User-recorded external reservation: already tracked without Tripora payment processing.",
            "booking": booking,
            "order": None,
            "payments": [],
            "gateways": gateways,
        }

    order = await get_or_create_order_for_booking(db, booking=booking, user_id=user_id)
    await db.commit()
    payments = (
        await db.execute(
            select(Payment).where(Payment.order_id == order.id).order_by(Payment.created_at.desc())
        )
    ).scalars().all()
    return {
        "eligible_for_checkout": True,
        "ineligible_reason": None,
        "booking": booking,
        "order": serialize_order(order),
        "payments": [serialize_payment(p) for p in payments],
        "gateways": gateways,
    }


async def initiate_checkout(
    db: AsyncSession, user: User, payload: CheckoutInitIn
) -> dict[str, Any]:
    if not payload.terms_accepted:
        raise HTTPException(
            status_code=400, detail="You must accept the booking and cancellation terms to proceed."
        )

    booking = (
        await db.execute(
            select(BookingRecord).where(
                BookingRecord.id == payload.booking_id,
                BookingRecord.user_id == user.id,
                BookingRecord.deleted_at.is_(None),
            )
        )
    ).scalar_one_or_none()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found or access denied.")

    order = await get_or_create_order_for_booking(
        db, booking=booking, user_id=user.id, target_currency=payload.return_currency
    )
    if order.offer_expires_at:
        exp = order.offer_expires_at
        if exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        if exp < datetime.now(timezone.utc) and order.payment_status == "unpaid":
            raise HTTPException(
                status_code=409,
                detail="Offer validity window expired. Please refresh the listing price before paying.",
            )

    if order.payment_status == "paid":
        raise HTTPException(status_code=409, detail="Order is already paid.")

    idem_key = payload.idempotency_key or f"chk:{order.id}:{payload.payment_gateway}"
    existing_payment = (
        await db.execute(select(Payment).where(Payment.idempotency_key == idem_key))
    ).scalar_one_or_none()
    if existing_payment and existing_payment.status in {"pending", "processing", "authorized", "paid"}:
        return {
            "idempotent_replay": True,
            "order": serialize_order(order),
            "payment": serialize_payment(existing_payment),
        }

    gateway = get_payment_gateway(payload.payment_gateway)
    if not gateway.is_configured:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"{gateway.display_name} credentials are not configured in this environment. No payment can be initiated.",
        )

    settings = get_settings()
    success_url = f"{settings.APP_URL}/checkout/{booking.id}?status=verifying&order_id={order.id}"
    cancel_url = f"{settings.APP_URL}/checkout/{booking.id}?status=cancelled&order_id={order.id}"

    gw_res = await gateway.create_checkout_session(
        db,
        order_number=order.order_number,
        order_id=str(order.id),
        amount=order.total_amount,
        currency=order.currency_code,
        description=f"{booking.title} ({order.provider_name})",
        customer_email=user.email,
        success_url=success_url,
        cancel_url=cancel_url,
        idempotency_key=idem_key,
    )

    payment = Payment(
        order_id=order.id,
        user_id=user.id,
        payment_gateway=payload.payment_gateway,
        status="pending" if gw_res.ok else "failed",
        amount=order.total_amount,
        currency_code=order.currency_code,
        gateway_order_id=gw_res.gateway_order_id,
        gateway_session_id=gw_res.gateway_session_id,
        gateway_payment_id=gw_res.gateway_payment_id,
        checkout_url=gw_res.checkout_url,
        idempotency_key=idem_key,
        failure_code=gw_res.error_code,
        failure_message=gw_res.error_message,
    )
    db.add(payment)
    await db.flush()
    db.add(
        PaymentAttempt(
            payment_id=payment.id,
            attempt_number=1,
            payment_gateway=payload.payment_gateway,
            status=payment.status,
            gateway_reference=gw_res.gateway_session_id or gw_res.gateway_order_id,
            idempotency_key=idem_key,
            error_message=gw_res.error_message,
        )
    )

    order.terms_accepted = True
    if gw_res.ok:
        order.payment_status = "pending"
        order.status = "pending_payment"
        await notify_user(
            db,
            user_id=user.id,
            kind="booking_checkout_initiated",
            title=f"Checkout initiated for {booking.title}",
            body=f"Order {order.order_number} for {order.currency_code} {order.total_amount:.2f} is awaiting gateway completion.",
            link_url=f"/checkout/{booking.id}",
        )
    else:
        order.payment_status = "failed"
        order.status = "payment_failed"
        order.failure_reason = gw_res.error_message
        await notify_user(
            db,
            user_id=user.id,
            kind="payment_failed",
            title=f"Payment initialization failed ({order.order_number})",
            body=gw_res.error_message or "Payment gateway unavailable.",
            link_url=f"/checkout/{booking.id}",
        )

    await _append_history(
        db,
        booking_record_id=booking.id,
        order_id=order.id,
        from_status=booking.status,
        to_status=order.status,
        actor_type="customer",
        actor_id=user.id,
        note=f"Checkout initiated via {gateway.display_name}.",
    )
    await write_audit_log(
        db,
        user.id,
        "payment.checkout_initiated",
        "order",
        str(order.id),
        metadata={"gateway": payload.payment_gateway, "ok": gw_res.ok},
    )
    await db.commit()
    return {
        "idempotent_replay": False,
        "order": serialize_order(order),
        "payment": serialize_payment(payment),
    }


async def retry_checkout_order(
    db: AsyncSession, order_id: uuid.UUID, user: User, payload: CheckoutRetryIn
) -> dict[str, Any]:
    order = (
        await db.execute(select(Order).where(Order.id == order_id, Order.user_id == user.id))
    ).scalar_one_or_none()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found.")
    if order.payment_status == "paid":
        raise HTTPException(status_code=409, detail="Paid orders cannot be retried.")
    if order.status not in {"payment_failed", "pending_payment", "draft"}:
        raise HTTPException(
            status_code=409, detail=f"Order in status '{order.status}' cannot be safely retried."
        )

    last_payment = (
        await db.execute(
            select(Payment).where(Payment.order_id == order.id).order_by(Payment.created_at.desc())
        )
    ).scalars().first()
    gw_name = payload.payment_gateway or (last_payment.payment_gateway if last_payment else "stripe")
    init_in = CheckoutInitIn(
        booking_id=order.booking_record_id,
        payment_gateway=gw_name,
        terms_accepted=payload.terms_accepted,
        idempotency_key=payload.idempotency_key or f"retry:{order.id}:{uuid.uuid4().hex[:8]}",
    )
    return await initiate_checkout(db, user, init_in)


async def _finalize_paid_order_and_confirm_inventory(
    db: AsyncSession,
    *,
    order: Order,
    payment: Payment,
    actor_type: str,
    actor_id: uuid.UUID | None,
    simulate_provider_booking_failure: bool = False,
) -> None:
    """Apply paid state, issue receipt/invoice, and honestly separate payment success from external booking confirmation."""
    booking = (
        await db.execute(select(BookingRecord).where(BookingRecord.id == order.booking_record_id))
    ).scalar_one_or_none()
    user = (
        await db.execute(
            select(User).where(User.id == order.user_id).options(selectinload(User.profile))
        )
    ).scalar_one_or_none()

    order.payment_status = "paid"
    if payment.captured_amount is None:
        payment.captured_amount = order.total_amount
    payment.verified_at = datetime.now(timezone.utc)

    if user and booking:
        existing_inv = (
            await db.execute(select(InvoiceRecord).where(InvoiceRecord.order_id == order.id))
        ).scalar_one_or_none()
        inv = create_or_update_invoice_for_order(
            order=order,
            payment=payment,
            user=user,
            service_title=booking.title,
            existing_invoice=existing_inv,
        )
        if not existing_inv:
            db.add(inv)
        await notify_user(
            db,
            user_id=order.user_id,
            kind="payment_succeeded",
            title=f"Payment received for {booking.title}",
            body=f"Payment verified ({order.currency_code} {order.total_amount:.2f}) for order {order.order_number}. Checking reservation confirmation.",
            link_url="/my-bookings",
        )

    # IMPORTANT: Payment success != booking confirmation for external inventory
    if simulate_provider_booking_failure:
        order.booking_status = "booking_failed"
        order.status = "refund_pending"
        order.failure_reason = "Provider inventory allocation failed after payment capture; automatic refund recovery queued."
        if booking:
            old_st = booking.status
            booking.status = "booking_failed"
            await _append_history(
                db,
                booking_record_id=booking.id,
                order_id=order.id,
                from_status=old_st,
                to_status="booking_failed",
                actor_type="provider",
                actor_id=actor_id,
                note=order.failure_reason,
            )
        # Create recovery RefundRecord automatically and attempt gateway refund if configured
        gateway = get_payment_gateway(payment.payment_gateway)
        ref = RefundRecord(
            order_id=order.id,
            payment_id=payment.id,
            user_id=order.user_id,
            payment_gateway=payment.payment_gateway,
            refund_type="full",
            amount=order.total_amount,
            currency_code=order.currency_code,
            status="refund_pending",
            reason="Automatic recovery refund: external booking confirmation failed after payment.",
            idempotency_key=f"auto-recovery:{payment.id}",
        )
        db.add(ref)
        if gateway.is_configured and payment.gateway_payment_id:
            gw_ref = await gateway.refund_payment(
                db,
                gateway_payment_id=payment.gateway_payment_id,
                amount=order.total_amount,
                currency=order.currency_code,
                reason=ref.reason or "Booking confirmation failed",
                idempotency_key=ref.idempotency_key or str(ref.id),
            )
            if gw_ref.ok:
                ref.gateway_refund_id = gw_ref.gateway_refund_id
                ref.status = gw_ref.status
                if gw_ref.status == "succeeded":
                    ref.processed_at = datetime.now(timezone.utc)
                    order.refunded_amount = order.total_amount
                    order.payment_status = "refunded"
                    order.status = "refunded"
                    payment.status = "refunded"
            else:
                ref.failure_message = gw_ref.error_message
        if user and booking:
            await notify_user(
                db,
                user_id=order.user_id,
                kind="booking_failed",
                title=f"Booking confirmation failed ({order.order_number}) — refund initiated",
                body="Your payment succeeded, but the provider could not confirm availability. Recovery refund tracking has been initiated.",
                link_url="/my-bookings",
            )
        return

    # Honest confirmation rule: confirm ONLY if fulfilment is Tripora-mediated OR an actual provider booking API returned a confirmed reference
    if order.fulfilment_model == "tripora_mediated":
        order.booking_status = "booking_confirmed"
        order.status = "booking_confirmed"
        order.provider_booking_reference = f"TRP-CONF-{order.order_number.replace('TRP-ORD-', '')}"
        if booking:
            old_st = booking.status
            booking.status = "provider_confirmed"
            booking.confirmation_reference = order.provider_booking_reference
            await _append_history(
                db,
                booking_record_id=booking.id,
                order_id=order.id,
                from_status=old_st,
                to_status="booking_confirmed",
                actor_type=actor_type,
                actor_id=actor_id,
                note="Direct booking confirmed cleanly.",
            )
        if user and booking:
            await notify_user(
                db,
                user_id=order.user_id,
                kind="booking_confirmed",
                title=f"Booking confirmed: {booking.title}",
                body=f"Reference {order.provider_booking_reference} confirmed. Your receipt is ready in My Bookings.",
                link_url="/my-bookings",
            )
    else:
        # External inventory awaits provider confirmation — NEVER fabricate provider confirmation
        order.booking_status = "booking_pending"
        order.status = "booking_pending"
        if booking:
            old_st = booking.status
            booking.status = "booking_pending"
            await _append_history(
                db,
                booking_record_id=booking.id,
                order_id=order.id,
                from_status=old_st,
                to_status="booking_pending",
                actor_type=actor_type,
                actor_id=actor_id,
                note="Payment verified; awaiting external provider reservation confirmation.",
            )
        if user and booking:
            await notify_user(
                db,
                user_id=order.user_id,
                kind="booking_delayed",
                title=f"Payment verified — confirming with {order.provider_name}",
                body=f"Your payment for {booking.title} is verified. Final supplier confirmation is pending.",
                link_url="/my-bookings",
            )


async def verify_payment_status_service(
    db: AsyncSession, payment_id: uuid.UUID, user: User, payload: PaymentVerifyIn
) -> dict[str, Any]:
    payment = (
        await db.execute(
            select(Payment).where(Payment.id == payment_id, Payment.user_id == user.id)
        )
    ).scalar_one_or_none()
    if not payment:
        raise HTTPException(status_code=404, detail="Payment record not found.")

    order = (
        await db.execute(select(Order).where(Order.id == payment.order_id, Order.user_id == user.id))
    ).scalar_one_or_none()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found.")

    gateway = get_payment_gateway(payment.payment_gateway)
    gw_res = await gateway.verify_payment(
        db,
        gateway_session_id=payload.gateway_session_id or payment.gateway_session_id,
        gateway_order_id=payload.gateway_order_id or payment.gateway_order_id,
        gateway_payment_id=payload.gateway_payment_id or payment.gateway_payment_id,
        gateway_signature=payload.gateway_signature,
        expected_amount=order.total_amount,
        expected_currency=order.currency_code,
    )
    if not gw_res.ok:
        if gw_res.error_code in {"amount_mismatch", "currency_mismatch", "invalid_signature"}:
            payment.status = "failed"
            payment.failure_code = gw_res.error_code
            payment.failure_message = gw_res.error_message
            order.payment_status = "failed"
            order.status = "payment_failed"
            order.failure_reason = gw_res.error_message
            await db.commit()
            raise HTTPException(status_code=400, detail=gw_res.error_message or "Verification mismatch")
        raise HTTPException(status_code=502, detail=gw_res.error_message or "Gateway verification unavailable")

    if not _can_transition_payment(payment.status, gw_res.status):
        raise HTTPException(
            status_code=409,
            detail=f"Invalid payment state transition from {payment.status} to {gw_res.status}.",
        )

    payment.status = gw_res.status
    if gw_res.gateway_payment_id:
        payment.gateway_payment_id = gw_res.gateway_payment_id
    if gw_res.payment_method_type:
        payment.payment_method_type = gw_res.payment_method_type

    if gw_res.status == "authorized":
        payment.authorized_amount = gw_res.amount or order.total_amount
        order.payment_status = "authorized"
        order.status = "payment_authorized"
    elif gw_res.status == "paid":
        await _finalize_paid_order_and_confirm_inventory(
            db,
            order=order,
            payment=payment,
            actor_type="customer",
            actor_id=user.id,
            simulate_provider_booking_failure=payload.simulate_provider_booking_failure,
        )
    elif gw_res.status == "failed":
        order.payment_status = "failed"
        order.status = "payment_failed"
        order.failure_reason = gw_res.error_message or "Gateway reported payment failure."
        await notify_user(
            db,
            user_id=user.id,
            kind="payment_failed",
            title=f"Payment failed ({order.order_number})",
            body=order.failure_reason,
            link_url=f"/checkout/{order.booking_record_id}",
        )

    await record_user_activity(
        db,
        user_id=user.id,
        activity_type="payment_verified",
        entity_type="order",
        title=f"Payment {payment.status}: {order.order_number}",
        entity_id=str(order.id),
    )
    await db.commit()
    return {"order": serialize_order(order), "payment": serialize_payment(payment)}


async def process_payment_webhook(
    db: AsyncSession, provider: str, raw_body: bytes, headers: dict[str, str]
) -> dict[str, Any]:
    try:
        gateway = get_payment_gateway(provider)
    except ValueError:
        raise HTTPException(status_code=404, detail="Unsupported payment provider.")

    verified = gateway.verify_webhook(raw_body, headers)
    if not verified.signature_valid:
        db.add(
            PaymentWebhookEvent(
                provider=provider,
                event_id=verified.event_id,
                event_type=verified.event_type,
                signature_valid=False,
                processing_status="rejected_invalid_signature",
                error_message=verified.error_message,
                processed_at=datetime.now(timezone.utc),
            )
        )
        await db.commit()
        raise HTTPException(status_code=401, detail=verified.error_message or "Invalid webhook signature.")

    # Replay / duplicate event deduplication
    if verified.event_id:
        existing_evt = (
            await db.execute(
                select(PaymentWebhookEvent).where(PaymentWebhookEvent.event_id == verified.event_id)
            )
        ).scalar_one_or_none()
        if existing_evt:
            return {
                "accepted": True,
                "duplicate": True,
                "event_id": verified.event_id,
                "processing_status": "ignored_duplicate",
            }

    evt_row = PaymentWebhookEvent(
        provider=provider,
        event_id=verified.event_id,
        event_type=verified.event_type,
        signature_valid=True,
        gateway_order_id=verified.gateway_order_id,
        gateway_payment_id=verified.gateway_payment_id,
        processing_status="received",
        payload_summary=verified.payload_summary,
    )
    db.add(evt_row)
    await db.flush()

    # Locate matching local Payment safely
    payment: Payment | None = None
    if verified.gateway_payment_id:
        payment = (
            await db.execute(
                select(Payment).where(Payment.gateway_payment_id == verified.gateway_payment_id)
            )
        ).scalar_one_or_none()
    if not payment and verified.gateway_session_id:
        payment = (
            await db.execute(
                select(Payment).where(Payment.gateway_session_id == verified.gateway_session_id)
            )
        ).scalar_one_or_none()
    if not payment and verified.gateway_order_id:
        payment = (
            await db.execute(
                select(Payment).where(Payment.gateway_order_id == verified.gateway_order_id)
            )
        ).scalar_one_or_none()

    if not payment:
        evt_row.processing_status = "ignored_unmatched"
        evt_row.processed_at = datetime.now(timezone.utc)
        await db.commit()
        return {"accepted": True, "duplicate": False, "processing_status": evt_row.processing_status}

    order = (await db.execute(select(Order).where(Order.id == payment.order_id))).scalar_one_or_none()
    if not order:
        evt_row.processing_status = "failed"
        evt_row.error_message = "Associated order missing"
        await db.commit()
        return {"accepted": True, "processing_status": "failed"}

    # Validate currency & amount on capture/paid webhooks
    target_status = verified.normalized_status
    if target_status in {"paid", "authorized"}:
        if (
            verified.currency_code
            and verified.currency_code.upper() != order.currency_code.upper()
        ):
            evt_row.processing_status = "failed"
            evt_row.error_message = "Webhook currency mismatch"
            await db.commit()
            return {"accepted": True, "processing_status": "failed"}
        if verified.amount is not None and verified.amount != order.total_amount:
            evt_row.processing_status = "failed"
            evt_row.error_message = "Webhook amount mismatch"
            await db.commit()
            return {"accepted": True, "processing_status": "failed"}

    if not target_status:
        evt_row.processing_status = "processed_noop"
        evt_row.processed_at = datetime.now(timezone.utc)
        await db.commit()
        return {"accepted": True, "processing_status": evt_row.processing_status}

    if not _can_transition_payment(payment.status, target_status):
        evt_row.processing_status = "ignored_out_of_order"
        evt_row.error_message = f"Transition {payment.status} -> {target_status} ignored safely."
        evt_row.processed_at = datetime.now(timezone.utc)
        await db.commit()
        return {"accepted": True, "processing_status": "ignored_out_of_order"}

    if verified.gateway_payment_id and not payment.gateway_payment_id:
        payment.gateway_payment_id = verified.gateway_payment_id

    payment.status = target_status
    if target_status == "authorized":
        payment.authorized_amount = verified.amount or order.total_amount
        order.payment_status = "authorized"
        order.status = "payment_authorized"
    elif target_status == "paid":
        await _finalize_paid_order_and_confirm_inventory(
            db, order=order, payment=payment, actor_type="webhook", actor_id=None
        )
    elif target_status == "failed":
        order.payment_status = "failed"
        order.status = "payment_failed"
        order.failure_reason = f"Webhook event {verified.event_type}"
    elif target_status in {"refunded", "refund_pending"}:
        if verified.amount is not None:
            order.refunded_amount = min(order.total_amount, order.refunded_amount + verified.amount)
        is_full = order.refunded_amount >= order.total_amount
        order.payment_status = "refunded" if is_full else ("partially_refunded" if order.refunded_amount > 0 else "refund_pending")
        order.status = order.payment_status
        payment.status = order.payment_status
        # Sync existing refund record if present
        if verified.gateway_refund_id:
            ref = (
                await db.execute(
                    select(RefundRecord).where(
                        RefundRecord.order_id == order.id,
                    ).order_by(RefundRecord.created_at.desc())
                )
            ).scalars().first()
            if ref:
                ref.gateway_refund_id = verified.gateway_refund_id
                ref.status = "succeeded" if target_status == "refunded" else "refund_pending"
                if ref.status == "succeeded":
                    ref.processed_at = datetime.now(timezone.utc)
        await notify_user(
            db,
            user_id=order.user_id,
            kind="refund_completed" if target_status == "refunded" else "refund_initiated",
            title=f"Refund update for {order.order_number}",
            body=f"Refund status is now {order.payment_status}.",
            link_url="/my-bookings",
        )

    evt_row.processing_status = "processed"
    evt_row.processed_at = datetime.now(timezone.utc)
    await db.commit()
    return {
        "accepted": True,
        "duplicate": False,
        "event_id": verified.event_id,
        "processing_status": "processed",
        "order_status": order.status,
    }


async def request_booking_cancellation(
    db: AsyncSession, booking_id: uuid.UUID, user: User, payload: CancelBookingIn
) -> dict[str, Any]:
    booking = (
        await db.execute(
            select(BookingRecord).where(
                BookingRecord.id == booking_id,
                BookingRecord.user_id == user.id,
                BookingRecord.deleted_at.is_(None),
            )
        )
    ).scalar_one_or_none()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found.")
    if booking.status == "cancelled":
        raise HTTPException(status_code=409, detail="Booking is already cancelled.")

    order = (
        await db.execute(
            select(Order).where(Order.booking_record_id == booking.id).order_by(Order.created_at.desc())
        )
    ).scalars().first()

    # If external referral / unpaid draft -> cancel directly cleanly
    if not order or order.payment_status in {"unpaid", "failed"}:
        old_st = booking.status
        booking.status = "cancelled"
        if order:
            order.status = "cancelled"
            order.booking_status = "cancelled"
        await _append_history(
            db,
            booking_record_id=booking.id,
            order_id=order.id if order else None,
            from_status=old_st,
            to_status="cancelled",
            actor_type="customer",
            actor_id=user.id,
            note=f"Cancelled by customer before capture: {payload.reason}",
        )
        await db.commit()
        return {"booking_status": "cancelled", "cancellation_request": None, "refund": None}

    elig = evaluate_cancellation_eligibility(order)
    cancel_req = CancellationRequest(
        order_id=order.id,
        booking_record_id=booking.id,
        user_id=user.id,
        status="requested",
        reason=payload.reason,
        eligibility_status=elig["eligibility_status"],
        eligible_refund_amount=elig["eligible_refund_amount"],
        currency_code=order.currency_code,
        policy_snapshot=elig["policy_note"],
    )
    db.add(cancel_req)
    await db.flush()

    old_st = booking.status
    booking.status = "cancellation_requested"
    order.status = "cancellation_requested"
    order.booking_status = "cancellation_requested"
    await _append_history(
        db,
        booking_record_id=booking.id,
        order_id=order.id,
        from_status=old_st,
        to_status="cancellation_requested",
        actor_type="customer",
        actor_id=user.id,
        note=f"Cancellation requested ({elig['eligibility_status']}): {payload.reason}",
    )

    refund_rec: RefundRecord | None = None
    if payload.request_refund and elig["eligible_refund_amount"] > Decimal("0.00"):
        last_paid = (
            await db.execute(
                select(Payment).where(
                    Payment.order_id == order.id,
                    Payment.status.in_(["paid", "authorized", "partially_refunded"]),
                ).order_by(Payment.created_at.desc())
            )
        ).scalars().first()
        if last_paid:
            refund_rec = RefundRecord(
                order_id=order.id,
                payment_id=last_paid.id,
                cancellation_request_id=cancel_req.id,
                user_id=user.id,
                payment_gateway=last_paid.payment_gateway,
                refund_type=elig["refund_type"],
                amount=elig["eligible_refund_amount"],
                currency_code=order.currency_code,
                status="requested",
                reason=payload.reason,
                idempotency_key=f"refreq:{cancel_req.id}",
            )
            db.add(refund_rec)

    await notify_user(
        db,
        user_id=user.id,
        kind="cancellation_requested",
        title=f"Cancellation request received ({order.order_number})",
        body=f"Eligibility: {elig['eligibility_status']}. {elig['policy_note']}",
        link_url="/my-bookings",
    )
    await write_audit_log(
        db, user.id, "booking.cancellation_requested", "booking", str(booking.id)
    )
    await db.commit()
    return {
        "booking_status": booking.status,
        "eligibility": elig,
        "cancellation_request_id": str(cancel_req.id),
        "refund": serialize_refund(refund_rec) if refund_rec else None,
    }


async def request_refund_only(
    db: AsyncSession, booking_id: uuid.UUID, user: User, payload: RefundRequestIn
) -> dict[str, Any]:
    booking = (
        await db.execute(
            select(BookingRecord).where(
                BookingRecord.id == booking_id,
                BookingRecord.user_id == user.id,
                BookingRecord.deleted_at.is_(None),
            )
        )
    ).scalar_one_or_none()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found.")
    order = (
        await db.execute(
            select(Order).where(Order.booking_record_id == booking.id).order_by(Order.created_at.desc())
        )
    ).scalar_one_or_none()
    if not order or order.payment_status not in {"paid", "partially_refunded"}:
        raise HTTPException(status_code=400, detail="No captured payment eligible for refund on this booking.")

    elig = evaluate_cancellation_eligibility(order)
    if elig["eligible_refund_amount"] <= Decimal("0.00"):
        raise HTTPException(status_code=400, detail=elig["policy_note"])

    req_amt = round_money(payload.requested_amount or elig["eligible_refund_amount"])
    if req_amt > elig["eligible_refund_amount"]:
        raise HTTPException(
            status_code=400,
            detail=f"Requested amount exceeds policy maximum ({order.currency_code} {elig['eligible_refund_amount']:.2f}).",
        )

    payment = (
        await db.execute(
            select(Payment)
            .where(Payment.order_id == order.id, Payment.status.in_(["paid", "partially_refunded"]))
            .order_by(Payment.created_at.desc())
        )
    ).scalars().first()
    if not payment:
        raise HTTPException(status_code=400, detail="Captured payment transaction not found.")

    rtype = "full" if (order.refunded_amount + req_amt) >= order.total_amount else "partial"
    refund_rec = RefundRecord(
        order_id=order.id,
        payment_id=payment.id,
        user_id=user.id,
        payment_gateway=payment.payment_gateway,
        refund_type=rtype,
        amount=req_amt,
        currency_code=order.currency_code,
        status="requested",
        reason=payload.reason,
        idempotency_key=f"ref-manual:{order.id}:{uuid.uuid4().hex[:8]}",
    )
    db.add(refund_rec)
    await notify_user(
        db,
        user_id=user.id,
        kind="refund_initiated",
        title=f"Refund request logged ({order.order_number})",
        body=f"Request for {order.currency_code} {req_amt:.2f} submitted for authorization review.",
        link_url="/my-bookings",
    )
    await db.commit()
    return {"refund": serialize_refund(refund_rec), "eligibility": elig}


async def admin_process_refund_service(
    db: AsyncSession, refund_id: uuid.UUID, admin_user: User, payload: AdminRefundActionIn
) -> dict[str, Any]:
    ref = (await db.execute(select(RefundRecord).where(RefundRecord.id == refund_id))).scalar_one_or_none()
    if not ref:
        raise HTTPException(status_code=404, detail="Refund request not found.")
    if ref.status == "succeeded":
        raise HTTPException(status_code=409, detail="Refund already succeeded.")

    order = (await db.execute(select(Order).where(Order.id == ref.order_id))).scalar_one_or_none()
    payment = (await db.execute(select(Payment).where(Payment.id == ref.payment_id))).scalar_one_or_none()
    booking = (
        await db.execute(select(BookingRecord).where(BookingRecord.id == order.booking_record_id))
        if order
        else None
    )
    booking_row = booking.scalar_one_or_none() if booking else None

    if ref.cancellation_request_id:
        creq = (
            await db.execute(
                select(CancellationRequest).where(CancellationRequest.id == ref.cancellation_request_id)
            )
        ).scalar_one_or_none()
        if creq:
            creq.status = "approved" if payload.approve else "rejected"
            creq.reviewed_by_id = admin_user.id
            creq.review_note = payload.review_note
            creq.reviewed_at = datetime.now(timezone.utc)

    if not payload.approve:
        ref.status = "failed"
        ref.failure_message = f"Declined by admin: {payload.review_note}"
        await notify_user(
            db,
            user_id=ref.user_id,
            kind="refund_failed",
            title=f"Refund request declined ({order.order_number if order else ''})",
            body=payload.review_note,
            link_url="/my-bookings",
        )
        await db.commit()
        return {"refund": serialize_refund(ref)}

    if not order or not payment:
        raise HTTPException(status_code=404, detail="Associated order or payment missing.")

    target_amt = round_money(payload.refund_amount or ref.amount)
    max_remaining = round_money(max(Decimal("0.00"), order.total_amount - order.refunded_amount))
    if target_amt > max_remaining:
        raise HTTPException(status_code=400, detail="Refund exceeds remaining captured balance.")

    gateway = get_payment_gateway(ref.payment_gateway)
    if not gateway.is_configured or not payment.gateway_payment_id:
        raise HTTPException(
            status_code=503,
            detail="Payment gateway credentials or gateway_payment_id missing; cannot execute remote refund.",
        )

    gw_res = await gateway.refund_payment(
        db,
        gateway_payment_id=payment.gateway_payment_id,
        amount=target_amt,
        currency=ref.currency_code,
        reason=payload.review_note,
        idempotency_key=ref.idempotency_key or str(ref.id),
    )
    if not gw_res.ok:
        ref.status = "failed"
        ref.failure_message = gw_res.error_message
        await notify_user(
            db,
            user_id=ref.user_id,
            kind="refund_failed",
            title=f"Refund gateway failure ({order.order_number})",
            body=gw_res.error_message or "Gateway rejected refund.",
            link_url="/my-bookings",
        )
        await db.commit()
        raise HTTPException(status_code=502, detail=gw_res.error_message or "Gateway refund failed.")

    ref.amount = target_amt
    ref.refund_type = "full" if (order.refunded_amount + target_amt) >= order.total_amount else "partial"
    ref.gateway_refund_id = gw_res.gateway_refund_id
    ref.status = gw_res.status

    if gw_res.status == "succeeded":
        ref.processed_at = datetime.now(timezone.utc)
        order.refunded_amount = round_money(order.refunded_amount + target_amt)
        is_full = order.refunded_amount >= order.total_amount
        order.payment_status = "refunded" if is_full else "partially_refunded"
        order.status = order.payment_status
        payment.status = order.payment_status
        if booking_row and is_full:
            old_st = booking_row.status
            booking_row.status = "cancelled"
            order.booking_status = "cancelled"
            await _append_history(
                db,
                booking_record_id=booking_row.id,
                order_id=order.id,
                from_status=old_st,
                to_status="cancelled",
                actor_type="admin",
                actor_id=admin_user.id,
                note=f"Refund processed ({order.currency_code} {target_amt:.2f}).",
            )
    else:
        order.status = "refund_pending"
        order.payment_status = "refund_pending"

    await notify_user(
        db,
        user_id=ref.user_id,
        kind="refund_completed" if ref.status == "succeeded" else "refund_initiated",
        title=f"Refund {ref.status}: {order.order_number}",
        body=f"{order.currency_code} {target_amt:.2f} refund is {ref.status}. Gateway timelines may apply.",
        link_url="/my-bookings",
    )
    await write_audit_log(
        db,
        admin_user.id,
        "admin.refund_processed",
        "refund",
        str(ref.id),
        metadata={"amount": float(target_amt), "status": ref.status},
    )
    await db.commit()
    return {"refund": serialize_refund(ref), "order": serialize_order(order)}


async def reconcile_payment_with_gateway(
    db: AsyncSession, payment_id: uuid.UUID, admin_user: User
) -> dict[str, Any]:
    payment = (await db.execute(select(Payment).where(Payment.id == payment_id))).scalar_one_or_none()
    if not payment:
        raise HTTPException(status_code=404, detail="Payment not found.")

    gw = get_payment_gateway(payment.payment_gateway)
    gw_res = await gw.retrieve_payment_status(
        db,
        gateway_session_id=payment.gateway_session_id,
        gateway_payment_id=payment.gateway_payment_id,
        gateway_order_id=payment.gateway_order_id,
    )
    if not gw_res.ok:
        rec = ReconciliationRecord(
            order_id=payment.order_id,
            payment_id=payment.id,
            payment_gateway=payment.payment_gateway,
            gateway_payment_id=payment.gateway_payment_id,
            local_status=payment.status,
            gateway_status=None,
            local_amount=payment.amount,
            gateway_amount=None,
            currency_code=payment.currency_code,
            reconciliation_status="gateway_error",
            discrepancy_note=gw_res.error_message,
            checked_by_id=admin_user.id,
            checked_at=datetime.now(timezone.utc),
        )
        db.add(rec)
        await db.commit()
        return {"reconciliation_status": "gateway_error", "note": gw_res.error_message}

    status_matches = (gw_res.status == payment.status) or (
        payment.status in {"refunded", "partially_refunded"} and gw_res.status == "paid"
    )
    amt_matches = gw_res.amount is None or gw_res.amount == payment.amount
    r_status = "matched" if (status_matches and amt_matches) else "mismatch"
    rec = ReconciliationRecord(
        order_id=payment.order_id,
        payment_id=payment.id,
        payment_gateway=payment.payment_gateway,
        gateway_payment_id=gw_res.gateway_payment_id or payment.gateway_payment_id,
        local_status=payment.status,
        gateway_status=gw_res.status,
        local_amount=payment.amount,
        gateway_amount=gw_res.amount,
        currency_code=gw_res.currency_code or payment.currency_code,
        reconciliation_status=r_status,
        discrepancy_note=None if r_status == "matched" else f"Local ({payment.status}) vs Gateway ({gw_res.status})",
        checked_by_id=admin_user.id,
        checked_at=datetime.now(timezone.utc),
    )
    db.add(rec)
    await db.commit()
    return {
        "reconciliation_status": r_status,
        "local_status": payment.status,
        "gateway_status": gw_res.status,
        "local_amount": float(payment.amount),
        "gateway_amount": float(gw_res.amount) if gw_res.amount is not None else None,
        "discrepancy_note": rec.discrepancy_note,
    }
