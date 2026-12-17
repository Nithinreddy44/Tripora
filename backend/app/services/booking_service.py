"""
Phase 8 Unified Travel Service Search, Currency Normalization, Comparison,
Trusted Redirect Validation, Booking History & Trip Budget Attachment Service.
"""

import json
import uuid
from datetime import datetime, timezone
from decimal import ROUND_HALF_UP, Decimal
from typing import Any
from urllib.parse import urlparse

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.integrations.booking_providers import (
    BOOKING_PROVIDER_MATRIX,
    AmadeusTravelProvider,
    GeoapifyPlacesServiceAdapter,
    discover_osm_and_partner_stays,
    fetch_catalog_activities,
    fetch_regional_transport_options,
)
from app.integrations.currency import get_exchange_rates
from app.models.bookings import BookingRecord, BookingSearchEvent
from app.models.geography import Attraction, Destination
from app.models.trips import Expense
from app.schemas.bookings import (
    ActivitiesSearchIn,
    BookingAttachTripIn,
    BookingPatchIn,
    BookingRedirectIn,
    FlightsSearchIn,
    ManualBookingIn,
    NormalizedTravelService,
    ProviderNotice,
    ServicesCompareIn,
    ServiceSearchResponse,
    StaysSearchIn,
    TransportSearchIn,
)
from app.services.audit import write_audit_log
from app.services.notification_service import notify_user
from app.services.trip_service import load_trip_for_member, to_expense_out

_TRUSTED_REDIRECT_HOSTS = {
    "www.booking.com",
    "booking.com",
    "www.expedia.com",
    "expedia.com",
    "www.viator.com",
    "viator.com",
    "www.getyourguide.com",
    "getyourguide.com",
    "www.google.com",
    "www.skyscanner.com",
    "skyscanner.com",
    "www.irctc.co.in",
    "irctc.co.in",
    "www.redbus.in",
    "redbus.in",
    "www.amadeus.com",
}


async def validate_trusted_booking_url(db: AsyncSession, url: str) -> str:
    """Strictly allow HTTPS URLs on verified booking partner domains or official DB attraction domains."""
    parsed = urlparse(url.strip())
    if parsed.scheme != "https" or not parsed.netloc:
        raise HTTPException(
            status_code=400,
            detail="Only verified HTTPS external provider URLs are allowed for booking redirects.",
        )
    host = parsed.hostname.lower() if parsed.hostname else ""
    if not host or host in {"localhost", "127.0.0.1", "0.0.0.0"}:
        raise HTTPException(status_code=400, detail="Untrusted redirect host blocked.")

    if host in _TRUSTED_REDIRECT_HOSTS or any(
        host.endswith(f".{allowed}") for allowed in _TRUSTED_REDIRECT_HOSTS
    ):
        return url.strip()

    # Also allow verified attraction official websites stored in database
    attrs = (
        await db.execute(
            select(Attraction.website_url).where(
                Attraction.is_published.is_(True),
                Attraction.website_url.is_not(None),
            )
        )
    ).scalars().all()
    for site_url in attrs:
        if site_url and urlparse(site_url).hostname == host:
            return url.strip()

    raise HTTPException(
        status_code=400,
        detail=f"Redirect domain '{host}' is not in Tripora's verified travel provider allowlist.",
    )


async def apply_currency_conversion(
    db: AsyncSession, items: list[NormalizedTravelService], target_currency: str
) -> list[NormalizedTravelService]:
    target = target_currency.upper()[:3]
    if not items:
        return items

    fx_cache: dict[str, dict] = {}
    ts = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    for item in items:
        if item.price is None or not item.currency:
            continue
        orig_curr = item.currency.upper()[:3]
        if orig_curr == target:
            item.converted_price = item.price
            item.converted_currency = target
            item.exchange_rate_source = "Native provider currency"
            item.exchange_rate_timestamp = ts
            continue

        if orig_curr not in fx_cache:
            fx_cache[orig_curr] = await get_exchange_rates(db, orig_curr)
        fx_data = fx_cache[orig_curr]
        rate = fx_data.get("rates", {}).get(target)
        if rate is not None:
            converted = (Decimal(str(item.price)) * Decimal(str(rate))).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
            item.converted_price = converted
            item.converted_currency = target
            item.exchange_rate_source = (
                "ExchangeRate API (estimate — provider charges original currency)"
                if fx_data.get("status") == "live"
                else "Exchange rate temporarily unavailable"
            )
            item.exchange_rate_timestamp = ts
    return items


async def _resolve_destination(
    db: AsyncSession, slug: str | None = None, query: str | None = None
) -> Destination | None:
    if slug:
        d = (
            await db.execute(
                select(Destination).where(
                    Destination.slug == slug,
                    Destination.is_published.is_(True),
                    Destination.deleted_at.is_(None),
                )
            )
        ).scalar_one_or_none()
        if d:
            return d
    if query and query.strip():
        q = f"%{query.strip()}%"
        return (
            await db.execute(
                select(Destination).where(
                    Destination.is_published.is_(True),
                    Destination.deleted_at.is_(None),
                    Destination.name.ilike(q),
                )
            )
        ).scalars().first()
    return None


async def _record_search_event(
    db: AsyncSession,
    *,
    user_id: uuid.UUID | None,
    category: str,
    summary: str,
    providers: list[str],
    count: int,
    partial_failure: bool,
) -> None:
    try:
        db.add(
            BookingSearchEvent(
                user_id=user_id,
                service_category=category,
                query_summary=summary[:240],
                providers_queried_json=json.dumps(providers),
                result_count=count,
                partial_failure=partial_failure,
            )
        )
        await db.commit()
    except Exception:
        await db.rollback()


def _deduplicate_items(items: list[NormalizedTravelService]) -> list[NormalizedTravelService]:
    seen: set[tuple[str, str]] = set()
    unique: list[NormalizedTravelService] = []
    for it in items:
        key = (it.service_category, it.name.strip().lower())
        if key not in seen:
            seen.add(key)
            unique.append(it)
    return unique


async def search_stays(
    db: AsyncSession, payload: StaysSearchIn, user_id: uuid.UUID | None = None
) -> ServiceSearchResponse:
    dest = await _resolve_destination(db, payload.destination_slug, payload.query)
    if not dest:
        return ServiceSearchResponse(
            service_category="accommodation",
            total=0,
            limit=payload.limit,
            offset=payload.offset,
            has_live_inventory=False,
            pricing_disclaimer="Select a verified destination (e.g. Rameswaram) to search accommodations.",
            provider_notices=[],
            items=[],
        )

    amadeus = AmadeusTravelProvider()
    geoapify = GeoapifyPlacesServiceAdapter()

    items: list[NormalizedTravelService] = []
    notices: list[ProviderNotice] = []
    partial_fail = False

    a_items, a_notice = await amadeus.search_hotels(
        db,
        dest=dest,
        check_in=payload.check_in.isoformat() if payload.check_in else None,
        check_out=payload.check_out.isoformat() if payload.check_out else None,
        adults=payload.adults,
        rooms=payload.rooms,
    )
    items.extend(a_items)
    notices.append(a_notice)
    if a_notice.status == "error":
        partial_fail = True

    g_items, g_notice = await geoapify.discover_stays(db, dest, payload.property_type)
    items.extend(g_items)
    notices.append(g_notice)
    if g_notice.status == "error":
        partial_fail = True

    if len(items) < 2:
        display_stay_dest = (
            payload.query.strip()
            if payload.query and payload.query.strip()
            else dest.name
        )
        osm_items, osm_notice = await discover_osm_and_partner_stays(
            dest_slug=dest.slug,
            dest_name=display_stay_dest,
            latitude=None if (payload.query and payload.query.strip() and payload.query.strip().lower() != dest.name.lower()) else dest.latitude,
            longitude=None if (payload.query and payload.query.strip() and payload.query.strip().lower() != dest.name.lower()) else dest.longitude,
            check_in=payload.check_in.isoformat() if payload.check_in else None,
            check_out=payload.check_out.isoformat() if payload.check_out else None,
            adults=payload.adults,
            property_type=payload.property_type,
        )
        items.extend(osm_items)
        notices.append(osm_notice)

    settings = get_settings()
    if not settings.EXPEDIA_API_KEY:
        notices.append(
            ProviderNotice(
                provider_key="expedia_rapid",
                provider_name="Expedia Group Rapid API",
                status="awaiting_partner_approval",
                message="Expedia Rapid adapter ready — awaiting partner approval & credentials.",
            )
        )
    if not settings.BOOKING_PARTNER_TOKEN:
        notices.append(
            ProviderNotice(
                provider_key="booking_partner",
                provider_name="Booking.com Demand API",
                status="awaiting_partner_approval",
                message="Booking.com partner adapter ready — awaiting affiliate approval & token.",
            )
        )

    # Deduplicate and filter
    items = _deduplicate_items(items)
    if payload.min_price is not None:
        items = [it for it in items if it.price is not None and it.price >= payload.min_price]
    if payload.max_price is not None:
        items = [it for it in items if it.price is not None and it.price <= payload.max_price]
    if payload.min_rating is not None:
        items = [it for it in items if it.rating is not None and it.rating >= payload.min_rating]
    if payload.category:
        # Only filter priced listings strictly by category thresholds; discovery listings carry no fabricated price
        if payload.category == "budget":
            items = [it for it in items if it.price is None or it.price <= Decimal("75")]
        elif payload.category == "mid_range":
            items = [it for it in items if it.price is None or (Decimal("50") <= it.price <= Decimal("180"))]
        elif payload.category == "luxury":
            items = [it for it in items if it.price is None or it.price >= Decimal("160")]

    if payload.sort == "price_asc":
        items.sort(key=lambda x: (x.price is None, x.price or Decimal("999999")))
    elif payload.sort == "price_desc":
        items.sort(key=lambda x: (x.price is None, -(x.price or Decimal("0"))))
    elif payload.sort == "rating_desc":
        items.sort(key=lambda x: (x.rating is None, -(x.rating or 0.0)))
    elif payload.sort == "distance_asc":
        items.sort(key=lambda x: (x.distance_km is None, x.distance_km or 9999.0))

    total = len(items)
    paged = items[payload.offset : payload.offset + payload.limit]
    await apply_currency_conversion(db, paged, payload.currency)
    has_live = any(it.availability_status == "live_available" for it in paged)

    await _record_search_event(
        db,
        user_id=user_id,
        category="accommodation",
        summary=f"Stays in {dest.name} ({payload.adults} adults)",
        providers=[n.provider_key for n in notices],
        count=total,
        partial_failure=partial_fail,
    )

    return ServiceSearchResponse(
        service_category="accommodation",
        total=total,
        limit=payload.limit,
        offset=payload.offset,
        has_live_inventory=has_live,
        partial_failure=partial_fail,
        pricing_disclaimer=(
            "Live offers shown with original provider pricing and estimated currency display."
            if has_live
            else "Discovery directory mode: live room rates and inventory require Amadeus, Expedia Rapid, or Booking.com partner credentials."
        ),
        provider_notices=notices,
        items=paged,
    )


async def search_flights(
    db: AsyncSession, payload: FlightsSearchIn, user_id: uuid.UUID | None = None
) -> ServiceSearchResponse:
    amadeus = AmadeusTravelProvider()
    items, notice = await amadeus.search_flights(
        db,
        origin=payload.origin,
        destination=payload.destination,
        departure_date=payload.departure_date.isoformat() if payload.departure_date else None,
        return_date=(
            payload.return_date.isoformat()
            if payload.return_date and payload.trip_type == "round_trip"
            else None
        ),
        passengers=payload.passengers,
        cabin_class=payload.cabin_class,
        currency=payload.currency,
    )
    if payload.sort == "price_asc":
        items.sort(key=lambda x: (x.total_price is None, x.total_price or Decimal("999999")))

    await apply_currency_conversion(db, items, payload.currency)
    has_live = any(it.availability_status == "live_available" for it in items)

    await _record_search_event(
        db,
        user_id=user_id,
        category="flights",
        summary=f"Flights {payload.origin} -> {payload.destination}",
        providers=["amadeus"],
        count=len(items),
        partial_failure=notice.status == "error",
    )

    return ServiceSearchResponse(
        service_category="flights",
        total=len(items),
        limit=20,
        offset=0,
        has_live_inventory=has_live,
        partial_failure=notice.status == "error",
        pricing_disclaimer=(
            "Fares are dynamically sourced and subject to airline GDS confirmation at checkout."
            if has_live
            else "Amadeus Flight Offers Search is awaiting API credentials — Tripora never displays fabricated flight schedules or fares."
        ),
        provider_notices=[notice],
        items=items,
    )


async def search_transport(
    db: AsyncSession, payload: TransportSearchIn, user_id: uuid.UUID | None = None
) -> ServiceSearchResponse:
    dest = await _resolve_destination(db, payload.destination_slug, None)
    if not dest:
        return ServiceSearchResponse(
            service_category="transportation",
            total=0,
            limit=30,
            offset=0,
            has_live_inventory=False,
            pricing_disclaimer="Select a destination to view verified rail, bus, airport, and local transit options.",
            provider_notices=[],
            items=[],
        )

    items, notice = await fetch_regional_transport_options(
        db, dest, mode_filter=payload.mode, origin_query=payload.origin_query
    )
    notices = [notice]

    if payload.mode in {"all", "car_rental"}:
        geo = GeoapifyPlacesServiceAdapter()
        g_items, g_notice = await geo.discover_stays(db, dest, "car_rental")
        items.extend(g_items)
        notices.append(g_notice)

    await _record_search_event(
        db,
        user_id=user_id,
        category="transportation",
        summary=f"Transport {payload.mode} to {dest.name}",
        providers=[n.provider_key for n in notices],
        count=len(items),
        partial_failure=False,
    )

    return ServiceSearchResponse(
        service_category="transportation",
        total=len(items),
        limit=30,
        offset=0,
        has_live_inventory=False,
        pricing_disclaimer=(
            "Route distances and arrival hub guidance come from Tripora's verified transit directory & OpenRouteService. "
            "Confirm train/bus departure schedules directly on official operator portals."
        ),
        provider_notices=notices,
        items=items,
    )


async def search_activities(
    db: AsyncSession, payload: ActivitiesSearchIn, user_id: uuid.UUID | None = None
) -> ServiceSearchResponse:
    dest = await _resolve_destination(db, payload.destination_slug, None)
    items, cat_notice = await fetch_catalog_activities(
        db,
        dest,
        q=payload.q,
        category=payload.category,
        family_friendly=payload.family_friendly,
    )
    notices = [cat_notice]
    if not get_settings().VIATOR_API_KEY:
        notices.append(
            ProviderNotice(
                provider_key="viator",
                provider_name="Viator Partner Experiences",
                status="awaiting_partner_approval",
                message="Viator Partner API awaiting partner approval; displaying Tripora verified attractions & official sites only.",
            )
        )

    if payload.max_price is not None:
        items = [it for it in items if it.price is not None and it.price <= payload.max_price]

    if payload.sort == "price_asc":
        items.sort(key=lambda x: (x.price is None, x.price or Decimal("999999")))
    elif payload.sort == "duration_asc":
        items.sort(key=lambda x: x.duration_minutes or 999)

    total = len(items)
    paged = items[payload.offset : payload.offset + payload.limit]
    await apply_currency_conversion(db, paged, payload.currency)

    await _record_search_event(
        db,
        user_id=user_id,
        category="activities",
        summary=f"Activities in {dest.name if dest else 'Global'}",
        providers=[n.provider_key for n in notices],
        count=total,
        partial_failure=False,
    )

    return ServiceSearchResponse(
        service_category="activities",
        total=total,
        limit=payload.limit,
        offset=payload.offset,
        has_live_inventory=False,
        pricing_disclaimer="Free public sites are labeled Free / Public Access; entry fees are catalog estimates subject to local confirmation.",
        provider_notices=notices,
        items=paged,
    )


async def compare_services(db: AsyncSession, payload: ServicesCompareIn) -> dict[str, Any]:
    items = list(payload.items)
    await apply_currency_conversion(db, items, payload.target_currency)
    priced = [it for it in items if it.converted_price is not None]
    lowest = min(priced, key=lambda x: x.converted_price) if priced else None
    fastest = min(
        [it for it in items if it.duration_minutes is not None],
        key=lambda x: x.duration_minutes,
        default=None,
    )
    return {
        "target_currency": payload.target_currency.upper()[:3],
        "count": len(items),
        "lowest_price_note": (
            f"Lowest price among connected providers: {lowest.name} ({lowest.converted_currency} {lowest.converted_price} est.)"
            if lowest
            else "No live pricing returned across these connected options."
        ),
        "lowest_price_id": lowest.id if lowest else None,
        "fastest_option_id": fastest.id if fastest else None,
        "items": items,
    }


async def record_redirect_and_validate(
    db: AsyncSession, user_id: uuid.UUID, payload: BookingRedirectIn
) -> dict[str, Any]:
    safe_url = await validate_trusted_booking_url(db, payload.booking_url)
    if payload.trip_id:
        await load_trip_for_member(db, payload.trip_id, user_id, require_edit=True)

    fx = await get_exchange_rates(db, payload.currency_code)
    est_usd: Decimal | None = None
    if payload.amount is not None:
        if payload.currency_code.upper() == "USD":
            est_usd = payload.amount
        else:
            usd_rate = fx.get("rates", {}).get("USD")
            if usd_rate:
                est_usd = (payload.amount * Decimal(str(usd_rate))).quantize(
                    Decimal("0.01"), rounding=ROUND_HALF_UP
                )

    rec = BookingRecord(
        user_id=user_id,
        trip_id=payload.trip_id,
        service_category=payload.service_category,
        provider_key=payload.provider_key,
        provider_name=payload.provider_name,
        provider_listing_id=payload.provider_listing_id,
        title=payload.title,
        destination_slug=payload.destination_slug,
        destination_name=payload.destination_name,
        status="redirected_to_provider",
        check_in_date=payload.check_in_date,
        check_out_date=payload.check_out_date,
        amount=payload.amount,
        currency_code=payload.currency_code.upper()[:3],
        estimated_amount_usd=est_usd,
        pricing_is_estimate=payload.pricing_is_estimate,
        redirect_url=safe_url,
        fulfilment_mode="external_referral",
        booking_reference=f"TRP-BK-{uuid.uuid4().hex[:8].upper()}",
        notes="Redirected to verified external provider. Reservation not confirmed until completed on provider site.",
    )
    db.add(rec)
    await write_audit_log(db, user_id, "booking.redirect_recorded", "booking_record", str(rec.id))
    await db.commit()
    await db.refresh(rec)
    return {
        "booking_id": str(rec.id),
        "status": rec.status,
        "redirect_url": safe_url,
        "provider_name": rec.provider_name,
        "disclaimer": "Proceeding to external provider website. Your booking is NOT confirmed until completed with the provider.",
    }


def _mask_confirmation_ref(ref: str | None) -> str | None:
    if not ref:
        return None
    if len(ref) <= 4:
        return "****"
    return f"{'*' * (len(ref) - 4)}{ref[-4:]}"


def to_booking_out(rec: BookingRecord) -> dict[str, Any]:
    return {
        "id": str(rec.id),
        "trip_id": str(rec.trip_id) if rec.trip_id else None,
        "service_category": rec.service_category,
        "provider_key": rec.provider_key,
        "provider_name": rec.provider_name,
        "provider_listing_id": rec.provider_listing_id,
        "title": rec.title,
        "destination_slug": rec.destination_slug,
        "destination_name": rec.destination_name,
        "status": rec.status,
        "fulfilment_mode": rec.fulfilment_mode,
        "travelers_count": rec.travelers_count,
        "booking_reference": rec.booking_reference,
        "cancellation_policy_summary": rec.cancellation_policy_summary,
        "is_refundable": rec.is_refundable,
        "provider_support_contact": rec.provider_support_contact,
        "confirmation_reference_masked": _mask_confirmation_ref(rec.confirmation_reference),
        "check_in_date": rec.check_in_date,
        "check_out_date": rec.check_out_date,
        "amount": float(rec.amount) if rec.amount is not None else None,
        "currency_code": rec.currency_code,
        "estimated_amount_usd": float(rec.estimated_amount_usd) if rec.estimated_amount_usd is not None else None,
        "pricing_is_estimate": rec.pricing_is_estimate,
        "redirect_url": rec.redirect_url,
        "notes": rec.notes,
        "created_at": rec.created_at,
        "updated_at": rec.updated_at,
    }


async def create_manual_booking(
    db: AsyncSession, user_id: uuid.UUID, payload: ManualBookingIn
) -> dict[str, Any]:
    if payload.trip_id:
        await load_trip_for_member(db, payload.trip_id, user_id, require_edit=True)

    est_usd: Decimal | None = None
    if payload.amount is not None:
        if payload.currency_code.upper() == "USD":
            est_usd = payload.amount
        else:
            fx = await get_exchange_rates(db, payload.currency_code)
            rate = fx.get("rates", {}).get("USD")
            if rate:
                est_usd = (payload.amount * Decimal(str(rate))).quantize(
                    Decimal("0.01"), rounding=ROUND_HALF_UP
                )

    rec = BookingRecord(
        user_id=user_id,
        trip_id=payload.trip_id,
        service_category=payload.service_category,
        provider_key="manual_user_record",
        provider_name=payload.provider_name.strip(),
        title=payload.title.strip(),
        destination_slug=payload.destination_slug,
        destination_name=payload.destination_name,
        status="user_recorded",
        fulfilment_mode="manual_record",
        booking_reference=f"TRP-BK-{uuid.uuid4().hex[:8].upper()}",
        confirmation_reference=payload.confirmation_reference.strip() if payload.confirmation_reference else None,
        check_in_date=payload.check_in_date,
        check_out_date=payload.check_out_date,
        amount=payload.amount,
        currency_code=payload.currency_code.upper()[:3],
        estimated_amount_usd=est_usd,
        pricing_is_estimate=payload.pricing_is_estimate,
        notes=payload.notes,
    )
    db.add(rec)
    await notify_user(
        db,
        user_id=user_id,
        kind="trip_updates",
        title="External Booking Recorded",
        body=f'Saved booking record "{rec.title}" ({rec.provider_name}).',
        link_url="/bookings",
    )
    await db.commit()
    await db.refresh(rec)
    return to_booking_out(rec)


async def update_booking_record(
    db: AsyncSession, booking_id: uuid.UUID, user_id: uuid.UUID, payload: BookingPatchIn
) -> dict[str, Any]:
    rec = (
        await db.execute(
            select(BookingRecord).where(
                BookingRecord.id == booking_id,
                BookingRecord.user_id == user_id,
                BookingRecord.deleted_at.is_(None),
            )
        )
    ).scalar_one_or_none()
    if not rec:
        raise HTTPException(status_code=404, detail="Booking record not found")

    if rec.fulfilment_mode == "direct_checkout":
        if payload.status is not None or payload.amount is not None or payload.currency_code is not None:
            raise HTTPException(
                status_code=403,
                detail="Direct checkout booking status, amount, and currency are managed exclusively by verified payment and cancellation workflows.",
            )
    if payload.trip_id is not None:
        await load_trip_for_member(db, payload.trip_id, user_id, require_edit=True)
        rec.trip_id = payload.trip_id
    if payload.status is not None:
        rec.status = payload.status
    if payload.confirmation_reference is not None:
        rec.confirmation_reference = payload.confirmation_reference.strip() or None
    if payload.check_in_date is not None:
        rec.check_in_date = payload.check_in_date
    if payload.check_out_date is not None:
        rec.check_out_date = payload.check_out_date
    if payload.amount is not None:
        rec.amount = payload.amount
    if payload.currency_code is not None:
        rec.currency_code = payload.currency_code.upper()[:3]
    if payload.notes is not None:
        rec.notes = payload.notes

    await db.commit()
    await db.refresh(rec)
    return to_booking_out(rec)


async def attach_booking_to_trip_budget(
    db: AsyncSession, booking_id: uuid.UUID, user_id: uuid.UUID, payload: BookingAttachTripIn
) -> dict[str, Any]:
    rec = (
        await db.execute(
            select(BookingRecord).where(
                BookingRecord.id == booking_id,
                BookingRecord.user_id == user_id,
                BookingRecord.deleted_at.is_(None),
            )
        )
    ).scalar_one_or_none()
    if not rec:
        raise HTTPException(status_code=404, detail="Booking record not found")

    trip, _, _ = await load_trip_for_member(db, payload.trip_id, user_id, require_edit=True)
    rec.trip_id = trip.id

    usd_amount = rec.estimated_amount_usd if rec.estimated_amount_usd is not None else (rec.amount or Decimal("0.00"))
    orig_amount = rec.amount if rec.amount is not None else usd_amount
    exp_type = (
        "confirmed"
        if payload.mark_as_confirmed and rec.status in {"user_recorded", "provider_confirmed"}
        else "estimated"
    )
    exp = Expense(
        trip_id=trip.id,
        category=payload.expense_category,
        title=f"{rec.title} ({rec.provider_name})",
        amount_usd=usd_amount,
        original_currency=rec.currency_code,
        original_amount=orig_amount,
        expense_type=exp_type,
        notes=f"Linked from Booking Record ({rec.status}).",
        incurred_at=datetime.now(timezone.utc),
    )
    db.add(exp)
    await db.commit()
    await db.refresh(exp)
    return {"attached": True, "trip_id": str(trip.id), "expense": to_expense_out(exp)}


def get_booking_provider_matrix() -> list[dict[str, Any]]:
    settings = get_settings()
    out = []
    for row in BOOKING_PROVIDER_MATRIX:
        pk = row["provider_key"]
        configured = False
        if pk == "amadeus":
            configured = bool(settings.AMADEUS_CLIENT_ID and settings.AMADEUS_CLIENT_SECRET)
        elif pk == "geoapify":
            configured = bool(settings.GEOAPIFY_API_KEY)
        elif pk == "expedia_rapid":
            configured = bool(settings.EXPEDIA_API_KEY)
        elif pk == "booking_partner":
            configured = bool(settings.BOOKING_PARTNER_TOKEN)
        elif pk == "viator":
            configured = bool(settings.VIATOR_API_KEY)
        elif pk in {"regional_transit", "tripora_catalog"}:
            configured = True
        out.append(
            {
                **row,
                "is_configured": configured,
                "status": (
                    "configured"
                    if configured
                    else ("awaiting_partner_approval" if row["approval_required"] else "awaiting_credentials")
                ),
            }
        )
    return out
