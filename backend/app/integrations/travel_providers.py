"""
Phase 8 Standardized Travel Provider Adapters for Trains, Buses, and Local Transport.
Never fabricates train numbers, bus seat maps, live fares, or seat availability.
"""

import json
import os
from datetime import date, datetime, timezone
from typing import Literal
from urllib.parse import quote_plus

from app.models.geography import Destination
from app.schemas.bookings import ProviderNotice
from app.schemas.travel import BusResultOut, LocalTransportOptionOut, TrainResultOut


def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _parse_transit(dest: Destination) -> dict:
    try:
        data = json.loads(dest.transit_details_json or "{}")
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


class TrainProviderAdapter:
    """Adapter for authorized railway enquiry APIs (e.g. IRCTC TIES) with honest hub-level fallback."""

    provider_id = "indian_railways_hub"
    provider_name = "Indian Railways / IRCTC Partner Directory"

    def is_live_configured(self) -> bool:
        return bool(os.getenv("IRCTC_TIES_API_KEY") or os.getenv("RAIL_ENQUIRY_API_KEY"))

    async def search_trains(
        self,
        *,
        dest: Destination,
        origin_query: str,
        travel_date: date,
        direction: Literal["outbound", "return"],
        currency: str = "INR",
    ) -> tuple[list[TrainResultOut], list[ProviderNotice]]:
        transit = _parse_transit(dest)
        trains_hubs = transit.get("trains") or [
            {
                "hub_name": f"{dest.name} Railway Station",
                "hub_code": None,
                "summary": f"Main rail gateway serving {dest.name}. Check IRCTC for train schedules.",
            }
        ]
        now = _now_utc()
        notices: list[ProviderNotice] = []

        if not self.is_live_configured():
            notices.append(
                ProviderNotice(
                    provider_key=self.provider_id,
                    provider_name=self.provider_name,
                    configured=False,
                    status="awaiting_credentials",
                    message=(
                        f"Live IRCTC/TIES train schedules and seat availability for {direction} "
                        f"({travel_date.isoformat()}) require authorized IRCTC TIES credentials. "
                        "Showing verified destination railway station hubs and official IRCTC booking links."
                    ),
                )
            )

        results: list[TrainResultOut] = []
        for idx, hub in enumerate(trains_hubs):
            hub_name = str(hub.get("hub_name") or f"{dest.name} Railway Station")
            hub_code = str(hub.get("hub_code") or "") or None
            from_station = origin_query if direction == "outbound" else hub_name
            to_station = hub_name if direction == "outbound" else origin_query
            from_code = None if direction == "outbound" else hub_code
            to_code = hub_code if direction == "outbound" else None

            irctc_url = (
                "https://www.irctc.co.in/nget/train-search"
                f"?utm_source=tripora&utm_medium=affiliate&utm_campaign=trains_{direction}"
            )
            results.append(
                TrainResultOut(
                    id=f"train-hub-{direction}-{dest.slug}-{idx}",
                    provider_id=self.provider_id,
                    provider_name=self.provider_name,
                    direction=direction,
                    travel_date=travel_date,
                    train_number=None,
                    train_name=f"{from_station} → {to_station} Rail Corridor",
                    departure_station=from_station,
                    departure_station_code=from_code,
                    arrival_station=to_station,
                    arrival_station_code=to_code,
                    departure_time=None,
                    arrival_time=None,
                    duration_minutes=None,
                    stops_count=None,
                    travel_classes=["SL", "3A", "2A", "1A"] if dest.country_id else [],
                    running_days=[],
                    availability_status="enquiry_unavailable",
                    fare_amount=None,
                    currency=currency.upper(),
                    price_type="unavailable",
                    freshness_status="scheduled_information",
                    is_overnight=None,
                    platform_number=None,
                    booking_url=irctc_url,
                    summary=str(hub.get("summary") or "Verified rail terminal serving this destination."),
                    retrieved_at=now,
                )
            )

        return results, notices


class BusProviderAdapter:
    """Adapter for approved RTC/private bus partners with honest unavailable seat-map fallback."""

    provider_id = "bus_partner_directory"
    provider_name = "State RTC & Partner Bus Directory"

    def is_live_configured(self) -> bool:
        return bool(os.getenv("REDBUS_API_KEY") or os.getenv("BUS_PARTNER_API_KEY"))

    async def search_buses(
        self,
        *,
        dest: Destination,
        origin_query: str,
        travel_date: date,
        direction: Literal["outbound", "return"],
        currency: str = "INR",
    ) -> tuple[list[BusResultOut], list[ProviderNotice]]:
        transit = _parse_transit(dest)
        bus_hubs = transit.get("buses") or [
            {
                "hub_name": f"{dest.name} Bus Terminal",
                "hub_code": "RTC",
                "summary": f"Main state RTC and intercity coach terminal serving {dest.name}.",
            }
        ]
        now = _now_utc()
        notices: list[ProviderNotice] = []

        if not self.is_live_configured():
            notices.append(
                ProviderNotice(
                    provider_key=self.provider_id,
                    provider_name=self.provider_name,
                    configured=False,
                    status="awaiting_credentials",
                    message=(
                        f"Live bus seat maps and dynamic {direction} fares for {travel_date.isoformat()} "
                        "require an approved bus partner API key. Showing verified RTC/bus terminals and "
                        "external partner search links."
                    ),
                )
            )

        results: list[BusResultOut] = []
        for idx, hub in enumerate(bus_hubs):
            hub_name = str(hub.get("hub_name") or f"{dest.name} Bus Terminal")
            hub_code = str(hub.get("hub_code") or "")
            is_rtc = any(k in hub_code.upper() for k in ("RTC", "TNSTC", "KSRTC", "SETC", "UPSRTC"))
            from_city = origin_query if direction == "outbound" else dest.name
            to_city = dest.name if direction == "outbound" else origin_query
            partner_url = (
                f"https://www.redbus.in/bus-tickets/{quote_plus(from_city.lower())}-to-{quote_plus(to_city.lower())}"
                f"?utm_source=tripora&utm_medium=affiliate&utm_campaign=buses_{direction}"
            )
            results.append(
                BusResultOut(
                    id=f"bus-hub-{direction}-{dest.slug}-{idx}",
                    provider_id=self.provider_id,
                    provider_name=self.provider_name,
                    direction=direction,
                    travel_date=travel_date,
                    operator_name=hub_name,
                    service_name=f"{from_city} → {to_city} Coach & Express Corridor",
                    bus_type="State RTC & Private Coaches",
                    is_ac=None,
                    is_sleeper=None,
                    is_government_rtc=is_rtc,
                    departure_time=None,
                    arrival_time=None,
                    duration_minutes=None,
                    boarding_points=[origin_query if direction == "outbound" else hub_name],
                    dropping_points=[hub_name if direction == "outbound" else origin_query],
                    seats_available=None,
                    seat_map_available=False,
                    fare_amount=None,
                    currency=currency.upper(),
                    price_type="unavailable",
                    freshness_status="scheduled_information",
                    cancellation_policy="Verify operator cancellation rules on partner checkout.",
                    booking_url=partner_url,
                    summary=str(hub.get("summary") or "Verified bus terminal serving this destination."),
                    retrieved_at=now,
                )
            )

        return results, notices


class LocalTransportAdapter:
    """Local arrival transfer and city mobility guidance grounded in destination transit data."""

    async def search_local_transport(
        self,
        *,
        dest: Destination,
        origin_label: str,
        currency: str = "INR",
    ) -> list[LocalTransportOptionOut]:
        transit = _parse_transit(dest)
        local_notes = str(
            transit.get("local_notes")
            or "Use metered autos, local buses, or verified station taxi counters."
        )
        cur = currency.upper()
        maps_transit_url = (
            f"https://www.google.com/maps/dir/?api=1&origin={quote_plus(origin_label)}"
            f"&destination={quote_plus(dest.name)}&travelmode=transit"
        )
        maps_drive_url = (
            f"https://www.google.com/maps/dir/?api=1&origin={quote_plus(origin_label)}"
            f"&destination={quote_plus(dest.name)}&travelmode=driving"
        )
        maps_rental_url = (
            f"https://www.google.com/maps/search/?api=1&query={quote_plus(f'scooter bike rental near {dest.name}')}"
        )
        return [
            LocalTransportOptionOut(
                id=f"local-rail-transfer-{dest.slug}",
                category="Railway Station / Bus Stand Transfer",
                title=f"Auto-rickshaw or Cab from {origin_label}",
                pickup_location=origin_label,
                destination_label=f"{dest.name} Town Center & Stays",
                estimated_distance_km=None,
                estimated_duration_minutes=None,
                estimated_fare=None,
                currency=cur,
                is_estimate=True,
                notes=local_notes,
                booking_url=maps_drive_url,
            ),
            LocalTransportOptionOut(
                id=f"local-bus-{dest.slug}",
                category="Public Local Bus",
                title=f"{dest.name} Municipal / State Local Bus",
                pickup_location=f"{dest.name} Central Bus Stand",
                destination_label="Major Temples, Beaches & Heritage Zones",
                estimated_distance_km=None,
                estimated_duration_minutes=None,
                estimated_fare=None,
                currency=cur,
                is_estimate=True,
                notes="Verify local route boards and daytime schedules at the bus stand.",
                booking_url=maps_transit_url,
            ),
            LocalTransportOptionOut(
                id=f"local-rental-{dest.slug}",
                category="Rental Scooters & Bicycles",
                title=f"Day Rental Scooter / Bicycle in {dest.name}",
                pickup_location=f"{dest.name} Market / Station Road",
                destination_label="Flexible local sightseeing",
                estimated_distance_km=None,
                estimated_duration_minutes=None,
                estimated_fare=None,
                currency=cur,
                is_estimate=True,
                notes="Carry a valid driving licence and helmet; confirm fuel and deposit terms locally.",
                booking_url=maps_rental_url,
            ),
        ]
