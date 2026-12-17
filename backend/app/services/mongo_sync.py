"""Automatic real-time MongoDB Atlas sync for hotels, trains, buses, and destination changes."""

import json
from datetime import date, datetime, timezone
from typing import Any

import structlog

from app.core.mongodb import get_mongo_db
from app.models.geography import Destination
from app.services.mongo_geo import build_geojson_point

logger = structlog.get_logger("tripora.mongo_sync")


async def sync_destination_transit_to_mongo(
    dest: Destination, country_code: str = "IND"
) -> None:
    """Upsert destination and its train/bus/flight routes into MongoDB when edited or published."""
    mdb = get_mongo_db()
    if mdb is None:
        return
    now = datetime.now(timezone.utc)
    try:
        await mdb["destinations"].update_one(
            {"slug": dest.slug},
            {
                "$set": {
                    "id": str(dest.id),
                    "slug": dest.slug,
                    "name": dest.name,
                    "country_code": country_code,
                    "summary": dest.summary,
                    "best_season": dest.best_season,
                    "transportation_info": dest.transportation_info,
                    "verification_status": dest.verification_status,
                    "editorial_status": getattr(dest, "editorial_status", "draft"),
                    "quality_score": getattr(dest, "quality_score", 50),
                    "is_published": bool(dest.is_published),
                    "location": build_geojson_point(dest.latitude, dest.longitude),
                    "updated_at": dest.updated_at or now,
                }
            },
            upsert=True,
        )
        transit = json.loads(dest.transit_modes_json or "{}")
        if isinstance(transit, dict):
            for mode_key in ("trains", "buses", "flights"):
                for item in transit.get(mode_key) or []:
                    if not isinstance(item, dict) or not item.get("hub_name"):
                        continue
                    mode = str(item.get("mode") or mode_key[:-1]).lower()
                    hub_name = str(item["hub_name"]).strip()
                    await mdb["transport_connections"].update_one(
                        {"destination_slug": dest.slug, "mode": mode, "hub_name": hub_name},
                        {
                            "$set": {
                                "destination_slug": dest.slug,
                                "destination_name": dest.name,
                                "country_code": country_code,
                                "mode": mode,
                                "hub_name": hub_name,
                                "hub_code": item.get("hub_code"),
                                "summary": item.get("summary") or "",
                                "estimated_transfer": item.get("estimated_transfer"),
                                "source_type": "curated_transit",
                                "updated_at": now,
                            }
                        },
                        upsert=True,
                    )
    except Exception as exc:
        logger.warning("mongo_destination_sync_skipped", slug=dest.slug, error=type(exc).__name__)


async def sync_travel_search_to_mongo(
    *,
    destination_slug: str,
    destination_name: str,
    origin_query: str,
    departure_date: date,
    return_date: date | None,
    currency: str,
    stays: list[Any],
    outbound_trains: list[Any],
    return_trains: list[Any],
    outbound_buses: list[Any],
    return_buses: list[Any],
) -> None:
    """Automatically update MongoDB accommodation & transport_connections with live search dates."""
    mdb = get_mongo_db()
    if mdb is None:
        return
    now = datetime.now(timezone.utc)
    dep_str = departure_date.isoformat()
    ret_str = return_date.isoformat() if return_date else None
    try:
        for stay in stays[:20]:
            title = getattr(stay, "title", None) or (stay.get("title") if isinstance(stay, dict) else None)
            if not title:
                continue
            price = getattr(stay, "price_amount", None) if not isinstance(stay, dict) else stay.get("price_amount")
            provider = getattr(stay, "provider", None) if not isinstance(stay, dict) else stay.get("provider")
            await mdb["accommodation"].update_one(
                {"destination_slug": destination_slug, "name": str(title)},
                {
                    "$set": {
                        "destination_slug": destination_slug,
                        "destination_name": destination_name,
                        "name": str(title),
                        "check_in_date": dep_str,
                        "check_out_date": ret_str,
                        "price_amount": float(price) if price is not None else None,
                        "currency": currency,
                        "provider": provider,
                        "updated_at": now,
                    }
                },
                upsert=True,
            )

        for direction, t_date, trains in (
            ("outbound", dep_str, outbound_trains),
            ("return", ret_str or dep_str, return_trains),
        ):
            for tr in trains[:15]:
                name = getattr(tr, "train_name", None) or (tr.get("train_name") if isinstance(tr, dict) else None)
                num = getattr(tr, "train_number", None) or (tr.get("train_number") if isinstance(tr, dict) else None)
                hub = f"{name or 'Train'} ({num})" if num else (name or "Rail Connection")
                dep_st = getattr(tr, "departure_station", None) if not isinstance(tr, dict) else tr.get("departure_station")
                arr_st = getattr(tr, "arrival_station", None) if not isinstance(tr, dict) else tr.get("arrival_station")
                await mdb["transport_connections"].update_one(
                    {"destination_slug": destination_slug, "mode": "train", "hub_name": hub},
                    {
                        "$set": {
                            "destination_slug": destination_slug,
                            "destination_name": destination_name,
                            "mode": "train",
                            "hub_name": hub,
                            "origin": origin_query,
                            "direction": direction,
                            "travel_date": t_date,
                            "departure_station": dep_st,
                            "arrival_station": arr_st,
                            "currency": currency,
                            "source_type": "travel_search",
                            "updated_at": now,
                        }
                    },
                    upsert=True,
                )

        for direction, b_date, buses in (
            ("outbound", dep_str, outbound_buses),
            ("return", ret_str or dep_str, return_buses),
        ):
            for bus in buses[:15]:
                op = getattr(bus, "operator_name", None) or (bus.get("operator_name") if isinstance(bus, dict) else None)
                b_type = getattr(bus, "bus_type", None) if not isinstance(bus, dict) else bus.get("bus_type")
                hub = f"{op or 'Bus'} ({b_type})" if b_type else (op or "Bus Route")
                await mdb["transport_connections"].update_one(
                    {"destination_slug": destination_slug, "mode": "bus", "hub_name": hub},
                    {
                        "$set": {
                            "destination_slug": destination_slug,
                            "destination_name": destination_name,
                            "mode": "bus",
                            "hub_name": hub,
                            "origin": origin_query,
                            "direction": direction,
                            "travel_date": b_date,
                            "currency": currency,
                            "source_type": "travel_search",
                            "updated_at": now,
                        }
                    },
                    upsert=True,
                )
    except Exception as exc:
        logger.warning("mongo_travel_sync_skipped", slug=destination_slug, error=type(exc).__name__)
