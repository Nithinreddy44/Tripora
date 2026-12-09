"""Controlled data normalization, validation, deduplication, and admin import pipeline."""

import re
import uuid
from datetime import datetime, timezone
from difflib import SequenceMatcher
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.integrations.geocoding import geoapify_adapter
from app.integrations.knowledge import wikipedia_adapter
from app.integrations.media import wikimedia_image_adapter
from app.integrations.routing import haversine_km
from app.models.geography import (
    Attraction,
    AttractionCategory,
    Country,
    DataSource,
    Destination,
    DestinationImage,
    MediaAsset,
    MediaLicence,
    Region,
)
from app.services.audit import write_audit_log

_SLUG_CLEAN_RE = re.compile(r"[^a-z0-9]+")
_SPACE_RE = re.compile(r"\s+")

VALID_DEST_TYPES = {"country", "region", "city", "island", "coastal", "mountain", "landmark", "town", "village"}


def normalize_name(value: str) -> str:
    return _SPACE_RE.sub(" ", value.strip())


def slugify(value: str) -> str:
    slug = _SLUG_CLEAN_RE.sub("-", value.lower().strip()).strip("-")
    return slug or f"place-{uuid.uuid4().hex[:8]}"


def validate_coordinates(latitude: float, longitude: float) -> None:
    if not (-90.0 <= latitude <= 90.0) or not (-180.0 <= longitude <= 180.0):
        raise ValueError(f"Coordinates ({latitude}, {longitude}) out of WGS84 bounds.")
    if abs(latitude) < 1e-6 and abs(longitude) < 1e-6:
        raise ValueError("Null-island (0, 0) coordinates rejected.")


async def find_duplicate_destination(
    db: AsyncSession,
    name: str,
    slug: str,
    latitude: float,
    longitude: float,
) -> Destination | None:
    norm = normalize_name(name).lower()
    rows = (
        await db.execute(select(Destination).where(Destination.deleted_at.is_(None)))
    ).scalars().all()
    for dest in rows:
        if dest.slug == slug or normalize_name(dest.name).lower() == norm:
            return dest
        dist = haversine_km(latitude, longitude, float(dest.latitude), float(dest.longitude))
        sim = SequenceMatcher(None, norm, normalize_name(dest.name).lower()).ratio()
        if dist < 5.0 and sim >= 0.72:
            return dest
    return None


async def find_duplicate_attraction(
    db: AsyncSession,
    destination_id: uuid.UUID,
    name: str,
    slug: str,
    latitude: float,
    longitude: float,
) -> Attraction | None:
    norm = normalize_name(name).lower()
    rows = (
        await db.execute(
            select(Attraction).where(
                Attraction.destination_id == destination_id,
                Attraction.deleted_at.is_(None),
            )
        )
    ).scalars().all()
    for attr in rows:
        if attr.slug == slug or normalize_name(attr.name).lower() == norm:
            return attr
        dist = haversine_km(latitude, longitude, float(attr.latitude), float(attr.longitude))
        sim = SequenceMatcher(None, norm, normalize_name(attr.name).lower()).ratio()
        if dist < 0.35 and sim >= 0.7:
            return attr
    return None


async def preview_destination_import(db: AsyncSession, query: str) -> dict[str, Any]:
    """Fetch normalized candidates from Geoapify, Wikipedia/Wikidata, and Wikimedia without writing to DB."""
    cleaned = normalize_name(query)
    geo_hits = await geoapify_adapter.geocode(db, cleaned, limit=3)
    wiki = await wikipedia_adapter.fetch_summary(db, cleaned)

    lat: float | None = None
    lon: float | None = None
    label = cleaned
    country_name = None
    country_code = None
    region_name = None
    destination_type = "city"

    if geo_hits:
        top = geo_hits[0]
        lat = top.latitude
        lon = top.longitude
        label = top.city or top.label.split(",")[0]
        country_name = top.country
        country_code = top.country_code
        region_name = top.region
        destination_type = top.destination_type if top.destination_type in VALID_DEST_TYPES else "city"
    elif wiki and wiki.latitude is not None and wiki.longitude is not None:
        lat = float(wiki.latitude)
        lon = float(wiki.longitude)
        label = wiki.title

    if lat is None or lon is None:
        return {
            "found": False,
            "query": cleaned,
            "error": "Could not resolve verified coordinates from external geocoding or Wikipedia.",
        }

    validate_coordinates(lat, lon)
    slug = slugify(f"{label}-{country_name}" if country_name else label)
    duplicate = await find_duplicate_destination(db, label, slug, lat, lon)

    media_candidates = await wikimedia_image_adapter.search_images(db, label, limit=4)
    places = await geoapify_adapter.search_nearby_places(db, lat, lon, radius_meters=15000, limit=10)

    short_summary = (
        (wiki.description or "").strip().capitalize()
        if wiki and wiki.description
        else f"Explore {label}{f', {country_name}' if country_name else ''}."
    )
    overview = (
        wiki.summary
        if wiki and wiki.summary
        else f"{label} geographic import candidate awaiting editorial review."
    )

    # Deduplicate candidate attraction names locally before previewing
    seen_names: set[str] = set()
    normalized_places = []
    for p in places:
        p_norm = normalize_name(p.name).lower()
        if p_norm in seen_names:
            continue
        seen_names.add(p_norm)
        try:
            validate_coordinates(p.latitude, p.longitude)
        except ValueError:
            continue
        normalized_places.append(
            {
                "name": normalize_name(p.name),
                "slug": slugify(p.name),
                "category_slug": p.category_slug,
                "latitude": round(p.latitude, 6),
                "longitude": round(p.longitude, 6),
                "description": p.description,
                "opening_hours": p.opening_hours,  # Never fabricate if None
                "website_url": p.website_url,
                "provider": p.provider,
                "source_url": p.source_url,
            }
        )

    return {
        "found": True,
        "duplicate_existing_slug": duplicate.slug if duplicate else None,
        "candidate": {
            "name": normalize_name(label),
            "slug": slug,
            "destination_type": destination_type,
            "country_name": country_name,
            "country_code": country_code,
            "region_name": region_name,
            "latitude": round(lat, 6),
            "longitude": round(lon, 6),
            "short_summary": short_summary[:500],
            "overview": overview,
            "verification_status": "pending_review",
            "is_published": False,
            "source_name": wiki.source_name if wiki else "Geoapify",
            "source_url": wiki.wikipedia_url if wiki else None,
            "wikidata_id": wiki.wikidata_id if wiki else None,
            "images": [
                {
                    "url": m.url,
                    "title": m.title,
                    "creator": m.creator,
                    "licence_name": m.licence_name,
                    "licence_code": m.licence_code,
                    "attribution_text": m.attribution_text,
                    "source_url": m.source_url,
                }
                for m in media_candidates
            ],
            "attractions": normalized_places,
        },
    }


async def commit_destination_import(
    db: AsyncSession,
    candidate: dict[str, Any],
    actor_id: uuid.UUID | None,
) -> dict[str, Any]:
    """Persist an admin-approved import preview strictly as pending_review & unpublished."""
    name = normalize_name(str(candidate["name"]))
    slug = slugify(str(candidate.get("slug") or name))
    lat = float(candidate["latitude"])
    lon = float(candidate["longitude"])
    validate_coordinates(lat, lon)

    existing = await find_duplicate_destination(db, name, slug, lat, lon)
    if existing:
        raise ValueError(f"Duplicate destination already exists with slug '{existing.slug}'.")

    # Resolve Country
    iso2 = (candidate.get("country_code") or "").upper()[:2] or None
    country_name = normalize_name(str(candidate.get("country_name") or "International"))
    country: Country | None = None
    if iso2:
        country = (await db.execute(select(Country).where(Country.iso2 == iso2))).scalar_one_or_none()
    if not country:
        country = (
            await db.execute(select(Country).where(Country.name.ilike(country_name)))
        ).scalar_one_or_none()
    if not country:
        iso3 = (iso2 + "X") if iso2 else f"X{uuid.uuid4().hex[:2].upper()}"
        country = Country(
            iso_code=iso3[:3],
            iso2=iso2,
            name=country_name,
            official_name=country_name,
            continent=str(candidate.get("continent") or "Global"),
            default_currency=str(candidate.get("default_currency") or "USD")[:3],
            default_language="en",
        )
        db.add(country)
        await db.flush()

    # Resolve Region if supplied
    region: Region | None = None
    region_name = candidate.get("region_name")
    if region_name:
        r_clean = normalize_name(str(region_name))
        r_slug = slugify(f"{country.iso_code}-{r_clean}")
        region = (
            await db.execute(
                select(Region).where(Region.country_id == country.id, Region.slug == r_slug)
            )
        ).scalar_one_or_none()
        if not region:
            region = Region(
                country_id=country.id,
                name=r_clean,
                slug=r_slug,
                region_type="state_or_province",
            )
            db.add(region)
            await db.flush()

    source_name = str(candidate.get("source_name") or "External Geospatial Import")
    source_url = candidate.get("source_url")
    data_source = (
        await db.execute(select(DataSource).where(DataSource.name == source_name))
    ).scalar_one_or_none()
    if data_source:
        data_source.retrieved_at = datetime.now(timezone.utc)
        if source_url and not data_source.base_url:
            data_source.base_url = source_url
    else:
        data_source = DataSource(
            name=source_name,
            source_type="external_api",
            content_type="destination_and_attractions",
            base_url=source_url,
            licence_name="CC BY-SA / Open Attribution",
            retrieved_at=datetime.now(timezone.utc),
            last_verified_at=None,
            notes="Imported via Admin Discovery Pipeline; requires editorial review before verification.",
        )
        db.add(data_source)
    await db.flush()

    dest_type = str(candidate.get("destination_type") or "city")
    if dest_type not in VALID_DEST_TYPES:
        dest_type = "city"

    dest = Destination(
        country_id=country.id,
        region_id=region.id if region else None,
        data_source_id=data_source.id,
        slug=slug,
        name=name,
        destination_type=dest_type,
        tagline=str(candidate.get("short_summary") or f"Explore {name}")[:240],
        summary=str(
            candidate.get("overview")
            or candidate.get("short_summary")
            or f"{name} editorial profile pending verification."
        ),
        latitude=lat,
        longitude=lon,
        recommended_days_min=int(candidate.get("recommended_days_min") or 2),
        recommended_days_max=int(candidate.get("recommended_days_max") or 4),
        best_season=str(candidate.get("best_months") or "Seasonal details pending review")[:160],
        default_currency=country.default_currency,
        # Strictly enforce never auto-verifying external imports
        verification_status="pending_review",
        is_published=False,
        is_featured=False,
        is_seed_data=False,
    )
    db.add(dest)
    await db.flush()

    # Media attribution
    images = candidate.get("images") or []
    if images:
        first_img = images[0]
        lic_code = str(first_img.get("licence_code") or "CC-BY-SA")[:40]
        licence = (
            await db.execute(select(MediaLicence).where(MediaLicence.code == lic_code))
        ).scalar_one_or_none()
        if not licence:
            licence = MediaLicence(
                code=lic_code,
                name=str(first_img.get("licence_name") or lic_code)[:120],
                requires_attribution=True,
            )
            db.add(licence)
            await db.flush()

        for idx, img in enumerate(images[:4]):
            img_url = str(img.get("url") or "").strip()
            if not img_url:
                continue
            asset = MediaAsset(
                url=img_url,
                alt_text=str(img.get("title") or name)[:300],
                attribution=img.get("attribution_text") or img.get("creator"),
                source_page_url=img.get("source_url"),
                licence_id=licence.id,
                data_source_id=data_source.id,
            )
            db.add(asset)
            await db.flush()
            db.add(
                DestinationImage(
                    destination_id=dest.id,
                    media_asset_id=asset.id,
                    is_hero=(idx == 0),
                    sort_order=idx,
                )
            )

    # Candidate attractions (strictly pending_review & unpublished)
    cats = {c.slug: c for c in (await db.execute(select(AttractionCategory))).scalars().all()}
    fallback_cat = cats.get("cultural") or next(iter(cats.values()), None)
    imported_attractions = 0
    for item in candidate.get("attractions") or []:
        a_name = normalize_name(str(item.get("name") or ""))
        if not a_name:
            continue
        try:
            a_lat = float(item["latitude"])
            a_lon = float(item["longitude"])
            validate_coordinates(a_lat, a_lon)
        except (KeyError, TypeError, ValueError):
            continue
        a_slug = slugify(f"{slug}-{a_name}")[:160]
        if await find_duplicate_attraction(db, dest.id, a_name, a_slug, a_lat, a_lon):
            continue
        cat_slug = str(item.get("category_slug") or "cultural")
        cat = cats.get(cat_slug) or fallback_cat
        if not cat:
            continue
        db.add(
            Attraction(
                destination_id=dest.id,
                category_id=cat.id,
                data_source_id=data_source.id,
                slug=a_slug,
                name=a_name[:180],
                description=str(item.get("description") or f"Landmark in {name}"),
                latitude=a_lat,
                longitude=a_lon,
                opening_hours_notes=(
                    str(item["opening_hours"])[:400]
                    if item.get("opening_hours")
                    else None
                ),
                website_url=item.get("website_url"),
                verification_status="pending_review",
                is_published=False,
                is_seed_data=False,
            )
        )
        imported_attractions += 1

    await write_audit_log(
        db,
        actor_id,
        "admin.destination_imported",
        "destination",
        str(dest.id),
        metadata={"slug": dest.slug, "attractions_imported": imported_attractions, "source": source_name},
    )
    await db.commit()
    return {
        "destination_id": str(dest.id),
        "slug": dest.slug,
        "name": dest.name,
        "verification_status": dest.verification_status,
        "is_published": dest.is_published,
        "attractions_imported": imported_attractions,
    }
