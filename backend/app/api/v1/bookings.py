"""Phase 8 Stays, Flights, Transport, Activities, Comparison, Redirects & Booking Ledger APIs."""

import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import AuthContext, get_current_auth, get_optional_auth
from app.core.database import get_db
from app.core.rate_limit import rate_limit
from app.models.bookings import BookingRecord
from app.models.payments import (
    BookingStatusHistory,
    CancellationRequest,
    InvoiceRecord,
    Order,
    Payment,
    RefundRecord,
)
from app.schemas.bookings import (
    ActivitiesSearchIn,
    BookingAttachTripIn,
    BookingPatchIn,
    BookingRedirectIn,
    FlightsSearchIn,
    ManualBookingIn,
    ServicesCompareIn,
    ServiceSearchResponse,
    StaysSearchIn,
    TransportSearchIn,
)
from app.services.booking_service import (
    attach_booking_to_trip_budget,
    compare_services,
    create_manual_booking,
    get_booking_provider_matrix,
    record_redirect_and_validate,
    search_activities,
    search_flights,
    search_stays,
    search_transport,
    to_booking_out,
    update_booking_record,
)
from app.services.financial_service import evaluate_cancellation_eligibility
from app.services.payment_service import serialize_order, serialize_payment, serialize_refund

router = APIRouter(tags=["travel-services-and-bookings"])


@router.post(
    "/stays/search",
    response_model=ServiceSearchResponse,
    dependencies=[Depends(rate_limit("services_search", max_requests=45, window_seconds=60))],
)
async def search_stays_endpoint(
    payload: StaysSearchIn,
    auth: AuthContext | None = Depends(get_optional_auth),
    db: AsyncSession = Depends(get_db),
):
    return await search_stays(db, payload, auth.user.id if auth else None)


@router.get("/stays/{listing_id}")
async def get_stay_listing(
    listing_id: str,
    destination_slug: str = Query(default="rameswaram-india", min_length=1, max_length=120),
    currency: str = Query(default="USD", min_length=3, max_length=3, pattern="^[A-Za-z]{3}$"),
    db: AsyncSession = Depends(get_db),
):
    res = await search_stays(
        db,
        StaysSearchIn(destination_slug=destination_slug, currency=currency, limit=50),
    )
    match = next((it for it in res.items if it.id == listing_id or it.provider_listing_id == listing_id), None)
    if not match:
        raise HTTPException(
            status_code=404,
            detail="Listing expired or unavailable from connected stay providers.",
        )
    return {"listing": match, "pricing_disclaimer": res.pricing_disclaimer}


@router.post(
    "/flights/search",
    response_model=ServiceSearchResponse,
    dependencies=[Depends(rate_limit("services_search", max_requests=45, window_seconds=60))],
)
async def search_flights_endpoint(
    payload: FlightsSearchIn,
    auth: AuthContext | None = Depends(get_optional_auth),
    db: AsyncSession = Depends(get_db),
):
    return await search_flights(db, payload, auth.user.id if auth else None)


@router.post(
    "/transport/search",
    response_model=ServiceSearchResponse,
    dependencies=[Depends(rate_limit("services_search", max_requests=45, window_seconds=60))],
)
async def search_transport_endpoint(
    payload: TransportSearchIn,
    auth: AuthContext | None = Depends(get_optional_auth),
    db: AsyncSession = Depends(get_db),
):
    return await search_transport(db, payload, auth.user.id if auth else None)


@router.post(
    "/activities/search",
    response_model=ServiceSearchResponse,
    dependencies=[Depends(rate_limit("services_search", max_requests=45, window_seconds=60))],
)
async def search_activities_endpoint(
    payload: ActivitiesSearchIn,
    auth: AuthContext | None = Depends(get_optional_auth),
    db: AsyncSession = Depends(get_db),
):
    return await search_activities(db, payload, auth.user.id if auth else None)


@router.get("/activities/{activity_id}")
async def get_activity_detail_service(
    activity_id: str,
    currency: str = Query(default="USD", min_length=3, max_length=3, pattern="^[A-Za-z]{3}$"),
    db: AsyncSession = Depends(get_db),
):
    res = await search_activities(db, ActivitiesSearchIn(currency=currency, limit=60))
    match = next(
        (it for it in res.items if it.id == activity_id or it.provider_listing_id == activity_id),
        None,
    )
    if not match:
        raise HTTPException(status_code=404, detail="Activity listing not found")
    return {"activity": match, "pricing_disclaimer": res.pricing_disclaimer}


@router.post("/services/compare")
async def compare_travel_services(
    payload: ServicesCompareIn,
    db: AsyncSession = Depends(get_db),
):
    return await compare_services(db, payload)


@router.post(
    "/bookings/redirect",
    dependencies=[Depends(rate_limit("bookings_write", max_requests=30, window_seconds=60))],
)
async def record_booking_redirect(
    payload: BookingRedirectIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    return await record_redirect_and_validate(db, auth.user.id, payload)


@router.get("/bookings")
async def list_my_bookings(
    status_filter: str | None = Query(default=None, alias="status", max_length=40),
    service_category: str | None = Query(default=None, max_length=40),
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(BookingRecord)
        .where(BookingRecord.user_id == auth.user.id, BookingRecord.deleted_at.is_(None))
        .order_by(BookingRecord.created_at.desc())
    )
    if status_filter:
        stmt = stmt.where(BookingRecord.status == status_filter)
    if service_category:
        stmt = stmt.where(BookingRecord.service_category == service_category)
    rows = (await db.execute(stmt)).scalars().all()
    return {"bookings": [to_booking_out(r) for r in rows]}


@router.post(
    "/bookings/manual",
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit("bookings_write", max_requests=30, window_seconds=60))],
)
async def create_manual_booking_endpoint(
    payload: ManualBookingIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    return await create_manual_booking(db, auth.user.id, payload)


@router.get("/bookings/{booking_id}")
async def get_my_booking(
    booking_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    rec = (
        await db.execute(
            select(BookingRecord).where(
                BookingRecord.id == booking_id,
                BookingRecord.user_id == auth.user.id,
                BookingRecord.deleted_at.is_(None),
            )
        )
    ).scalar_one_or_none()
    if not rec:
        raise HTTPException(status_code=404, detail="Booking record not found")
    out = to_booking_out(rec)
    order = (
        await db.execute(
            select(Order).where(Order.booking_record_id == rec.id).order_by(Order.created_at.desc())
        )
    ).scalars().first()
    if order:
        pays = (
            await db.execute(
                select(Payment).where(Payment.order_id == order.id).order_by(Payment.created_at.desc())
            )
        ).scalars().all()
        refs = (
            await db.execute(
                select(RefundRecord)
                .where(RefundRecord.order_id == order.id)
                .order_by(RefundRecord.created_at.desc())
            )
        ).scalars().all()
        creqs = (
            await db.execute(
                select(CancellationRequest)
                .where(CancellationRequest.order_id == order.id)
                .order_by(CancellationRequest.created_at.desc())
            )
        ).scalars().all()
        inv = (
            await db.execute(select(InvoiceRecord).where(InvoiceRecord.order_id == order.id))
        ).scalar_one_or_none()
        hist = (
            await db.execute(
                select(BookingStatusHistory)
                .where(BookingStatusHistory.booking_record_id == rec.id)
                .order_by(BookingStatusHistory.created_at.desc())
            )
        ).scalars().all()
        elig = evaluate_cancellation_eligibility(order)
        out["order"] = serialize_order(order)
        out["payments"] = [serialize_payment(p) for p in pays]
        out["refunds"] = [serialize_refund(r) for r in refs]
        out["cancellations"] = [
            {
                "id": str(c.id),
                "status": c.status,
                "eligibility_status": c.eligibility_status,
                "eligible_refund_amount": float(c.eligible_refund_amount),
                "reason": c.reason,
                "review_note": c.review_note,
                "created_at": c.created_at.isoformat(),
            }
            for c in creqs
        ]
        out["invoice"] = (
            {
                "id": str(inv.id),
                "invoice_number": inv.invoice_number,
                "document_type": inv.document_type,
                "total_amount": float(inv.total_amount),
                "currency_code": inv.currency_code,
            }
            if inv
            else None
        )
        out["cancellation_eligibility"] = {
            "eligibility_status": elig["eligibility_status"],
            "eligible_refund_amount": float(elig["eligible_refund_amount"]),
            "policy_note": elig["policy_note"],
        }
        out["history"] = [
            {
                "from_status": h.from_status,
                "to_status": h.to_status,
                "actor_type": h.actor_type,
                "note": h.note,
                "created_at": h.created_at.isoformat(),
            }
            for h in hist
        ]
    else:
        out["order"] = None
        out["payments"] = []
        out["refunds"] = []
        out["cancellations"] = []
        out["invoice"] = None
        out["history"] = []
    return out


@router.patch("/bookings/{booking_id}")
async def patch_my_booking(
    booking_id: uuid.UUID,
    payload: BookingPatchIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    return await update_booking_record(db, booking_id, auth.user.id, payload)


@router.delete("/bookings/{booking_id}")
async def delete_my_booking(
    booking_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    from datetime import datetime, timezone

    rec = (
        await db.execute(
            select(BookingRecord).where(
                BookingRecord.id == booking_id,
                BookingRecord.user_id == auth.user.id,
                BookingRecord.deleted_at.is_(None),
            )
        )
    ).scalar_one_or_none()
    if not rec:
        raise HTTPException(status_code=404, detail="Booking record not found")
    rec.deleted_at = datetime.now(timezone.utc)
    await db.commit()
    return {"deleted": True}


@router.post("/bookings/{booking_id}/attach-to-trip")
async def attach_booking_to_trip_endpoint(
    booking_id: uuid.UUID,
    payload: BookingAttachTripIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    return await attach_booking_to_trip_budget(db, booking_id, auth.user.id, payload)


@router.get("/providers/status")
async def public_providers_status():
    return {
        "providers": get_booking_provider_matrix(),
        "note": "Credentials and partner keys are stored strictly server-side and never exposed to browsers.",
    }
