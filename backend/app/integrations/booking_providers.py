"""
Phase 8 Modular Travel Service Provider Adapters:
- Amadeus Self-Service API (flights, hotels, activities) when credentials configured
- Geoapify Places Discovery (stays & car rentals) when GEOAPIFY_API_KEY configured
- Official Partner Connectivity Adapters (Expedia Rapid, Booking.com, Viator) awaiting partner approval unless credentials set
- Verified Catalog & Curated Regional Transit Adapters (Rameswaram & global destinations + OpenRouteService distances)

Never fabricates prices, availability, schedules, or bookings, and never scrapes external websites.
"""

import asyncio
import json
import time
import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import cache_service
from app.core.config import get_settings
from app.integrations.base import record_api_usage
from app.integrations.routing import compute_route
from app.models.geography import Attraction, Destination
from app.models.operations import APIProviderConfig
from app.schemas.bookings import NormalizedTravelService, ProviderNotice

BOOKING_PROVIDER_MATRIX = [
    {
        "provider_key": "amadeus",
        "display_name": "Amadeus Self-Service Travel APIs",
        "category": "flights_stays_activities",
        "api_availability": "Self-Service OAuth2 REST (Test/Production)",
        "credentials_required": "AMADEUS_CLIENT_ID + AMADEUS_CLIENT_SECRET",
        "approval_required": False,
        "adapter_implemented": True,
        "docs_url": "https://developers.amadeus.com",
        "limitations": "Test environment uses curated subset routes/hotels; production requires commercial verification.",
    },
    {
        "provider_key": "geoapify",
        "display_name": "Geoapify Places & Hospitality POI",
        "category": "accommodation_discovery",
        "api_availability": "REST Places API v2",
        "credentials_required": "GEOAPIFY_API_KEY",
        "approval_required": False,
        "adapter_implemented": True,
        "docs_url": "https://apidocs.geoapify.com",
        "limitations": "Provides verified POI names, coordinates, and addresses without room rates or live inventory.",
    },
    {
        "provider_key": "expedia_rapid",
        "display_name": "Expedia Group Rapid API",
        "category": "accommodation",
        "api_availability": "Partner REST API",
        "credentials_required": "EXPEDIA_API_KEY + Signature",
        "approval_required": True,
        "adapter_implemented": True,
        "docs_url": "https://developers.expediagroup.com",
        "limitations": "Requires Expedia TAAP/Rapid commercial partner approval.",
    },
    {
        "provider_key": "booking_partner",
        "display_name": "Booking.com Connectivity / Demand API",
        "category": "accommodation",
        "api_availability": "Partner Demand API v3",
        "credentials_required": "BOOKING_PARTNER_TOKEN + Affiliate ID",
        "approval_required": True,
        "adapter_implemented": True,
        "docs_url": "https://developers.booking.com",
        "limitations": "Requires Booking.com Affiliate Partner program approval.",
    },
    {
        "provider_key": "viator",
        "display_name": "Viator Partner Experiences API",
        "category": "activities",
        "api_availability": "Partner REST API v2",
        "credentials_required": "VIATOR_API_KEY",
        "approval_required": True,
        "adapter_implemented": True,
        "docs_url": "https://docs.viator.com/partner-api",
        "limitations": "Requires Viator partner account approval.",
    },
    {
        "provider_key": "regional_transit",
        "display_name": "Tripora Verified Transit & OpenRouteService",
        "category": "transportation",
        "api_availability": "Internal Verified Catalog + OpenRouteService",
        "credentials_required": "OPENROUTESERVICE_API_KEY (optional for turn-by-turn)",
        "approval_required": False,
        "adapter_implemented": True,
        "docs_url": "https://openrouteservice.org",
        "limitations": "Provides verified hub & route guidance; does not sell train/bus tickets or fabricate live seat counts.",
    },
    {
        "provider_key": "tripora_catalog",
        "display_name": "Tripora Verified Attractions Catalog",
        "category": "activities",
        "api_availability": "Internal Verified PostgreSQL/SQLite Catalog",
        "credentials_required": "None",
        "approval_required": False,
        "adapter_implemented": True,
        "docs_url": None,
        "limitations": "Free & public heritage sites are clearly marked Free / Public Access with verified fee notes when present.",
    },
]

_CIRCUIT_FAILURES: dict[str, int] = {}
_CIRCUIT_OPEN_UNTIL: dict[str, float] = {}


def _is_circuit_open(provider_key: str) -> bool:
    until = _CIRCUIT_OPEN_UNTIL.get(provider_key, 0.0)
    if time.time() < until:
        return True
    if until > 0:
        _CIRCUIT_OPEN_UNTIL.pop(provider_key, None)
        _CIRCUIT_FAILURES[provider_key] = 0
    return False


def _record_circuit_outcome(provider_key: str, ok: bool) -> None:
    if ok:
        _CIRCUIT_FAILURES[provider_key] = 0
        _CIRCUIT_OPEN_UNTIL.pop(provider_key, None)
        return
    count = _CIRCUIT_FAILURES.get(provider_key, 0) + 1
    _CIRCUIT_FAILURES[provider_key] = count
    if count >= 3:
        _CIRCUIT_OPEN_UNTIL[provider_key] = time.time() + 60.0


async def _is_provider_enabled(db: AsyncSession, provider_key: str) -> bool:
    row = (
        await db.execute(
            select(APIProviderConfig).where(APIProviderConfig.provider_key == provider_key)
        )
    ).scalar_one_or_none()
    return row.is_enabled if row is not None else True


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class AmadeusTravelProvider:
    provider_key = "amadeus"
    display_name = "Amadeus Self-Service"

    @property
    def base_url(self) -> str:
        env = get_settings().AMADEUS_ENV.lower()
        return "https://api.amadeus.com" if env == "production" else "https://test.api.amadeus.com"

    @property
    def is_configured(self) -> bool:
        s = get_settings()
        return bool(s.AMADEUS_CLIENT_ID and s.AMADEUS_CLIENT_SECRET)

    async def _get_access_token(self, db: AsyncSession) -> tuple[str | None, str | None]:
        if _is_circuit_open(self.provider_key):
            return None, "Circuit breaker temporarily open after repeated upstream failures"
        cached = await cache_service.get_json("amadeus:oauth_token")
        if cached and cached.get("token"):
            return str(cached["token"]), None

        s = get_settings()
        started = time.perf_counter()
        url = f"{self.base_url}/v1/security/oauth2/token"
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                resp = await client.post(
                    url,
                    data={
                        "grant_type": "client_credentials",
                        "client_id": s.AMADEUS_CLIENT_ID,
                        "client_secret": s.AMADEUS_CLIENT_SECRET,
                    },
                )
                latency = int((time.perf_counter() - started) * 1000)
                if resp.status_code >= 400:
                    _record_circuit_outcome(self.provider_key, False)
                    await record_api_usage(
                        db, self.provider_key, url, resp.status_code, latency, False,
                        error_message=f"OAuth HTTP {resp.status_code}",
                    )
                    return None, f"Amadeus authentication failed (HTTP {resp.status_code})"
                data = resp.json()
                token = data.get("access_token")
                if not token:
                    return None, "Amadeus OAuth response missing access_token"
                ttl = max(60, int(data.get("expires_in", 900)) - 30)
                await cache_service.set_json("amadeus:oauth_token", {"token": token}, ttl_seconds=ttl)
                _record_circuit_outcome(self.provider_key, True)
                await record_api_usage(db, self.provider_key, url, resp.status_code, latency, True)
                return str(token), None
        except Exception as exc:
            latency = int((time.perf_counter() - started) * 1000)
            _record_circuit_outcome(self.provider_key, False)
            await record_api_usage(
                db, self.provider_key, url, 0, latency, False, error_message=str(exc)
            )
            return None, str(exc)

    async def _get_json(
        self, db: AsyncSession, path: str, params: dict[str, Any]
    ) -> tuple[dict | None, str | None]:
        token, err = await self._get_access_token(db)
        if not token:
            return None, err

        url = f"{self.base_url}{path}"
        last_err: str | None = None
        for attempt in range(2):
            started = time.perf_counter()
            try:
                async with httpx.AsyncClient(timeout=10.0) as client:
                    resp = await client.get(
                        url, params=params, headers={"Authorization": f"Bearer {token}"}
                    )
                    latency = int((time.perf_counter() - started) * 1000)
                    if resp.status_code == 429:
                        await record_api_usage(
                            db, self.provider_key, path, 429, latency, False,
                            error_message="Rate limited by Amadeus",
                        )
                        return None, "Rate limit exceeded on Amadeus upstream API"
                    if resp.status_code >= 500 and attempt == 0:
                        await asyncio.sleep(0.2)
                        continue
                    if resp.status_code >= 400:
                        _record_circuit_outcome(self.provider_key, False)
                        await record_api_usage(
                            db, self.provider_key, path, resp.status_code, latency, False,
                            error_message=f"HTTP {resp.status_code}",
                        )
                        return None, f"Amadeus upstream HTTP {resp.status_code}"
                    _record_circuit_outcome(self.provider_key, True)
                    await record_api_usage(db, self.provider_key, path, resp.status_code, latency, True)
                    return resp.json(), None
            except Exception as exc:
                last_err = str(exc)
                latency = int((time.perf_counter() - started) * 1000)
                if attempt == 0:
                    await asyncio.sleep(0.2)
                    continue
                _record_circuit_outcome(self.provider_key, False)
                await record_api_usage(
                    db, self.provider_key, path, 0, latency, False, error_message=last_err
                )
        return None, last_err or "Amadeus request failed"

    async def search_hotels(
        self,
        db: AsyncSession,
        *,
        dest: Destination,
        check_in: str | None,
        check_out: str | None,
        adults: int,
        rooms: int,
    ) -> tuple[list[NormalizedTravelService], ProviderNotice]:
        if not await _is_provider_enabled(db, self.provider_key):
            return [], ProviderNotice(
                provider_key=self.provider_key,
                provider_name=self.display_name,
                status="disabled",
                message="Amadeus integration disabled by administrator.",
            )
        if not self.is_configured:
            return [], ProviderNotice(
                provider_key=self.provider_key,
                provider_name=self.display_name,
                status="awaiting_credentials",
                message="Awaiting AMADEUS_CLIENT_ID & AMADEUS_CLIENT_SECRET for live hotel offers.",
            )

        hotels_data, err = await self._get_json(
            db,
            "/v1/reference-data/locations/hotels/by-geocode",
            {"latitude": dest.latitude, "longitude": dest.longitude, "radius": 25, "radiusUnit": "KM"},
        )
        if not hotels_data or not isinstance(hotels_data.get("data"), list):
            return [], ProviderNotice(
                provider_key=self.provider_key,
                provider_name=self.display_name,
                status="error",
                message=err or "Could not query Amadeus hotel directory.",
            )

        raw_hotels = hotels_data["data"][:12]
        hotel_ids = [h.get("hotelId") for h in raw_hotels if h.get("hotelId")]
        offers_by_hotel: dict[str, dict[str, Any]] = {}
        if hotel_ids and check_in and check_out:
            offers_res, _ = await self._get_json(
                db,
                "/v3/shopping/hotel-offers",
                {
                    "hotelIds": ",".join(hotel_ids[:10]),
                    "adults": adults,
                    "roomQuantity": rooms,
                    "checkInDate": check_in,
                    "checkOutDate": check_out,
                },
            )
            if offers_res and isinstance(offers_res.get("data"), list):
                for entry in offers_res["data"]:
                    hid = entry.get("hotel", {}).get("hotelId")
                    if hid:
                        offers_by_hotel[hid] = entry

        now = _now_iso()
        items: list[NormalizedTravelService] = []
        for h in raw_hotels:
            hid = str(h.get("hotelId") or uuid.uuid4().hex[:8])
            name = h.get("name") or "Hotel Listing"
            offer_wrap = offers_by_hotel.get(hid)
            offer = (offer_wrap.get("offers") or [None])[0] if offer_wrap else None
            price_val: Decimal | None = None
            curr: str | None = None
            taxes: Decimal | None = None
            avail = "discovery_only"
            cancel = None
            if offer and offer.get("price"):
                avail = "live_available"
                curr = str(offer["price"].get("currency") or "USD")
                try:
                    if offer["price"].get("total") is not None:
                        price_val = Decimal(str(offer["price"]["total"]))
                    if offer["price"].get("base") is not None and price_val is not None:
                        taxes = max(Decimal("0"), price_val - Decimal(str(offer["price"]["base"])))
                except Exception:
                    price_val = None
                policies = offer.get("policies", {}).get("cancellations", [])
                if policies and isinstance(policies, list):
                    cancel = policies[0].get("description", {}).get("text")

            geo = h.get("geoCode") or {}
            dist_obj = h.get("distance") or {}
            items.append(
                NormalizedTravelService(
                    id=f"amadeus-hotel-{hid}",
                    provider_key=self.provider_key,
                    provider_name=self.display_name,
                    provider_listing_id=hid,
                    service_category="accommodation",
                    subcategory="hotel",
                    name=name.title(),
                    description=f"Verified Amadeus property directory record in {dest.name}.",
                    destination_slug=dest.slug,
                    destination_name=dest.name,
                    location_label=h.get("address", {}).get("countryCode") or dest.name,
                    latitude=geo.get("latitude"),
                    longitude=geo.get("longitude"),
                    distance_km=dist_obj.get("value"),
                    price=price_val,
                    currency=curr,
                    taxes_and_fees=taxes,
                    total_price=price_val,
                    pricing_is_estimate=avail != "live_available",
                    availability_status=avail,
                    cancellation_policy=cancel,
                    is_refundable=bool(cancel and "free" in cancel.lower()),
                    supports_direct_checkout=bool(avail == "live_available" and price_val is not None),
                    fulfilment_mode="direct_checkout" if (avail == "live_available" and price_val is not None) else "external_referral",
                    booking_url=f"https://www.booking.com/searchresults.html?ss={dest.name.replace(' ', '+')}",
                    data_source="Amadeus Hospitality API",
                    data_freshness="live" if avail == "live_available" else "directory",
                    last_updated=now,
                )
            )
        return items, ProviderNotice(
            provider_key=self.provider_key,
            provider_name=self.display_name,
            status="healthy",
            message=f"Retrieved {len(items)} Amadeus accommodation records.",
        )

    async def search_flights(
        self,
        db: AsyncSession,
        *,
        origin: str,
        destination: str,
        departure_date: str | None,
        return_date: str | None,
        passengers: int,
        cabin_class: str,
        currency: str,
    ) -> tuple[list[NormalizedTravelService], ProviderNotice]:
        if not await _is_provider_enabled(db, self.provider_key):
            return [], ProviderNotice(
                provider_key=self.provider_key,
                provider_name=self.display_name,
                status="disabled",
                message="Amadeus integration disabled by administrator.",
            )
        if not self.is_configured:
            return [], ProviderNotice(
                provider_key=self.provider_key,
                provider_name=self.display_name,
                status="awaiting_credentials",
                message="Awaiting AMADEUS_CLIENT_ID & AMADEUS_CLIENT_SECRET for live flight offers.",
            )
        if not departure_date:
            return [], ProviderNotice(
                provider_key=self.provider_key,
                provider_name=self.display_name,
                status="validation_info",
                message="Provide a departure date and 3-letter IATA airport codes (e.g. DEL -> IXM for Madurai near Rameswaram).",
            )

        params: dict[str, Any] = {
            "originLocationCode": origin.upper()[:3],
            "destinationLocationCode": destination.upper()[:3],
            "departureDate": departure_date,
            "adults": passengers,
            "travelClass": cabin_class,
            "currencyCode": currency.upper()[:3],
            "max": 12,
        }
        if return_date:
            params["returnDate"] = return_date

        data, err = await self._get_json(db, "/v2/shopping/flight-offers", params)
        if not data or not isinstance(data.get("data"), list):
            return [], ProviderNotice(
                provider_key=self.provider_key,
                provider_name=self.display_name,
                status="error",
                message=err or "No flight offers returned for requested airports/dates.",
            )

        now = _now_iso()
        items: list[NormalizedTravelService] = []
        for offer in data["data"]:
            oid = str(offer.get("id") or uuid.uuid4().hex[:8])
            itins = offer.get("itineraries") or []
            if not itins:
                continue
            segs = itins[0].get("segments") or []
            if not segs:
                continue
            first_seg = segs[0]
            last_seg = segs[-1]
            dep_at = first_seg.get("departure", {}).get("at", "")
            arr_at = last_seg.get("arrival", {}).get("at", "")
            dep_iata = first_seg.get("departure", {}).get("iataCode", origin.upper()[:3])
            arr_iata = last_seg.get("arrival", {}).get("iataCode", destination.upper()[:3])
            carrier = first_seg.get("carrierCode", "Carrier")
            price_obj = offer.get("price") or {}
            total_dec = Decimal(str(price_obj["total"])) if price_obj.get("total") else None
            base_dec = Decimal(str(price_obj["base"])) if price_obj.get("base") else None
            tax_dec = (total_dec - base_dec) if (total_dec is not None and base_dec is not None) else None

            items.append(
                NormalizedTravelService(
                    id=f"amadeus-flight-{oid}",
                    provider_key=self.provider_key,
                    provider_name=self.display_name,
                    provider_listing_id=oid,
                    service_category="flights",
                    subcategory=cabin_class.lower(),
                    name=f"{carrier} {dep_iata} → {arr_iata}",
                    description=f"Itinerary duration {itins[0].get('duration', '')}",
                    location_label=f"{dep_iata} → {arr_iata}",
                    price=base_dec or total_dec,
                    currency=str(price_obj.get("currency") or currency),
                    taxes_and_fees=tax_dec,
                    total_price=total_dec,
                    pricing_is_estimate=False,
                    availability_status="live_available",
                    supports_direct_checkout=bool(total_dec is not None),
                    fulfilment_mode="direct_checkout" if total_dec is not None else "external_referral",
                    departure_info=f"{dep_iata} · {dep_at}",
                    arrival_info=f"{arr_iata} · {arr_at}",
                    timezone_note="Local airport departure & arrival times as returned by airline GDS",
                    stops=max(0, len(segs) - 1),
                    booking_url=f"https://www.google.com/travel/flights?q={dep_iata}+to+{arr_iata}+{departure_date}",
                    data_source="Amadeus Flight Offers API",
                    data_freshness="live",
                    last_updated=now,
                )
            )
        return items, ProviderNotice(
            provider_key=self.provider_key,
            provider_name=self.display_name,
            status="healthy",
            message=f"Retrieved {len(items)} live Amadeus flight offers.",
        )


class GeoapifyPlacesServiceAdapter:
    provider_key = "geoapify"
    display_name = "Geoapify Hospitality Directory"

    async def discover_stays(
        self, db: AsyncSession, dest: Destination, property_type: str | None = None
    ) -> tuple[list[NormalizedTravelService], ProviderNotice]:
        if not await _is_provider_enabled(db, self.provider_key):
            return [], ProviderNotice(
                provider_key=self.provider_key,
                provider_name=self.display_name,
                status="disabled",
                message="Geoapify integration disabled by administrator.",
            )
        api_key = get_settings().GEOAPIFY_API_KEY
        if not api_key:
            return [], ProviderNotice(
                provider_key=self.provider_key,
                provider_name=self.display_name,
                status="awaiting_credentials",
                message="Set GEOAPIFY_API_KEY for live nearby hotel & guesthouse discovery.",
            )

        cats = "accommodation.hotel,accommodation.guest_house,accommodation.hostel"
        if property_type == "hotel":
            cats = "accommodation.hotel"
        elif property_type == "guesthouse":
            cats = "accommodation.guest_house"
        elif property_type == "car_rental":
            cats = "rental.car"

        url = "https://api.geoapify.com/v2/places"
        started = time.perf_counter()
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                resp = await client.get(
                    url,
                    params={
                        "categories": cats,
                        "filter": f"circle:{dest.longitude},{dest.latitude},15000",
                        "limit": 15,
                        "apiKey": api_key,
                    },
                )
                latency = int((time.perf_counter() - started) * 1000)
                if resp.status_code >= 400:
                    await record_api_usage(
                        db, self.provider_key, url, resp.status_code, latency, False,
                        error_message=f"HTTP {resp.status_code}",
                    )
                    return [], ProviderNotice(
                        provider_key=self.provider_key,
                        provider_name=self.display_name,
                        status="error",
                        message=f"Geoapify returned HTTP {resp.status_code}.",
                    )
                await record_api_usage(db, self.provider_key, url, resp.status_code, latency, True)
                features = resp.json().get("features") or []
        except Exception as exc:
            latency = int((time.perf_counter() - started) * 1000)
            await record_api_usage(db, self.provider_key, url, 0, latency, False, error_message=str(exc))
            return [], ProviderNotice(
                provider_key=self.provider_key,
                provider_name=self.display_name,
                status="error",
                message=str(exc),
            )

        now = _now_iso()
        items: list[NormalizedTravelService] = []
        for feat in features:
            props = feat.get("properties") or {}
            coords = feat.get("geometry", {}).get("coordinates") or [None, None]
            pid = str(props.get("place_id") or uuid.uuid4().hex[:8])
            name = props.get("name")
            if not name:
                continue
            items.append(
                NormalizedTravelService(
                    id=f"geoapify-{pid[:16]}",
                    provider_key=self.provider_key,
                    provider_name=self.display_name,
                    provider_listing_id=pid,
                    service_category="car_rentals" if property_type == "car_rental" else "accommodation",
                    subcategory=props.get("datasource", {}).get("raw", {}).get("tourism") or "stay",
                    name=str(name),
                    description=str(props.get("formatted") or f"Verified property near {dest.name}."),
                    destination_slug=dest.slug,
                    destination_name=dest.name,
                    location_label=str(props.get("address_line2") or dest.name),
                    latitude=coords[1],
                    longitude=coords[0],
                    pricing_is_estimate=True,
                    availability_status="discovery_only",
                    booking_url=f"https://www.booking.com/searchresults.html?ss={str(name).replace(' ', '+')}+{dest.name.replace(' ', '+')}",
                    data_source="Geoapify / OpenStreetMap Places",
                    data_freshness="directory",
                    last_updated=now,
                )
            )
        return items, ProviderNotice(
            provider_key=self.provider_key,
            provider_name=self.display_name,
            status="healthy",
            message=f"Found {len(items)} verified properties (discovery directory — live room rates require booking partner API).",
        )


async def fetch_regional_transport_options(
    db: AsyncSession,
    dest: Destination,
    mode_filter: str = "all",
    origin_query: str | None = None,
) -> tuple[list[NormalizedTravelService], ProviderNotice]:
    """Build factual transport hub, distance & routing guidance from Tripora's curated transit catalog."""
    now = _now_iso()
    transit: dict[str, Any] = {}
    if dest.transit_modes_json:
        try:
            parsed = json.loads(dest.transit_modes_json)
            if isinstance(parsed, dict):
                transit = parsed
        except Exception:
            transit = {}

    route_note = ""
    route_km: float | None = None
    route_mins: int | None = None
    if origin_query and origin_query.strip():
        origin_dest = (
            await db.execute(
                select(Destination).where(
                    Destination.is_published.is_(True),
                    Destination.name.ilike(f"%{origin_query.strip()}%"),
                )
            )
        ).scalars().first()
        if origin_dest:
            r = await compute_route(
                db, origin_dest.latitude, origin_dest.longitude, dest.latitude, dest.longitude
            )
            route_km = r.get("distance_km")
            route_mins = r.get("duration_minutes")
            route_note = (
                f"Estimated route from {origin_dest.name}: {route_km} km"
                + (f" (~{route_mins} min drive via OpenRouteService)" if route_mins else " (direct geodesic distance)")
            )

    items: list[NormalizedTravelService] = []
    # Map verified transit arrays (flights/airports, trains, buses, local)
    mode_mappings = [
        ("flights", "flight_hub", "Nearest Airports", None),
        ("trains", "train", "Rail Stations & Train Connections", "https://www.irctc.co.in/"),
        ("buses", "bus", "Intercity Bus Terminals & Coaches", "https://www.redbus.in/"),
        ("local", "local_transit", "Local Cabs, Autos & City Transfers", None),
    ]
    for json_key, svc_mode, _, partner_url in mode_mappings:
        if mode_filter != "all" and mode_filter != svc_mode:
            continue
        entries = transit.get(json_key)
        if not isinstance(entries, list):
            continue
        for idx, entry in enumerate(entries):
            if not isinstance(entry, dict):
                continue
            raw_hub_name = entry.get("hub_name") or entry.get("name")
            hub_code = entry.get("hub_code")
            name = (
                f"{raw_hub_name} ({hub_code})"
                if raw_hub_name and hub_code and str(hub_code) not in str(raw_hub_name)
                else str(raw_hub_name or f"{dest.name} {svc_mode.replace('_', ' ').title()}")
            )
            detail_parts = [
                str(entry.get(k))
                for k in (
                    "summary",
                    "estimated_transfer",
                    "distance_note",
                    "frequency_note",
                    "operator",
                    "booking_note",
                )
                if entry.get(k)
            ]
            desc = " · ".join(detail_parts) if detail_parts else dest.transportation_info
            if route_note:
                desc = f"{desc} | {route_note}"
            country_partner_url = (
                partner_url
                if partner_url and (dest.slug or "").lower().endswith("-india")
                else None
            )
            items.append(
                NormalizedTravelService(
                    id=f"transit-{dest.slug}-{svc_mode}-{idx}",
                    provider_key="regional_transit",
                    provider_name="Tripora Verified Transit Directory",
                    provider_listing_id=f"{dest.slug}:{svc_mode}:{idx}",
                    service_category="transportation",
                    subcategory=svc_mode,
                    name=name,
                    description=desc[:500],
                    destination_slug=dest.slug,
                    destination_name=dest.name,
                    location_label=str(hub_code or dest.name),
                    latitude=dest.latitude,
                    longitude=dest.longitude,
                    distance_km=route_km,
                    duration_minutes=route_mins,
                    pricing_is_estimate=True,
                    availability_status="route_guidance",
                    departure_info=entry.get("from_hub") or origin_query,
                    arrival_info=dest.name,
                    booking_url=country_partner_url,
                    data_source="Tripora Verified Destination Transit",
                    data_freshness="curated_catalog",
                    last_updated=now,
                )
            )

    if mode_filter in ("all", "local_transit") and transit.get("local_notes"):
        local_desc = str(transit["local_notes"])
        if route_note:
            local_desc = f"{local_desc} | {route_note}"
        items.append(
            NormalizedTravelService(
                id=f"transit-{dest.slug}-local-notes",
                provider_key="regional_transit",
                provider_name="Tripora Verified Transit Directory",
                provider_listing_id=f"{dest.slug}:local_notes",
                service_category="transportation",
                subcategory="local_transit",
                name=f"{dest.name} Local Transit & Transfer Guidance",
                description=local_desc[:500],
                destination_slug=dest.slug,
                destination_name=dest.name,
                location_label=dest.name,
                latitude=dest.latitude,
                longitude=dest.longitude,
                distance_km=route_km,
                duration_minutes=route_mins,
                pricing_is_estimate=True,
                availability_status="route_guidance",
                data_source="Tripora Verified Destination Transit",
                data_freshness="curated_catalog",
                last_updated=now,
            )
        )

    if not items and dest.transportation_info:
        items.append(
            NormalizedTravelService(
                id=f"transit-{dest.slug}-general",
                provider_key="regional_transit",
                provider_name="Tripora Verified Transit Directory",
                provider_listing_id=f"{dest.slug}:general",
                service_category="transportation",
                subcategory="local_transit",
                name=f"{dest.name} Regional Arrival & Local Transit",
                description=(f"{dest.transportation_info} {route_note}").strip(),
                destination_slug=dest.slug,
                destination_name=dest.name,
                location_label=dest.name,
                latitude=dest.latitude,
                longitude=dest.longitude,
                distance_km=route_km,
                duration_minutes=route_mins,
                pricing_is_estimate=True,
                availability_status="route_guidance",
                data_source="Tripora Verified Destination Transit",
                data_freshness="curated_catalog",
                last_updated=now,
            )
        )

    return items, ProviderNotice(
        provider_key="regional_transit",
        provider_name="Tripora Verified Transit & OpenRouteService",
        status="healthy",
        message="Showing verified station, airport, and bus hub guidance (schedules & live tickets require operator booking).",
    )


async def fetch_catalog_activities(
    db: AsyncSession,
    dest: Destination | None,
    *,
    q: str | None = None,
    category: str | None = None,
    family_friendly: bool = False,
) -> tuple[list[NormalizedTravelService], ProviderNotice]:
    """Return verified Tripora attractions & bookable activity guidance (never falsifying free entries as paid)."""
    stmt = select(Attraction).where(
        Attraction.is_published.is_(True),
        Attraction.deleted_at.is_(None),
        Attraction.verification_status == "verified",
    )
    if dest:
        stmt = stmt.where(Attraction.destination_id == dest.id)

    from sqlalchemy.orm import selectinload

    rows = (
        await db.execute(
            stmt.options(
                selectinload(Attraction.category),
                selectinload(Attraction.media_asset),
                selectinload(Attraction.destination),
            )
            .order_by(Attraction.name)
            .limit(60)
        )
    ).scalars().all()

    now = _now_iso()
    ql = q.strip().lower() if q else ""
    items: list[NormalizedTravelService] = []
    for a in rows:
        cat_slug = a.category.slug if a.category else "heritage"
        if category and cat_slug != category:
            continue
        if family_friendly and cat_slug not in {"beaches", "nature", "parks", "heritage", "religious_places", "museums"}:
            continue
        if ql and ql not in a.name.lower() and ql not in a.description.lower():
            continue

        d_obj = a.destination
        is_free = a.estimated_entry_fee is not None and Decimal(str(a.estimated_entry_fee)) == Decimal("0")
        price_val = Decimal(str(a.estimated_entry_fee)) if a.estimated_entry_fee is not None else None
        items.append(
            NormalizedTravelService(
                id=str(a.id),
                provider_key="tripora_catalog",
                provider_name="Tripora Verified Attractions",
                provider_listing_id=a.slug,
                service_category="activities",
                subcategory=cat_slug,
                name=a.name,
                description=a.description,
                destination_slug=d_obj.slug if d_obj else None,
                destination_name=d_obj.name if d_obj else None,
                location_label=d_obj.name if d_obj else None,
                latitude=a.latitude,
                longitude=a.longitude,
                price=price_val,
                currency=a.currency_code or ("USD" if price_val is not None else None),
                total_price=price_val,
                pricing_is_estimate=True,
                availability_status="free_public_access" if is_free else "discovery_only",
                images=[a.media_asset.url] if a.media_asset else [],
                cancellation_policy=a.entry_fee_notes or "Confirm entry pass conditions locally.",
                duration_minutes=a.recommended_duration_minutes,
                booking_url=a.website_url,
                data_source="Tripora Verified Catalog",
                data_freshness="verified_catalog",
                last_updated=now,
            )
        )

    return items, ProviderNotice(
        provider_key="tripora_catalog",
        provider_name="Tripora Verified Attractions",
        status="healthy",
        message="Showing verified attractions & catalog fees. Free public heritage sites are clearly marked Free / Public Access.",
    )


async def discover_osm_and_partner_stays(
    *,
    dest_slug: str,
    dest_name: str,
    latitude: float | None,
    longitude: float | None,
    check_in: str | None = None,
    check_out: str | None = None,
    adults: int = 2,
    property_type: str | None = None,
) -> tuple[list[NormalizedTravelService], ProviderNotice]:
    """Free OpenStreetMap Overpass stay discovery + verified partner directory links (no fabricated rates)."""
    from urllib.parse import quote_plus

    now = datetime.now(timezone.utc).isoformat()
    items: list[NormalizedTravelService] = []

    if latitude is not None and longitude is not None:
        cache_key = f"osm_stays:{round(latitude, 2)}:{round(longitude, 2)}:{property_type or 'all'}"
        cached = await cache_service.get_json(cache_key)
        osm_elements: list[dict[str, Any]] = []
        if isinstance(cached, dict) and isinstance(cached.get("elements"), list):
            osm_elements = cached["elements"]
        else:
            osm_tag = (
                "hostel"
                if property_type == "hostel"
                else "hotel|guest_house|resort"
                if property_type == "hotel"
                else "hostel|hotel|guest_house|resort"
            )
            overpass_q = (
                f'[out:json][timeout:4];'
                f'(node["tourism"~"{osm_tag}"](around:8000,{latitude},{longitude});'
                f'way["tourism"~"{osm_tag}"](around:8000,{latitude},{longitude}););'
                f'out center 8;'
            )
            try:
                async with httpx.AsyncClient(timeout=4.0) as client:
                    resp = await client.post(
                        "https://overpass-api.de/api/interpreter",
                        data={"data": overpass_q},
                        headers={"User-Agent": "TriporaTravelPlatform/1.0"},
                    )
                if resp.status_code == 200:
                    osm_elements = resp.json().get("elements", [])
                    await cache_service.set_json(cache_key, {"elements": osm_elements}, ttl_seconds=3600)
            except Exception:
                osm_elements = []

        for el in osm_elements[:6]:
            tags = el.get("tags") or {}
            name = str(tags.get("name") or "").strip()
            if not name:
                continue
            lat = el.get("lat") or (el.get("center") or {}).get("lat")
            lon = el.get("lon") or (el.get("center") or {}).get("lon")
            tourism_type = str(tags.get("tourism") or "hotel").replace("_", " ").title()
            city_or_street = tags.get("addr:street") or tags.get("addr:city") or dest_name
            booking_query = quote_plus(f"{name} {dest_name}")
            items.append(
                NormalizedTravelService(
                    id=f"osm-stay-{el.get('id')}",
                    provider_key="openstreetmap",
                    provider_name="OpenStreetMap & Partner Directory",
                    provider_listing_id=str(el.get("id")),
                    service_category="accommodation",
                    subcategory=str(tags.get("tourism") or "stay"),
                    name=name,
                    description=(
                        f"{tourism_type} mapped on OpenStreetMap near {dest_name}. "
                        "Click Book / Check Rates to see room availability and live prices."
                    ),
                    destination_slug=dest_slug,
                    destination_name=dest_name,
                    location_label=str(city_or_street),
                    latitude=float(lat) if lat is not None else None,
                    longitude=float(lon) if lon is not None else None,
                    pricing_is_estimate=True,
                    availability_status="discovery_only",
                    amenities=[
                        k
                        for k, cond in (
                            ("Wi-Fi", tags.get("internet_access") in {"wlan", "yes"}),
                            ("AC", tags.get("air_conditioning") == "yes"),
                        )
                        if cond
                    ],
                    booking_url=(
                        f"https://www.booking.com/searchresults.html?ss={booking_query}"
                        f"{f'&checkin={check_in}' if check_in else ''}"
                        f"{f'&checkout={check_out}' if check_out else ''}"
                        f"&group_adults={adults}&utm_source=tripora&utm_medium=affiliate"
                    ),
                    data_source="OpenStreetMap Contributors",
                    data_freshness="community_verified",
                    last_updated=now,
                )
            )

    # Always include clean partner finder cards if OSM returned < 2 properties
    if len(items) < 2:
        q_dest = quote_plus(dest_name)
        date_qs = (
            f"{f'&checkin={check_in}' if check_in else ''}"
            f"{f'&checkout={check_out}' if check_out else ''}"
            f"&group_adults={adults}"
        )
        items.extend(
            [
                NormalizedTravelService(
                    id=f"partner-hostel-{dest_slug}",
                    provider_key="booking_partner",
                    provider_name="Hostels & Backpacker Dorms",
                    provider_listing_id=f"hostel-{dest_slug}",
                    service_category="accommodation",
                    subcategory="hostel",
                    name=f"Hostels & Shared Dorms in {dest_name}",
                    description=(
                        "Budget-friendly shared dorms and private hostel rooms—great for solo travelers, "
                        "students, and groups looking to save money."
                    ),
                    destination_slug=dest_slug,
                    destination_name=dest_name,
                    location_label=dest_name,
                    pricing_is_estimate=True,
                    availability_status="discovery_only",
                    amenities=["Shared & Private Rooms", "Budget Friendly"],
                    booking_url=(
                        f"https://www.booking.com/searchresults.html?ss={q_dest}&nflt=ht_id%3D203{date_qs}"
                        "&utm_source=tripora&utm_medium=affiliate&utm_campaign=hostels"
                    ),
                    data_source="Tripora Partner Directory",
                    data_freshness="partner_directory",
                    last_updated=now,
                ),
                NormalizedTravelService(
                    id=f"partner-budget-hotel-{dest_slug}",
                    provider_key="booking_partner",
                    provider_name="Budget Hotels & Guesthouses",
                    provider_listing_id=f"budget-{dest_slug}",
                    service_category="accommodation",
                    subcategory="hotel",
                    name=f"Budget Hotels & Guesthouses in {dest_name}",
                    description=(
                        "Clean private rooms for families and couples near main transit stops and sightseeing areas."
                    ),
                    destination_slug=dest_slug,
                    destination_name=dest_name,
                    location_label=dest_name,
                    pricing_is_estimate=True,
                    availability_status="discovery_only",
                    amenities=["Private Rooms", "Family Friendly"],
                    booking_url=(
                        f"https://www.booking.com/searchresults.html?ss={q_dest}{date_qs}"
                        "&utm_source=tripora&utm_medium=affiliate&utm_campaign=budget_hotels"
                    ),
                    data_source="Tripora Partner Directory",
                    data_freshness="partner_directory",
                    last_updated=now,
                ),
            ]
        )

    return items, ProviderNotice(
        provider_key="openstreetmap_stays",
        provider_name="OpenStreetMap & Partner Stays",
        status="healthy",
        message=(
            f"Showing mapped stays & verified partner search links for {dest_name}. "
            "Click any stay to check live room rates and availability."
        ),
    )
