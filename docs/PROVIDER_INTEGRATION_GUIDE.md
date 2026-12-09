# Tripora — Travel Service Provider Integration Guide & Capability Matrix

All external booking and discovery credentials stay strictly server-side (`get_settings()`) and are never shipped to Next.js client bundles or admin dashboards. No web scraping or anti-bot bypasses are used.

## Provider Capability Matrix

| Provider Name | Service Category | API Availability | Credentials Required | Approval Required | Adapter Implemented | Live-Tested Status | Known Limitations |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Amadeus Self-Service** | Flights, Stays, Activities | Official REST OAuth2 (`developers.amadeus.com`) | `AMADEUS_CLIENT_ID` + `AMADEUS_CLIENT_SECRET` | No (Self-Service Test); Yes for Production quota | Yes (`AmadeusTravelProvider`) | Unit-mocked (awaiting live env credentials) | Test env covers subset routes/properties; circuit breaker opens on 3 failures |
| **Geoapify Places v2** | Stays & Car Rental Discovery | Official REST (`apidocs.geoapify.com`) | `GEOAPIFY_API_KEY` | No (Free tier / key) | Yes (`GeoapifyPlacesServiceAdapter`) | Unit/discovery-ready (awaiting key) | Supplies POI/address discovery only; zero live room prices |
| **Expedia Group Rapid API** | Accommodation | Partner REST (`developers.expediagroup.com`) | `EXPEDIA_API_KEY` + Signature | **Yes** | Adapter stub + capability notice | Awaiting Partner Approval | Requires commercial TAAP/Rapid onboarding |
| **Booking.com Connectivity / Demand API** | Accommodation | Partner REST (`developers.booking.com`) | `BOOKING_PARTNER_TOKEN` + Affiliate ID | **Yes** | Adapter stub + capability notice | Awaiting Partner Approval | Requires Booking.com Affiliate Partner approval |
| **Viator Partner API** | Tours & Activities | Partner REST (`docs.viator.com/partner-api`) | `VIATOR_API_KEY` | **Yes** | Adapter + catalog fallback | Awaiting Partner Approval | Requires Viator Partner account approval |
| **Tripora Verified Transit & OpenRouteService** | Trains, Buses, Airports, Local Transit | Curated Transit Catalog + ORS REST | `OPENROUTESERVICE_API_KEY` (optional) | No | Yes (`fetch_regional_transport_options`) | **Live-tested** (geodesic + Rameswaram hubs) | Hub & route guidance only; does not reserve tickets |
| **Tripora Verified Attractions** | Attractions & Activities | Verified Internal DB Catalog | None | No | Yes (`fetch_catalog_activities`) | **Live-tested** | Free sites labeled `Free / Public Access`; fees are catalog notes |
| **Open Exchange Rates FX** | Currency Comparison | Official REST (`open.er-api.com/v6`) | `CURRENCY_API_BASE_URL` | No | Yes (`get_exchange_rates`) | Tested & Cached | Estimates only; provider charges original currency |
