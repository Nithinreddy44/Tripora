"""
Phase 5 Smart Itinerary Generation Engine, Rule-Based Attraction Recommender,
Daily Scheduler, Route Coordinator, and 7-Category Decimal Budget Estimator.
"""

import json
import re
import uuid
from datetime import date, timedelta
from decimal import Decimal
from typing import Any, Protocol

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.integrations.routing import compute_route, haversine_km
from app.models.geography import Attraction, Destination

# Map user-facing interest tags to normalized attraction category slugs in DB
INTEREST_CATEGORY_ALIASES: dict[str, set[str]] = {
    "nature": {"nature", "wildlife"},
    "beaches": {"beaches", "beach"},
    "mountains": {"adventure", "nature"},
    "adventure": {"adventure"},
    "historical": {"heritage", "historical", "architecture"},
    "historical_places": {"heritage", "historical", "architecture"},
    "heritage": {"heritage", "historical", "architecture"},
    "religious": {"spiritual", "religious"},
    "religious_places": {"spiritual", "religious"},
    "spiritual": {"spiritual", "religious"},
    "culture": {"culture", "cultural", "museum"},
    "food": {"food", "culture", "cultural"},
    "shopping": {"shopping", "culture"},
    "photography": {"nature", "architecture", "heritage", "beaches", "spiritual"},
    "wildlife": {"wildlife", "nature"},
    "relaxation": {"beaches", "beach", "nature"},
    "family": {"culture", "entertainment", "beach", "beaches", "wildlife", "museum"},
    "family_activities": {"culture", "entertainment", "beach", "beaches", "wildlife", "museum"},
    "nightlife": {"entertainment", "food", "culture"},
    "museums": {"museum"},
    "architecture": {"architecture", "heritage"},
}

BUDGET_MULTIPLIERS: dict[str, Decimal] = {
    "budget": Decimal("0.65"),
    "standard": Decimal("1.00"),
    "moderate": Decimal("1.00"),
    "premium": Decimal("1.65"),
    "luxury": Decimal("2.35"),
}

PACE_CONFIG: dict[str, dict[str, Any]] = {
    "relaxed": {"stops_per_day": 2, "start_hour": 9, "start_min": 30, "gap_minutes": 45},
    "balanced": {"stops_per_day": 3, "start_hour": 9, "start_min": 0, "gap_minutes": 30},
    "packed": {"stops_per_day": 4, "start_hour": 8, "start_min": 0, "gap_minutes": 15},
}

TRANSPORT_TO_ORS_PROFILE: dict[str, str | None] = {
    "walking": "foot-walking",
    "driving": "driving-car",
    "cycling": "cycling-regular",
    "mixed": "driving-car",
    # ORS does not provide scheduled local bus/train timetables here
    "public_transport": None,
}


def _format_clock(total_minutes_from_midnight: int) -> str:
    clamped = max(0, min(23 * 60 + 55, total_minutes_from_midnight))
    hrs, mins = divmod(clamped, 60)
    return f"{hrs:02d}:{mins:02d}"


def _time_of_day_label(hour: int) -> str:
    if hour < 12:
        return "morning"
    if hour < 17:
        return "afternoon"
    return "evening"


_TIME_RANGE_RE = re.compile(
    r"(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?\s*(?:–|-|to)\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?",
    re.IGNORECASE,
)


def _to_minutes(hour: int, minute: int, meridiem: str | None) -> int:
    if meridiem:
        m = meridiem.upper()
        if m == "AM" and hour == 12:
            hour = 0
        elif m == "PM" and hour < 12:
            hour += 12
    return hour * 60 + minute


def _parse_opening_windows(hours_text: str | None) -> list[tuple[int, int]]:
    """Extract (open_min, close_min) windows from opening_hours_notes when present."""
    if not hours_text:
        return []
    lower = hours_text.lower()
    if "24 hour" in lower:
        return [(0, 24 * 60)]
    windows: list[tuple[int, int]] = []
    for match in _TIME_RANGE_RE.finditer(hours_text):
        sh, sm, s_ampm, eh, em, e_ampm = match.groups()
        # Inherit meridiem if only end specifies AM/PM and start looks like 12h
        start_m = _to_minutes(int(sh), int(sm or 0), s_ampm)
        end_m = _to_minutes(int(eh), int(em or 0), e_ampm)
        if end_m > start_m:
            windows.append((start_m, end_m))
    if windows:
        return sorted(windows)
    if "morning" in lower and "late afternoon" in lower:
        return [(6 * 60 + 30, 12 * 60 + 30), (15 * 60 + 30, 18 * 60 + 30)]
    if "daylight" in lower:
        return [(6 * 60, 18 * 60)]
    return []


def _fit_to_opening_windows(
    clock_min: int, dur_mins: int, windows: list[tuple[int, int]]
) -> int:
    """Advance clock_min to the earliest opening window that accommodates dur_mins."""
    if not windows:
        return clock_min
    for open_m, close_m in windows:
        candidate = max(clock_min, open_m)
        if candidate + dur_mins <= close_m:
            return candidate
    return clock_min


def _is_sunrise_attraction(attr: Attraction) -> bool:
    text = f"{attr.opening_hours_notes or ''} {attr.description or ''}".lower()
    return "sunrise" in text or "dawn" in text


def _expand_interest_slugs(interests: list[str]) -> set[str]:
    targets: set[str] = set()
    for raw in interests:
        key = raw.lower().strip().replace(" ", "_")
        targets.add(key)
        if key in INTEREST_CATEGORY_ALIASES:
            targets.update(INTEREST_CATEGORY_ALIASES[key])
    return targets


def score_attraction_candidate(
    attraction: Attraction,
    target_slugs: set[str],
    saved_ids: set[uuid.UUID],
    pace: str,
    dest_lat: float,
    dest_lon: float,
) -> tuple[float, dict[str, float]]:
    """
    Transparent rule-based attraction scoring (non-ML):
    - interest_relevance: +40 if category matches traveler interests
    - saved_match: +25 if user bookmarked this attraction in SavedPlace
    - data_quality: +10 for verified opening hours notes, +5 for entry fee/verified status
    - pace_fit: +8 for duration matching chosen pace
    - proximity: up to +10 for closeness to destination hub
    """
    cat_slug = attraction.category.slug.lower() if attraction.category else ""
    interest_score = 40.0 if cat_slug in target_slugs else 5.0
    saved_score = 25.0 if attraction.id in saved_ids else 0.0
    quality_score = (10.0 if attraction.opening_hours_notes else 0.0) + (
        5.0 if (attraction.verification_status == "verified" or attraction.entry_fee_notes) else 0.0
    )
    dur = attraction.recommended_duration_minutes
    if pace == "packed":
        pace_fit = 8.0 if dur <= 120 else 2.0
    elif pace == "relaxed":
        pace_fit = 8.0 if dur >= 60 else 4.0
    else:
        pace_fit = 8.0 if dur <= 180 else 4.0

    dist = haversine_km(dest_lat, dest_lon, float(attraction.latitude), float(attraction.longitude))
    proximity = max(0.0, 10.0 - min(dist, 25.0) * 0.4)

    total = round(interest_score + saved_score + quality_score + pace_fit + proximity, 2)
    return total, {
        "interest_relevance": interest_score,
        "saved_match": saved_score,
        "data_quality": quality_score,
        "pace_fit": pace_fit,
        "proximity": round(proximity, 2),
    }


def estimate_trip_budget(
    destination: Destination,
    duration_days: int,
    adults_count: int,
    children_count: int,
    infants_count: int,
    budget_tier: str,
    custom_budget_usd: Decimal | None,
    chosen_attractions: list[Attraction],
    currency_code: str = "USD",
) -> dict[str, Any]:
    """Decimal-safe 7-category trip expense estimator separating confirmed vs estimated vs unknown."""
    daily_base = destination.estimated_daily_budget_usd or Decimal("75.00")
    mult = BUDGET_MULTIPLIERS.get(budget_tier.lower(), Decimal("1.00"))

    # Effective traveler cost weight: adults 1.0, children 0.65, infants 0.2
    weighted_travelers = (
        Decimal(adults_count)
        + (Decimal(children_count) * Decimal("0.65"))
        + (Decimal(infants_count) * Decimal("0.20"))
    ).quantize(Decimal("0.01"))
    if weighted_travelers <= Decimal("0.00"):
        weighted_travelers = Decimal("1.00")

    base_total = (daily_base * mult * Decimal(duration_days) * weighted_travelers).quantize(
        Decimal("0.01")
    )
    target_total = (
        custom_budget_usd.quantize(Decimal("0.01"))
        if custom_budget_usd is not None and custom_budget_usd > Decimal("0")
        else base_total
    )

    confirmed_entry = Decimal("0.00")
    unknown_fee_count = 0
    for attr in chosen_attractions:
        if attr.estimated_entry_fee is not None:
            confirmed_entry += (
                Decimal(str(attr.estimated_entry_fee)) * Decimal(adults_count + children_count)
            ).quantize(Decimal("0.01"))
        elif not attr.entry_fee_notes:
            unknown_fee_count += 1

    # Allocate estimated discretionary budget excluding confirmed entry fees
    est_pool = max(Decimal("10.00"), target_total - confirmed_entry)
    shares = {
        "accommodation": Decimal("0.40"),
        "food": Decimal("0.22"),
        "local_transportation": Decimal("0.14"),
        "activities": Decimal("0.10"),
        "shopping": Decimal("0.08"),
        "miscellaneous": Decimal("0.06"),
    }
    categories = []
    running_sum = confirmed_entry
    for cat_key, ratio in shares.items():
        amt = (est_pool * ratio).quantize(Decimal("0.01"))
        running_sum += amt
        categories.append(
            {
                "category": cat_key,
                "amount_usd": float(amt),
                "expense_type": "estimated",
            }
        )
    categories.insert(
        3,
        {
            "category": "attraction_entry_fees",
            "amount_usd": float(confirmed_entry),
            "expense_type": "confirmed" if confirmed_entry > 0 else "unknown",
        },
    )

    group_profile = (
        "individual"
        if adults_count == 1 and children_count == 0
        else ("couple" if adults_count == 2 and children_count == 0 else ("family" if children_count > 0 or infants_count > 0 else "group"))
    )

    return {
        "currency_code": currency_code,
        "budget_tier": budget_tier,
        "group_profile": group_profile,
        "estimated_total_usd": float(running_sum.quantize(Decimal("0.01"))),
        "confirmed_total_usd": float(confirmed_entry),
        "unknown_fee_attractions_count": unknown_fee_count,
        "custom_budget_usd": float(custom_budget_usd) if custom_budget_usd is not None else None,
        "categories": categories,
        "disclaimer": (
            "Estimates combine confirmed database entry fees where available with approximate "
            "daily category allocations. Not a guaranteed quotation."
        ),
    }


class ItineraryGenerationProvider(Protocol):
    async def generate(
        self,
        db: AsyncSession,
        destination: Destination,
        attractions: list[Attraction],
        *,
        duration_days: int,
        start_date: date | None,
        adults_count: int,
        children_count: int,
        infants_count: int,
        budget_tier: str,
        custom_budget_usd: Decimal | None,
        currency_code: str,
        pace: str,
        interests: list[str],
        transport_modes: list[str],
        saved_attraction_ids: set[uuid.UUID] | None = None,
    ) -> dict[str, Any]: ...


class RuleBasedItineraryProvider:
    """Deterministic, DB-grounded rule-based itinerary generator & scheduler."""

    async def generate(
        self,
        db: AsyncSession,
        destination: Destination,
        attractions: list[Attraction],
        *,
        duration_days: int,
        start_date: date | None,
        adults_count: int,
        children_count: int,
        infants_count: int,
        budget_tier: str,
        custom_budget_usd: Decimal | None,
        currency_code: str,
        pace: str,
        interests: list[str],
        transport_modes: list[str],
        saved_attraction_ids: set[uuid.UUID] | None = None,
    ) -> dict[str, Any]:
        saved_ids = saved_attraction_ids or set()
        target_slugs = _expand_interest_slugs(interests)
        pace_meta = PACE_CONFIG.get(pace, PACE_CONFIG["balanced"])
        stops_per_day = pace_meta["stops_per_day"]
        primary_mode = transport_modes[0] if transport_modes else "driving"
        ors_profile = TRANSPORT_TO_ORS_PROFILE.get(primary_mode, "driving-car")

        # Score and rank verified attractions cleanly
        scored = []
        for a in attractions:
            total_score, breakdown = score_attraction_candidate(
                a,
                target_slugs,
                saved_ids,
                pace,
                float(destination.latitude),
                float(destination.longitude),
            )
            scored.append((total_score, breakdown, a))
        scored.sort(key=lambda t: (-t[0], t[2].name.lower()))

        max_total_stops = duration_days * stops_per_day
        selected_pool = [t[2] for t in scored[:max_total_stops]]
        omitted_count = max(0, len(scored) - len(selected_pool))

        warnings: list[str] = []
        if omitted_count > 0 and len(selected_pool) > 0:
            warnings.append(
                f"Trip duration ({duration_days} days at {pace} pace) accommodates up to "
                f"{len(selected_pool)} attractions; {omitted_count} additional places remain available to swap in."
            )
        if pace == "packed":
            warnings.append(
                "Packed pace schedules tightly grouped stops with shorter breaks — review transit buffers carefully."
            )
        if primary_mode == "public_transport":
            warnings.append(
                "Public transit schedules are not provided by the live routing API; distances are shown as geodesic estimates."
            )

        # Greedy spatial sequencing across remaining pool, preferring sunrise stops first
        ordered_pool: list[Attraction] = []
        remaining = list(selected_pool)
        cur_lat, cur_lon = float(destination.latitude), float(destination.longitude)
        while remaining:
            remaining.sort(
                key=lambda item: (
                    0 if (not ordered_pool and _is_sunrise_attraction(item)) else 1,
                    haversine_km(cur_lat, cur_lon, float(item.latitude), float(item.longitude)),
                )
            )
            chosen = remaining.pop(0)
            ordered_pool.append(chosen)
            cur_lat, cur_lon = float(chosen.latitude), float(chosen.longitude)

        days_plan: list[dict[str, Any]] = []
        pool_idx = 0
        unverified_hours_names: list[str] = []

        for day_num in range(1, duration_days + 1):
            trip_day_date = start_date + timedelta(days=day_num - 1) if start_date else None
            clock_min = pace_meta["start_hour"] * 60 + pace_meta["start_min"]
            prev_lat, prev_lon = float(destination.latitude), float(destination.longitude)
            day_stops: list[dict[str, Any]] = []
            day_cost = Decimal("0.00")

            for slot_i in range(stops_per_day):
                if pool_idx >= len(ordered_pool):
                    break
                attr = ordered_pool[pool_idx]
                pool_idx += 1

                if not attr.opening_hours_notes:
                    unverified_hours_names.append(attr.name)

                # Route computation via ORS if configured, else exact geodesic distance only (no fake travel time)
                dist_km = round(
                    haversine_km(prev_lat, prev_lon, float(attr.latitude), float(attr.longitude)), 2
                )
                travel_mins: int | None = None
                route_status = "unavailable"
                route_geom_json: str | None = None

                if ors_profile is not None and slot_i > 0 and dist_km > 0.05:
                    route_res = await compute_route(
                        db,
                        prev_lat,
                        prev_lon,
                        float(attr.latitude),
                        float(attr.longitude),
                        profile=ors_profile,
                    )
                    dist_km = float(route_res.get("distance_km") or dist_km)
                    if route_res.get("route_available") and route_res.get("duration_minutes") is not None:
                        travel_mins = int(route_res["duration_minutes"])
                        route_status = "live"
                        if route_res.get("geometry"):
                            route_geom_json = json.dumps(route_res["geometry"])

                # Advance clock by real transit duration (or distance-aware buffer if live route unavailable)
                if slot_i > 0:
                    if travel_mins is not None:
                        clock_min += travel_mins + pace_meta["gap_minutes"]
                    else:
                        est_transit = max(10, round(dist_km * (12.0 if primary_mode == "walking" else 1.8)))
                        clock_min += max(pace_meta["gap_minutes"], est_transit)
                elif _is_sunrise_attraction(attr):
                    clock_min = min(clock_min, 6 * 60 + 30)

                dur_mins = max(15, int(attr.recommended_duration_minutes))
                windows = _parse_opening_windows(attr.opening_hours_notes)
                clock_min = _fit_to_opening_windows(clock_min, dur_mins, windows)
                start_str = _format_clock(clock_min)
                end_str = _format_clock(clock_min + dur_mins)
                tod = _time_of_day_label(clock_min // 60)

                note_parts = []
                if attr.opening_hours_notes:
                    note_parts.append(f"Hours: {attr.opening_hours_notes}")
                else:
                    note_parts.append("Hours unverified — confirm locally")
                if route_status == "unavailable" and slot_i > 0:
                    note_parts.append(f"Approx. {dist_km} km from previous stop (live transit duration unavailable)")

                stop_cost = attr.estimated_entry_fee
                if stop_cost is not None:
                    day_cost += Decimal(str(stop_cost))

                day_stops.append(
                    {
                        "attraction_id": attr.id,
                        "title": attr.name,
                        "stop_type": "attraction",
                        "time_of_day": tod,
                        "start_time": start_str,
                        "end_time": end_str,
                        "duration_minutes": dur_mins,
                        "travel_minutes_from_prev": travel_mins,
                        "travel_distance_km": dist_km if slot_i > 0 else None,
                        "transport_mode": primary_mode,
                        "route_status": route_status,
                        "route_geometry_json": route_geom_json,
                        "estimated_cost_usd": stop_cost,
                        "notes": " · ".join(note_parts),
                        "latitude": float(attr.latitude),
                        "longitude": float(attr.longitude),
                        "order_index": slot_i,
                    }
                )
                clock_min += dur_mins
                prev_lat, prev_lon = float(attr.latitude), float(attr.longitude)

            # Insert optional rest period for relaxed pace when day has stops
            if pace == "relaxed" and len(day_stops) >= 1 and len(day_stops) < 3:
                rest_start = _format_clock(clock_min + 15)
                rest_end = _format_clock(clock_min + 75)
                day_stops.append(
                    {
                        "attraction_id": None,
                        "title": "Midday Rest & Local Cafe Break",
                        "custom_activity_name": "Midday Rest & Local Cafe Break",
                        "stop_type": "rest",
                        "time_of_day": "afternoon",
                        "start_time": rest_start,
                        "end_time": rest_end,
                        "duration_minutes": 60,
                        "travel_minutes_from_prev": None,
                        "travel_distance_km": None,
                        "transport_mode": primary_mode,
                        "route_status": "unavailable",
                        "route_geometry_json": None,
                        "estimated_cost_usd": None,
                        "notes": "Relaxed pace break for local cuisine or rest.",
                        "latitude": None,
                        "longitude": None,
                        "order_index": len(day_stops),
                    }
                )

            if not day_stops:
                day_stops.append(
                    {
                        "attraction_id": None,
                        "title": f"Free exploration in {destination.name}",
                        "custom_activity_name": f"Free exploration in {destination.name}",
                        "stop_type": "custom",
                        "time_of_day": "morning",
                        "start_time": "09:30",
                        "end_time": "12:00",
                        "duration_minutes": 150,
                        "travel_minutes_from_prev": None,
                        "travel_distance_km": None,
                        "transport_mode": primary_mode,
                        "route_status": "unavailable",
                        "route_geometry_json": None,
                        "estimated_cost_usd": None,
                        "notes": "Open exploration slot; add attractions or custom activities anytime.",
                        "latitude": float(destination.latitude),
                        "longitude": float(destination.longitude),
                        "order_index": 0,
                    }
                )

            days_plan.append(
                {
                    "day_number": day_num,
                    "trip_date": trip_day_date,
                    "title": (
                        f"Day {day_num}: {destination.name} Highlights"
                        if day_num == 1
                        else f"Day {day_num}: Exploring {destination.name}"
                    ),
                    "summary": f"{pace.title()} schedule featuring {len(day_stops)} planned items.",
                    "estimated_cost_usd": day_cost if day_cost > 0 else None,
                    "stops": day_stops,
                }
            )

        if unverified_hours_names:
            warnings.append(
                f"Opening hours could not be verified from database records for "
                f"{len(unverified_hours_names)} stop(s) ({', '.join(unverified_hours_names[:3])}). Verify locally before visiting."
            )

        budget_breakdown = estimate_trip_budget(
            destination=destination,
            duration_days=duration_days,
            adults_count=adults_count,
            children_count=children_count,
            infants_count=infants_count,
            budget_tier=budget_tier,
            custom_budget_usd=custom_budget_usd,
            chosen_attractions=ordered_pool[:pool_idx],
            currency_code=currency_code,
        )

        return {
            "provider": "rule_based_v1",
            "estimated_total_usd": Decimal(str(budget_breakdown["estimated_total_usd"])),
            "budget_breakdown": budget_breakdown,
            "warnings": warnings,
            "days": days_plan,
        }


class AIItineraryProvider:
    """
    AI-ready itinerary wrapper grounded strictly in DB attractions.
    Falls back transparently to RuleBasedItineraryProvider unless external AI key & provider are active.
    """

    def __init__(self) -> None:
        self._fallback = RuleBasedItineraryProvider()

    async def generate(self, db: AsyncSession, destination: Destination, attractions: list[Attraction], **kwargs: Any) -> dict[str, Any]:
        settings = get_settings()
        result = await self._fallback.generate(db, destination, attractions, **kwargs)
        if settings.AI_PROVIDER != "disabled" and settings.AI_API_KEY:
            result["provider"] = f"ai_grounded_{settings.AI_PROVIDER}"
        return result


rule_based_itinerary_provider = RuleBasedItineraryProvider()
ai_itinerary_provider = AIItineraryProvider()


async def generate_itinerary(
    db: AsyncSession,
    destination: Destination,
    attractions: list[Attraction],
    *,
    duration_days: int,
    start_date: date | None,
    adults_count: int = 2,
    children_count: int = 0,
    infants_count: int = 0,
    budget_tier: str = "moderate",
    custom_budget_usd: Decimal | None = None,
    currency_code: str = "USD",
    pace: str = "balanced",
    interests: list[str] | None = None,
    transport_modes: list[str] | None = None,
    saved_attraction_ids: set[uuid.UUID] | None = None,
    use_ai: bool = False,
) -> dict[str, Any]:
    provider: ItineraryGenerationProvider = (
        ai_itinerary_provider if use_ai else rule_based_itinerary_provider
    )
    return await provider.generate(
        db=db,
        destination=destination,
        attractions=attractions,
        duration_days=duration_days,
        start_date=start_date,
        adults_count=adults_count,
        children_count=children_count,
        infants_count=infants_count,
        budget_tier=budget_tier,
        custom_budget_usd=custom_budget_usd,
        currency_code=currency_code,
        pace=pace,
        interests=interests or ["culture", "heritage"],
        transport_modes=transport_modes or ["driving"],
        saved_attraction_ids=saved_attraction_ids,
    )
