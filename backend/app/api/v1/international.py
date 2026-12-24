from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.v1.destinations import to_destination_summary
from app.core.database import get_db
from app.integrations.currency import get_exchange_rates
from app.models.geography import Attraction, Country, Destination, DestinationImage
from app.services.international_catalog import (
    COUNTRY_BY_ISO3,
    COUNTRY_BY_SLUG,
    INTERNATIONAL_COUNTRIES,
    LAST_VERIFIED_DATE,
)

router = APIRouter(prefix="/international", tags=["international"])

REGIONS_ORDER = [
    "Asia",
    "Europe",
    "Middle East",
    "Africa",
    "North America",
    "South America",
    "Oceania",
]


async def _load_international_destinations(db: AsyncSession) -> list[Destination]:
    stmt = (
        select(Destination)
        .join(Country, Destination.country_id == Country.id)
        .where(Destination.is_published.is_(True), Country.iso_code != "IND")
        .options(
            selectinload(Destination.country),
            selectinload(Destination.region),
            selectinload(Destination.images).selectinload(DestinationImage.media_asset),
            selectinload(Destination.attractions),
            selectinload(Destination.data_source),
        )
        .order_by(Destination.view_count.desc(), Destination.name.asc())
    )
    return list((await db.execute(stmt)).scalars().all())


def _enrich_country(c: dict, dests_by_iso: dict[str, list[Destination]]) -> dict:
    iso = c["iso_code"]
    country_dests = dests_by_iso.get(iso, [])
    return {
        **c,
        "default_currency": c["currency"],
        "destination_count": len(country_dests),
        "popular_destinations": [
            {
                "slug": d.slug,
                "name": d.name,
                "tagline": d.tagline,
                "best_season": d.best_season,
                "recommended_days_min": d.recommended_days_min,
                "recommended_days_max": d.recommended_days_max,
                "estimated_daily_budget_usd": d.estimated_daily_budget_usd,
            }
            for d in country_dests[:6]
        ],
    }


@router.get("/overview")
async def get_international_overview(db: AsyncSession = Depends(get_db)):
    """Overview of all 7 international regions, 44+ countries, and featured global destinations."""
    dests = await _load_international_destinations(db)
    dests_by_iso: dict[str, list[Destination]] = {}
    for d in dests:
        if d.country:
            dests_by_iso.setdefault(d.country.iso_code, []).append(d)

    enriched_countries = [_enrich_country(c, dests_by_iso) for c in INTERNATIONAL_COUNTRIES]

    regions_summary = []
    for region in REGIONS_ORDER:
        region_countries = [c for c in enriched_countries if c["region"] == region]
        region_dest_count = sum(c["destination_count"] for c in region_countries)
        regions_summary.append(
            {
                "name": region,
                "slug": region.lower().replace(" ", "-"),
                "country_count": len(region_countries),
                "destination_count": region_dest_count,
                "sample_countries": [
                    {"slug": c["slug"], "name": c["name"], "flag": c["flag"]}
                    for c in region_countries[:4]
                ],
                "hero_image_url": region_countries[0]["hero_image_url"] if region_countries else "/images/destinations/kyoto.png",
            }
        )

    featured = [to_destination_summary(d).model_dump() for d in dests[:12]]

    return {
        "regions": regions_summary,
        "countries": enriched_countries,
        "featured_destinations": featured,
        "total_countries": len(enriched_countries),
        "total_destinations": len(dests),
        "last_verified": LAST_VERIFIED_DATE,
    }


@router.get("/countries")
async def list_international_countries(
    region: str | None = Query(default=None),
    q: str | None = Query(default=None),
    style: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
):
    """Filterable international country directory backed by database destination counts."""
    dests = await _load_international_destinations(db)
    dests_by_iso: dict[str, list[Destination]] = {}
    for d in dests:
        if d.country:
            dests_by_iso.setdefault(d.country.iso_code, []).append(d)

    items = INTERNATIONAL_COUNTRIES
    if region and region.lower() != "all":
        norm_region = region.strip().lower().replace("-", " ")
        items = [c for c in items if c["region"].lower() == norm_region]
    if style and style.lower() != "all":
        norm_style = style.strip().lower()
        items = [c for c in items if norm_style in [s.lower() for s in c.get("styles", [])]]
    if q and q.strip():
        needle = q.strip().lower()
        items = [
            c
            for c in items
            if needle in c["name"].lower()
            or needle in c["capital"].lower()
            or needle in c["region"].lower()
            or needle in c["description"].lower()
            or any(needle in f.lower() for f in c.get("local_food", []))
        ]

    return {
        "total": len(items),
        "items": [_enrich_country(c, dests_by_iso) for c in items],
        "last_verified": LAST_VERIFIED_DATE,
    }


@router.get("/countries/{country_slug}")
async def get_international_country_detail(
    country_slug: str,
    db: AsyncSession = Depends(get_db),
):
    """Detailed international country profile with destinations, attractions, visa notes & FX estimate."""
    slug_key = country_slug.strip().lower()
    meta = COUNTRY_BY_SLUG.get(slug_key) or COUNTRY_BY_ISO3.get(country_slug.strip().upper())
    if not meta:
        raise HTTPException(status_code=404, detail="International country not found")

    stmt = (
        select(Destination)
        .join(Country, Destination.country_id == Country.id)
        .where(Destination.is_published.is_(True), Country.iso_code == meta["iso_code"])
        .options(
            selectinload(Destination.country),
            selectinload(Destination.region),
            selectinload(Destination.images).selectinload(DestinationImage.media_asset),
            selectinload(Destination.attractions).selectinload(Attraction.category),
            selectinload(Destination.data_source),
        )
        .order_by(Destination.view_count.desc(), Destination.name.asc())
    )
    dests = list((await db.execute(stmt)).scalars().all())
    destination_summaries = [to_destination_summary(d).model_dump() for d in dests]

    attractions = []
    for d in dests:
        for attr in d.attractions:
            attractions.append(
                {
                    "id": str(attr.id),
                    "slug": attr.slug,
                    "name": attr.name,
                    "category": attr.category.slug if attr.category else "heritage",
                    "summary": attr.description or "",
                    "latitude": attr.latitude,
                    "longitude": attr.longitude,
                    "recommended_duration_minutes": attr.recommended_duration_minutes,
                    "destination_slug": d.slug,
                    "destination_name": d.name,
                }
            )

    fx = await get_exchange_rates(db, "USD")
    rates = fx.get("rates", {})
    inr_rate = rates.get("INR")
    local_curr = meta["currency"]
    local_rate = rates.get(local_curr)
    estimated_daily_budget_inr = (
        round(meta["budget_usd"] * float(inr_rate)) if isinstance(inr_rate, (int, float)) else None
    )

    nearby_countries = [
        {
            "slug": c["slug"],
            "name": c["name"],
            "flag": c["flag"],
            "capital": c["capital"],
            "hero_image_url": c["hero_image_url"],
        }
        for c in INTERNATIONAL_COUNTRIES
        if c["region"] == meta["region"] and c["slug"] != meta["slug"]
    ][:4]

    return {
        **meta,
        "default_currency": meta["currency"],
        "destinations": destination_summaries,
        "attractions": attractions,
        "nearby_countries": nearby_countries,
        "currency_info": {
            "local_currency": local_curr,
            "usd_daily_estimate": meta["budget_usd"],
            "inr_daily_estimate": estimated_daily_budget_inr,
            "usd_to_inr_rate": round(float(inr_rate), 2) if isinstance(inr_rate, (int, float)) else None,
            "usd_to_local_rate": round(float(local_rate), 2) if isinstance(local_rate, (int, float)) else None,
            "fx_status": fx.get("status", "unavailable"),
        },
        "last_verified": LAST_VERIFIED_DATE,
    }


@router.get("/search")
async def search_international(
    q: str | None = Query(default=None),
    region: str | None = Query(default=None),
    budget: str | None = Query(default=None),
    duration: str | None = Query(default=None),
    season: str | None = Query(default=None),
    style: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
):
    """Search non-India international destinations and countries with multi-filters."""
    dests = await _load_international_destinations(db)
    dests_by_iso: dict[str, list[Destination]] = {}
    for d in dests:
        if d.country:
            dests_by_iso.setdefault(d.country.iso_code, []).append(d)

    filtered_dests = []
    for d in dests:
        c_meta = COUNTRY_BY_ISO3.get(d.country.iso_code) if d.country else None
        c_region = c_meta["region"] if c_meta else (d.country.continent if d.country else "Global")

        if region and region.lower() != "all":
            if c_region.lower() != region.strip().lower().replace("-", " "):
                continue
        if style and style.lower() != "all":
            d_styles = [s.lower() for s in to_destination_summary(d).travel_styles]
            if style.strip().lower() not in d_styles:
                continue
        if budget and budget.lower() != "all":
            b_val = d.estimated_daily_budget_usd or 120.0
            b_key = budget.strip().lower()
            if b_key == "budget" and b_val > 95:
                continue
            if b_key == "standard" and (b_val <= 95 or b_val > 180):
                continue
            if b_key == "luxury" and b_val <= 180:
                continue
        if duration and duration.lower() != "all":
            dur_key = duration.strip().lower()
            if dur_key == "short" and d.recommended_days_min > 3:
                continue
            if dur_key == "medium" and (d.recommended_days_max < 4 or d.recommended_days_min > 6):
                continue
            if dur_key == "long" and d.recommended_days_max < 6:
                continue
        if season and season.lower() != "all":
            if not d.best_season or season.strip().lower() not in d.best_season.lower():
                continue
        if q and q.strip():
            needle = q.strip().lower()
            hay = " ".join(
                filter(
                    None,
                    [
                        d.name,
                        d.tagline,
                        d.summary,
                        d.country.name if d.country else "",
                        d.region.name if d.region else "",
                        *[a.name for a in d.attractions],
                    ],
                )
            ).lower()
            if needle not in hay:
                continue
        filtered_dests.append(to_destination_summary(d).model_dump())

    # Also filter matching countries from the 44-country directory
    matching_countries = []
    for c in INTERNATIONAL_COUNTRIES:
        if region and region.lower() != "all":
            if c["region"].lower() != region.strip().lower().replace("-", " "):
                continue
        if style and style.lower() != "all":
            if style.strip().lower() not in [s.lower() for s in c.get("styles", [])]:
                continue
        if budget and budget.lower() != "all":
            b_val = c["budget_usd"]
            b_key = budget.strip().lower()
            if b_key == "budget" and b_val > 95:
                continue
            if b_key == "standard" and (b_val <= 95 or b_val > 180):
                continue
            if b_key == "luxury" and b_val <= 180:
                continue
        if season and season.lower() != "all":
            if season.strip().lower() not in c["best_season"].lower():
                continue
        if q and q.strip():
            needle = q.strip().lower()
            if not (
                needle in c["name"].lower()
                or needle in c["capital"].lower()
                or needle in c["region"].lower()
                or needle in c["description"].lower()
            ):
                continue
        matching_countries.append(_enrich_country(c, dests_by_iso))

    return {
        "destinations": filtered_dests,
        "countries": matching_countries,
        "total_destinations": len(filtered_dests),
        "total_countries": len(matching_countries),
        "last_verified": LAST_VERIFIED_DATE,
    }
