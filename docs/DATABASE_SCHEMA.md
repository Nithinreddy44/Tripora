# Tripora — Database Schema & ER Overview

All primary keys use UUIDs (`Uuid(as_uuid=True)`), all timestamps store UTC (`DateTime(timezone=True)`), and monetary amounts use `Numeric(10,2)` / `Numeric(12,2)`.

## Core Entity Groups (33 Tables)
- **Identity & RBAC**: `users`, `user_profiles`, `user_preferences`, `roles`, `permissions`, `role_permissions`, `user_roles`, `user_sessions`.
- **Geography, Discovery & Provenance**: `countries`, `regions`, `destinations`, `destination_images`, `attraction_categories`, `attractions`, `data_sources`, `media_assets`, `media_licences`, `search_history`.
- **Trip Planning**: `trips`, `trip_members`, `itinerary_days`, `itinerary_stops`, `saved_places`, `expenses`.
- **Community & AI**: `reviews`, `reports`, `notifications`, `ai_conversations`, `ai_messages`.
- **Operations & Governance**: `api_provider_configs`, `api_usage_logs`, `ai_usage_logs`, `audit_logs`, `feature_flags`.

```mermaid
erDiagram
  USERS ||--|| USER_PROFILES : has
  USERS ||--|| USER_PREFERENCES : has
  USERS ||--o{ SEARCH_HISTORY : records
  USERS ||--o{ USER_ROLES : assigned
  ROLES ||--o{ USER_ROLES : grants
  ROLES ||--o{ ROLE_PERMISSIONS : includes
  PERMISSIONS ||--o{ ROLE_PERMISSIONS : defines
  COUNTRIES ||--o{ REGIONS : contains
  COUNTRIES ||--o{ DESTINATIONS : hosts
  REGIONS ||--o{ DESTINATIONS : groups
  DESTINATIONS ||--o{ ATTRACTIONS : contains
  ATTRACTIONS }o--|| ATTRACTION_CATEGORIES : categorized_by
  DESTINATIONS }o--o| DATA_SOURCES : attributed_to
  DESTINATIONS ||--o{ TRIPS : target
  TRIPS ||--o{ ITINERARY_DAYS : structured_into
  ITINERARY_DAYS ||--o{ ITINERARY_STOPS : schedules
  ATTRACTIONS ||--o{ ITINERARY_STOPS : grounds
```

## Migrations
```bash
cd backend
uv run alembic upgrade head
uv run alembic revision --autogenerate -m "describe_change"
```

Recent revision: `1f808cf69cad` (`phase5_smart_trip_planner`).

## Trip Planning Schema (Phase 5)
- `trips` (`adults_count`, `children_count`, `infants_count`, `currency_code`, `custom_budget_usd`, `budget_breakdown_json`, `warnings_json`, `archived_at`), `trip_preferences`, `trip_shares` (`secure_token_hash`, `expires_at`, `revoked_at`), `trip_members`, `itinerary_days`, `itinerary_stops` (`custom_activity_name`, `stop_type`, `end_time`, `travel_distance_km`, `transport_mode`, `route_status`, `route_geometry_json`), `expenses` (`itinerary_day_id`, `expense_type`, `notes`).

## Geospatial Queries (Phase 4)
- **PostgreSQL / PostGIS**: Nearby endpoints (`app/services/geo_queries.py`) combine SQL `latitude`/`longitude` bounding-box predicates with PostGIS `ST_DWithin(..., radius_meters, true)` geodesic filtering on WGS84 (`SRID 4326`) points.
- **SQLite Development Fallback**: Uses indexed `BETWEEN` bounding-box prefiltering followed by Python `haversine_km` distance calculation and ascending distance sort.
- **Rate Limiting**: In-memory / Redis sliding window rate limiter (`app/core/rate_limit.py`) protects public map & nearby search routes (`/maps/nearby`, `/maps/attractions`, `/maps/route`, `/attractions/nearby`) plus AI chat routes (`/ai/chat`, `/ai/conversations/*/messages`, `/assistant/chat`).

## Phase 6 AI & RAG Schema Additions (`b7f15d8f96e3`)
- `knowledge_documents`: Grounded RAG index chunks storing `source_type`, `source_id`, `destination_id`, `attraction_id`, `title`, `chunk_index`, `content`, `content_hash` (unique SHA-256), `source_name`, `source_url`, `licence_name`, `verification_status`, `last_verified_at`, and `deleted_at`.
- `ai_conversations`: Extended with `context_json` and `deleted_at` (soft delete).
- `ai_messages`: Extended with `response_type`, `provider`, `model`, `confidence`, `structured_payload_json`, and `sources_json`.
- `ai_usage_logs`: Extended with `conversation_id`, `total_tokens`, and `rate_limited`.

## Phase 7 Schema Additions (`81f1f5e89418`)
- `auth_tokens`: Hashed single-use expiring tokens for `email_verification` and `password_reset`.
- `user_activities`: User recent activity feed (`viewed_destination`, `edited_trip`, `saved_item`, `ai_query`), respect user `track_activity` opt-in & supports clearing.
- `user_profiles` & `user_preferences`: Extended with `profile_visibility` (`private`|`public`), `preferred_transportation`, `preferred_accommodation`, `travel_style`, and `track_activity`.
- `saved_places`, `saved_collections`, `saved_collection_items`: Extended with `is_favorite` plus custom collections & unique `(collection_id, saved_place_id)` mapping.
- `trip_shares`: Extended with `permission` (`view`|`edit`).
- `community_posts`, `post_likes`, `post_saves`: Community stories & destination tips (`visibility` defaults to `private`), unique `(post_id, user_id)` likes & saves.
- `reviews` & `review_helpful_votes`: Extended with `photos_json`, `helpful_count`, `is_verified_visit`, and unique helpful vote per user.
- `notification_preferences`: Per-user category & optional email notification opt-ins.

## Phase 8 Schema Additions (`65e1e1d756e9`)
- `booking_records`: User-owned referral events and manual external reservations (`service_category`, `provider_key`, `provider_name`, `status` [`search_viewed`|`redirected_to_provider`|`user_recorded`|`provider_confirmed`|`cancelled`], `confirmation_reference`, `amount`, `currency_code`, `estimated_amount_usd`, `pricing_is_estimate`, `redirect_url`, optional `trip_id`, soft delete).
- `booking_search_events`: Non-PII category search audit & partial failure telemetry (`service_category`, `query_summary`, `providers_queried_json`, `result_count`, `partial_failure`).

## Phase 9 Payment & Financial Schema Additions (`4fdbc7381c41`)
- `booking_records`: Extended with `fulfilment_mode`, `travelers_count`, `booking_reference`, `cancellation_policy_summary`, `is_refundable`, `provider_support_contact`.
- `orders` & `order_items`: Server-calculated Decimal breakdowns (`base_amount`, `taxes_amount`, `provider_fee_amount`, `platform_fee_amount`, `discount_amount`, `total_amount`, `refunded_amount`), FX metadata (`fx_rate_used`, `fx_rate_source`, `fx_rate_timestamp`), `payment_status` vs `booking_status`, `merchant_of_record`, `idempotency_key`, and `provider_booking_reference`.
- `payments` & `payment_attempts`: Gateway transaction records (`payment_gateway`, `status`, `gateway_order_id`, `gateway_session_id`, `gateway_payment_id`, `idempotency_key`, `verified_at`; zero card PAN/CVV stored).
- `payment_webhook_events`: Unique `event_id` deduplication, `signature_valid`, `processing_status`, minimized `payload_summary`.
- `cancellation_requests`, `refunds`, `booking_status_history`, `invoices`, `payment_provider_metadata`, `reconciliation_records`: Full refund audit, eligibility snapshots, truthful receipt/tax-invoice issuance, and gateway reconciliation logs.
