"""Phase 9 Checkout, Payments, Webhooks, Cancellations, Refunds & Invoices API Endpoints."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import HTMLResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import AuthContext, get_current_auth
from app.core.database import get_db
from app.core.rate_limit import rate_limit
from app.integrations.payment_providers import list_payment_gateways_status
from app.models.bookings import BookingRecord
from app.models.payments import (
    BookingStatusHistory,
    CancellationRequest,
    InvoiceRecord,
    Order,
    Payment,
    RefundRecord,
)
from app.schemas.payments import (
    CancelBookingIn,
    CheckoutInitIn,
    CheckoutRetryIn,
    PaymentVerifyIn,
    PrepareCheckoutIn,
    RefundRequestIn,
)
from app.services.booking_service import to_booking_out
from app.services.financial_service import evaluate_cancellation_eligibility, render_invoice_html
from app.services.payment_service import (
    initiate_checkout,
    load_checkout_context_for_booking,
    prepare_checkout_from_service,
    process_payment_webhook,
    request_booking_cancellation,
    request_refund_only,
    retry_checkout_order,
    serialize_order,
    serialize_payment,
    serialize_refund,
    verify_payment_status_service,
)

router = APIRouter(tags=["payments-checkout-financials"])


@router.get("/payments/gateways")
async def get_payment_gateway_capabilities():
    """Return safe, non-secret payment gateway capability & configuration status."""
    return {"gateways": list_payment_gateways_status()}


@router.post(
    "/bookings/prepare-checkout",
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit("checkout_prepare", max_requests=25, window_seconds=60))],
)
async def prepare_checkout_endpoint(
    payload: PrepareCheckoutIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    return await prepare_checkout_from_service(db, auth.user.id, payload)


@router.get("/checkout/booking/{booking_id}")
async def get_checkout_for_booking(
    booking_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    ctx = await load_checkout_context_for_booking(db, booking_id, auth.user.id)
    return {
        "eligible_for_checkout": ctx["eligible_for_checkout"],
        "ineligible_reason": ctx["ineligible_reason"],
        "booking": to_booking_out(ctx["booking"]),
        "order": ctx["order"],
        "payments": ctx["payments"],
        "gateways": ctx["gateways"],
    }


@router.post(
    "/checkout",
    dependencies=[Depends(rate_limit("checkout_init", max_requests=20, window_seconds=60))],
)
async def create_checkout(
    payload: CheckoutInitIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    return await initiate_checkout(db, auth.user, payload)


@router.get("/checkout/{order_id}")
async def get_checkout_order(
    order_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    order = (
        await db.execute(select(Order).where(Order.id == order_id, Order.user_id == auth.user.id))
    ).scalar_one_or_none()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    payments = (
        await db.execute(
            select(Payment).where(Payment.order_id == order.id).order_by(Payment.created_at.desc())
        )
    ).scalars().all()
    return {"order": serialize_order(order), "payments": [serialize_payment(p) for p in payments]}


@router.post(
    "/checkout/{order_id}/retry",
    dependencies=[Depends(rate_limit("checkout_init", max_requests=20, window_seconds=60))],
)
async def retry_checkout(
    order_id: uuid.UUID,
    payload: CheckoutRetryIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    return await retry_checkout_order(db, order_id, auth.user, payload)


@router.get("/payments")
async def list_my_payments(
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(
            select(Payment).where(Payment.user_id == auth.user.id).order_by(Payment.created_at.desc())
        )
    ).scalars().all()
    return {"payments": [serialize_payment(p) for p in rows]}


@router.get("/payments/{payment_id}")
async def get_my_payment(
    payment_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    p = (
        await db.execute(
            select(Payment).where(Payment.id == payment_id, Payment.user_id == auth.user.id)
        )
    ).scalar_one_or_none()
    if not p:
        raise HTTPException(status_code=404, detail="Payment record not found")
    return serialize_payment(p)


@router.post(
    "/payments/{payment_id}/verify",
    dependencies=[Depends(rate_limit("payment_verify", max_requests=30, window_seconds=60))],
)
async def verify_my_payment(
    payment_id: uuid.UUID,
    payload: PaymentVerifyIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    return await verify_payment_status_service(db, payment_id, auth.user, payload)


@router.post(
    "/webhooks/payments/{provider}",
    dependencies=[Depends(rate_limit("payment_webhooks", max_requests=120, window_seconds=60))],
)
async def payment_provider_webhook(
    provider: str,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    raw_body = await request.body()
    headers = {k: v for k, v in request.headers.items()}
    return await process_payment_webhook(db, provider, raw_body, headers)


@router.post(
    "/bookings/{booking_id}/cancel",
    dependencies=[Depends(rate_limit("booking_cancel", max_requests=20, window_seconds=60))],
)
async def cancel_booking_endpoint(
    booking_id: uuid.UUID,
    payload: CancelBookingIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    return await request_booking_cancellation(db, booking_id, auth.user, payload)


@router.post(
    "/bookings/{booking_id}/refund-request",
    dependencies=[Depends(rate_limit("booking_refund", max_requests=15, window_seconds=60))],
)
async def request_booking_refund(
    booking_id: uuid.UUID,
    payload: RefundRequestIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    return await request_refund_only(db, booking_id, auth.user, payload)


@router.get("/refunds")
async def list_my_refunds(
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(
            select(RefundRecord)
            .where(RefundRecord.user_id == auth.user.id)
            .order_by(RefundRecord.created_at.desc())
        )
    ).scalars().all()
    return {"refunds": [serialize_refund(r) for r in rows]}


@router.get("/refunds/{refund_id}")
async def get_my_refund(
    refund_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    r = (
        await db.execute(
            select(RefundRecord).where(
                RefundRecord.id == refund_id, RefundRecord.user_id == auth.user.id
            )
        )
    ).scalar_one_or_none()
    if not r:
        raise HTTPException(status_code=404, detail="Refund record not found")
    return serialize_refund(r)


@router.get("/invoices")
async def list_my_invoices(
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(
            select(InvoiceRecord)
            .where(InvoiceRecord.user_id == auth.user.id)
            .order_by(InvoiceRecord.issued_at.desc())
        )
    ).scalars().all()
    return {
        "invoices": [
            {
                "id": str(inv.id),
                "order_id": str(inv.order_id),
                "invoice_number": inv.invoice_number,
                "document_type": inv.document_type,
                "issuer_legal_name": inv.issuer_legal_name,
                "issuer_tax_id": inv.issuer_tax_id,
                "merchant_of_record": inv.merchant_of_record,
                "service_description": inv.service_description,
                "provider_name": inv.provider_name,
                "base_amount": float(inv.base_amount),
                "tax_amount": float(inv.tax_amount),
                "fee_amount": float(inv.fee_amount),
                "discount_amount": float(inv.discount_amount),
                "total_amount": float(inv.total_amount),
                "currency_code": inv.currency_code,
                "payment_status": inv.payment_status,
                "transaction_reference": inv.transaction_reference,
                "issued_at": inv.issued_at.isoformat(),
            }
            for inv in rows
        ]
    }


@router.get("/invoices/{invoice_id}/download")
async def download_my_invoice(
    invoice_id: uuid.UUID,
    format: str = Query(default="html", pattern="^(html|json)$"),
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    inv = (
        await db.execute(
            select(InvoiceRecord).where(
                InvoiceRecord.id == invoice_id, InvoiceRecord.user_id == auth.user.id
            )
        )
    ).scalar_one_or_none()
    if not inv:
        raise HTTPException(status_code=404, detail="Invoice or receipt not found")
    if format == "json":
        return {
            "id": str(inv.id),
            "invoice_number": inv.invoice_number,
            "document_type": inv.document_type,
            "issuer_legal_name": inv.issuer_legal_name,
            "issuer_tax_id": inv.issuer_tax_id,
            "merchant_of_record": inv.merchant_of_record,
            "customer_name": inv.customer_name,
            "customer_email": inv.customer_email,
            "service_description": inv.service_description,
            "provider_name": inv.provider_name,
            "base_amount": float(inv.base_amount),
            "tax_amount": float(inv.tax_amount),
            "fee_amount": float(inv.fee_amount),
            "discount_amount": float(inv.discount_amount),
            "total_amount": float(inv.total_amount),
            "currency_code": inv.currency_code,
            "payment_status": inv.payment_status,
            "transaction_reference": inv.transaction_reference,
            "issued_at": inv.issued_at.isoformat(),
        }
    html = render_invoice_html(inv)
    return HTMLResponse(
        content=html,
        headers={
            "Content-Disposition": f'attachment; filename="{inv.invoice_number}.html"',
            "Cache-Control": "no-store",
        },
    )


@router.get("/my-bookings/overview")
async def get_unified_my_bookings_overview(
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    """Unified Phase 8 + Phase 9 customer bookings, orders, payments, refunds, cancellations & receipts."""
    bookings = (
        await db.execute(
            select(BookingRecord)
            .where(BookingRecord.user_id == auth.user.id, BookingRecord.deleted_at.is_(None))
            .order_by(BookingRecord.created_at.desc())
        )
    ).scalars().all()
    orders = (
        await db.execute(
            select(Order).where(Order.user_id == auth.user.id).order_by(Order.created_at.desc())
        )
    ).scalars().all()
    payments = (
        await db.execute(
            select(Payment).where(Payment.user_id == auth.user.id).order_by(Payment.created_at.desc())
        )
    ).scalars().all()
    refunds = (
        await db.execute(
            select(RefundRecord)
            .where(RefundRecord.user_id == auth.user.id)
            .order_by(RefundRecord.created_at.desc())
        )
    ).scalars().all()
    invoices = (
        await db.execute(
            select(InvoiceRecord)
            .where(InvoiceRecord.user_id == auth.user.id)
            .order_by(InvoiceRecord.issued_at.desc())
        )
    ).scalars().all()
    cancellations = (
        await db.execute(
            select(CancellationRequest)
            .where(CancellationRequest.user_id == auth.user.id)
            .order_by(CancellationRequest.created_at.desc())
        )
    ).scalars().all()

    order_by_booking: dict[str, Order] = {}
    for o in orders:
        key = str(o.booking_record_id)
        if key not in order_by_booking:
            order_by_booking[key] = o

    inv_by_order = {str(inv.order_id): inv for inv in invoices}
    pay_by_order: dict[str, list[Payment]] = {}
    for p in payments:
        pay_by_order.setdefault(str(p.order_id), []).append(p)
    ref_by_order: dict[str, list[RefundRecord]] = {}
    for r in refunds:
        ref_by_order.setdefault(str(r.order_id), []).append(r)

    enriched = []
    for b in bookings:
        b_out = to_booking_out(b)
        ord_row = order_by_booking.get(str(b.id))
        oid = str(ord_row.id) if ord_row else None
        inv_row = inv_by_order.get(oid) if oid else None
        elig = evaluate_cancellation_eligibility(ord_row) if ord_row else None
        b_out["order"] = serialize_order(ord_row) if ord_row else None
        b_out["payments"] = [serialize_payment(p) for p in pay_by_order.get(oid, [])] if oid else []
        b_out["refunds"] = [serialize_refund(r) for r in ref_by_order.get(oid, [])] if oid else []
        b_out["invoice"] = (
            {
                "id": str(inv_row.id),
                "invoice_number": inv_row.invoice_number,
                "document_type": inv_row.document_type,
                "total_amount": float(inv_row.total_amount),
                "currency_code": inv_row.currency_code,
            }
            if inv_row
            else None
        )
        b_out["cancellation_eligibility"] = (
            {
                "eligibility_status": elig["eligibility_status"],
                "eligible_refund_amount": float(elig["eligible_refund_amount"]),
                "policy_note": elig["policy_note"],
            }
            if elig
            else None
        )
        enriched.append(b_out)

    history_rows = (
        await db.execute(
            select(BookingStatusHistory)
            .where(BookingStatusHistory.booking_record_id.in_([b.id for b in bookings]))
            .order_by(BookingStatusHistory.created_at.desc())
            .limit(100)
        )
        if bookings
        else None
    )

    return {
        "bookings": enriched,
        "refunds": [serialize_refund(r) for r in refunds],
        "cancellations": [
            {
                "id": str(c.id),
                "order_id": str(c.order_id),
                "booking_record_id": str(c.booking_record_id),
                "status": c.status,
                "eligibility_status": c.eligibility_status,
                "eligible_refund_amount": float(c.eligible_refund_amount),
                "currency_code": c.currency_code,
                "reason": c.reason,
                "review_note": c.review_note,
                "created_at": c.created_at.isoformat(),
            }
            for c in cancellations
        ],
        "history": [
            {
                "booking_record_id": str(h.booking_record_id),
                "from_status": h.from_status,
                "to_status": h.to_status,
                "actor_type": h.actor_type,
                "note": h.note,
                "created_at": h.created_at.isoformat(),
            }
            for h in (history_rows.scalars().all() if history_rows else [])
        ],
    }
