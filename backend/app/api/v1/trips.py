import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import AuthContext, get_current_auth
from app.core.database import get_db
from app.core.rate_limit import rate_limit
from app.models.geography import Attraction, Destination
from app.models.trips import ItineraryDay, ItineraryStop, Trip
from app.schemas.trips import (
    ItineraryStopAddIn,
    SharedTripOut,
    TripCreateIn,
    TripGenerateIn,
    TripOut,
    TripPatchIn,
)
from app.services.trip_service import (
    create_blank_trip_service,
    create_share_link,
    generate_and_persist_trip,
    load_trip_for_owner,
    resolve_shared_trip,
    to_trip_out,
    update_trip_service,
)

router = APIRouter(prefix="/itineraries", tags=["itineraries"])


@router.get("", response_model=list[TripOut])
async def list_my_trips(
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    trips = (
        await db.execute(
            select(Trip)
            .where(Trip.owner_id == auth.user.id, Trip.deleted_at.is_(None))
            .options(selectinload(Trip.days).selectinload(ItineraryDay.stops), selectinload(Trip.preference))
            .order_by(Trip.updated_at.desc())
        )
    ).scalars().all()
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


@router.post(
    "/generate",
    response_model=TripOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit("itinerary_generate", max_requests=25, window_seconds=60))],
)
async def generate_itinerary_endpoint(
    payload: TripGenerateIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    return await generate_and_persist_trip(db, auth.user.id, payload)


@router.post("", response_model=TripOut, status_code=status.HTTP_201_CREATED)
async def create_blank_trip(
    payload: TripCreateIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    return await create_blank_trip_service(db, auth.user.id, payload)


@router.get("/shared/{share_token}", response_model=SharedTripOut)
async def get_shared_itinerary(share_token: str, db: AsyncSession = Depends(get_db)):
    return await resolve_shared_trip(db, share_token)


@router.get("/{trip_id}", response_model=TripOut)
async def get_trip(
    trip_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    trip, dest = await load_trip_for_owner(db, trip_id, auth.user.id)
    return to_trip_out(trip, dest)


@router.patch("/{trip_id}", response_model=TripOut)
async def update_trip(
    trip_id: uuid.UUID,
    payload: TripPatchIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    return await update_trip_service(db, trip_id, auth.user.id, payload)


@router.post("/{trip_id}/share")
async def share_trip(
    trip_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    return await create_share_link(db, trip_id, auth.user.id)


@router.post("/{trip_id}/duplicate", response_model=TripOut)
async def duplicate_trip(
    trip_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    orig, dest = await load_trip_for_owner(db, trip_id, auth.user.id)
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
        new_day = ItineraryDay(
            trip_id=copy_trip.id,
            day_number=d.day_number,
            trip_date=d.trip_date,
            title=d.title,
            summary=d.summary,
            estimated_cost_usd=d.estimated_cost_usd,
        )
        db.add(new_day)
        await db.flush()
        for s in d.stops:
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
    loaded, loaded_dest = await load_trip_for_owner(db, copy_trip.id, auth.user.id)
    return to_trip_out(loaded, loaded_dest)


@router.post("/{trip_id}/stops", response_model=TripOut)
async def add_attraction_stop_to_trip(
    trip_id: uuid.UUID,
    payload: ItineraryStopAddIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    trip, _ = await load_trip_for_owner(db, trip_id, auth.user.id)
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

    target_day = next((d for d in trip.days if d.day_number == payload.day_number), None)
    if not target_day:
        if trip.days:
            target_day = trip.days[0]
        else:
            target_day = ItineraryDay(trip_id=trip.id, day_number=1, title="Day 1")
            db.add(target_day)
            await db.flush()

    next_index = len(target_day.stops)
    db.add(
        ItineraryStop(
            day_id=target_day.id,
            attraction_id=attr.id,
            title=attr.name,
            stop_type="attraction",
            time_of_day=payload.time_of_day,
            duration_minutes=attr.recommended_duration_minutes,
            estimated_cost_usd=attr.estimated_entry_fee,
            notes=payload.notes or attr.opening_hours_notes or attr.entry_fee_notes,
            latitude=attr.latitude,
            longitude=attr.longitude,
            order_index=next_index,
        )
    )
    await db.commit()
    loaded, loaded_dest = await load_trip_for_owner(db, trip.id, auth.user.id)
    return to_trip_out(loaded, loaded_dest)


@router.delete("/{trip_id}")
async def delete_trip(
    trip_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    trip, _ = await load_trip_for_owner(db, trip_id, auth.user.id)
    trip.deleted_at = datetime.now(timezone.utc)
    await db.commit()
    return {"deleted": True}
