# Tripora — Phase 8 Implementation Checklist

## 1. Existing Foundation (Observed Inspection)
- `backend/app/integrations/`: `base.py` (`record_api_usage`, `timed_get_json`, `get_provider_configuration_status`), `currency.py` (`get_exchange_rates`), `routing.py` (`compute_route`), `geocoding.py`, `ai.py`.
- `backend/app/models/operations.py`: `APIProviderConfig`, `APIUsageLog`, `AuditLog`, `FeatureFlag`.
- `backend/app/models/trips.py` & `services/trip_service.py`: `Trip`, `Expense` (`confirmed` | `user_entered` | `estimated` | `unknown`), `Destination.transit_modes_json`, `Attraction`.
- `backend/app/services/ai_orchestrator.py`: Phase 6 RAG assistant structured responses (`AssistantStructuredReply`).
- `apps/web/app/admin/providers/page.tsx`: Existing admin API provider monitor.

## 2. Phase 8 Deliverables (Completed)
- [x] Extended `Settings` (`AMADEUS_CLIENT_ID`, `AMADEUS_CLIENT_SECRET`, `AMADEUS_ENV`, `EXPEDIA_API_KEY`, `BOOKING_PARTNER_TOKEN`, `VIATOR_API_KEY`) strictly server-side.
- [x] Created `backend/app/models/bookings.py` (`BookingRecord`, `BookingSearchEvent`) and applied Alembic migration `65e1e1d756e9`.
- [x] Implemented `backend/app/integrations/booking_providers.py` (`AmadeusTravelProvider`, `GeoapifyPlacesServiceAdapter`, partner capability notices, `fetch_regional_transport_options`, `fetch_catalog_activities`) with timeouts, single retry, 429 handling, and circuit breaker.
- [x] Implemented `backend/app/services/booking_service.py` & `backend/app/schemas/bookings.py`: normalization, currency conversion with `Decimal`, deduplication, comparison (`compare_services`), domain-validated redirects (`validate_trusted_booking_url`), booking ledger, and trip budget attachment.
- [x] Implemented `/api/v1/stays/search`, `/stays/{id}`, `/flights/search`, `/transport/search`, `/activities/search`, `/activities/{id}`, `/services/compare`, `/bookings/redirect`, `/bookings/manual`, `/bookings`, `/bookings/{id}`, `/bookings/{id}/attach-to-trip`, `/providers/status`, updated `/admin/providers`, `/users/me/export`, and Phase 6 `ai_orchestrator.py`.
- [x] Built `/stays`, `/flights`, `/transport`, `/activities`, `/bookings`, `/compare`, reusable booking components under `apps/web/components/booking/`, AI chat service cards, header/footer/destination/trip navigation links, and Admin booking metrics.
- [x] Added Phase 8 backend (`backend/tests/test_phase8_bookings.py`) + E2E Playwright (`e2e/tripora.spec.ts`) tests, verified Ruff/Pytest/ESLint/TSC/Next build/E2E, and updated documentation.
