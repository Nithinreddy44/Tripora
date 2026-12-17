"""
Phase 8 Unified Travel Search, Cost Estimator, Explainable Recommendations & Alerts Service.
"""

import asyncio
import json
import uuid
from datetime import datetime, timezone
from types import SimpleNamespace

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.integrations.currency import get_exchange_rates
from app.integrations.travel_providers import (
    BusProviderAdapter,
    LocalTransportAdapter,
    TrainProviderAdapter,
)
from app.models.bookings import TravelSearchRecord
from app.models.geography import Country, Destination
from app.models.trips import TravelAlert
from app.schemas.bookings import (
    ActivitiesSearchIn,
    FlightsSearchIn,
    StaysSearchIn,
)
from app.schemas.travel import (
    TravelAlertCreateIn,
    TravelAlertOut,
    TravelCombinationOption,
    TravelCostEstimateIn,
    TravelCostEstimateOut,
    TravelRecommendationOut,
    TravelSearchRequestIn,
    UnifiedTravelSearchResponse,
)
from app.services.booking_service import (
    search_activities,
    search_flights,
    search_stays,
)

train_adapter = TrainProviderAdapter()
bus_adapter = BusProviderAdapter()
local_transport_adapter = LocalTransportAdapter()


async def resolve_destination(db: AsyncSession, slug: str) -> Destination:
    cleaned = slug.strip()
    dest = (
        await db.execute(
            select(Destination).where(
                Destination.slug == cleaned,
                Destination.deleted_at.is_(None),
            )
        )
    ).scalar_one_or_none()
    if dest:
        return dest

    # Support free-text place/district/state queries like "Alluri Sitharama Raju, Andhra Pradesh"
    parts = [p.strip() for p in cleaned.split(",") if p.strip()]
    for part in parts:
        matched = (
            await db.execute(
                select(Destination)
                .where(
                    Destination.deleted_at.is_(None),
                    Destination.name.ilike(f"%{part}%"),
                )
                .limit(1)
            )
        ).scalar_one_or_none()
        if matched:
            return matched

    if "," in cleaned or "india" in cleaned.lower():
        india_fallback = (
            await db.execute(
                select(Destination)
                .join(Country, Destination.country_id == Country.id)
                .where(
                    Destination.deleted_at.is_(None),
                    Country.name.ilike("%India%"),
                )
                .limit(1)
            )
        ).scalar_one_or_none()
        if india_fallback:
            return india_fallback

    raise HTTPException(status_code=404, detail=f"Destination '{slug}' not found")


async def calculate_travel_cost_estimate(
    db: AsyncSession, payload: TravelCostEstimateIn
) -> TravelCostEstimateOut:
    dest = await resolve_destination(db, payload.destination_slug)
    cur = payload.currency.upper()
    rates_data = await get_exchange_rates(db, base_currency="USD")
    rates = rates_data.get("rates") or {"USD": 1.0}
    rate = float(rates.get(cur, 1.0)) if cur in rates else 1.0
    effective_cur = cur if cur in rates else "USD"
    rate_source = str(rates_data.get("source") or "Open Exchange Rates")

    travelers = max(1, payload.adults + payload.children)
    daily_usd = float(dest.estimated_daily_budget_usd or 45.0)
    daily_converted = round(daily_usd * rate, 2)

    # Estimated food + local baseline when user hasn't supplied live amounts
    est_food = round(daily_converted * 0.35 * travelers * payload.nights, 2)
    est_stay_fallback = (
        payload.accommodation_total
        if payload.accommodation_total > 0
        else round(daily_converted * 0.45 * payload.nights, 2)
    )
    est_local = (
        payload.local_transport_total
        if payload.local_transport_total > 0
        else round(daily_converted * 0.15 * payload.nights, 2)
    )
    est_activities = (
        payload.activities_total
        if payload.activities_total > 0
        else round(daily_converted * 0.10 * travelers * payload.nights, 2)
    )

    estimated_total = round(
        payload.outbound_fare_total
        + payload.return_fare_total
        + est_stay_fallback
        + est_local
        + est_food
        + est_activities,
        2,
    )

    # Option A/B/C comparison estimates clearly labeled as estimated
    opt_a_total = round((daily_converted * 0.65 * payload.nights) + (daily_converted * 0.35 * travelers), 2)
    opt_b_total = round((daily_converted * 0.90 * payload.nights) + (daily_converted * 0.45 * travelers), 2)
    opt_c_total = round((daily_converted * 1.45 * payload.nights) + (daily_converted * 1.15 * travelers), 2)

    combinations = [
        TravelCombinationOption(
            option_id="train-hostel",
            label="Option A: Train + Hostel / Dorm",
            transport_mode="Train",
            accommodation_tier="Hostel / Budget Dorm",
            estimated_total=opt_a_total,
            estimated_per_person=round(opt_a_total / travelers, 2),
            currency=effective_cur,
            tradeoff_summary="Lowest estimated cost; overnight rail saves a hotel night when routes match.",
            is_estimate=True,
        ),
        TravelCombinationOption(
            option_id="bus-budget-hotel",
            label="Option B: Sleeper Bus + Budget Hotel",
            transport_mode="Bus",
            accommodation_tier="Budget Private Room",
            estimated_total=opt_b_total,
            estimated_per_person=round(opt_b_total / travelers, 2),
            currency=effective_cur,
            tradeoff_summary="Balanced private stay with flexible highway departures.",
            is_estimate=True,
        ),
        TravelCombinationOption(
            option_id="flight-standard-hotel",
            label="Option C: Flight + Standard Hotel",
            transport_mode="Flight",
            accommodation_tier="Standard Hotel",
            estimated_total=opt_c_total,
            estimated_per_person=round(opt_c_total / travelers, 2),
            currency=effective_cur,
            tradeoff_summary="Shortest transit time on long corridors; higher combined fare and airport transfer cost.",
            is_estimate=True,
        ),
    ]

    return TravelCostEstimateOut(
        currency=effective_cur,
        exchange_rate_source=rate_source,
        last_checked_at=datetime.now(timezone.utc),
        confirmed_total=round(payload.confirmed_total, 2),
        live_provider_total=round(payload.live_provider_total, 2),
        estimated_total=estimated_total,
        user_entered_total=round(payload.user_other_expenses, 2),
        cost_per_person=round(estimated_total / travelers, 2),
        cost_per_day=round(estimated_total / max(1, payload.nights), 2),
        breakdown={
            "outbound_transport_est": round(payload.outbound_fare_total, 2),
            "return_transport_est": round(payload.return_fare_total, 2),
            "accommodation_est": round(est_stay_fallback, 2),
            "local_transport_est": round(est_local, 2),
            "food_est": est_food,
            "activities_est": round(est_activities, 2),
            "user_other_expenses": round(payload.user_other_expenses, 2),
        },
        combinations=combinations,
        disclaimer=(
            "Confirmed totals, live provider prices, and destination baseline estimates are tracked "
            "separately. Estimated figures never represent guaranteed live booking fares."
        ),
    )


async def run_unified_travel_search(
    db: AsyncSession,
    payload: TravelSearchRequestIn,
    user_id: uuid.UUID | None = None,
) -> UnifiedTravelSearchResponse:
    dest = await resolve_destination(db, payload.destination_slug)
    raw_dest = payload.destination_slug.strip()
    is_custom_place = dest.slug.lower() != raw_dest.lower() and dest.name.lower() != raw_dest.lower()
    display_dest_name = raw_dest if is_custom_place else dest.name
    transit_dest = (
        SimpleNamespace(
            slug=dest.slug,
            name=display_dest_name,
            country_id=dest.country_id,
            transit_details_json="{}",
        )
        if is_custom_place
        else dest
    )
    cur = payload.currency.upper()
    travelers_total = payload.adults + payload.children
    nights = (
        max(1, (payload.return_date - payload.departure_date).days)
        if payload.return_date
        else max(1, dest.recommended_days_min)
    )

    outbound_trains_task = train_adapter.search_trains(
        dest=transit_dest,
        origin_query=payload.origin_query,
        travel_date=payload.departure_date,
        direction="outbound",
        currency=cur,
    )
    outbound_buses_task = bus_adapter.search_buses(
        dest=transit_dest,
        origin_query=payload.origin_query,
        travel_date=payload.departure_date,
        direction="outbound",
        currency=cur,
    )
    cat_norm = payload.accommodation_category.lower()
    stays_tier = (
        "luxury"
        if any(k in cat_norm for k in ("luxury", "premium", "resort"))
        else "mid_range"
        if any(k in cat_norm for k in ("mid", "standard", "homestay", "apartment"))
        else "budget"
    )
    stays_prop_type = (
        "hostel"
        if "hostel" in cat_norm or "dorm" in cat_norm
        else "hotel"
        if "hotel" in cat_norm
        else None
    )

    stays_task = search_stays(
        db,
        StaysSearchIn(
            destination_slug=dest.slug,
            query=display_dest_name if is_custom_place else None,
            check_in=payload.departure_date,
            check_out=payload.return_date,
            adults=payload.adults,
            children=payload.children,
            rooms=payload.rooms,
            category=stays_tier,
            property_type=stays_prop_type,
            currency=cur,
            limit=12,
        ),
    )
    activities_task = search_activities(
        db,
        ActivitiesSearchIn(
            destination_slug=dest.slug,
            currency=cur,
            limit=10,
        ),
    )
    local_task = local_transport_adapter.search_local_transport(
        dest=transit_dest,
        origin_label=f"{display_dest_name} Railway Station / Bus Stand",
        currency=cur,
    )

    tasks = [outbound_trains_task, outbound_buses_task, stays_task, activities_task, local_task]
    if payload.is_round_trip and payload.return_date:
        tasks.append(
            train_adapter.search_trains(
                dest=transit_dest,
                origin_query=payload.origin_query,
                travel_date=payload.return_date,
                direction="return",
                currency=cur,
            )
        )
        tasks.append(
            bus_adapter.search_buses(
                dest=transit_dest,
                origin_query=payload.origin_query,
                travel_date=payload.return_date,
                direction="return",
                currency=cur,
            )
        )

    results = await asyncio.gather(*tasks, return_exceptions=True)

    outbound_trains, train_out_notices = (
        results[0] if not isinstance(results[0], Exception) else ([], [])
    )
    outbound_buses, bus_out_notices = (
        results[1] if not isinstance(results[1], Exception) else ([], [])
    )
    stays_res = results[2] if not isinstance(results[2], Exception) else None
    acts_res = results[3] if not isinstance(results[3], Exception) else None
    local_opts = results[4] if not isinstance(results[4], Exception) else []

    return_trains, train_ret_notices = (
        results[5]
        if payload.is_round_trip and len(results) > 5 and not isinstance(results[5], Exception)
        else ([], [])
    )
    return_buses, bus_ret_notices = (
        results[6]
        if payload.is_round_trip and len(results) > 6 and not isinstance(results[6], Exception)
        else ([], [])
    )

    # Optional flight discovery (Amadeus if configured; honest unavailable notice otherwise)
    outbound_flights_res = await search_flights(
        db,
        FlightsSearchIn(
            origin=payload.origin_query[:3].upper(),
            destination=dest.name[:3].upper(),
            departure_date=payload.departure_date,
            return_date=payload.return_date,
            adults=payload.adults,
            currency=cur,
            limit=6,
        ),
    )

    cost_est = await calculate_travel_cost_estimate(
        db,
        TravelCostEstimateIn(
            destination_slug=dest.slug,
            nights=nights,
            adults=payload.adults,
            children=payload.children,
            currency=cur,
        ),
    )

    recommendations = [
        TravelRecommendationOut(
            title=f"Train + Hostel / Budget Hotel to {display_dest_name}",
            reason=(
                f"For {travelers_total} travelers over {nights} nights, rail arrival at "
                f"{outbound_trains[0].arrival_station if outbound_trains else display_dest_name} keeps "
                "intercity and last-mile costs predictable."
            ),
            category="combination",
            evidence_status="estimated",
        ),
        TravelRecommendationOut(
            title=f"Best Seasonal Window: {dest.best_season}",
            reason=f"{display_dest_name} is best visited during {dest.best_season}.",
            category="timing",
            evidence_status="verified_data",
        ),
    ]

    notices = [
        *train_out_notices,
        *train_ret_notices,
        *bus_out_notices,
        *bus_ret_notices,
        *(stays_res.provider_notices if stays_res else []),
        *(outbound_flights_res.provider_notices if outbound_flights_res else []),
    ]

    search_id: uuid.UUID | None = None
    if user_id is not None:
        rec = TravelSearchRecord(
            user_id=user_id,
            origin_query=payload.origin_query.strip(),
            destination_slug=dest.slug,
            departure_date=payload.departure_date,
            return_date=payload.return_date,
            is_round_trip=payload.is_round_trip,
            flexible_dates=payload.flexible_dates,
            adults=payload.adults,
            children=payload.children,
            rooms=payload.rooms,
            accommodation_category=payload.accommodation_category,
            preferred_transport=payload.preferred_transport,
            budget_per_person=payload.budget_per_person,
            currency_code=cur,
            summary_snapshot_json=json.dumps(
                {
                    "destination_name": display_dest_name,
                    "nights": nights,
                    "estimated_total": cost_est.estimated_total,
                }
            ),
        )
        db.add(rec)
        await db.commit()
        await db.refresh(rec)
        search_id = rec.id

    from app.services.mongo_sync import sync_travel_search_to_mongo

    await sync_travel_search_to_mongo(
        destination_slug=dest.slug,
        destination_name=display_dest_name,
        origin_query=payload.origin_query,
        departure_date=payload.departure_date,
        return_date=payload.return_date,
        currency=cur,
        stays=stays_res.items if stays_res else [],
        outbound_trains=outbound_trains,
        return_trains=return_trains,
        outbound_buses=outbound_buses,
        return_buses=return_buses,
    )

    return UnifiedTravelSearchResponse(
        search_id=search_id,
        origin_query=payload.origin_query,
        destination_slug=dest.slug,
        destination_name=display_dest_name,
        departure_date=payload.departure_date,
        return_date=payload.return_date,
        is_round_trip=payload.is_round_trip,
        travelers_total=travelers_total,
        currency=cur,
        outbound_trains=outbound_trains,
        return_trains=return_trains,
        outbound_buses=outbound_buses,
        return_buses=return_buses,
        outbound_flights=outbound_flights_res.items if outbound_flights_res else [],
        return_flights=[],
        stays=stays_res.items if stays_res else [],
        local_transport=local_opts,
        activities=acts_res.items if acts_res else [],
        cost_estimate=cost_est,
        recommendations=recommendations,
        provider_notices=notices,
    )


def to_alert_out(alert: TravelAlert, dest_name: str | None = None) -> TravelAlertOut:
    return TravelAlertOut(
        id=alert.id,
        destination_id=alert.destination_id,
        destination_name=dest_name,
        trip_id=alert.trip_id,
        alert_type=alert.alert_type,
        target_daily_budget_usd=float(alert.target_daily_budget_usd)
        if alert.target_daily_budget_usd is not None
        else None,
        weather_condition=alert.weather_condition,
        target_start_date=alert.target_start_date,
        target_end_date=alert.target_end_date,
        email_override=alert.email_override,
        is_active=alert.is_active,
        last_checked_at=alert.last_checked_at,
        last_triggered_at=alert.last_triggered_at,
        created_at=alert.created_at,
    )


async def create_travel_alert(
    db: AsyncSession, user_id: uuid.UUID, payload: TravelAlertCreateIn
) -> TravelAlertOut:
    dest = (
        await db.execute(select(Destination).where(Destination.id == payload.destination_id))
    ).scalar_one_or_none()
    if not dest:
        raise HTTPException(status_code=404, detail="Destination not found")

    alert = TravelAlert(
        user_id=user_id,
        destination_id=payload.destination_id,
        trip_id=payload.trip_id,
        alert_type=payload.alert_type,
        target_daily_budget_usd=payload.target_daily_budget_usd,
        weather_condition=payload.weather_condition,
        target_start_date=payload.target_start_date,
        target_end_date=payload.target_end_date,
        email_override=payload.email_override,
    )
    db.add(alert)
    await db.commit()
    await db.refresh(alert)
    return to_alert_out(alert, dest.name)
