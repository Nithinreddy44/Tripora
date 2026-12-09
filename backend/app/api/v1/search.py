from difflib import SequenceMatcher

from fastapi import APIRouter, Depends, Query
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import AuthContext, get_current_auth, get_optional_auth
from app.api.v1.destinations import to_attraction_out, to_destination_summary
from app.core.database import get_db
from app.integrations.geocoding import geocode_place
from app.models.geography import (
    Attraction,
    Country,
    Destination,
    DestinationImage,
    SearchHistory,
)

router = APIRouter(prefix="/search", tags=["search"])


def _score_text(ql: str, text: str | None) -> float:
    if not text:
        return 0.0
    tl = text.lower().strip()
    if not tl:
        return 0.0
    if tl == ql:
        return 100.0
    if tl.startswith(ql):
        return 84.0
    if ql in tl:
        return 66.0

    # Typo-tolerant comparison against full text and individual tokens
    best = SequenceMatcher(None, ql, tl).ratio()
    for token in tl.replace(",", " ").replace("-", " ").split():
        if len(token) >= 3:
            r = SequenceMatcher(None, ql, token).ratio()
            if r > best:
                best = r
    return round(best * 48.0, 2) if best >= 0.62 else 0.0


def _score_destination(ql: str, d: Destination) -> float:
    s_name = _score_text(ql, d.name)
    s_country = _score_text(ql, d.country.name if d.country else None) * 0.78
    s_region = _score_text(ql, d.region.name if d.region else None) * 0.8
    s_summary = 22.0 if ql in d.summary.lower() else 0.0
    score = max(s_name, s_country, s_region, s_summary)
    if score > 0 and d.is_featured:
        score += 3.0
    return score


def _score_attraction(ql: str, a: Attraction) -> float:
    s_name = _score_text(ql, a.name)
    s_cat = _score_text(ql, a.category.name if a.category else None) * 0.72
    s_desc = 18.0 if ql in a.description.lower() else 0.0
    return max(s_name, s_cat, s_desc)


@router.get("")
async def unified_search(
    q: str = Query(default="", min_length=0, max_length=120),
    include_geocoder: bool = Query(default=False),
    limit: int = Query(default=20, ge=1, le=50),
    auth: AuthContext | None = Depends(get_optional_auth),
    db: AsyncSession = Depends(get_db),
):
    cleaned = q.strip()
    if len(cleaned) < 2:
        return {
            "query": cleaned,
            "destinations": [],
            "attractions": [],
            "countries": [],
            "external_suggestions": [],
        }

    ql = cleaned.lower()

    dests = (
        await db.execute(
            select(Destination)
            .where(Destination.is_published.is_(True), Destination.deleted_at.is_(None))
            .options(
                selectinload(Destination.country),
                selectinload(Destination.region),
                selectinload(Destination.data_source),
                selectinload(Destination.images).selectinload(DestinationImage.media_asset),
            )
        )
    ).scalars().all()

    scored_dests = []
    for d in dests:
        sc = _score_destination(ql, d)
        if sc > 0:
            scored_dests.append((sc, d))
    scored_dests.sort(key=lambda pair: (-pair[0], -pair[1].view_count, pair[1].name))
    matched_dests = [to_destination_summary(d) for _, d in scored_dests[:limit]]

    attrs = (
        await db.execute(
            select(Attraction)
            .where(Attraction.is_published.is_(True), Attraction.deleted_at.is_(None))
            .options(
                selectinload(Attraction.category),
                selectinload(Attraction.media_asset),
                selectinload(Attraction.data_source),
            )
        )
    ).scalars().all()

    scored_attrs = []
    for a in attrs:
        sc = _score_attraction(ql, a)
        if sc > 0:
            scored_attrs.append((sc, a))
    scored_attrs.sort(key=lambda pair: (-pair[0], pair[1].name))
    matched_attrs = [to_attraction_out(a) for _, a in scored_attrs[:limit]]

    countries = (await db.execute(select(Country))).scalars().all()
    matched_countries = [
        {"iso_code": c.iso_code, "iso2": c.iso2, "name": c.name, "continent": c.continent}
        for c in countries
        if _score_text(ql, c.name) > 0 or ql == c.iso_code.lower() or (c.iso2 and ql == c.iso2.lower())
    ][:8]

    external: list[dict] = []
    if include_geocoder and len(matched_dests) < 5:
        external = await geocode_place(db, cleaned, limit=5)

    # Record authenticated search history (deduplicated recent entry or append cleanly)
    if auth and len(cleaned) >= 2:
        top_slug = matched_dests[0].slug if matched_dests else None
        db.add(SearchHistory(user_id=auth.user.id, query=cleaned[:160], destination_slug=top_slug))
        await db.commit()

    return {
        "query": cleaned,
        "destinations": matched_dests,
        "attractions": matched_attrs,
        "countries": matched_countries,
        "external_suggestions": external,
    }


@router.get("/suggestions")
async def search_suggestions(
    q: str = Query(default="", max_length=80),
    include_geocoder: bool = Query(default=False),
    db: AsyncSession = Depends(get_db),
):
    cleaned = q.strip()
    if len(cleaned) < 1:
        return {"suggestions": []}
    ql = cleaned.lower()

    dests = (
        await db.execute(
            select(Destination)
            .where(Destination.is_published.is_(True), Destination.deleted_at.is_(None))
            .options(
                selectinload(Destination.country),
                selectinload(Destination.region),
                selectinload(Destination.data_source),
                selectinload(Destination.images).selectinload(DestinationImage.media_asset),
            )
        )
    ).scalars().all()

    scored_items: list[tuple[float, dict]] = []
    for d in dests:
        sc = _score_destination(ql, d)
        if sc > 0:
            summary = to_destination_summary(d)
            subtitle = ", ".join(p for p in [summary.region_name, summary.country_name] if p)
            scored_items.append(
                (
                    sc,
                    {
                        "type": "destination",
                        "slug": d.slug,
                        "label": d.name,
                        "subtitle": subtitle,
                        "destination_type": d.destination_type or "city",
                        "country_name": summary.country_name,
                        "image_url": summary.hero_image_url,
                        "latitude": d.latitude,
                        "longitude": d.longitude,
                    },
                )
            )

    attrs = (
        await db.execute(
            select(Attraction)
            .where(Attraction.is_published.is_(True), Attraction.deleted_at.is_(None))
            .options(
                selectinload(Attraction.category),
                selectinload(Attraction.media_asset),
                selectinload(Attraction.destination),
            )
        )
    ).scalars().all()

    for a in attrs:
        sc = _score_attraction(ql, a)
        if sc > 0 and a.destination and a.destination.is_published:
            scored_items.append(
                (
                    sc * 0.9,
                    {
                        "type": "attraction",
                        "slug": a.destination.slug,
                        "attraction_slug": a.slug,
                        "label": a.name,
                        "subtitle": f"{a.category.name if a.category else 'Attraction'} · {a.destination.name}",
                        "destination_type": "attraction",
                        "country_name": a.destination.name,
                        "image_url": a.media_asset.url if a.media_asset else None,
                        "latitude": a.latitude,
                        "longitude": a.longitude,
                    },
                )
            )

    scored_items.sort(key=lambda pair: (-pair[0], pair[1]["label"]))
    suggestions = [item for _, item in scored_items[:8]]

    if include_geocoder and len(suggestions) < 4 and len(cleaned) >= 3:
        ext = await geocode_place(db, cleaned, limit=3)
        for e in ext:
            suggestions.append(
                {
                    "type": "external",
                    "slug": None,
                    "label": e["label"],
                    "subtitle": e.get("country") or "External geocode result",
                    "destination_type": e.get("destination_type", "city"),
                    "country_name": e.get("country"),
                    "image_url": None,
                    "latitude": e["latitude"],
                    "longitude": e["longitude"],
                }
            )

    return {"suggestions": suggestions[:8]}


@router.get("/popular")
async def popular_searches(
    limit: int = Query(default=8, ge=1, le=20),
    db: AsyncSession = Depends(get_db),
):
    dests = (
        await db.execute(
            select(Destination)
            .where(Destination.is_published.is_(True), Destination.deleted_at.is_(None))
            .options(
                selectinload(Destination.country),
                selectinload(Destination.region),
                selectinload(Destination.data_source),
                selectinload(Destination.images).selectinload(DestinationImage.media_asset),
            )
            .order_by(Destination.is_featured.desc(), Destination.view_count.desc(), Destination.name.asc())
            .limit(limit)
        )
    ).scalars().all()
    return {
        "popular": [
            {
                "slug": d.slug,
                "label": d.name,
                "country_name": d.country.name if d.country else "",
                "destination_type": d.destination_type or "city",
                "image_url": to_destination_summary(d).hero_image_url,
                "view_count": d.view_count,
            }
            for d in dests
        ]
    }


@router.get("/recent")
async def recent_searches(
    auth: AuthContext | None = Depends(get_optional_auth),
    db: AsyncSession = Depends(get_db),
):
    if not auth:
        return {"recent": []}
    rows = (
        await db.execute(
            select(SearchHistory)
            .where(SearchHistory.user_id == auth.user.id)
            .order_by(SearchHistory.created_at.desc())
            .limit(30)
        )
    ).scalars().all()
    seen: set[str] = set()
    recent = []
    for r in rows:
        key = r.query.lower()
        if key in seen:
            continue
        seen.add(key)
        recent.append(
            {
                "id": str(r.id),
                "query": r.query,
                "destination_slug": r.destination_slug,
                "created_at": r.created_at,
            }
        )
        if len(recent) >= 10:
            break
    return {"recent": recent}


@router.delete("/recent")
async def clear_recent_searches(
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    await db.execute(delete(SearchHistory).where(SearchHistory.user_id == auth.user.id))
    await db.commit()
    return {"cleared": True}
