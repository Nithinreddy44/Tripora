# Tripora — Phase 8 Booking Architecture, Normalization, Currency & Redirect Security

## 1. Modular Booking Layer
Tripora keeps travel service discovery, comparison, redirects, and reservation tracking decoupled from individual upstream vendors:
- **Provider Adapters (`backend/app/integrations/booking_providers.py`)**: `AmadeusTravelProvider`, `GeoapifyPlacesServiceAdapter`, partner stubs (`ExpediaPartnerStubAdapter`, `BookingPartnerStubAdapter`, `ViatorPartnerAdapter`), `fetch_regional_transport_options`, and `fetch_catalog_activities`.
- **Unified Service & Normalization (`backend/app/services/booking_service.py`)**:
  - Maps heterogeneous responses into `NormalizedTravelService` (`provider_key`, `provider_listing_id`, `price`, `currency`, `taxes_and_fees`, `converted_price`, `availability_status`, `cancellation_policy`, `booking_url`, `data_freshness`, `last_updated`).
  - Deduplicates listings by category and normalized property/service name without fabricating missing pricing or room counts.
- **Currency & Pricing**:
  - Reuses `get_exchange_rates` (`ExchangeRate API`) with `Decimal` quantization (`ROUND_HALF_UP`).
  - Preserves original provider currency/amount alongside converted comparison estimates clearly labeled as non-final FX estimates.

## 2. Redirect Security & Honest Booking Ledger
- **Trusted Domain Allowlist (`validate_trusted_booking_url`)**: Rejects `http://`, `javascript:`, localhost, and untrusted hosts with `400 Bad Request`; permits only verified HTTPS travel partner domains (`amadeus.com`, `booking.com`, `expedia.com`, `viator.com`, `getyourguide.com`, `google.com`, `skyscanner.com`, `irctc.co.in`, `redbus.in`, plus verified attraction official sites).
- **Status Integrity (`booking_records`)**:
  - External handoffs strictly record `status="redirected_to_provider"` — NEVER `"confirmed"`.
  - Travelers can log external bookings via `POST /api/v1/bookings/manual` (`status="user_recorded"` with masked `confirmation_reference_masked` in summaries) and attach estimates or recorded bookings to their Phase 5 itinerary budgets (`POST /api/v1/bookings/{id}/attach-to-trip`).
