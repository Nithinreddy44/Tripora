# Tripora — India-First Tourism Intelligence Platform & Global Expansion Architecture

## 1. Product Strategy & Rollout Priority

Tripora follows a phased, measurable rollout without hardcoding India-specific assumptions into the core schema:

- **Phase A — India-First Tourism Ecosystem**:
  - Complete administrative hierarchy (`Country` -> `Region` [28 States + 8 Union Territories] -> `Region` [Districts] -> `Destination` -> `Attraction`).
  - Verified Indian railway, bus, and flight connectivity metadata alongside INR-aware budget estimates and regional language support (`EN`, `HI`, `TA`, `TE`, `ML`, `KN`).
  - Interactive India map (`/india`) and state/district live discovery (`/india/[stateSlug]` + `/api/v1/india/states/{slug}/places`).
- **Phase B — Priority International Expansion**:
  - Configurable rollout tracking via `GET /api/v1/countries/rollout-roadmap` covering Nepal, Bhutan, Sri Lanka, Thailand, Singapore, Malaysia, Indonesia, UAE, UK, France, Italy, Switzerland, Japan, South Korea, Australia, and United States.
- **Phase C — Global Tourism Intelligence**:
  - Country-agnostic models (`Country`, `Region`, `Destination`, `Attraction`, `DestinationAlias`, `DestinationEvent`, `TourismCircuit`) supporting arbitrary currencies, languages, timezones, and administrative subdivisions.

## 2. Verified Data Sources & Honesty Guarantees

- **Connected Providers**: Wikipedia / Wikidata (`wikipedia_adapter`), Wikimedia Commons (`wikimedia_image_adapter`), Geoapify + Wikipedia GeoSearch fallback (`geoapify_adapter`), Open-Meteo weather, OpenStreetMap / OpenFreeMap + OSM raster fallback, and authorized transport/booking provider interfaces.
- **Provenance & Licensing**: `DataSource`, `MediaLicence`, `MediaAsset`, and `TourismIngestionJob` track source URLs, retrieval timestamps, licences, and attribution.
- **No Fabricated Data**: Unverified opening hours, ticket prices, coordinates, or schedules are surfaced as awaiting verification; `TourismQualityPanel` exposes exact missing fields and lets travelers submit correction reports (`POST /api/v1/destinations/report-issue`).

## 3. Data-Quality Scoring & Editorial Workflow

- **Scoring (`backend/app/services/tourism_quality.py`)**: Deterministic 0–100 score (`Grade A–D`) across coordinates, description/history, season/budget or hours/fees, transit/tips or accessibility/rules, source attribution, verification status, and licensed media.
- **Editorial Workflow**: `draft` -> `review` -> `verified` -> `published` -> `needs_update` -> `archived`, enforced via `PATCH /api/v1/admin/destinations/{id}/workflow` and `PATCH /api/v1/admin/attractions/{id}/workflow` with `AuditLog` entries.
- **Coverage Analytics**: Live DB-backed metrics available at `GET /api/v1/admin/tourism-quality` and displayed in `/admin/destinations` and `/admin/attractions`.
