import json
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.security import hash_password
from app.models.auth import (
    Permission,
    Role,
    RolePermission,
    User,
    UserPreference,
    UserProfile,
    UserRole,
)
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
from app.models.operations import APIProviderConfig, FeatureFlag
from app.models.payments import PaymentProviderMetadata
from app.services.india_states import ensure_india_hierarchy_seeded
from app.services.seed_catalog import (
    GLOBAL_COUNTRIES,
    IMAGE_BY_SLUG,
    NEW_GLOBAL_DESTINATIONS,
    TRANSIT_UPDATES_EXISTING,
)

ROLE_PERMISSIONS: dict[str, tuple[str, list[str]]] = {
    "customer": (
        "Standard traveler account",
        [
            "trips:manage_own",
            "saved_places:manage_own",
            "reviews:create",
            "assistant:chat",
        ],
    ),
    "support_agent": (
        "Customer support operations",
        [
            "admin:access",
            "admin:users:read",
            "admin:reports:read",
            "admin:financials:read",
        ],
    ),
    "moderator": (
        "Community and UGC moderation",
        [
            "admin:access",
            "admin:moderation:read",
            "admin:moderation:write",
            "admin:reports:read",
            "admin:reports:write",
        ],
    ),
    "content_manager": (
        "Destination and attraction editorial management",
        [
            "admin:access",
            "admin:destinations:read",
            "admin:destinations:write",
            "admin:attractions:read",
            "admin:attractions:write",
        ],
    ),
    "admin": (
        "Platform operations administrator",
        [
            "admin:access",
            "admin:overview:read",
            "admin:users:read",
            "admin:users:write",
            "admin:destinations:read",
            "admin:destinations:write",
            "admin:attractions:read",
            "admin:attractions:write",
            "admin:moderation:read",
            "admin:moderation:write",
            "admin:reports:read",
            "admin:reports:write",
            "admin:analytics:read",
            "admin:providers:read",
            "admin:ai:read",
            "admin:audit:read",
            "admin:financials:read",
            "admin:financials:write",
        ],
    ),
    "super_admin": (
        "Full platform, security, provider, and role authority",
        [
            "admin:access",
            "admin:overview:read",
            "admin:users:read",
            "admin:users:write",
            "admin:roles:write",
            "admin:destinations:read",
            "admin:destinations:write",
            "admin:attractions:read",
            "admin:attractions:write",
            "admin:moderation:read",
            "admin:moderation:write",
            "admin:reports:read",
            "admin:reports:write",
            "admin:analytics:read",
            "admin:providers:read",
            "admin:providers:write",
            "admin:ai:read",
            "admin:ai:write",
            "admin:audit:read",
            "admin:financials:read",
            "admin:financials:write",
            "admin:settings:write",
        ],
    ),
}

PROVIDER_DEFAULTS = [
    ("geoapify", "Geoapify Geocoding & Places", "geocoding", "https://api.geoapify.com/v1"),
    ("openrouteservice", "OpenRouteService Routing", "routing", "https://api.openrouteservice.org/v2"),
    ("open_meteo", "Open-Meteo Weather", "weather", "https://api.open-meteo.com/v1"),
    ("maplibre_tiles", "OpenFreeMap Vector Tiles", "maps", "https://tiles.openfreemap.org"),
    ("ai_llm", "Configured AI Travel LLM", "ai", None),
    ("currency_fx", "Open Exchange Rates FX", "currency", "https://open.er-api.com/v6"),
    ("wikimedia", "Wikimedia Commons Media", "media", "https://commons.wikimedia.org"),
    ("wikipedia", "Wikipedia & Wikidata Knowledge", "knowledge", "https://en.wikipedia.org/api/rest_v1"),
    ("amadeus", "Amadeus Self-Service Travel APIs", "booking_flights_stays", "https://test.api.amadeus.com"),
    ("expedia_rapid", "Expedia Group Rapid API (Partner Approval)", "accommodation", "https://api.ean.com"),
    ("booking_partner", "Booking.com Connectivity (Partner Approval)", "accommodation", "https://demandapi.booking.com"),
    ("viator", "Viator Partner Experiences (Partner Approval)", "activities", "https://api.viator.com/partner"),
    ("regional_transit", "Tripora Verified Transit & Hubs", "transportation", None),
    ("stripe", "Stripe Checkout & Payments", "payments", "https://api.stripe.com"),
    ("razorpay", "Razorpay Orders & Payments", "payments", "https://api.razorpay.com"),
]

COUNTRY_EXTRA_METADATA: dict[str, tuple[str, str, str]] = {
    "IND": ("IN", "Republic of India", "New Delhi"),
    "JPN": ("JP", "Japan", "Tokyo"),
    "IDN": ("ID", "Republic of Indonesia", "Jakarta"),
    "SGP": ("SG", "Republic of Singapore", "Singapore"),
    "ITA": ("IT", "Italian Republic", "Rome"),
    "FRA": ("FR", "French Republic", "Paris"),
    "CHE": ("CH", "Swiss Confederation", "Bern"),
    "EGY": ("EG", "Arab Republic of Egypt", "Cairo"),
    "ZAF": ("ZA", "Republic of South Africa", "Pretoria"),
    "JOR": ("JO", "Hashemite Kingdom of Jordan", "Amman"),
    "USA": ("US", "United States of America", "Washington, D.C."),
    "PER": ("PE", "Republic of Peru", "Lima"),
    "NZL": ("NZ", "New Zealand", "Wellington"),
}

FEATURE_FLAG_DEFAULTS = [
    ("ai_assistant_enabled", "Enable AI travel assistant chat & itinerary grounding", True),
    ("live_weather_enabled", "Fetch live forecasts from Open-Meteo", True),
    ("globe_3d_enabled", "Enable interactive 3D Journey Portal on homepage", True),
    ("maintenance_mode", "Place customer platform in read-only maintenance mode", False),
]


async def ensure_seed_data(db: AsyncSession) -> None:
    """Idempotently seed RBAC roles, provider configs, feature flags, and Rameswaram reference dataset."""
    from sqlalchemy import text
    for ddl in (
        "ALTER TABLE media_assets ADD COLUMN thumbnail_url VARCHAR(800)",
        "ALTER TABLE media_assets ADD COLUMN source_website VARCHAR(120)",
        "ALTER TABLE media_assets ADD COLUMN creator_name VARCHAR(200)",
        "ALTER TABLE media_assets ADD COLUMN licence_name VARCHAR(120)",
        "ALTER TABLE media_assets ADD COLUMN image_category VARCHAR(48) NOT NULL DEFAULT 'main_destination'",
        "ALTER TABLE media_assets ADD COLUMN verification_status VARCHAR(32) NOT NULL DEFAULT 'verified'",
        "ALTER TABLE media_assets ADD COLUMN last_verified_at TIMESTAMP",
        "ALTER TABLE media_assets ADD COLUMN country_name VARCHAR(120)",
        "ALTER TABLE media_assets ADD COLUMN region_name VARCHAR(120)",
        "ALTER TABLE media_assets ADD COLUMN city_name VARCHAR(120)",
        "ALTER TABLE media_assets ADD COLUMN attraction_name VARCHAR(180)",
    ):
        try:
            async with db.begin_nested():
                await db.execute(text(ddl))
        except Exception:
            pass

    settings = get_settings()

    # 1. Permissions & Roles
    perm_map: dict[str, Permission] = {}
    all_perm_codes = sorted({code for _, perms in ROLE_PERMISSIONS.values() for code in perms})
    existing_perms = {
        p.code: p for p in (await db.execute(select(Permission))).scalars().all()
    }
    for code in all_perm_codes:
        if code not in existing_perms:
            p = Permission(code=code, description=f"Permission: {code}")
            db.add(p)
            existing_perms[code] = p
        perm_map[code] = existing_perms[code]
    await db.flush()

    role_map: dict[str, Role] = {
        r.name: r for r in (await db.execute(select(Role))).scalars().all()
    }
    for role_name, (desc, perm_codes) in ROLE_PERMISSIONS.items():
        if role_name not in role_map:
            role = Role(name=role_name, description=desc)
            db.add(role)
            await db.flush()
            role_map[role_name] = role
            for code in perm_codes:
                db.add(RolePermission(role_id=role.id, permission_id=perm_map[code].id))
        else:
            existing_rp = {
                rp.permission_id
                for rp in (
                    await db.execute(
                        select(RolePermission).where(RolePermission.role_id == role_map[role_name].id)
                    )
                )
                .scalars()
                .all()
            }
            for code in perm_codes:
                if perm_map[code].id not in existing_rp:
                    db.add(
                        RolePermission(
                            role_id=role_map[role_name].id, permission_id=perm_map[code].id
                        )
                    )

    # 2. Provider configs & feature flags
    existing_providers = {
        p.provider_key for p in (await db.execute(select(APIProviderConfig))).scalars().all()
    }
    for key, name, cat, url in PROVIDER_DEFAULTS:
        if key not in existing_providers:
            db.add(
                APIProviderConfig(
                    provider_key=key,
                    display_name=name,
                    category=cat,
                    base_url=url,
                    is_enabled=True,
                )
            )

    existing_pm = {
        pm.provider_key
        for pm in (await db.execute(select(PaymentProviderMetadata))).scalars().all()
    }
    pm_defaults = [
        (
            "stripe",
            "Stripe Checkout",
            ["US", "GB", "EU", "SG", "AU", "JP", "IN (International export)"],
            ["USD", "EUR", "GBP", "SGD", "AUD", "JPY", "INR"],
            True,
            True,
            True,
            settings.STRIPE_ENV,
            "Hosted Stripe Checkout Sessions & PaymentIntents; requires STRIPE_SECRET_KEY & merchant KYB.",
        ),
        (
            "razorpay",
            "Razorpay",
            ["IN"],
            ["INR", "USD", "EUR", "GBP", "SGD"],
            True,
            True,
            True,
            settings.RAZORPAY_ENV,
            "Razorpay Standard Checkout & Payment Links for eligible Indian merchant accounts; requires RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET.",
        ),
    ]
    for pkey, dname, countries, currs, part_ref, man_cap, wh, env_name, note in pm_defaults:
        if pkey not in existing_pm:
            db.add(
                PaymentProviderMetadata(
                    provider_key=pkey,
                    display_name=dname,
                    supported_countries_json=json.dumps(countries),
                    supported_currencies_json=json.dumps(currs),
                    supports_partial_refund=part_ref,
                    supports_manual_capture=man_cap,
                    supports_webhooks=wh,
                    environment=env_name,
                    notes=note,
                )
            )

    existing_flags = {
        f.key for f in (await db.execute(select(FeatureFlag))).scalars().all()
    }
    for key, desc, enabled in FEATURE_FLAG_DEFAULTS:
        if key not in existing_flags:
            db.add(FeatureFlag(key=key, description=desc, is_enabled=enabled))

    # 3. Development-only test accounts (never seeded automatically in production)
    if settings.APP_ENV == "development":
        existing_admin = (
            await db.execute(select(User).where(User.email == "admin@tripora.dev"))
        ).scalar_one_or_none()
        if not existing_admin:
            admin_user = User(
                email="admin@tripora.dev",
                password_hash=hash_password("TriporaAdmin2026!"),
                is_active=True,
                is_verified=True,
            )
            db.add(admin_user)
            await db.flush()
            db.add(UserProfile(user_id=admin_user.id, full_name="Tripora Operations Lead"))
            db.add(UserPreference(user_id=admin_user.id, preferred_currency="USD"))
            db.add(UserRole(user_id=admin_user.id, role_id=role_map["super_admin"].id))

        existing_traveler = (
            await db.execute(select(User).where(User.email == "traveler@tripora.dev"))
        ).scalar_one_or_none()
        if not existing_traveler:
            traveler = User(
                email="traveler@tripora.dev",
                password_hash=hash_password("TriporaTravel2026!"),
                is_active=True,
                is_verified=True,
            )
            db.add(traveler)
            await db.flush()
            db.add(UserProfile(user_id=traveler.id, full_name="Aarav Mehta"))
            db.add(
                UserPreference(
                    user_id=traveler.id,
                    preferred_currency="USD",
                    travel_interests_json=json.dumps(["culture", "beaches", "heritage"]),
                )
            )
            db.add(UserRole(user_id=traveler.id, role_id=role_map["customer"].id))

    # 4. Reference Geography & Destinations (idempotent upsert across global catalog)
    seed_source = (
        await db.execute(select(DataSource).where(DataSource.name == "Tripora Verified Reference Seed"))
    ).scalar_one_or_none()
    if not seed_source:
        seed_source = DataSource(
            name="Tripora Verified Reference Seed",
            source_type="editorial_seed",
            licence_name="Tripora Editorial / CC-BY-SA Attribution",
            notes="Development & staging reference dataset clearly tagged with is_seed_data=true.",
        )
        db.add(seed_source)

    cc_licence = (
        await db.execute(select(MediaLicence).where(MediaLicence.code == "TRIPORA-EDITORIAL"))
    ).scalar_one_or_none()
    if not cc_licence:
        cc_licence = MediaLicence(
            code="TRIPORA-EDITORIAL",
            name="Tripora Commissioned & Open Attribution",
            requires_attribution=True,
        )
        db.add(cc_licence)
    await db.flush()

    # Ensure global countries exist and have ISO2, official names & capitals
    country_map: dict[str, Country] = {
        c.iso_code: c for c in (await db.execute(select(Country))).scalars().all()
    }
    for iso_code, cname, continent, curr, lang, tz in GLOBAL_COUNTRIES:
        from app.services.international_catalog import COUNTRY_BY_ISO3

        intl_meta = COUNTRY_BY_ISO3.get(iso_code)
        default_iso2 = intl_meta["iso2"] if intl_meta else iso_code[:2]
        default_capital = intl_meta["capital"] if intl_meta else None
        iso2, official_name, capital = COUNTRY_EXTRA_METADATA.get(
            iso_code, (default_iso2, cname, default_capital)
        )
        if iso_code not in country_map:
            c = Country(
                iso_code=iso_code,
                iso2=iso2,
                name=cname,
                official_name=official_name,
                capital=capital,
                continent=continent,
                default_currency=curr,
                default_language=lang,
                timezone_hint=tz,
            )
            db.add(c)
            await db.flush()
            country_map[iso_code] = c
        else:
            existing_c = country_map[iso_code]
            if not existing_c.iso2:
                existing_c.iso2 = iso2
            if not existing_c.official_name:
                existing_c.official_name = official_name
            if not existing_c.capital and capital:
                existing_c.capital = capital

    # Ensure all 12 standard Phase 3 attraction categories (+ existing reference slugs) exist
    cat_specs = [
        ("historical", "Historical", "landmark", "Ancient monuments, forts, battlefields, and heritage sites."),
        ("cultural", "Cultural", "compass", "Living traditions, local markets, crafts, and cultural quarters."),
        ("nature", "Nature", "trees", "National parks, scenic viewpoints, waterfalls, and botanical landscapes."),
        ("beach", "Beach", "waves", "Sandy shorelines, coastal coves, coral reefs, and marine promenades."),
        ("adventure", "Adventure", "mountain", "Trekking trails, water sports, mountain passes, and outdoor excursions."),
        ("religious", "Religious", "sparkles", "Temples, mosques, churches, monasteries, and sacred pilgrimage shrines."),
        ("museum", "Museum", "building-2", "Art galleries, history museums, science centers, and memorials."),
        ("food", "Food & Dining", "utensils", "Local culinary districts, street food alleys, and regional specialties."),
        ("shopping", "Shopping", "shopping-bag", "Artisan bazaars, craft markets, and historic commercial arcades."),
        ("entertainment", "Entertainment", "ticket", "Theaters, waterfront promenades, cultural performances, and parks."),
        ("architecture", "Architecture", "building", "Bridges, palaces, skylines, and engineering landmarks."),
        ("wildlife", "Wildlife", "bird", "Bird sanctuaries, marine reserves, safaris, and protected habitats."),
        # Preserve legacy reference category slugs so existing seeded attractions remain intact
        ("spiritual", "Spiritual & Temples", "sparkles", "Sacred pilgrimage complexes, coastal shrines, and spiritual sites."),
        ("heritage", "Historical & Landmarks", "landmark", "Fortresses, memorial complexes, and archaeological landmarks."),
        ("beaches", "Beaches & Coastlines", "waves", "Coastal shores, sea promenades, and tidal sandbars."),
        ("culture", "Culture & Local Life", "compass", "Coastal neighborhoods, artisanal lanes, and local heritage."),
    ]
    cats: dict[str, AttractionCategory] = {
        c.slug: c for c in (await db.execute(select(AttractionCategory))).scalars().all()
    }
    for slug, name, icon, desc in cat_specs:
        if slug not in cats:
            c = AttractionCategory(slug=slug, name=name, icon_name=icon, description=desc)
            db.add(c)
            await db.flush()
            cats[slug] = c
        elif not cats[slug].description:
            cats[slug].description = desc

    # Update existing destinations with structured transit + numeric budget min/max fields
    all_existing_dests = (await db.execute(select(Destination))).scalars().all()
    for existing_d in all_existing_dests:
        transit_payload = TRANSIT_UPDATES_EXISTING.get(existing_d.slug)
        if transit_payload and (not existing_d.transit_modes_json or existing_d.transit_modes_json == "{}"):
            existing_d.transit_modes_json = json.dumps(transit_payload)
        if existing_d.estimated_daily_budget_min is None and existing_d.estimated_daily_budget_usd is not None:
            mid = float(existing_d.estimated_daily_budget_usd)
            existing_d.estimated_daily_budget_min = max(15, round(mid * 0.7))
            existing_d.estimated_daily_budget_max = max(35, round(mid * 1.45))
        if not existing_d.default_currency:
            existing_d.default_currency = "USD"
        if not existing_d.destination_type:
            existing_d.destination_type = "city"

    # Ensure image MediaAssets exist by URL
    from datetime import datetime, timezone

    from app.services.verified_media_registry import VERIFIED_MEDIA_REGISTRY

    existing_assets = {
        a.url: a for a in (await db.execute(select(MediaAsset))).scalars().all()
    }

    def get_or_create_asset(url: str, alt: str, slug_key: str | None = None) -> MediaAsset:
        meta = VERIFIED_MEDIA_REGISTRY.get(slug_key or "")
        if url in existing_assets:
            asset = existing_assets[url]
            if meta:
                asset.alt_text = meta.get("alt_text", alt)
                asset.attribution = meta.get("attribution", asset.attribution)
                asset.source_page_url = meta.get("source_page_url", asset.source_page_url)
                asset.thumbnail_url = meta.get("thumbnail_url")
                asset.source_website = meta.get("source_website")
                asset.creator_name = meta.get("creator_name")
                asset.licence_name = meta.get("licence_name")
                asset.verification_status = "verified"
                asset.last_verified_at = datetime.now(timezone.utc)
                asset.country_name = meta.get("country")
                asset.region_name = meta.get("region")
                asset.city_name = meta.get("city")
            return asset
        asset = MediaAsset(
            url=url,
            thumbnail_url=meta.get("thumbnail_url") if meta else url,
            alt_text=meta.get("alt_text", alt) if meta else alt,
            attribution=meta.get("attribution") if meta else "Wikimedia Commons / Tripora Verified Media",
            source_page_url=meta.get("source_page_url") if meta else None,
            source_website=meta.get("source_website") if meta else "Wikimedia Commons",
            creator_name=meta.get("creator_name") if meta else None,
            licence_name=meta.get("licence_name") if meta else None,
            image_category="main_destination",
            verification_status="verified" if meta else "pending",
            last_verified_at=datetime.now(timezone.utc) if meta else None,
            country_name=meta.get("country") if meta else None,
            region_name=meta.get("region") if meta else None,
            city_name=meta.get("city") if meta else None,
            width=meta.get("width") if meta else None,
            height=meta.get("height") if meta else None,
            licence_id=cc_licence.id,
            data_source_id=seed_source.id,
        )
        db.add(asset)
        existing_assets[url] = asset
        return asset

    # Sync authentic destination hero images for any already-seeded destinations
    all_seeded_dests = (await db.execute(select(Destination))).scalars().all()
    for d_row in all_seeded_dests:
        target_url = IMAGE_BY_SLUG.get(d_row.slug)
        if not target_url:
            continue
        target_asset = get_or_create_asset(target_url, f"{d_row.name} scenic photograph", d_row.slug)
        await db.flush()
        primary_img = (
            await db.execute(
                select(DestinationImage).where(
                    DestinationImage.destination_id == d_row.id,
                    DestinationImage.is_hero.is_(True),
                )
            )
        ).scalar_one_or_none()
        if primary_img:
            if primary_img.media_asset_id != target_asset.id:
                primary_img.media_asset_id = target_asset.id
        else:
            db.add(
                DestinationImage(
                    destination_id=d_row.id,
                    media_asset_id=target_asset.id,
                    sort_order=1,
                    is_hero=True,
                )
            )

    # Insert any new global destinations from seed_catalog
    for item in NEW_GLOBAL_DESTINATIONS:
        already = (
            await db.execute(select(Destination).where(Destination.slug == item["slug"]))
        ).scalar_one_or_none()
        if already:
            continue

        c_obj = country_map[item["country_iso"]]
        r_slug = item["region_name"].lower().replace(" ", "-")
        region_obj = (
            await db.execute(
                select(Region).where(Region.country_id == c_obj.id, Region.slug == r_slug)
            )
        ).scalar_one_or_none()
        if not region_obj:
            region_obj = Region(country_id=c_obj.id, name=item["region_name"], slug=r_slug)
            db.add(region_obj)
            await db.flush()

        img_url = IMAGE_BY_SLUG.get(item["slug"])
        asset = get_or_create_asset(img_url, f"{item['name']}, {c_obj.name}", item["slug"]) if img_url else None
        await db.flush()

        dest_obj = Destination(
            slug=item["slug"],
            name=item["name"],
            country_id=c_obj.id,
            region_id=region_obj.id,
            data_source_id=seed_source.id,
            tagline=item["tagline"],
            summary=item["summary"],
            historical_background=item.get("historical_background", ""),
            why_visit_json=json.dumps(
                item.get("why_visit")
                or [item["tagline"], f"Explore top verified landmarks in {item['name']}."]
            ),
            local_experiences_json=json.dumps(
                item.get("local_experiences")
                or [f"Guided neighborhood walk & regional cuisine in {item['name']}"]
            ),
            food_and_cuisine_json=json.dumps(
                item.get("food_and_cuisine")
                or [f"Regional specialties and local street flavors of {c_obj.name}"]
            ),
            culture_and_traditions=item.get(
                "culture_and_traditions",
                f"Respect local heritage sites, seasonal customs, and community norms across {item['name']}.",
            ),
            transportation_info=item.get(
                "transportation_info",
                "See structured Air, Rail, and Bus connections below.",
            ),
            transit_modes_json=json.dumps(item["transit"]),
            travel_tips_json=json.dumps(
                item.get("travel_tips")
                or [
                    f"Best visited during {item['best_season']}.",
                    "Confirm seasonal transit timetables directly with official rail, flight, and bus operators.",
                ]
            ),
            faqs_json=json.dumps(
                item.get("faqs")
                or [
                    {
                        "question": f"How many days should I plan for {item['name']}?",
                        "answer": f"Plan {item['days_min']} to {item['days_max']} days to cover core highlights comfortably.",
                    }
                ]
            ),
            travel_styles_json=json.dumps(item["styles"]),
            latitude=item["latitude"],
            longitude=item["longitude"],
            recommended_days_min=item["days_min"],
            recommended_days_max=item["days_max"],
            best_season=item["best_season"],
            estimated_daily_budget_usd=Decimal(str(item["budget_usd"])),
            budget_assumptions=f"Moderate daily estimate (~${item['budget_usd']} USD/day) covering mid-range stay, local meals, and public transit.",
            verification_status="verified",
            is_published=True,
            is_featured=True,
            is_seed_data=True,
        )
        db.add(dest_obj)
        await db.flush()
        if asset is not None:
            db.add(DestinationImage(destination_id=dest_obj.id, media_asset_id=asset.id, is_hero=True))

        for attr_entry in item["attractions"]:
            if isinstance(attr_entry, dict):
                a_slug = attr_entry["slug"]
                a_name = attr_entry["name"]
                a_cat = attr_entry["category"]
                a_desc = attr_entry["description"]
                a_lat = attr_entry["latitude"]
                a_lon = attr_entry["longitude"]
                a_mins = attr_entry.get("duration_minutes", 60)
                db.add(
                    Attraction(
                        destination_id=dest_obj.id,
                        category_id=cats[a_cat].id,
                        media_asset_id=asset.id if asset is not None else None,
                        data_source_id=seed_source.id,
                        slug=a_slug,
                        name=a_name,
                        subcategory=attr_entry.get("subcategory"),
                        address_text=attr_entry.get("address_text"),
                        description=a_desc,
                        history_significance=attr_entry.get("history_significance", ""),
                        best_season=item["best_season"],
                        visitor_rules=attr_entry.get("visitor_rules", ""),
                        photography_rules=attr_entry.get("photography_rules", ""),
                        facilities_json=json.dumps(attr_entry.get("facilities") or []),
                        opening_hours_notes=attr_entry.get("opening_hours_notes"),
                        entry_fee_notes=attr_entry.get("entry_fee_notes"),
                        accessibility_notes=attr_entry.get("accessibility_notes"),
                        website_url=attr_entry.get("website_url"),
                        district_name=item.get("district_name"),
                        state_slug=r_slug if c_obj.iso_code == "IND" else None,
                        latitude=a_lat,
                        longitude=a_lon,
                        recommended_duration_minutes=a_mins,
                        editorial_status="published",
                        quality_score=92,
                        verification_status="verified",
                        is_published=True,
                        is_seed_data=True,
                    )
                )
            else:
                a_slug, a_name, a_cat, a_desc, a_lat, a_lon, a_mins = attr_entry
                db.add(
                    Attraction(
                        destination_id=dest_obj.id,
                        category_id=cats[a_cat].id,
                        media_asset_id=asset.id if asset is not None else None,
                        data_source_id=seed_source.id,
                        slug=a_slug,
                        name=a_name,
                        description=a_desc,
                        district_name=item.get("district_name"),
                        state_slug=r_slug if c_obj.iso_code == "IND" else None,
                        latitude=a_lat,
                        longitude=a_lon,
                        recommended_duration_minutes=a_mins,
                        verification_status="verified",
                        is_published=True,
                        is_seed_data=True,
                    )
                )

    await ensure_india_hierarchy_seeded(db)

    existing_dest = (
        await db.execute(select(Destination).where(Destination.slug == "rameswaram-india"))
    ).scalar_one_or_none()
    if existing_dest:
        await db.commit()
        return

    # Initial creation of the 4 core destinations on a blank DB
    india = country_map["IND"]
    japan = country_map["JPN"]
    italy = country_map["ITA"]

    async def get_or_create_region(c_obj: Country, name: str, slug: str) -> Region:
        existing = (
            await db.execute(select(Region).where(Region.country_id == c_obj.id, Region.slug == slug))
        ).scalar_one_or_none()
        if existing:
            return existing
        reg = Region(country_id=c_obj.id, name=name, slug=slug)
        db.add(reg)
        await db.flush()
        return reg

    tamil_nadu = await get_or_create_region(india, "Tamil Nadu", "tamil-nadu")
    rajasthan = await get_or_create_region(india, "Rajasthan", "rajasthan")
    kansai = await get_or_create_region(japan, "Kansai", "kansai")
    campania = await get_or_create_region(italy, "Campania", "campania")

    ram_img = get_or_create_asset(
        "/images/destinations/rameswaram.png",
        "Pamban railway bridge stretching across turquoise waters toward Rameswaram Island at sunrise",
    )
    jai_img = get_or_create_asset(
        "/images/destinations/jaipur.png",
        "Warm sandstone arches and palace courtyards of Jaipur at golden hour",
    )
    kyo_img = get_or_create_asset(
        "/images/destinations/kyoto.png",
        "Misty bamboo groves and vermilion torii pathways in Kyoto",
    )
    ama_img = get_or_create_asset(
        "/images/destinations/amalfi.png",
        "Cliffside pastel villages overlooking the deep blue Tyrrhenian Sea on the Amalfi Coast",
    )
    await db.flush()

    # Rameswaram (Primary Complete Reference Destination)
    rameswaram = Destination(
        slug="rameswaram-india",
        name="Rameswaram",
        country_id=india.id,
        region_id=tamil_nadu.id,
        data_source_id=seed_source.id,
        tagline="Where sacred corridors meet the meeting point of two seas.",
        summary=(
            "Situated on Pamban Island off the southeastern tip of Tamil Nadu, Rameswaram is one of "
            "India's most revered coastal pilgrimage and heritage towns. Connected to the mainland by the "
            "iconic Pamban bridges, it pairs ancient Dravidian temple architecture with windswept coral "
            "shores, turquoise shallows at Dhanushkodi, and serene island life."
        ),
        why_visit_json=json.dumps([
            "Walk the 1,212-pillar carved corridor of Sri Arulmigu Ramanathaswamy Temple.",
            "Stand at Arichal Munai where the Bay of Bengal meets the Indian Ocean.",
            "Cross the engineering marvel of the Pamban sea bridge at sunrise.",
            "Explore the poignant coastal ruins of Dhanushkodi and calm Gulf of Mannar waters.",
        ]),
        local_experiences_json=json.dumps([
            "Early morning coastal darshan and sacred well ritual inside Ramanathaswamy Temple",
            "Sunrise drive along the sandbar road to Dhanushkodi's Arichal Munai",
            "Glass-bottom coral reef viewing near Pamban & Krusadai outer waters (weather permitting)",
            "Tasting traditional Tamil coastal banana-leaf meals and filter coffee",
        ]),
        food_and_cuisine_json=json.dumps([
            "Traditional South Indian idli, medu vada, and filter coffee near temple streets",
            "Rameswaram spiced coastal seafood curries and crispy fried seer fish",
            "Chettinad-style vegetarian thalis served on fresh banana leaves",
            "Jigarthanda and palm-jaggery coastal sweets",
        ]),
        culture_and_traditions=(
            "Rameswaram is one of the sacred Char Dham pilgrimage sites and houses one of the twelve "
            "Jyotirlingas. Visitors are expected to dress modestly inside temple precincts, remove "
            "footwear before entering corridors, and respect photography restrictions inside inner sanctums."
        ),
        transportation_info=(
            "Nearest major airport: Madurai Airport (~175 km, 3.5 hours by road). Rameswaram Railway "
            "Station connects directly to Chennai, Madurai, and Coimbatore. Within the island, auto-rickshaws, "
            "local buses, and hired cabs connect the temple town, Pamban, and Dhanushkodi (accessible during daytime)."
        ),
        transit_modes_json=json.dumps(TRANSIT_UPDATES_EXISTING["rameswaram-india"]),
        travel_tips_json=json.dumps([
            "Plan Dhanushkodi early (6:30 AM–9:30 AM) before midday coastal heat and before evening access closes.",
            "Carry light breathable cotton clothing, sun protection, and modest attire for temple visits.",
            "Check local temple dress codes and mobile/camera locker rules before entering Ramanathaswamy Temple.",
            "Verify weather and wind advisories before coastal boat excursions.",
        ]),
        faqs_json=json.dumps([
            {
                "question": "How many days are ideal for Rameswaram?",
                "answer": "2 to 3 days is ideal: Day 1 for Ramanathaswamy Temple, Agnitheertham, and Kalam Memorial; Day 2 for Dhanushkodi sunrise, Pamban Bridge, and Ariyaman Beach; optional Day 3 for slow coastal exploration.",
            },
            {
                "question": "What is the best time of year to visit Rameswaram?",
                "answer": "October to March offers pleasant coastal breezes and milder temperatures (24°C–30°C), ideal for walking temple corridors and visiting Dhanushkodi.",
            },
            {
                "question": "Can I visit Dhanushkodi with a regular car or auto?",
                "answer": "Yes, a paved road reaches Arichal Munai at the tip of Dhanushkodi during daylight hours, accessible by private car, taxi, or local auto-rickshaw.",
            },
        ]),
        travel_styles_json=json.dumps(["spiritual", "heritage", "beaches", "culture", "family-friendly"]),
        latitude=9.2876,
        longitude=79.3129,
        recommended_days_min=2,
        recommended_days_max=3,
        best_season="October – March",
        estimated_daily_budget_usd=Decimal("48.00"),
        budget_assumptions=(
            "Estimated ~$48/day (moderate tier) assumes mid-range guesthouse accommodation (~$26), "
            "local meals (~$10), and shared/hired auto-rickshaws (~$12). Budget travelers may spend ~$24/day; "
            "private AC transport and resort stays range $95+/day."
        ),
        seo_title="Rameswaram Travel Guide, Attractions & AI Itinerary | Tripora",
        seo_description="Discover Rameswaram, India: Ramanathaswamy Temple, Dhanushkodi, Pamban Bridge, best season, interactive map, and AI-crafted 2–3 day itineraries.",
        verification_status="verified",
        is_published=True,
        is_featured=True,
        is_seed_data=True,
    )
    db.add(rameswaram)
    await db.flush()
    db.add(DestinationImage(destination_id=rameswaram.id, media_asset_id=ram_img.id, is_hero=True))

    ram_attractions = [
        (
            "ramanathaswamy-temple",
            "Sri Arulmigu Ramanathaswamy Temple",
            "spiritual",
            "Renowned for the longest pillared corridor in the world featuring 1,212 carved granite columns, sacred coastal architecture, and twenty-two holy theerthams.",
            9.2881,
            79.3174,
            150,
            "Free general darshan; optional special darshan & sacred bath tickets vary locally",
            "Typical hours: morning & evening sessions (verify seasonal temple schedule locally)",
            "Level granite pathways in outer corridors; step assistance needed in select inner areas.",
        ),
        (
            "dhanushkodi-arichal-munai",
            "Dhanushkodi & Arichal Munai",
            "beaches",
            "Dramatic land's-end sandbar at the tip of Pamban Island where calm Gulf of Mannar waves meet the lively Bay of Bengal beside the 1964 cyclone-era town ruins.",
            9.1528,
            79.4465,
            120,
            "Public coastal road access; check daytime barrier timings",
            "Daylight hours only (typically closes before sunset for safety)",
            "Paved road to viewpoint; soft coastal sand requires caution for mobility aids.",
        ),
        (
            "pamban-bridge",
            "Pamban Sea Bridge",
            "heritage",
            "Historic sea-crossing engineering landmark linking mainland Mandapam to Rameswaram Island across shimmering turquoise straits.",
            9.2826,
            79.1932,
            45,
            "Free viewpoint from Annai Indira Gandhi Road Bridge",
            "Open 24 hours from road bridge pedestrian bays",
            "Roadside viewpoint accessible; watch passing traffic along pedestrian curb.",
        ),
        (
            "apj-abdul-kalam-memorial",
            "Dr. A.P.J. Abdul Kalam National Memorial",
            "heritage",
            "Inspiring architectural memorial in Pei Karumbu honoring India's 'Missile Man' and former President with aerospace exhibits, photographs, and personal memorabilia.",
            9.3075,
            79.2914,
            75,
            "Free entry (subject to official security rules)",
            "Typically open 9:00 AM – 5:00 PM (verify weekly closing days locally)",
            "Wheelchair-accessible ramps and smooth indoor galleries.",
        ),
        (
            "agnitheertham",
            "Agnitheertham Beach",
            "spiritual",
            "Calm sacred shoreline directly east of Ramanathaswamy Temple where pilgrims gather at dawn for ritual dips and sunrise views.",
            9.2884,
            79.3208,
            45,
            "Free public shoreline",
            "Open 24 hours; best at sunrise",
            "Flat approach from temple east road; sandy shore near water.",
        ),
        (
            "gandhamadhana-parvatham",
            "Gandhamadhana Parvatham",
            "adventure",
            "Highest natural point on Rameswaram Island offering panoramic 360-degree views of Pamban Island, temple gopurams, and coastal lagoons.",
            9.3037,
            79.3105,
            45,
            "Free entry",
            "Morning and late afternoon daylight hours",
            "Stairway climb to upper pavilion terrace.",
        ),
        (
            "ariyaman-beach",
            "Ariyaman (Kushi) Beach",
            "nature",
            "Quiet, gentle-waved sandy shoreline along the Mandapam stretch ideal for families, evening walks, and calm water views.",
            9.2825,
            79.0806,
            90,
            "Nominal local parking/entry fee may apply",
            "Daylight hours",
            "Flat coastal approach; soft sand near shoreline.",
        ),
    ]
    for slug, name, cat_slug, desc, lat, lon, mins, fee, hours, access in ram_attractions:
        db.add(
            Attraction(
                destination_id=rameswaram.id,
                category_id=cats[cat_slug].id,
                media_asset_id=ram_img.id,
                data_source_id=seed_source.id,
                slug=slug,
                name=name,
                description=desc,
                latitude=lat,
                longitude=lon,
                recommended_duration_minutes=mins,
                entry_fee_notes=fee,
                opening_hours_notes=hours,
                accessibility_notes=access,
                verification_status="verified",
                is_published=True,
                is_seed_data=True,
            )
        )

    # Complementary global destinations for 3D Journey Portal & Explore
    jaipur = Destination(
        slug="jaipur-india",
        name="Jaipur",
        country_id=india.id,
        region_id=rajasthan.id,
        data_source_id=seed_source.id,
        tagline="Terracotta palaces, astronomical observatories, and desert fortresses.",
        summary="Rajasthan's Pink City blends Rajput royal heritage, bustling craft bazaars, hill forts like Amber, and architectural icons including Hawa Mahal.",
        why_visit_json=json.dumps(["Amber Fort hilltop ramparts", "Hawa Mahal honeycomb facade", "Jantar Mantar astronomical instruments"]),
        local_experiences_json=json.dumps(["Heritage bazaar walk in Johari Bazaar", "Sunset view from Nahargarh Fort"]),
        food_and_cuisine_json=json.dumps(["Dal Baati Churma", "Pyaaz Kachori", "Ghewar"]),
        culture_and_traditions="Vibrant block-printing, gemstone craftsmanship, and royal Rajput hospitality.",
        transportation_info="Jaipur International Airport, Jaipur Metro, and app-based autos/cabs.",
        transit_modes_json=json.dumps(TRANSIT_UPDATES_EXISTING["jaipur-india"]),
        travel_tips_json=json.dumps(["Book Amber Fort morning slots to beat midday heat."]),
        faqs_json=json.dumps([{"question": "How many days for Jaipur?", "answer": "3 days covers forts, palaces, and bazaars comfortably."}]),
        travel_styles_json=json.dumps(["heritage", "culture", "architecture", "family-friendly"]),
        latitude=26.9124,
        longitude=75.7873,
        recommended_days_min=2,
        recommended_days_max=4,
        best_season="November – February",
        estimated_daily_budget_usd=Decimal("62.00"),
        budget_assumptions="Moderate estimate: boutique haveli stay, meals, and local rides.",
        verification_status="verified",
        is_published=True,
        is_featured=True,
        is_seed_data=True,
    )
    kyoto = Destination(
        slug="kyoto-japan",
        name="Kyoto",
        country_id=japan.id,
        region_id=kansai.id,
        data_source_id=seed_source.id,
        tagline="Cedar shrines, bamboo groves, and centuries of living craft.",
        summary="Japan's former imperial capital preserves wooden machiya townhouses, moss gardens, lantern-lit alleys in Gion, and mountain shrines.",
        why_visit_json=json.dumps(["Fushimi Inari torii trails", "Arashiyama bamboo & river gorge", "Historic Gion tea districts"]),
        local_experiences_json=json.dumps(["Dawn walk through Fushimi Inari", "Traditional matcha tea ceremony"]),
        food_and_cuisine_json=json.dumps(["Kaiseki seasonal dining", "Matcha sweets", "Nishiki Market skewers"]),
        culture_and_traditions="Quiet shrine etiquette, seasonal hanami & autumn foliage traditions.",
        transportation_info="Shinkansen via Kyoto Station, IC-card buses, and subway lines.",
        transit_modes_json=json.dumps(TRANSIT_UPDATES_EXISTING["kyoto-japan"]),
        travel_tips_json=json.dumps(["Start major temples before 8:00 AM for peaceful exploration."]),
        faqs_json=json.dumps([{"question": "How many days in Kyoto?", "answer": "3 to 5 days allows covering East, West, and Southern Kyoto."}]),
        travel_styles_json=json.dumps(["culture", "spiritual", "nature", "heritage"]),
        latitude=35.0116,
        longitude=135.7681,
        recommended_days_min=3,
        recommended_days_max=5,
        best_season="March – May & October – November",
        estimated_daily_budget_usd=Decimal("135.00"),
        budget_assumptions="Moderate estimate: city hotel, transit pass, shrine entries, and local dining.",
        verification_status="verified",
        is_published=True,
        is_featured=True,
        is_seed_data=True,
    )
    amalfi = Destination(
        slug="amalfi-coast-italy",
        name="Amalfi Coast",
        country_id=italy.id,
        region_id=campania.id,
        data_source_id=seed_source.id,
        tagline="Lemon-terraced cliffs plunging into luminous Mediterranean blue.",
        summary="A UNESCO-listed stretch of dramatic coastal cliffs linking Positano, Amalfi, and hilltop Ravello with cliffside hiking trails and sea grottos.",
        why_visit_json=json.dumps(["Sentiero degli Dei clifftop trail", "Ravello gardens above the sea", "Positano pastel amphitheater"]),
        local_experiences_json=json.dumps(["Ferry hopping between coastal harbors", "Path of the Gods morning hike"]),
        food_and_cuisine_json=json.dumps(["Scialatielli ai frutti di mare", "Sfogliatella", "Fresh Amalfi lemon granita"]),
        culture_and_traditions="Maritime republic heritage, ceramic artistry in Vietri sul Mare.",
        transportation_info="SITA coastal buses, seasonal ferries from Salerno/Sorrento, and steep walking steps.",
        transit_modes_json=json.dumps(TRANSIT_UPDATES_EXISTING["amalfi-coast-italy"]),
        travel_tips_json=json.dumps(["Use ferries over buses in summer to bypass narrow cliffside traffic."]),
        faqs_json=json.dumps([{"question": "Best base on the Amalfi Coast?", "answer": "Amalfi or Minori offers central ferry access across the coast."}]),
        travel_styles_json=json.dumps(["beaches", "nature", "adventure", "culture"]),
        latitude=40.6333,
        longitude=14.6029,
        recommended_days_min=3,
        recommended_days_max=5,
        best_season="May – June & September – October",
        estimated_daily_budget_usd=Decimal("185.00"),
        budget_assumptions="Moderate shoulder-season estimate: coastal B&B, ferries, and trattoria meals.",
        verification_status="verified",
        is_published=True,
        is_featured=True,
        is_seed_data=True,
    )
    db.add_all([jaipur, kyoto, amalfi])
    await db.flush()
    db.add_all([
        DestinationImage(destination_id=jaipur.id, media_asset_id=jai_img.id, is_hero=True),
        DestinationImage(destination_id=kyoto.id, media_asset_id=kyo_img.id, is_hero=True),
        DestinationImage(destination_id=amalfi.id, media_asset_id=ama_img.id, is_hero=True),
    ])

    # Add key attractions for Jaipur, Kyoto, Amalfi so Trip Planner & Map work everywhere
    db.add_all([
        Attraction(
            destination_id=jaipur.id,
            category_id=cats["heritage"].id,
            media_asset_id=jai_img.id,
            data_source_id=seed_source.id,
            slug="amber-fort",
            name="Amber Fort & Palace",
            description="Hilltop Rajput fortress complex featuring Sheesh Mahal mirror chambers and panoramic lake ramparts.",
            latitude=26.9855,
            longitude=75.8513,
            recommended_duration_minutes=150,
            verification_status="verified",
            is_published=True,
            is_seed_data=True,
        ),
        Attraction(
            destination_id=jaipur.id,
            category_id=cats["heritage"].id,
            media_asset_id=jai_img.id,
            data_source_id=seed_source.id,
            slug="hawa-mahal",
            name="Hawa Mahal",
            description="Five-story pink sandstone palace facade with 953 sculpted lattice jharokha windows.",
            latitude=26.9239,
            longitude=75.8267,
            recommended_duration_minutes=60,
            verification_status="verified",
            is_published=True,
            is_seed_data=True,
        ),
        Attraction(
            destination_id=kyoto.id,
            category_id=cats["spiritual"].id,
            media_asset_id=kyo_img.id,
            data_source_id=seed_source.id,
            slug="fushimi-inari-taisha",
            name="Fushimi Inari Taisha",
            description="Iconic mountainside Shinto shrine famed for thousands of vermilion torii gates winding up Mount Inari.",
            latitude=34.9671,
            longitude=135.7727,
            recommended_duration_minutes=120,
            verification_status="verified",
            is_published=True,
            is_seed_data=True,
        ),
        Attraction(
            destination_id=kyoto.id,
            category_id=cats["nature"].id,
            media_asset_id=kyo_img.id,
            data_source_id=seed_source.id,
            slug="arashiyama-bamboo-grove",
            name="Arashiyama Bamboo Grove",
            description="Soaring emerald bamboo pathways beside historic Tenryu-ji gardens and Katsura River.",
            latitude=35.0168,
            longitude=135.6713,
            recommended_duration_minutes=90,
            verification_status="verified",
            is_published=True,
            is_seed_data=True,
        ),
        Attraction(
            destination_id=amalfi.id,
            category_id=cats["adventure"].id,
            media_asset_id=ama_img.id,
            data_source_id=seed_source.id,
            slug="sentiero-degli-dei",
            name="Sentiero degli Dei (Path of the Gods)",
            description="Breathtaking high-cliff panoramic footpath linking Bomerano above Amalfi to Nocelle above Positano.",
            latitude=40.6256,
            longitude=14.5138,
            recommended_duration_minutes=180,
            verification_status="verified",
            is_published=True,
            is_seed_data=True,
        ),
        Attraction(
            destination_id=amalfi.id,
            category_id=cats["culture"].id,
            media_asset_id=ama_img.id,
            data_source_id=seed_source.id,
            slug="villa-cimbrone-ravello",
            name="Villa Cimbrone & Terrace of Infinity",
            description="Hilltop botanical gardens in Ravello culminating in classical marble busts above the Gulf of Salerno.",
            latitude=40.6462,
            longitude=14.6114,
            recommended_duration_minutes=90,
            verification_status="verified",
            is_published=True,
            is_seed_data=True,
        ),
    ])

    await db.commit()
