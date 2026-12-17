"""MongoDB Atlas collections, schema validators, indexes, and non-destructive SQL sync."""

import json
from datetime import datetime, timezone
from typing import Any

from pymongo import ASCENDING, DESCENDING, GEOSPHERE, IndexModel
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import CollectionInvalid, PyMongoError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.geography import (
    Attraction,
    AttractionCategory,
    Country,
    Destination,
    DestinationImage,
    Region,
    TourismCircuit,
)
from app.services.mongo_geo import build_geojson_point

TRIPORA_COLLECTIONS: tuple[str, ...] = (
    "countries",
    "states",
    "regions",
    "districts",
    "cities",
    "villages",
    "destinations",
    "attractions",
    "tourism_categories",
    "tourism_circuits",
    "destination_media",
    "food_experiences",
    "festivals",
    "activities",
    "accommodation",
    "transport_connections",
    "travel_guides",
    "weather_information",
    "travel_advisories",
    "source_records",
    "data_verification",
    "users",
    "user_preferences",
    "trips",
    "itinerary_days",
    "itinerary_stops",
    "saved_destinations",
    "reviews",
    "reports",
    "notifications",
    "ai_conversations",
    "audit_logs",
)

COLLECTION_VALIDATORS: dict[str, dict[str, Any]] = {
    "destinations": {
        "$jsonSchema": {
            "bsonType": "object",
            "required": ["slug", "name", "country_code", "location", "verification_status", "is_published"],
            "properties": {
                "slug": {"bsonType": "string"},
                "name": {"bsonType": "string"},
                "country_code": {"bsonType": "string"},
                "location": {
                    "bsonType": "object",
                    "required": ["type", "coordinates"],
                    "properties": {
                        "type": {"enum": ["Point"]},
                        "coordinates": {"bsonType": "array", "minItems": 2, "maxItems": 2},
                    },
                },
                "is_published": {"bsonType": "bool"},
            },
        }
    },
    "attractions": {
        "$jsonSchema": {
            "bsonType": "object",
            "required": ["slug", "name", "destination_slug", "location", "verification_status"],
            "properties": {
                "slug": {"bsonType": "string"},
                "name": {"bsonType": "string"},
                "destination_slug": {"bsonType": "string"},
                "location": {
                    "bsonType": "object",
                    "required": ["type", "coordinates"],
                    "properties": {
                        "type": {"enum": ["Point"]},
                        "coordinates": {"bsonType": "array", "minItems": 2, "maxItems": 2},
                    },
                },
            },
        }
    },
    "users": {
        "$jsonSchema": {
            "bsonType": "object",
            "required": ["email", "role_names"],
            "properties": {
                "email": {"bsonType": "string"},
                "role_names": {"bsonType": "array"},
            },
        }
    },
    "trips": {
        "$jsonSchema": {
            "bsonType": "object",
            "required": ["user_id", "title", "destination_slug"],
            "properties": {
                "user_id": {"bsonType": "string"},
                "title": {"bsonType": "string"},
                "destination_slug": {"bsonType": "string"},
            },
        }
    },
}


async def ensure_mongo_indexes_and_validators(db: AsyncDatabase) -> dict[str, Any]:
    """Create all 32 Tripora collections, $jsonSchema validators, and 2dsphere/query indexes."""
    existing = set(await db.list_collection_names())
    created: list[str] = []

    for coll_name in TRIPORA_COLLECTIONS:
        if coll_name not in existing:
            validator = COLLECTION_VALIDATORS.get(coll_name)
            try:
                if validator:
                    await db.create_collection(coll_name, validator=validator, validationAction="warn")
                else:
                    await db.create_collection(coll_name)
                created.append(coll_name)
            except CollectionInvalid:
                pass
        elif coll_name in COLLECTION_VALIDATORS:
            try:
                await db.command(
                    {
                        "collMod": coll_name,
                        "validator": COLLECTION_VALIDATORS[coll_name],
                        "validationAction": "warn",
                    }
                )
            except PyMongoError:
                pass

    index_specs: dict[str, list[IndexModel]] = {
        "countries": [
            IndexModel([("iso_code", ASCENDING)], unique=True),
            IndexModel([("name", ASCENDING)]),
        ],
        "states": [
            IndexModel([("country_code", ASCENDING), ("slug", ASCENDING)], unique=True),
            IndexModel([("location", GEOSPHERE)]),
        ],
        "districts": [
            IndexModel([("state_slug", ASCENDING), ("slug", ASCENDING)], unique=True),
        ],
        "destinations": [
            IndexModel([("slug", ASCENDING)], unique=True),
            IndexModel([("name", ASCENDING)]),
            IndexModel([("aliases", ASCENDING)]),
            IndexModel([("country_code", ASCENDING), ("state_slug", ASCENDING)]),
            IndexModel([("verification_status", ASCENDING), ("is_published", ASCENDING)]),
            IndexModel([("location", GEOSPHERE)]),
        ],
        "attractions": [
            IndexModel([("destination_slug", ASCENDING), ("slug", ASCENDING)], unique=True),
            IndexModel([("name", ASCENDING)]),
            IndexModel([("category_slug", ASCENDING)]),
            IndexModel([("state_slug", ASCENDING), ("district_name", ASCENDING)]),
            IndexModel([("verification_status", ASCENDING), ("is_published", ASCENDING)]),
            IndexModel([("location", GEOSPHERE)]),
        ],
        "tourism_categories": [IndexModel([("slug", ASCENDING)], unique=True)],
        "tourism_circuits": [IndexModel([("slug", ASCENDING)], unique=True)],
        "users": [IndexModel([("email", ASCENDING)], unique=True)],
        "trips": [
            IndexModel([("user_id", ASCENDING), ("updated_at", DESCENDING)]),
            IndexModel([("destination_slug", ASCENDING)]),
        ],
        "itinerary_days": [IndexModel([("trip_id", ASCENDING), ("day_number", ASCENDING)])],
        "itinerary_stops": [IndexModel([("trip_id", ASCENDING), ("day_number", ASCENDING)])],
        "saved_destinations": [IndexModel([("user_id", ASCENDING), ("target_slug", ASCENDING)], unique=True)],
        "reviews": [IndexModel([("target_type", ASCENDING), ("target_id", ASCENDING)])],
        "reports": [IndexModel([("status", ASCENDING), ("created_at", DESCENDING)])],
        "audit_logs": [IndexModel([("created_at", DESCENDING)])],
        "transport_connections": [
            IndexModel(
                [("destination_slug", ASCENDING), ("mode", ASCENDING), ("hub_name", ASCENDING)],
                unique=True,
            ),
            IndexModel([("travel_date", ASCENDING)]),
        ],
        "accommodation": [
            IndexModel([("destination_slug", ASCENDING), ("name", ASCENDING)], unique=True),
            IndexModel([("check_in_date", ASCENDING)]),
        ],
    }

    indexes_created = 0
    for coll_name, models in index_specs.items():
        res = await db[coll_name].create_indexes(models)
        indexes_created += len(res)

    return {
        "database": db.name,
        "collections_total": len(TRIPORA_COLLECTIONS),
        "collections_created_now": len(created),
        "indexes_ensured": indexes_created,
    }


def _safe_json_list(raw: str | None) -> list[Any]:
    if not raw:
        return []
    try:
        parsed = json.loads(raw)
        return parsed if isinstance(parsed, list) else []
    except Exception:
        return []


async def sync_sql_to_mongo(sql_db: AsyncSession, mongo_db: AsyncDatabase) -> dict[str, int]:
    """Non-destructively upsert existing SQLAlchemy tourism records into MongoDB Atlas."""
    await ensure_mongo_indexes_and_validators(mongo_db)
    now = datetime.now(timezone.utc)
    synced: dict[str, int] = {
        "countries": 0,
        "states": 0,
        "districts": 0,
        "tourism_categories": 0,
        "destinations": 0,
        "attractions": 0,
        "tourism_circuits": 0,
        "transport_connections": 0,
        "accommodation": 0,
    }

    countries = (await sql_db.execute(select(Country))).scalars().all()
    country_by_id = {c.id: c for c in countries}
    for c in countries:
        await mongo_db["countries"].update_one(
            {"iso_code": c.iso_code},
            {
                "$set": {
                    "id": str(c.id),
                    "iso_code": c.iso_code,
                    "iso2": c.iso2,
                    "name": c.name,
                    "official_name": c.official_name,
                    "capital": c.capital,
                    "continent": c.continent,
                    "default_currency": c.default_currency,
                    "default_language": c.default_language,
                    "timezone_hint": c.timezone_hint,
                    "updated_at": now,
                }
            },
            upsert=True,
        )
        synced["countries"] += 1

    regions = (await sql_db.execute(select(Region))).scalars().all()
    region_by_id = {r.id: r for r in regions}
    for r in regions:
        c = country_by_id.get(r.country_id)
        c_code = c.iso_code if c else "IND"
        if r.region_type in ("state", "union_territory"):
            doc: dict[str, Any] = {
                "id": str(r.id),
                "country_code": c_code,
                "slug": r.slug,
                "name": r.name,
                "region_type": r.region_type,
                "iso_code": r.iso_code,
                "local_name": r.local_name,
                "capital": r.capital,
                "updated_at": now,
            }
            if r.latitude is not None and r.longitude is not None:
                doc["location"] = build_geojson_point(r.latitude, r.longitude)
            await mongo_db["states"].update_one(
                {"country_code": c_code, "slug": r.slug}, {"$set": doc}, upsert=True
            )
            synced["states"] += 1
        elif r.region_type == "district":
            parent = region_by_id.get(r.parent_region_id) if r.parent_region_id else None
            state_slug = parent.slug if parent else "unknown"
            await mongo_db["districts"].update_one(
                {"state_slug": state_slug, "slug": r.slug},
                {
                    "$set": {
                        "id": str(r.id),
                        "country_code": c_code,
                        "state_slug": state_slug,
                        "slug": r.slug,
                        "name": r.name,
                        "updated_at": now,
                    }
                },
                upsert=True,
            )
            synced["districts"] += 1

    categories = (await sql_db.execute(select(AttractionCategory))).scalars().all()
    cat_by_id = {cat.id: cat for cat in categories}
    for cat in categories:
        await mongo_db["tourism_categories"].update_one(
            {"slug": cat.slug},
            {
                "$set": {
                    "id": str(cat.id),
                    "slug": cat.slug,
                    "name": cat.name,
                    "description": cat.description,
                    "icon_name": cat.icon_name,
                }
            },
            upsert=True,
        )
        synced["tourism_categories"] += 1

    dests = (
        (
            await sql_db.execute(
                select(Destination)
                .where(Destination.deleted_at.is_(None))
                .options(selectinload(Destination.images).selectinload(DestinationImage.media_asset))
            )
        )
        .scalars()
        .all()
    )
    dest_by_id = {d.id: d for d in dests}
    for d in dests:
        c = country_by_id.get(d.country_id)
        reg = region_by_id.get(d.region_id) if d.region_id else None
        await mongo_db["destinations"].update_one(
            {"slug": d.slug},
            {
                "$set": {
                    "id": str(d.id),
                    "slug": d.slug,
                    "name": d.name,
                    "local_name": d.local_name,
                    "aliases": _safe_json_list(d.aliases_json),
                    "country_code": c.iso_code if c else "IND",
                    "country_name": c.name if c else "India",
                    "state_slug": reg.slug if reg else None,
                    "region_name": reg.name if reg else None,
                    "destination_type": d.destination_type,
                    "tagline": d.tagline,
                    "summary": d.summary,
                    "historical_background": d.historical_background,
                    "geography_notes": d.geography_notes,
                    "culture_and_traditions": d.culture_and_traditions,
                    "best_season": d.best_season,
                    "recommended_days_min": d.recommended_days_min,
                    "recommended_days_max": d.recommended_days_max,
                    "estimated_daily_budget_usd": float(d.estimated_daily_budget_usd)
                    if d.estimated_daily_budget_usd is not None
                    else None,
                    "default_currency": d.default_currency,
                    "transportation_info": d.transportation_info,
                    "location": build_geojson_point(d.latitude, d.longitude),
                    "verification_status": d.verification_status,
                    "editorial_status": d.editorial_status,
                    "quality_score": d.quality_score,
                    "is_published": bool(d.is_published),
                    "updated_at": d.updated_at or now,
                }
            },
            upsert=True,
        )
        synced["destinations"] += 1

        # Sync original train, bus, and flight routes from transit_modes_json
        try:
            transit = json.loads(d.transit_modes_json or "{}")
        except Exception:
            transit = {}
        if isinstance(transit, dict):
            for mode_key in ("trains", "buses", "flights"):
                items = transit.get(mode_key) or []
                if not isinstance(items, list):
                    continue
                for item in items:
                    if not isinstance(item, dict):
                        continue
                    hub_name = str(item.get("hub_name") or "").strip()
                    if not hub_name:
                        continue
                    await mongo_db["transport_connections"].update_one(
                        {
                            "destination_slug": d.slug,
                            "mode": str(item.get("mode") or mode_key[:-1]).lower(),
                            "hub_name": hub_name,
                        },
                        {
                            "$set": {
                                "destination_slug": d.slug,
                                "destination_name": d.name,
                                "country_code": c.iso_code if c else "IND",
                                "mode": str(item.get("mode") or mode_key[:-1]).lower(),
                                "hub_name": hub_name,
                                "hub_code": item.get("hub_code"),
                                "summary": item.get("summary") or "",
                                "estimated_transfer": item.get("estimated_transfer"),
                                "local_notes": transit.get("local_notes"),
                                "source_type": "curated_transit",
                                "location": build_geojson_point(d.latitude, d.longitude),
                                "updated_at": d.updated_at or now,
                            }
                        },
                        upsert=True,
                    )
                    synced["transport_connections"] += 1

            # Seed destination-level accommodation discovery metadata
            await mongo_db["accommodation"].update_one(
                {"destination_slug": d.slug, "name": f"{d.name} Stays & Hospitality Guide"},
                {
                    "$set": {
                        "destination_slug": d.slug,
                        "destination_name": d.name,
                        "country_code": c.iso_code if c else "IND",
                        "name": f"{d.name} Stays & Hospitality Guide",
                        "category": "destination_guide",
                        "estimated_daily_budget_usd": float(d.estimated_daily_budget_usd)
                        if d.estimated_daily_budget_usd is not None
                        else None,
                        "default_currency": d.default_currency,
                        "best_season": d.best_season,
                        "location": build_geojson_point(d.latitude, d.longitude),
                        "updated_at": d.updated_at or now,
                    }
                },
                upsert=True,
            )
            synced["accommodation"] += 1

    attrs = (
        await sql_db.execute(select(Attraction).where(Attraction.deleted_at.is_(None)))
    ).scalars().all()
    for a in attrs:
        parent_dest = dest_by_id.get(a.destination_id)
        cat = cat_by_id.get(a.category_id)
        if not parent_dest:
            continue
        await mongo_db["attractions"].update_one(
            {"destination_slug": parent_dest.slug, "slug": a.slug},
            {
                "$set": {
                    "id": str(a.id),
                    "slug": a.slug,
                    "name": a.name,
                    "local_name": a.local_name,
                    "aliases": _safe_json_list(a.aliases_json),
                    "destination_slug": parent_dest.slug,
                    "category_slug": cat.slug if cat else "cultural",
                    "state_slug": a.state_slug,
                    "district_name": a.district_name,
                    "description": a.description,
                    "history_significance": a.history_significance,
                    "opening_hours_notes": a.opening_hours_notes,
                    "entry_fee_notes": a.entry_fee_notes,
                    "accessibility_notes": a.accessibility_notes,
                    "visitor_rules": a.visitor_rules,
                    "photography_rules": a.photography_rules,
                    "location": build_geojson_point(a.latitude, a.longitude),
                    "verification_status": a.verification_status,
                    "editorial_status": a.editorial_status,
                    "quality_score": a.quality_score,
                    "is_published": bool(a.is_published),
                    "updated_at": a.updated_at or now,
                }
            },
            upsert=True,
        )
        synced["attractions"] += 1

    circuits = (await sql_db.execute(select(TourismCircuit))).scalars().all()
    for tc in circuits:
        await mongo_db["tourism_circuits"].update_one(
            {"slug": tc.slug},
            {
                "$set": {
                    "id": str(tc.id),
                    "slug": tc.slug,
                    "name": tc.name,
                    "circuit_type": tc.circuit_type,
                    "is_official_designation": bool(tc.is_official_designation),
                    "summary": tc.summary,
                    "best_season": tc.best_season,
                    "recommended_days": tc.recommended_days,
                    "stops": _safe_json_list(tc.stops_json),
                    "states": _safe_json_list(tc.states_json),
                }
            },
            upsert=True,
        )
        synced["tourism_circuits"] += 1

    return synced
