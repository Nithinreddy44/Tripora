import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import AuthContext, get_current_auth, get_optional_auth
from app.core.database import get_db
from app.core.rate_limit import rate_limit
from app.models.bookings import TravelSearchRecord
from app.models.geography import Destination
from app.models.trips import TravelAlert
from app.schemas.bookings import FlightsSearchIn
from app.schemas.travel import (
    BusSearchIn,
    LocalTransportSearchIn,
    TrainSearchIn,
    TravelAlertCreateIn,
    TravelAlertOut,
    TravelCostEstimateIn,
    TravelCostEstimateOut,
    TravelSearchRequestIn,
    UnifiedTravelSearchResponse,
)
from app.services.booking_service import get_booking_provider_matrix, search_flights
from app.services.travel_service import (
    bus_adapter,
    calculate_travel_cost_estimate,
    create_travel_alert,
    local_transport_adapter,
    resolve_destination,
    run_unified_travel_search,
    to_alert_out,
    train_adapter,
)

router = APIRouter(tags=["travel-hub"])


@router.post(
    "/travel/search",
    response_model=UnifiedTravelSearchResponse,
    dependencies=[Depends(rate_limit("travel_search", max_requests=40, window_seconds=60))],
)
async def unified_travel_search_endpoint(
    payload: TravelSearchRequestIn,
    auth: AuthContext | None = Depends(get_optional_auth),
    db: AsyncSession = Depends(get_db),
):
    return await run_unified_travel_search(
        db=db,
        payload=payload,
        user_id=auth.user.id if auth else None,
    )


@router.post(
    "/travel/trains/search",
    dependencies=[Depends(rate_limit("travel_trains", max_requests=45, window_seconds=60))],
)
async def search_trains_endpoint(
    payload: TrainSearchIn,
    direction: str = Query(default="outbound", pattern="^(outbound|return)$"),
    db: AsyncSession = Depends(get_db),
):
    dest = await resolve_destination(db, payload.destination_slug)
    results, notices = await train_adapter.search_trains(
        dest=dest,
        origin_query=payload.origin_query,
        travel_date=payload.travel_date,
        direction="return" if direction == "return" else "outbound",
        currency=payload.currency.upper(),
    )
    return {"results": results, "provider_notices": notices}


@router.get("/travel/trains/{train_id}/schedule")
async def get_train_schedule_endpoint(train_id: str):
    return {
        "train_id": train_id,
        "live_configured": train_adapter.is_live_configured(),
        "status": "enquiry_unavailable" if not train_adapter.is_live_configured() else "available",
        "stops": [],
        "note": "Detailed live train schedules require authorized IRCTC TIES credentials.",
    }


@router.get("/travel/trains/{train_id}/availability")
async def get_train_availability_endpoint(train_id: str):
    return {
        "train_id": train_id,
        "availability_status": "enquiry_unavailable",
        "live_checked": False,
        "note": "Seat availability is never simulated without a live authorized railway enquiry response.",
    }


@router.post(
    "/travel/buses/search",
    dependencies=[Depends(rate_limit("travel_buses", max_requests=45, window_seconds=60))],
)
async def search_buses_endpoint(
    payload: BusSearchIn,
    direction: str = Query(default="outbound", pattern="^(outbound|return)$"),
    db: AsyncSession = Depends(get_db),
):
    dest = await resolve_destination(db, payload.destination_slug)
    results, notices = await bus_adapter.search_buses(
        dest=dest,
        origin_query=payload.origin_query,
        travel_date=payload.travel_date,
        direction="return" if direction == "return" else "outbound",
        currency=payload.currency.upper(),
    )
    return {"results": results, "provider_notices": notices}


@router.get("/travel/buses/{bus_id}/details")
async def get_bus_details_endpoint(bus_id: str):
    return {
        "bus_id": bus_id,
        "live_configured": bus_adapter.is_live_configured(),
        "seat_map_available": False,
        "note": "Live bus operator schedules require an approved bus partner API key.",
    }


@router.get("/travel/buses/{bus_id}/seats")
async def get_bus_seats_endpoint(bus_id: str):
    return {
        "bus_id": bus_id,
        "seat_map_available": False,
        "seats": [],
        "note": "Live bus seat maps are never fabricated when no bus inventory provider is configured.",
    }


@router.post(
    "/travel/flights/search",
    dependencies=[Depends(rate_limit("travel_flights", max_requests=45, window_seconds=60))],
)
async def search_travel_flights_endpoint(
    payload: FlightsSearchIn,
    db: AsyncSession = Depends(get_db),
):
    return await search_flights(db, payload)


@router.post(
    "/local-transport/search",
    dependencies=[Depends(rate_limit("local_transport", max_requests=45, window_seconds=60))],
)
async def search_local_transport_endpoint(
    payload: LocalTransportSearchIn,
    db: AsyncSession = Depends(get_db),
):
    dest = await resolve_destination(db, payload.destination_slug)
    options = await local_transport_adapter.search_local_transport(
        dest=dest,
        origin_label=payload.origin_label,
        currency=payload.currency.upper(),
    )
    return {"destination_slug": dest.slug, "results": options}


@router.post(
    "/travel/cost-estimate",
    response_model=TravelCostEstimateOut,
    dependencies=[Depends(rate_limit("travel_cost", max_requests=60, window_seconds=60))],
)
async def estimate_travel_cost_endpoint(
    payload: TravelCostEstimateIn,
    db: AsyncSession = Depends(get_db),
):
    return await calculate_travel_cost_estimate(db, payload)


@router.get("/travel/providers/status")
async def travel_providers_status_endpoint():
    return {
        "providers": [
            *get_booking_provider_matrix(),
            {
                "key": "indian_railways_ties",
                "name": "Indian Railways / IRCTC TIES",
                "category": "trains",
                "configured": train_adapter.is_live_configured(),
                "status": "connected" if train_adapter.is_live_configured() else "awaiting_credentials",
            },
            {
                "key": "bus_partner_api",
                "name": "RTC & Bus Partner Inventory",
                "category": "buses",
                "configured": bus_adapter.is_live_configured(),
                "status": "connected" if bus_adapter.is_live_configured() else "awaiting_credentials",
            },
        ],
        "note": "API keys remain strictly server-side.",
    }


@router.get("/travel/searches")
async def list_my_travel_searches(
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(
            select(TravelSearchRecord)
            .where(TravelSearchRecord.user_id == auth.user.id, TravelSearchRecord.deleted_at.is_(None))
            .order_by(TravelSearchRecord.created_at.desc())
            .limit(20)
        )
    ).scalars().all()
    return [
        {
            "id": str(r.id),
            "origin_query": r.origin_query,
            "destination_slug": r.destination_slug,
            "departure_date": r.departure_date.isoformat(),
            "return_date": r.return_date.isoformat() if r.return_date else None,
            "adults": r.adults,
            "children": r.children,
            "rooms": r.rooms,
            "accommodation_category": r.accommodation_category,
            "currency_code": r.currency_code,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


@router.get("/travel/searches/{search_id}")
async def get_my_travel_search(
    search_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    rec = (
        await db.execute(
            select(TravelSearchRecord).where(
                TravelSearchRecord.id == search_id,
                TravelSearchRecord.user_id == auth.user.id,
                TravelSearchRecord.deleted_at.is_(None),
            )
        )
    ).scalar_one_or_none()
    if not rec:
        raise HTTPException(status_code=404, detail="Saved search not found")
    return {
        "id": str(rec.id),
        "origin_query": rec.origin_query,
        "destination_slug": rec.destination_slug,
        "departure_date": rec.departure_date.isoformat(),
        "return_date": rec.return_date.isoformat() if rec.return_date else None,
        "is_round_trip": rec.is_round_trip,
        "adults": rec.adults,
        "children": rec.children,
        "rooms": rec.rooms,
        "accommodation_category": rec.accommodation_category,
        "preferred_transport": rec.preferred_transport,
        "budget_per_person": float(rec.budget_per_person) if rec.budget_per_person is not None else None,
        "currency_code": rec.currency_code,
        "created_at": rec.created_at.isoformat(),
    }


@router.get("/alerts", response_model=list[TravelAlertOut])
async def list_my_alerts(
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(
            select(TravelAlert, Destination.name)
            .join(Destination, Destination.id == TravelAlert.destination_id)
            .where(TravelAlert.user_id == auth.user.id)
            .order_by(TravelAlert.created_at.desc())
        )
    ).all()
    return [to_alert_out(alert, dest_name) for alert, dest_name in rows]


@router.post(
    "/alerts",
    response_model=TravelAlertOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit("alerts_write", max_requests=25, window_seconds=60))],
)
async def create_my_alert(
    payload: TravelAlertCreateIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    return await create_travel_alert(db, auth.user.id, payload)


@router.delete("/alerts/{alert_id}")
async def delete_my_alert(
    alert_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    alert = (
        await db.execute(
            select(TravelAlert).where(TravelAlert.id == alert_id, TravelAlert.user_id == auth.user.id)
        )
    ).scalar_one_or_none()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    await db.delete(alert)
    await db.commit()
    return {"deleted": True}
