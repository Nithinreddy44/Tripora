from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.v1.destinations import to_destination_summary
from app.core.database import get_db
from app.models.geography import Attraction, Country, Destination, DestinationImage, Region
from app.schemas.destinations import CountryDetailOut, CountryRegionOut, CountrySummaryOut

router = APIRouter(prefix="/countries", tags=["countries"])

PRIORITY_STAGE_2_ISO = {
    "NPL", "BTN", "LKA", "THA", "SGP", "MYS", "IDN", "ARE",
    "GBR", "FRA", "ITA", "CHE", "JPN", "KOR", "AUS", "USA",
}


@router.get("/rollout-roadmap")
async def get_global_rollout_roadmap(db: AsyncSession = Depends(get_db)):
    """Return measured destination & attraction coverage across India-first and global rollout stages."""
    countries = (await db.execute(select(Country).order_by(Country.name.asc()))).scalars().all()
    dest_counts = dict(
        (
            await db.execute(
                select(Destination.country_id, func.count(Destination.id))
                .where(Destination.deleted_at.is_(None), Destination.is_published.is_(True))
                .group_by(Destination.country_id)
            )
        ).all()
    )
    attr_counts = dict(
        (
            await db.execute(
                select(Destination.country_id, func.count(Attraction.id))
                .join(Attraction, Attraction.destination_id == Destination.id)
                .where(
                    Destination.deleted_at.is_(None),
                    Attraction.deleted_at.is_(None),
                    Attraction.is_published.is_(True),
                )
                .group_by(Destination.country_id)
            )
        ).all()
    )
    india_regions = 0
    for c in countries:
        if c.iso_code == "IND":
            india_regions = (
                await db.execute(
                    select(func.count(Region.id)).where(
                        Region.country_id == c.id,
                        Region.region_type.in_(["state", "union_territory"]),
                    )
                )
            ).scalar_one()

    items = []
    for c in countries:
        stage = (
            "phase_a_india_primary"
            if c.iso_code == "IND"
            else (
                "phase_b_international_priority"
                if c.iso_code in PRIORITY_STAGE_2_ISO
                else "phase_c_global_expansion"
            )
        )
        items.append(
            {
                "iso_code": c.iso_code,
                "iso2": c.iso2,
                "name": c.name,
                "continent": c.continent,
                "default_currency": c.default_currency,
                "default_language": c.default_language,
                "timezone_hint": c.timezone_hint,
                "rollout_stage": stage,
                "published_destinations": int(dest_counts.get(c.id, 0)),
                "published_attractions": int(attr_counts.get(c.id, 0)),
            }
        )
    return {
        "strategy": "India-first with configurable global expansion",
        "india_states_and_uts_indexed": int(india_regions),
        "countries_indexed": len(items),
        "items": items,
    }


@router.get("", response_model=list[CountrySummaryOut])
async def list_countries(
    continent: str | None = None,
    limit: int = Query(default=100, ge=1, le=250),
    offset: int = Query(default=0, ge=0),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Country).order_by(Country.name.asc())
    if continent:
        stmt = stmt.where(Country.continent.ilike(continent.strip()))
    countries = (await db.execute(stmt)).scalars().all()

    counts_rows = (
        await db.execute(
            select(Destination.country_id, func.count(Destination.id))
            .where(Destination.deleted_at.is_(None), Destination.is_published.is_(True))
            .group_by(Destination.country_id)
        )
    ).all()
    counts = {cid: int(cnt) for cid, cnt in counts_rows}

    results: list[CountrySummaryOut] = [
        CountrySummaryOut(
            id=c.id,
            iso_code=c.iso_code,
            iso2=c.iso2,
            name=c.name,
            official_name=c.official_name,
            capital=c.capital,
            continent=c.continent,
            default_currency=c.default_currency,
            default_language=c.default_language,
            destination_count=counts.get(c.id, 0),
        )
        for c in countries
    ]
    return results[offset : offset + limit]


@router.get("/{code}", response_model=CountryDetailOut)
async def get_country_by_code(code: str, db: AsyncSession = Depends(get_db)):
    cleaned = code.strip()
    upper = cleaned.upper()
    stmt = (
        select(Country)
        .where(
            or_(
                Country.iso_code == upper,
                Country.iso2 == upper,
                Country.name.ilike(cleaned),
            )
        )
        .options(selectinload(Country.regions))
    )
    country = (await db.execute(stmt)).scalar_one_or_none()
    if not country:
        raise HTTPException(status_code=404, detail="Country not found")

    dests = (
        await db.execute(
            select(Destination)
            .where(
                Destination.country_id == country.id,
                Destination.deleted_at.is_(None),
                Destination.is_published.is_(True),
            )
            .options(
                selectinload(Destination.country),
                selectinload(Destination.region),
                selectinload(Destination.data_source),
                selectinload(Destination.images).selectinload(DestinationImage.media_asset),
            )
            .order_by(Destination.is_featured.desc(), Destination.name.asc())
        )
    ).scalars().all()
    published_dests = [to_destination_summary(d) for d in dests]

    return CountryDetailOut(
        id=country.id,
        iso_code=country.iso_code,
        iso2=country.iso2,
        name=country.name,
        official_name=country.official_name,
        capital=country.capital,
        continent=country.continent,
        default_currency=country.default_currency,
        default_language=country.default_language,
        destination_count=len(published_dests),
        regions=[
            CountryRegionOut(id=r.id, name=r.name, slug=r.slug, region_type=r.region_type)
            for r in sorted(country.regions, key=lambda x: x.name)
        ],
        destinations=published_dests,
    )
