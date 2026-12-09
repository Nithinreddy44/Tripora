"""Phase 5 REST API endpoints for /trips, /itinerary-days, /itinerary-stops, /shared-trips & /trip-expenses."""

import json
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import AuthContext, get_current_auth
from app.core.database import get_db
from app.core.rate_limit import rate_limit
from app.models.auth import User
from app.models.geography import Attraction, Destination
from app.models.trips import Expense, ItineraryDay, ItineraryStop, SavedPlace, Trip, TripMember
from app.schemas.community import (
    TripMemberInviteIn,
    TripMemberRespondIn,
    TripMemberRolePatchIn,
)
from app.schemas.trips import (
    ExpenseCreateIn,
    ExpenseOut,
    ExpensePatchIn,
    ItineraryDayCreateIn,
    ItineraryDayOut,
    ItineraryDayPatchIn,
    ItineraryReorderIn,
    ItineraryStopCreateIn,
    ItineraryStopPatchIn,
    SharedTripOut,
    TripCreateIn,
    TripOut,
    TripPatchIn,
    TripRegenerateIn,
    TripShareCreateIn,
)
from app.services.audit import write_audit_log
from app.services.itinerary_generator import generate_itinerary
from app.services.notification_service import notify_user
from app.services.trip_service import (
    _to_day_out,
    build_printable_html,
    create_blank_trip_service,
    create_share_link,
    load_day_for_owner,
    load_expense_for_owner,
    load_stop_for_owner,
    load_trip_for_member,
    load_trip_for_owner,
    resolve_shared_trip,
    revoke_share_links,
    to_expense_out,
    to_trip_out,
    update_trip_service,
)

trips_router = APIRouter(prefix="/trips", tags=["trips"])
days_router = APIRouter(prefix="/itinerary-days", tags=["itinerary-days"])
stops_router = APIRouter(prefix="/itinerary-stops", tags=["itinerary-stops"])
shared_trips_router = APIRouter(prefix="/shared-trips", tags=["shared-trips"])
expenses_router = APIRouter(prefix="/trip-expenses", tags=["trip-expenses"])


@trips_router.get("", response_model=list[TripOut])
async def list_trips(
    status_filter: str | None = Query(default=None, alias="status"),
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    member_trip_ids = (
        await db.execute(
            select(TripMember.trip_id).where(
                TripMember.user_id == auth.user.id, TripMember.invitation_status == "accepted"
            )
        )
    ).scalars().all()
    stmt = (
        select(Trip)
        .where(
            or_(Trip.owner_id == auth.user.id, Trip.id.in_(member_trip_ids)),
            Trip.deleted_at.is_(None),
        )
        .options(selectinload(Trip.days).selectinload(ItineraryDay.stops), selectinload(Trip.preference))
        .order_by(Trip.updated_at.desc())
    )
    if status_filter:
        stmt = stmt.where(Trip.status == status_filter)
    trips = (await db.execute(stmt)).scalars().all()
    if not trips:
        return []
    dest_ids = {t.destination_id for t in trips}
    dests = {
        d.id: d
        for d in (
            await db.execute(
                select(Destination)
                .where(Destination.id.in_(dest_ids))
                .options(selectinload(Destination.country))
            )
        )
        .scalars()
        .all()
    }
    return [to_trip_out(t, dests[t.destination_id]) for t in trips if t.destination_id in dests]


@trips_router.post("", response_model=TripOut, status_code=status.HTTP_201_CREATED)
async def create_trip(
    payload: TripCreateIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    return await create_blank_trip_service(db, auth.user.id, payload)


@trips_router.get("/{trip_id}", response_model=TripOut)
async def get_trip_v2(
    trip_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    trip, dest, _ = await load_trip_for_member(db, trip_id, auth.user.id, require_edit=False)
    return to_trip_out(trip, dest)


@trips_router.get("/{trip_id}/members")
async def list_trip_members(
    trip_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    trip, _, viewer_role = await load_trip_for_member(db, trip_id, auth.user.id, require_edit=False)
    user_ids = [m.user_id for m in trip.members] + [trip.owner_id]
    users = {
        u.id: u
        for u in (
            await db.execute(
                select(User).where(User.id.in_(user_ids)).options(selectinload(User.profile))
            )
        )
        .scalars()
        .all()
    }
    owner = users.get(trip.owner_id)
    members_out = [
        {
            "id": str(m.id),
            "user_id": str(m.user_id),
            "full_name": users[m.user_id].profile.full_name if m.user_id in users and users[m.user_id].profile else "Traveler",
            "role": m.role,
            "invitation_status": m.invitation_status,
        }
        for m in trip.members
    ]
    return {
        "viewer_role": viewer_role,
        "owner": {
            "user_id": str(trip.owner_id),
            "full_name": owner.profile.full_name if owner and owner.profile else "Owner",
        },
        "members": members_out,
    }


@trips_router.post("/{trip_id}/members", status_code=status.HTTP_201_CREATED)
async def invite_trip_member(
    trip_id: uuid.UUID,
    payload: TripMemberInviteIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    trip, _ = await load_trip_for_owner(db, trip_id, auth.user.id)
    invitee = (
        await db.execute(
            select(User).where(User.email == payload.email.lower(), User.deleted_at.is_(None))
        )
    ).scalar_one_or_none()
    if not invitee:
        raise HTTPException(status_code=404, detail="No active Tripora account matches that email")
    if invitee.id == trip.owner_id:
        raise HTTPException(status_code=400, detail="You are already the owner of this trip")

    existing = (
        await db.execute(
            select(TripMember).where(TripMember.trip_id == trip.id, TripMember.user_id == invitee.id)
        )
    ).scalar_one_or_none()
    if existing:
        existing.role = payload.role
        await db.commit()
        return {"id": str(existing.id), "role": existing.role, "invitation_status": existing.invitation_status}

    mem = TripMember(
        trip_id=trip.id,
        user_id=invitee.id,
        role=payload.role,
        invitation_status="pending",
    )
    db.add(mem)
    await notify_user(
        db,
        user_id=invitee.id,
        kind="trip_invite",
        title="Trip Collaboration Invitation",
        body=f'You were invited as {payload.role} on "{trip.title}".',
        link_url="/notifications",
    )
    await write_audit_log(db, auth.user.id, "trip.member_invited", "trip", str(trip.id))
    await db.commit()
    await db.refresh(mem)
    return {"id": str(mem.id), "role": mem.role, "invitation_status": mem.invitation_status}


@trips_router.post("/{trip_id}/members/respond")
async def respond_trip_invitation(
    trip_id: uuid.UUID,
    payload: TripMemberRespondIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    mem = (
        await db.execute(
            select(TripMember).where(TripMember.trip_id == trip_id, TripMember.user_id == auth.user.id)
        )
    ).scalar_one_or_none()
    if not mem:
        raise HTTPException(status_code=404, detail="Trip invitation not found")
    trip = (await db.execute(select(Trip).where(Trip.id == trip_id))).scalar_one_or_none()
    mem.invitation_status = "accepted" if payload.action == "accept" else "declined"
    if trip:
        await notify_user(
            db,
            user_id=trip.owner_id,
            kind="trip_collaboration",
            title=f"Invitation {mem.invitation_status}",
            body=f'A collaborator {mem.invitation_status} your invite to "{trip.title}".',
            link_url=f"/trips/{trip.id}",
        )
    await db.commit()
    return {"invitation_status": mem.invitation_status}


@trips_router.patch("/{trip_id}/members/{member_id}")
async def update_trip_member_role(
    trip_id: uuid.UUID,
    member_id: uuid.UUID,
    payload: TripMemberRolePatchIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    await load_trip_for_owner(db, trip_id, auth.user.id)
    mem = (
        await db.execute(
            select(TripMember).where(TripMember.id == member_id, TripMember.trip_id == trip_id)
        )
    ).scalar_one_or_none()
    if not mem:
        raise HTTPException(status_code=404, detail="Collaborator not found")
    mem.role = payload.role
    await db.commit()
    return {"id": str(mem.id), "role": mem.role}


@trips_router.delete("/{trip_id}/members/{member_id}")
async def remove_trip_member(
    trip_id: uuid.UUID,
    member_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    await load_trip_for_owner(db, trip_id, auth.user.id)
    mem = (
        await db.execute(
            select(TripMember).where(TripMember.id == member_id, TripMember.trip_id == trip_id)
        )
    ).scalar_one_or_none()
    if not mem:
        raise HTTPException(status_code=404, detail="Collaborator not found")
    await db.delete(mem)
    await db.commit()
    return {"removed": True}


@trips_router.patch("/{trip_id}", response_model=TripOut)
async def patch_trip_v2(
    trip_id: uuid.UUID,
    payload: TripPatchIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    return await update_trip_service(db, trip_id, auth.user.id, payload)


@trips_router.delete("/{trip_id}")
async def delete_trip_v2(
    trip_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    trip, _ = await load_trip_for_owner(db, trip_id, auth.user.id)
    trip.deleted_at = datetime.now(timezone.utc)
    await write_audit_log(db, auth.user.id, "trip.deleted", "trip", str(trip.id))
    await db.commit()
    return {"deleted": True}


@trips_router.post("/{trip_id}/duplicate", response_model=TripOut)
async def duplicate_trip_v2(
    trip_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    orig, _ = await load_trip_for_owner(db, trip_id, auth.user.id)
    copy_trip = Trip(
        owner_id=auth.user.id,
        destination_id=orig.destination_id,
        title=f"{orig.title} (Copy)",
        start_date=orig.start_date,
        end_date=orig.end_date,
        duration_days=orig.duration_days,
        travelers_count=orig.travelers_count,
        adults_count=orig.adults_count,
        children_count=orig.children_count,
        infants_count=orig.infants_count,
        budget_tier=orig.budget_tier,
        currency_code=orig.currency_code,
        custom_budget_usd=orig.custom_budget_usd,
        estimated_total_usd=orig.estimated_total_usd,
        budget_breakdown_json=orig.budget_breakdown_json,
        warnings_json=orig.warnings_json,
        pace=orig.pace,
        interests_json=orig.interests_json,
        status="planning",
        notes=orig.notes,
    )
    db.add(copy_trip)
    await db.flush()
    for d in orig.days:
        nd = ItineraryDay(
            trip_id=copy_trip.id,
            day_number=d.day_number,
            trip_date=d.trip_date,
            title=d.title,
            summary=d.summary,
            estimated_cost_usd=d.estimated_cost_usd,
        )
        db.add(nd)
        await db.flush()
        for s in d.stops:
            db.add(
                ItineraryStop(
                    day_id=nd.id,
                    attraction_id=s.attraction_id,
                    title=s.title,
                    custom_activity_name=s.custom_activity_name,
                    stop_type=s.stop_type,
                    time_of_day=s.time_of_day,
                    start_time=s.start_time,
                    end_time=s.end_time,
                    duration_minutes=s.duration_minutes,
                    travel_minutes_from_prev=s.travel_minutes_from_prev,
                    travel_distance_km=s.travel_distance_km,
                    transport_mode=s.transport_mode,
                    route_status=s.route_status,
                    estimated_cost_usd=s.estimated_cost_usd,
                    notes=s.notes,
                    latitude=s.latitude,
                    longitude=s.longitude,
                    order_index=s.order_index,
                )
            )
    await db.commit()
    loaded, dest = await load_trip_for_owner(db, copy_trip.id, auth.user.id)
    return to_trip_out(loaded, dest)


@trips_router.post("/{trip_id}/archive", response_model=TripOut)
async def archive_trip(
    trip_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    trip, _ = await load_trip_for_owner(db, trip_id, auth.user.id)
    trip.status = "archived"
    trip.archived_at = datetime.now(timezone.utc)
    await write_audit_log(db, auth.user.id, "trip.archived", "trip", str(trip.id))
    await db.commit()
    loaded, dest = await load_trip_for_owner(db, trip.id, auth.user.id)
    return to_trip_out(loaded, dest)


@trips_router.post("/{trip_id}/regenerate", response_model=TripOut)
async def regenerate_trip_or_day(
    trip_id: uuid.UUID,
    payload: TripRegenerateIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    trip, _ = await load_trip_for_owner(db, trip_id, auth.user.id)
    dest = (
        await db.execute(
            select(Destination)
            .where(Destination.id == trip.destination_id)
            .options(
                selectinload(Destination.country),
                selectinload(Destination.attractions).selectinload(Attraction.category),
            )
        )
    ).scalar_one()
    verified_attrs = [a for a in dest.attractions if a.deleted_at is None and a.is_published]
    saved_attr_ids = set(
        (
            await db.execute(
                select(SavedPlace.attraction_id).where(
                    SavedPlace.user_id == auth.user.id, SavedPlace.attraction_id.is_not(None)
                )
            )
        )
        .scalars()
        .all()
    )
    pace = payload.pace or trip.pace
    interests = json.loads(trip.interests_json or '["culture"]')
    transport_modes = (
        json.loads(trip.preference.transport_preferences_json) if trip.preference else ["driving"]
    )
    if payload.pace:
        trip.pace = pace

    plan = await generate_itinerary(
        db=db,
        destination=dest,
        attractions=verified_attrs,
        duration_days=trip.duration_days,
        start_date=trip.start_date,
        adults_count=trip.adults_count,
        children_count=trip.children_count,
        infants_count=trip.infants_count,
        budget_tier=trip.budget_tier,
        custom_budget_usd=trip.custom_budget_usd,
        currency_code=trip.currency_code,
        pace=pace,
        interests=interests,
        transport_modes=transport_modes,
        saved_attraction_ids=saved_attr_ids,  # type: ignore[arg-type]
    )

    if payload.day_number is not None:
        target_day = next((d for d in trip.days if d.day_number == payload.day_number), None)
        gen_day = next(
            (d for d in plan["days"] if d["day_number"] == payload.day_number),
            plan["days"][0] if plan["days"] else None,
        )
        if not target_day or not gen_day:
            raise HTTPException(status_code=404, detail="Day not found for regeneration")
        target_day.stops.clear()
        await db.flush()
        target_day.summary = gen_day["summary"]
        for sdata in gen_day["stops"]:
            db.add(ItineraryStop(day_id=target_day.id, **sdata))
    else:
        trip.days.clear()
        await db.flush()
        trip.estimated_total_usd = plan["estimated_total_usd"]
        trip.budget_breakdown_json = json.dumps(plan["budget_breakdown"])
        trip.warnings_json = json.dumps(plan["warnings"])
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

    await db.commit()
    loaded, loaded_dest = await load_trip_for_owner(db, trip.id, auth.user.id)
    return to_trip_out(loaded, loaded_dest)


@trips_router.get("/{trip_id}/days", response_model=list[ItineraryDayOut])
async def list_trip_days(
    trip_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    trip, _ = await load_trip_for_owner(db, trip_id, auth.user.id)
    return [_to_day_out(d) for d in sorted(trip.days, key=lambda x: x.day_number)]


@trips_router.post("/{trip_id}/days", response_model=ItineraryDayOut, status_code=status.HTTP_201_CREATED)
async def add_or_duplicate_trip_day(
    trip_id: uuid.UUID,
    payload: ItineraryDayCreateIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    trip, _ = await load_trip_for_owner(db, trip_id, auth.user.id)
    next_num = max((d.day_number for d in trip.days), default=0) + 1
    next_date = trip.start_date + timedelta(days=next_num - 1) if trip.start_date else None

    source_day = None
    if payload.duplicate_from_day_id:
        source_day = next((d for d in trip.days if d.id == payload.duplicate_from_day_id), None)
        if not source_day:
            raise HTTPException(status_code=404, detail="Source day not found on this trip")

    new_day = ItineraryDay(
        trip_id=trip.id,
        day_number=next_num,
        trip_date=next_date,
        title=payload.title or (f"{source_day.title} (Copy)" if source_day else f"Day {next_num}"),
        summary=payload.summary or (source_day.summary if source_day else None),
    )
    db.add(new_day)
    await db.flush()

    if source_day:
        for idx, s in enumerate(sorted(source_day.stops, key=lambda x: x.order_index)):
            db.add(
                ItineraryStop(
                    day_id=new_day.id,
                    attraction_id=s.attraction_id,
                    title=s.title,
                    custom_activity_name=s.custom_activity_name,
                    stop_type=s.stop_type,
                    time_of_day=s.time_of_day,
                    start_time=s.start_time,
                    end_time=s.end_time,
                    duration_minutes=s.duration_minutes,
                    transport_mode=s.transport_mode,
                    route_status=s.route_status,
                    estimated_cost_usd=s.estimated_cost_usd,
                    notes=s.notes,
                    latitude=s.latitude,
                    longitude=s.longitude,
                    order_index=idx,
                )
            )

    trip.duration_days = next_num
    await db.commit()
    loaded_day, _, _ = await load_day_for_owner(db, new_day.id, auth.user.id)
    return _to_day_out(loaded_day)


@days_router.patch("/{day_id}", response_model=ItineraryDayOut)
async def patch_day(
    day_id: uuid.UUID,
    payload: ItineraryDayPatchIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    day, _, _ = await load_day_for_owner(db, day_id, auth.user.id)
    if payload.title is not None:
        day.title = payload.title
    if payload.summary is not None:
        day.summary = payload.summary
    if payload.date is not None:
        day.trip_date = payload.date
    await db.commit()
    refreshed, _, _ = await load_day_for_owner(db, day.id, auth.user.id)
    return _to_day_out(refreshed)


@days_router.delete("/{day_id}")
async def delete_day(
    day_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    day, trip, _ = await load_day_for_owner(db, day_id, auth.user.id)
    if len(trip.days) <= 1:
        raise HTTPException(status_code=400, detail="Cannot delete the only day in a trip")
    await db.delete(day)
    await db.flush()
    remaining = sorted(
        [d for d in trip.days if d.id != day.id], key=lambda x: x.day_number
    )
    for idx, d in enumerate(remaining, start=1):
        d.day_number = idx
    trip.duration_days = len(remaining)
    await db.commit()
    return {"deleted": True}


@days_router.post("/{day_id}/stops", response_model=ItineraryDayOut, status_code=status.HTTP_201_CREATED)
async def add_stop_to_day(
    day_id: uuid.UUID,
    payload: ItineraryStopCreateIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    day, trip, dest = await load_day_for_owner(db, day_id, auth.user.id)
    lat = None
    lon = None
    title = payload.title
    custom_name = None
    est_cost = None
    notes = payload.notes

    if payload.attraction_id:
        attr = (
            await db.execute(
                select(Attraction).where(
                    Attraction.id == payload.attraction_id,
                    Attraction.deleted_at.is_(None),
                    Attraction.is_published.is_(True),
                )
            )
        ).scalar_one_or_none()
        if not attr:
            raise HTTPException(status_code=404, detail="Attraction not found")
        if attr.destination_id != trip.destination_id:
            raise HTTPException(status_code=400, detail="Attraction does not belong to this trip destination")
        title = title or attr.name
        lat = float(attr.latitude)
        lon = float(attr.longitude)
        est_cost = attr.estimated_entry_fee
        if not notes:
            notes = attr.opening_hours_notes or attr.entry_fee_notes
    else:
        if not title:
            title = "Rest & Free Time" if payload.stop_type == "rest" else "Custom Activity"
        custom_name = title
        if payload.stop_type == "custom":
            lat = float(dest.latitude)
            lon = float(dest.longitude)

    db.add(
        ItineraryStop(
            day_id=day.id,
            attraction_id=payload.attraction_id,
            title=title,
            custom_activity_name=custom_name,
            stop_type=payload.stop_type,
            time_of_day=payload.time_of_day,
            start_time=payload.start_time,
            duration_minutes=payload.duration_minutes,
            transport_mode=payload.transport_mode,
            estimated_cost_usd=est_cost,
            notes=notes,
            latitude=lat,
            longitude=lon,
            order_index=len(day.stops),
        )
    )
    await db.commit()
    refreshed, _, _ = await load_day_for_owner(db, day.id, auth.user.id)
    return _to_day_out(refreshed)


@days_router.post("/{day_id}/reorder", response_model=ItineraryDayOut)
async def reorder_day_stops(
    day_id: uuid.UUID,
    payload: ItineraryReorderIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    day, _, _ = await load_day_for_owner(db, day_id, auth.user.id)
    existing_ids = {s.id for s in day.stops}
    if set(payload.stop_ids) != existing_ids:
        raise HTTPException(status_code=400, detail="stop_ids must exactly match day stops")

    pos_map = {sid: idx for idx, sid in enumerate(payload.stop_ids)}
    for s in day.stops:
        s.order_index = pos_map[s.id]
    await db.commit()
    refreshed, _, _ = await load_day_for_owner(db, day.id, auth.user.id)
    return _to_day_out(refreshed)


@stops_router.patch("/{stop_id}", response_model=TripOut)
async def patch_stop(
    stop_id: uuid.UUID,
    payload: ItineraryStopPatchIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    stop, current_day, trip, _ = await load_stop_for_owner(db, stop_id, auth.user.id)
    if payload.day_id is not None and payload.day_id != current_day.id:
        target_day, target_trip, _ = await load_day_for_owner(db, payload.day_id, auth.user.id)
        if target_trip.id != trip.id:
            raise HTTPException(status_code=400, detail="Cannot move stop to another trip")
        stop.day_id = target_day.id
        stop.order_index = len(target_day.stops)
    if payload.title is not None:
        stop.title = payload.title
    if payload.time_of_day is not None:
        stop.time_of_day = payload.time_of_day
    if payload.start_time is not None:
        stop.start_time = payload.start_time
    if payload.duration_minutes is not None:
        stop.duration_minutes = payload.duration_minutes
    if payload.transport_mode is not None:
        stop.transport_mode = payload.transport_mode
    if payload.notes is not None:
        stop.notes = payload.notes

    await db.commit()
    loaded, dest = await load_trip_for_owner(db, trip.id, auth.user.id)
    return to_trip_out(loaded, dest)


@stops_router.delete("/{stop_id}")
async def delete_stop(
    stop_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    stop, day, _, _ = await load_stop_for_owner(db, stop_id, auth.user.id)
    await db.delete(stop)
    await db.flush()
    remaining = sorted([s for s in day.stops if s.id != stop.id], key=lambda x: x.order_index)
    for idx, s in enumerate(remaining):
        s.order_index = idx
    await db.commit()
    return {"deleted": True}


@trips_router.post(
    "/{trip_id}/share",
    dependencies=[Depends(rate_limit("trip_share", max_requests=30, window_seconds=60))],
)
async def share_trip_v2(
    trip_id: uuid.UUID,
    payload: TripShareCreateIn | None = None,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    return await create_share_link(
        db,
        trip_id,
        auth.user.id,
        expires_in_hours=payload.expires_in_hours if payload else None,
        permission=payload.permission if payload else "view",
    )


@trips_router.delete("/{trip_id}/share")
async def revoke_trip_share_v2(
    trip_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    return await revoke_share_links(db, trip_id, auth.user.id)


@shared_trips_router.get(
    "/{token}",
    response_model=SharedTripOut,
    dependencies=[Depends(rate_limit("shared_trip_read", max_requests=120, window_seconds=60))],
)
async def get_shared_trip_v2(token: str, db: AsyncSession = Depends(get_db)):
    return await resolve_shared_trip(db, token)


@shared_trips_router.post(
    "/{token}/save",
    response_model=TripOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit("shared_trip_save", max_requests=30, window_seconds=60))],
)
async def save_shared_trip_to_account(
    token: str,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    shared = await resolve_shared_trip(db, token)
    orig = (
        await db.execute(
            select(Trip)
            .where(Trip.id == shared.id, Trip.deleted_at.is_(None))
            .options(selectinload(Trip.days).selectinload(ItineraryDay.stops))
        )
    ).scalar_one_or_none()
    if not orig:
        raise HTTPException(status_code=404, detail="Shared trip not found")

    copy_trip = Trip(
        owner_id=auth.user.id,
        destination_id=orig.destination_id,
        title=f"{orig.title} (Saved)",
        start_date=orig.start_date,
        end_date=orig.end_date,
        duration_days=orig.duration_days,
        travelers_count=orig.travelers_count,
        adults_count=orig.adults_count,
        children_count=orig.children_count,
        infants_count=orig.infants_count,
        budget_tier=orig.budget_tier,
        currency_code=orig.currency_code,
        custom_budget_usd=orig.custom_budget_usd,
        estimated_total_usd=orig.estimated_total_usd,
        budget_breakdown_json=orig.budget_breakdown_json,
        warnings_json=orig.warnings_json,
        pace=orig.pace,
        interests_json=orig.interests_json,
        status="planning",
        notes=orig.notes,
    )
    db.add(copy_trip)
    await db.flush()
    for d in orig.days:
        nd = ItineraryDay(
            trip_id=copy_trip.id,
            day_number=d.day_number,
            trip_date=d.trip_date,
            title=d.title,
            summary=d.summary,
            estimated_cost_usd=d.estimated_cost_usd,
        )
        db.add(nd)
        await db.flush()
        for s in d.stops:
            ns = ItineraryStop(
                day_id=nd.id,
                attraction_id=s.attraction_id,
                title=s.title,
                custom_activity_name=s.custom_activity_name,
                stop_type=s.stop_type,
                time_of_day=s.time_of_day,
                start_time=s.start_time,
                end_time=s.end_time,
                duration_minutes=s.duration_minutes,
                travel_minutes_from_prev=s.travel_minutes_from_prev,
                travel_distance_km=s.travel_distance_km,
                transport_mode=s.transport_mode,
                route_status=s.route_status,
                estimated_cost_usd=s.estimated_cost_usd,
                notes=s.notes,
                latitude=s.latitude,
                longitude=s.longitude,
                order_index=s.order_index,
            )
            db.add(ns)
    await write_audit_log(db, auth.user.id, "trip.saved_from_share", "trip", str(copy_trip.id))
    await db.commit()
    loaded = (
        await db.execute(
            select(Trip)
            .where(Trip.id == copy_trip.id)
            .options(selectinload(Trip.days).selectinload(ItineraryDay.stops), selectinload(Trip.preference))
        )
    ).scalar_one()
    dest = (
        await db.execute(select(Destination).where(Destination.id == copy_trip.destination_id))
    ).scalar_one_or_none()
    return to_trip_out(loaded, dest)


@trips_router.post("/{trip_id}/expenses", response_model=ExpenseOut, status_code=status.HTTP_201_CREATED)
async def create_trip_expense(
    trip_id: uuid.UUID,
    payload: ExpenseCreateIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    trip, _ = await load_trip_for_owner(db, trip_id, auth.user.id)
    exp = Expense(
        trip_id=trip.id,
        itinerary_day_id=payload.itinerary_day_id,
        category=payload.category,
        title=payload.title,
        amount_usd=payload.amount_usd,
        original_currency=payload.original_currency,
        original_amount=payload.original_amount if payload.original_amount is not None else payload.amount_usd,
        expense_type=payload.expense_type,
        notes=payload.notes,
        incurred_at=datetime.now(timezone.utc),
    )
    db.add(exp)
    await db.commit()
    await db.refresh(exp)
    return to_expense_out(exp)


@trips_router.get("/{trip_id}/expenses", response_model=list[ExpenseOut])
async def list_trip_expenses(
    trip_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    trip, _ = await load_trip_for_owner(db, trip_id, auth.user.id)
    rows = (
        await db.execute(
            select(Expense).where(Expense.trip_id == trip.id).order_by(Expense.created_at.desc())
        )
    ).scalars().all()
    return [to_expense_out(e) for e in rows]


@expenses_router.patch("/{expense_id}", response_model=ExpenseOut)
async def patch_trip_expense(
    expense_id: uuid.UUID,
    payload: ExpensePatchIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    exp, _ = await load_expense_for_owner(db, expense_id, auth.user.id)
    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(exp, field, val)
    await db.commit()
    await db.refresh(exp)
    return to_expense_out(exp)


@expenses_router.delete("/{expense_id}")
async def delete_trip_expense(
    expense_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    exp, _ = await load_expense_for_owner(db, expense_id, auth.user.id)
    await db.delete(exp)
    await db.commit()
    return {"deleted": True}


@trips_router.post("/{trip_id}/export")
async def export_trip_summary(
    trip_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    trip, dest = await load_trip_for_owner(db, trip_id, auth.user.id)
    trip_out = to_trip_out(trip, dest)
    await write_audit_log(db, auth.user.id, "trip.exported", "trip", str(trip.id))
    await db.commit()
    return {
        "trip": trip_out,
        "printable_html": build_printable_html(trip_out),
    }
