"""Transaction-safe service layer for trips, days, stops, expenses, sharing & export."""

import html
import json
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.security import generate_opaque_token, hash_token
from app.models.geography import Attraction, Destination
from app.models.trips import (
    Expense,
    ItineraryDay,
    ItineraryStop,
    SavedPlace,
    Trip,
    TripPreference,
    TripShare,
)
from app.schemas.trips import (
    ExpenseOut,
    ItineraryDayOut,
    ItineraryStopOut,
    SharedTripOut,
    TripCreateIn,
    TripGenerateIn,
    TripOut,
    TripPatchIn,
)
from app.services.audit import write_audit_log
from app.services.itinerary_generator import generate_itinerary


def _safe_json_list(raw: str | None) -> list[str]:
    if not raw:
        return []
    try:
        val = json.loads(raw)
        return [str(x) for x in val] if isinstance(val, list) else []
    except Exception:
        return []


def _safe_json_dict(raw: str | None) -> dict[str, Any] | None:
    if not raw:
        return None
    try:
        val = json.loads(raw)
        return val if isinstance(val, dict) else None
    except Exception:
        return None


def _to_stop_out(stop: ItineraryStop) -> ItineraryStopOut:
    return ItineraryStopOut(
        id=stop.id,
        attraction_id=stop.attraction_id,
        title=stop.title,
        custom_activity_name=stop.custom_activity_name,
        stop_type=stop.stop_type or "attraction",
        time_of_day=stop.time_of_day,
        start_time=stop.start_time,
        end_time=stop.end_time,
        duration_minutes=stop.duration_minutes,
        travel_minutes_from_prev=stop.travel_minutes_from_prev,
        travel_distance_km=stop.travel_distance_km,
        transport_mode=stop.transport_mode,
        route_status=stop.route_status or "unavailable",
        estimated_cost_usd=stop.estimated_cost_usd,
        notes=stop.notes,
        latitude=stop.latitude,
        longitude=stop.longitude,
        order_index=stop.order_index,
    )


def _to_day_out(day: ItineraryDay) -> ItineraryDayOut:
    return ItineraryDayOut(
        id=day.id,
        day_number=day.day_number,
        date=day.trip_date,
        title=day.title,
        summary=day.summary,
        estimated_cost_usd=day.estimated_cost_usd,
        stops=[_to_stop_out(s) for s in sorted(day.stops, key=lambda s: s.order_index)],
    )


def to_trip_out(trip: Trip, dest: Destination) -> TripOut:
    country_obj = dest.__dict__.get("country")
    pref = trip.__dict__.get("preference")
    transport_modes = (
        _safe_json_list(pref.transport_preferences_json) if pref else ["driving"]
    )
    return TripOut(
        id=trip.id,
        title=trip.title,
        destination_id=trip.destination_id,
        destination_name=dest.name,
        destination_slug=dest.slug,
        country_name=country_obj.name if country_obj else "",
        timezone=dest.timezone or (country_obj.timezone_hint if country_obj else None),
        start_date=trip.start_date,
        end_date=trip.end_date,
        duration_days=trip.duration_days,
        travelers_count=trip.travelers_count,
        adults_count=trip.adults_count,
        children_count=trip.children_count,
        infants_count=trip.infants_count,
        budget_tier=trip.budget_tier,
        currency_code=trip.currency_code or "USD",
        custom_budget_usd=trip.custom_budget_usd,
        estimated_total_usd=trip.estimated_total_usd,
        budget_breakdown=_safe_json_dict(trip.budget_breakdown_json),
        pace=trip.pace,
        interests=_safe_json_list(trip.interests_json),
        transport_modes=transport_modes or ["driving"],
        warnings=_safe_json_list(trip.warnings_json),
        status=trip.status,
        share_token=trip.share_token,
        is_public=trip.is_public,
        notes=trip.notes,
        days=[_to_day_out(d) for d in sorted(trip.days, key=lambda d: d.day_number)],
        created_at=trip.created_at,
        updated_at=trip.updated_at,
    )


def to_shared_trip_out(
    trip: Trip, dest: Destination, expires_at: datetime | None = None
) -> SharedTripOut:
    country_obj = dest.__dict__.get("country")
    return SharedTripOut(
        id=trip.id,
        title=trip.title,
        destination_id=trip.destination_id,
        destination_name=dest.name,
        destination_slug=dest.slug,
        country_name=country_obj.name if country_obj else "",
        start_date=trip.start_date,
        end_date=trip.end_date,
        duration_days=trip.duration_days,
        travelers_count=trip.travelers_count,
        budget_tier=trip.budget_tier,
        currency_code=trip.currency_code or "USD",
        estimated_total_usd=trip.estimated_total_usd,
        pace=trip.pace,
        interests=_safe_json_list(trip.interests_json),
        days=[_to_day_out(d) for d in sorted(trip.days, key=lambda d: d.day_number)],
        expires_at=expires_at,
    )


def to_expense_out(exp: Expense) -> ExpenseOut:
    return ExpenseOut(
        id=exp.id,
        trip_id=exp.trip_id,
        itinerary_day_id=exp.itinerary_day_id,
        category=exp.category,
        title=exp.title,
        amount_usd=exp.amount_usd,
        original_currency=exp.original_currency,
        original_amount=exp.original_amount,
        expense_type=exp.expense_type or "user_entered",
        notes=exp.notes,
        created_at=exp.created_at,
    )


async def load_trip_for_member(
    db: AsyncSession, trip_id: uuid.UUID, user_id: uuid.UUID, *, require_edit: bool = False
) -> tuple[Trip, Destination, str]:
    trip = (
        await db.execute(
            select(Trip)
            .where(Trip.id == trip_id, Trip.deleted_at.is_(None))
            .options(
                selectinload(Trip.days).selectinload(ItineraryDay.stops),
                selectinload(Trip.preference),
                selectinload(Trip.members),
            )
            .execution_options(populate_existing=True)
        )
    ).scalar_one_or_none()
    if not trip:
        raise HTTPException(status_code=404, detail="Itinerary not found")

    role: str | None = None
    if trip.owner_id == user_id:
        role = "owner"
    else:
        mem = next(
            (m for m in trip.members if m.user_id == user_id and m.invitation_status == "accepted"),
            None,
        )
        if mem:
            role = mem.role

    if not role:
        raise HTTPException(status_code=404, detail="Itinerary not found")
    if require_edit and role not in {"owner", "editor"}:
        raise HTTPException(status_code=403, detail="Editor permission required for this itinerary")

    dest = (
        await db.execute(
            select(Destination)
            .where(Destination.id == trip.destination_id)
            .options(selectinload(Destination.country))
        )
    ).scalar_one()
    return trip, dest, role


async def load_trip_for_owner(
    db: AsyncSession, trip_id: uuid.UUID, user_id: uuid.UUID
) -> tuple[Trip, Destination]:
    trip = (
        await db.execute(
            select(Trip)
            .where(Trip.id == trip_id, Trip.owner_id == user_id, Trip.deleted_at.is_(None))
            .options(
                selectinload(Trip.days).selectinload(ItineraryDay.stops),
                selectinload(Trip.preference),
            )
            .execution_options(populate_existing=True)
        )
    ).scalar_one_or_none()
    if not trip:
        raise HTTPException(status_code=404, detail="Itinerary not found")
    dest = (
        await db.execute(
            select(Destination)
            .where(Destination.id == trip.destination_id)
            .options(selectinload(Destination.country))
        )
    ).scalar_one()
    return trip, dest


async def load_day_for_owner(
    db: AsyncSession, day_id: uuid.UUID, user_id: uuid.UUID
) -> tuple[ItineraryDay, Trip, Destination]:
    day = (
        await db.execute(
            select(ItineraryDay)
            .where(ItineraryDay.id == day_id)
            .options(selectinload(ItineraryDay.stops))
            .execution_options(populate_existing=True)
        )
    ).scalar_one_or_none()
    if not day:
        raise HTTPException(status_code=404, detail="Itinerary day not found")
    trip, dest, _ = await load_trip_for_member(db, day.trip_id, user_id, require_edit=True)
    return day, trip, dest


async def load_stop_for_owner(
    db: AsyncSession, stop_id: uuid.UUID, user_id: uuid.UUID
) -> tuple[ItineraryStop, ItineraryDay, Trip, Destination]:
    stop = (
        await db.execute(select(ItineraryStop).where(ItineraryStop.id == stop_id))
    ).scalar_one_or_none()
    if not stop:
        raise HTTPException(status_code=404, detail="Itinerary stop not found")
    day, trip, dest = await load_day_for_owner(db, stop.day_id, user_id)
    return stop, day, trip, dest


async def load_expense_for_owner(
    db: AsyncSession, expense_id: uuid.UUID, user_id: uuid.UUID
) -> tuple[Expense, Trip]:
    exp = (await db.execute(select(Expense).where(Expense.id == expense_id))).scalar_one_or_none()
    if not exp:
        raise HTTPException(status_code=404, detail="Expense not found")
    trip, _ = await load_trip_for_owner(db, exp.trip_id, user_id)
    return exp, trip


async def generate_and_persist_trip(
    db: AsyncSession,
    user_id: uuid.UUID,
    payload: TripGenerateIn,
) -> TripOut:
    dest = (
        await db.execute(
            select(Destination)
            .where(
                Destination.id == payload.destination_id,
                Destination.deleted_at.is_(None),
                Destination.is_published.is_(True),
            )
            .options(
                selectinload(Destination.country),
                selectinload(Destination.attractions).selectinload(Attraction.category),
            )
        )
    ).scalar_one_or_none()
    if not dest:
        raise HTTPException(status_code=404, detail="Destination not found")

    saved_attr_ids = set(
        (
            await db.execute(
                select(SavedPlace.attraction_id).where(
                    SavedPlace.user_id == user_id,
                    SavedPlace.attraction_id.is_not(None),
                )
            )
        )
        .scalars()
        .all()
    )

    verified_attractions = [a for a in dest.attractions if a.deleted_at is None and a.is_published]
    plan = await generate_itinerary(
        db=db,
        destination=dest,
        attractions=verified_attractions,
        duration_days=payload.duration_days,
        start_date=payload.start_date,
        adults_count=payload.adults_count,
        children_count=payload.children_count,
        infants_count=payload.infants_count,
        budget_tier=payload.budget_tier,
        custom_budget_usd=payload.custom_budget_usd,
        currency_code=payload.currency_code,
        pace=payload.pace,
        interests=payload.interests,
        transport_modes=payload.transport_modes,
        saved_attraction_ids=saved_attr_ids,  # type: ignore[arg-type]
    )

    end_date = (
        payload.end_date
        or (payload.start_date + timedelta(days=payload.duration_days - 1) if payload.start_date else None)
    )
    trip = Trip(
        owner_id=user_id,
        destination_id=dest.id,
        title=payload.title or f"{payload.duration_days}-Day {dest.name} Journey",
        start_date=payload.start_date,
        end_date=end_date,
        duration_days=payload.duration_days,
        travelers_count=payload.travelers_count,
        adults_count=payload.adults_count,
        children_count=payload.children_count,
        infants_count=payload.infants_count,
        budget_tier=payload.budget_tier,
        currency_code=payload.currency_code,
        custom_budget_usd=payload.custom_budget_usd,
        estimated_total_usd=plan["estimated_total_usd"],
        budget_breakdown_json=json.dumps(plan["budget_breakdown"]),
        warnings_json=json.dumps(plan["warnings"]),
        pace=payload.pace,
        interests_json=json.dumps(payload.interests),
        status="planning",
        is_public=False,
    )
    db.add(trip)
    await db.flush()

    db.add(
        TripPreference(
            trip_id=trip.id,
            interests_json=json.dumps(payload.interests),
            travel_pace=payload.pace,
            transport_preferences_json=json.dumps(payload.transport_modes),
            budget_range=payload.budget_tier,
        )
    )

    for day_data in plan["days"]:
        day = ItineraryDay(
            trip_id=trip.id,
            day_number=day_data["day_number"],
            trip_date=day_data["trip_date"],
            title=day_data["title"],
            summary=day_data["summary"],
            estimated_cost_usd=day_data.get("estimated_cost_usd"),
        )
        db.add(day)
        await db.flush()
        for stop_data in day_data["stops"]:
            db.add(ItineraryStop(day_id=day.id, **stop_data))

    await write_audit_log(
        db, user_id, "trip.generated", "trip", str(trip.id), metadata={"destination": dest.slug}
    )
    await db.commit()
    loaded, loaded_dest = await load_trip_for_owner(db, trip.id, user_id)
    return to_trip_out(loaded, loaded_dest)


async def create_blank_trip_service(
    db: AsyncSession, user_id: uuid.UUID, payload: TripCreateIn
) -> TripOut:
    dest = (
        await db.execute(
            select(Destination)
            .where(Destination.id == payload.destination_id, Destination.deleted_at.is_(None))
            .options(selectinload(Destination.country))
        )
    ).scalar_one_or_none()
    if not dest:
        raise HTTPException(status_code=404, detail="Destination not found")

    end_date = (
        payload.end_date
        or (payload.start_date + timedelta(days=payload.duration_days - 1) if payload.start_date else None)
    )
    trip = Trip(
        owner_id=user_id,
        destination_id=dest.id,
        title=payload.title,
        start_date=payload.start_date,
        end_date=end_date,
        duration_days=payload.duration_days,
        travelers_count=payload.travelers_count,
        adults_count=payload.adults_count,
        children_count=payload.children_count,
        infants_count=payload.infants_count,
        budget_tier=payload.budget_tier,
        currency_code=payload.currency_code,
        custom_budget_usd=payload.custom_budget_usd,
        pace=payload.pace,
        interests_json=json.dumps(payload.interests),
        status="planning",
        is_public=False,
    )
    db.add(trip)
    await db.flush()
    db.add(
        TripPreference(
            trip_id=trip.id,
            interests_json=json.dumps(payload.interests),
            travel_pace=payload.pace,
            transport_preferences_json=json.dumps(payload.transport_modes),
            budget_range=payload.budget_tier,
        )
    )
    for d in range(1, payload.duration_days + 1):
        db.add(
            ItineraryDay(
                trip_id=trip.id,
                day_number=d,
                trip_date=payload.start_date + timedelta(days=d - 1) if payload.start_date else None,
                title=f"Day {d}",
            )
        )
    await db.commit()
    loaded, loaded_dest = await load_trip_for_owner(db, trip.id, user_id)
    return to_trip_out(loaded, loaded_dest)


async def update_trip_service(
    db: AsyncSession, trip_id: uuid.UUID, user_id: uuid.UUID, payload: TripPatchIn
) -> TripOut:
    trip, dest, _ = await load_trip_for_member(db, trip_id, user_id, require_edit=True)
    if payload.start_date and payload.end_date and payload.end_date < payload.start_date:
        raise HTTPException(status_code=422, detail="End date must not precede start date")

    if payload.title is not None:
        trip.title = payload.title
    if payload.start_date is not None:
        trip.start_date = payload.start_date
        trip.end_date = payload.end_date or (payload.start_date + timedelta(days=trip.duration_days - 1))
    elif payload.end_date is not None:
        trip.end_date = payload.end_date
    if payload.status is not None:
        trip.status = payload.status
        trip.archived_at = datetime.now(timezone.utc) if payload.status == "archived" else None
    if payload.pace is not None:
        trip.pace = payload.pace
    if payload.budget_tier is not None:
        trip.budget_tier = payload.budget_tier
    if payload.currency_code is not None:
        trip.currency_code = payload.currency_code
    if payload.is_public is not None:
        trip.is_public = payload.is_public
    if payload.notes is not None:
        trip.notes = payload.notes

    if payload.days is not None:
        attr_ids = {s.attraction_id for d in payload.days for s in d.stops if s.attraction_id is not None}
        if attr_ids:
            found_ids = set(
                (await db.execute(select(Attraction.id).where(Attraction.id.in_(attr_ids)))).scalars().all()
            )
            if not attr_ids.issubset(found_ids):
                raise HTTPException(status_code=400, detail="One or more attraction IDs are invalid")

        trip.days.clear()
        await db.flush()
        trip.duration_days = max(1, len(payload.days))
        for d_in in payload.days:
            day = ItineraryDay(
                trip_id=trip.id,
                day_number=d_in.day_number,
                trip_date=d_in.date,
                title=d_in.title,
                summary=d_in.summary,
            )
            db.add(day)
            await db.flush()
            for idx, s_in in enumerate(d_in.stops):
                db.add(
                    ItineraryStop(
                        day_id=day.id,
                        attraction_id=s_in.attraction_id,
                        title=s_in.title,
                        custom_activity_name=s_in.custom_activity_name,
                        stop_type=s_in.stop_type,
                        time_of_day=s_in.time_of_day,
                        start_time=s_in.start_time,
                        end_time=s_in.end_time,
                        duration_minutes=s_in.duration_minutes,
                        travel_minutes_from_prev=s_in.travel_minutes_from_prev,
                        travel_distance_km=s_in.travel_distance_km,
                        transport_mode=s_in.transport_mode,
                        route_status=s_in.route_status,
                        estimated_cost_usd=s_in.estimated_cost_usd,
                        notes=s_in.notes,
                        latitude=s_in.latitude,
                        longitude=s_in.longitude,
                        order_index=idx,
                    )
                )

    await db.commit()
    loaded, loaded_dest, _ = await load_trip_for_member(db, trip.id, user_id, require_edit=True)
    return to_trip_out(loaded, loaded_dest)


async def create_share_link(
    db: AsyncSession,
    trip_id: uuid.UUID,
    user_id: uuid.UUID,
    expires_in_hours: int | None = None,
    permission: str = "view",
) -> dict[str, Any]:
    trip, _ = await load_trip_for_owner(db, trip_id, user_id)
    # Revoke prior active share tokens so one active token circulates at a time
    now = datetime.now(timezone.utc)
    existing_shares = (
        await db.execute(
            select(TripShare).where(TripShare.trip_id == trip.id, TripShare.revoked_at.is_(None))
        )
    ).scalars().all()
    for sh in existing_shares:
        sh.revoked_at = now

    raw_token = generate_opaque_token(20)
    token_hash = hash_token(raw_token)
    expires_at = (now + timedelta(hours=expires_in_hours)) if expires_in_hours else None

    db.add(
        TripShare(
            trip_id=trip.id,
            secure_token_hash=token_hash,
            permission=permission,
            expires_at=expires_at,
        )
    )
    trip.is_public = True
    trip.share_token = None  # Never store plaintext share secret when TripShare hash is used
    await write_audit_log(
        db, user_id, "trip.share_created", "trip", str(trip.id),
        metadata={"expires_at": str(expires_at) if expires_at else None, "permission": permission},
    )
    await db.commit()
    return {
        "share_token": raw_token,
        "is_public": True,
        "permission": permission,
        "expires_at": expires_at,
    }


async def revoke_share_links(
    db: AsyncSession, trip_id: uuid.UUID, user_id: uuid.UUID
) -> dict[str, Any]:
    trip, _ = await load_trip_for_owner(db, trip_id, user_id)
    now = datetime.now(timezone.utc)
    shares = (
        await db.execute(
            select(TripShare).where(TripShare.trip_id == trip.id, TripShare.revoked_at.is_(None))
        )
    ).scalars().all()
    for sh in shares:
        sh.revoked_at = now
    trip.share_token = None
    trip.is_public = False
    await write_audit_log(db, user_id, "trip.share_revoked", "trip", str(trip.id))
    await db.commit()
    return {"revoked": True, "is_public": False}


async def resolve_shared_trip(db: AsyncSession, raw_token: str) -> SharedTripOut:
    token_hash = hash_token(raw_token)
    share = (
        await db.execute(select(TripShare).where(TripShare.secure_token_hash == token_hash))
    ).scalar_one_or_none()

    now = datetime.now(timezone.utc)
    if share is not None:
        if share.revoked_at is not None:
            raise HTTPException(status_code=404, detail="Shared itinerary has been revoked")
        if share.expires_at is not None:
            exp = (
                share.expires_at.replace(tzinfo=timezone.utc)
                if share.expires_at.tzinfo is None
                else share.expires_at
            )
            if exp < now:
                raise HTTPException(status_code=404, detail="Shared itinerary link has expired")
        trip = (
            await db.execute(
                select(Trip)
                .where(Trip.id == share.trip_id, Trip.deleted_at.is_(None), Trip.is_public.is_(True))
                .options(selectinload(Trip.days).selectinload(ItineraryDay.stops))
            )
        ).scalar_one_or_none()
        if not trip:
            raise HTTPException(status_code=404, detail="Shared itinerary not found")
        dest = (
            await db.execute(
                select(Destination)
                .where(Destination.id == trip.destination_id)
                .options(selectinload(Destination.country))
            )
        ).scalar_one()
        return to_shared_trip_out(trip, dest, expires_at=share.expires_at)

    # Legacy direct column fallback (if any pre-Phase 5 share exists)
    legacy_trip = (
        await db.execute(
            select(Trip)
            .where(Trip.share_token == raw_token, Trip.is_public.is_(True), Trip.deleted_at.is_(None))
            .options(selectinload(Trip.days).selectinload(ItineraryDay.stops))
        )
    ).scalar_one_or_none()
    if not legacy_trip:
        raise HTTPException(status_code=404, detail="Shared itinerary not found")
    dest = (
        await db.execute(
            select(Destination)
            .where(Destination.id == legacy_trip.destination_id)
            .options(selectinload(Destination.country))
        )
    ).scalar_one()
    return to_shared_trip_out(legacy_trip, dest)


def build_printable_html(trip: TripOut) -> str:
    """Render XSS-safe printable HTML summary (contains zero private customer PII)."""
    title_esc = html.escape(trip.title)
    dest_esc = html.escape(f"{trip.destination_name}{f', {trip.country_name}' if trip.country_name else ''}")
    days_html = []
    for d in trip.days:
        stops_li = []
        for s in d.stops:
            t_str = f"{html.escape(s.start_time or s.time_of_day)} · {s.duration_minutes}m"
            note_str = f" — {html.escape(s.notes)}" if s.notes else ""
            stops_li.append(f"<li><strong>{html.escape(s.title)}</strong> ({t_str}){note_str}</li>")
        days_html.append(
            f"<section><h2>{html.escape(d.title)}</h2><ul>{''.join(stops_li)}</ul></section>"
        )
    return (
        "<!doctype html><html lang='en'><head><meta charset='utf-8'>"
        f"<title>{title_esc}</title>"
        "<style>body{font-family:Inter,sans-serif;max-width:820px;margin:2rem auto;color:#111;}"
        "h1{margin-bottom:0.25rem}section{margin-top:1.5rem;border-top:1px solid #ddd;padding-top:1rem}</style>"
        f"</head><body><h1>{title_esc}</h1>"
        f"<p>{dest_esc} · {trip.duration_days} days · {trip.travelers_count} travelers · {html.escape(trip.pace)} pace</p>"
        f"{''.join(days_html)}</body></html>"
    )
