# Tripora — Backend API Documentation (Phase 4)

Base prefix: `/api/v1`

## Destinations
- `GET /destinations`: Filter destinations (`q`, `country`, `continent`, `region`, `style`, `category`, `budget`, `duration_days`, `featured`, `sort`, `limit`, `offset`).
- `GET /destinations/featured`: Featured curated destinations (cached).
- `GET /destinations/trending`: Ordered by `view_count` & featured status.
- `GET /destinations/{id_or_slug}`: Full destination guide (`DestinationDetailOut`), resolving UUID, exact slug, or unique short-slug prefix (e.g. `rameswaram` -> `rameswaram-india`), with `gallery`, `local_language`, `local_currency`, `timezone`, and verified `nearby_destinations` distances.
- `GET /destinations/{id_or_slug}/attractions`: Filtered/sorted/paginated attractions (`category`, `max_duration`, `has_accessibility`, `free_only`, `sort`, `limit`, `offset`).
- `GET /destinations/{id_or_slug}/nearby`: Nearest published destinations with `distance_km`.
- `GET /destinations/{id_or_slug}/experiences`: Curated DB-grounded experiences for `ExperienceCard` rendering.

## Attractions
- `GET /attractions`: Filtered & sorted attractions (`q`, `destination_id`, `category`, `lat`, `lon`, `radius_km`, `max_duration`, `free_only`, `has_accessibility`, `sort`, `limit`, `offset`).
- `GET /attractions/categories`: All 12+ seeded attraction categories.
- `GET /attractions/nearby`: Nearby attractions (`lat`, `lon`, `radius_km`, `category`, `limit`), rate-limited (`60 req / 60s`).
- `GET /attractions/{id_or_slug}`: Detailed attraction profile (`AttractionDetailOut`) with licensed `gallery`, verified rating (`None` if no approved reviews exist), `nearby_attractions`, and `related_attractions`.
- `GET /attractions/{id_or_slug}/related`: Same-destination & same-category attractions with `distance_km`.

## Maps & Geospatial
- `GET /maps/destinations`: Published destinations for globe & overview maps.
- `GET /maps/attractions`: Viewport bounding-box or destination-filtered attractions (`min_lat`, `max_lat`, `min_lon`, `max_lon`, `destination_slug`, `category`, `q`, `limit <= 150`), rate-limited.
- `GET /maps/nearby`: PostGIS `ST_DWithin` / SQLite bounding-box Haversine search supporting `lat`/`lon`/`radius_km` or `latitude`/`longitude`/`radius` aliases (`radius 1..500 km`), rate-limited.
- `GET /maps/route`: Backend proxy to OpenRouteService (`driving-car`, `foot-walking`, `cycling-regular`), rate-limited. Returns `route_available: false` and `duration_minutes: null` without inventing travel duration if ORS is unconfigured/unavailable.

## Trips & Saved Places (Authenticated)
- `GET /saved-places`, `POST /saved-places`, `DELETE /saved-places/{id}`: Save & unsave destinations or attractions for the authenticated user.
- `POST /itineraries/generate` (`rate_limit`): Generate DB-grounded multi-day itinerary via `RuleBasedItineraryProvider` / `AIItineraryProvider`.
- `POST /itineraries/{trip_id}/stops`: Append a published attraction directly to a specific itinerary day & time slot.
- `GET / POST /api/v1/trips`, `GET / PATCH / DELETE /api/v1/trips/{trip_id}`: Full owner-scoped trip CRUD (`planning | upcoming | ongoing | completed | archived`).
- `POST /api/v1/trips/{trip_id}/duplicate`, `POST /api/v1/trips/{trip_id}/archive`, `POST /api/v1/trips/{trip_id}/regenerate`: Duplicate, archive, or regenerate full trip / single `day_number`.
- `GET / POST /api/v1/trips/{trip_id}/days`, `PATCH / DELETE /api/v1/itinerary-days/{day_id}`, `POST /api/v1/itinerary-days/{day_id}/stops`, `POST /api/v1/itinerary-days/{day_id}/reorder`, `PATCH / DELETE /api/v1/itinerary-stops/{stop_id}`: Day & stop scheduling, custom/rest breaks, dragless reorder, and cross-day moves.
- `POST / DELETE /api/v1/trips/{trip_id}/share`, `GET /api/v1/shared-trips/{token}`: SHA-256 hashed share tokens (`TripShare`), optional expiration, explicit revocation, and sanitized PII-free read-only views.
- `POST / GET /api/v1/trips/{trip_id}/expenses`, `PATCH / DELETE /api/v1/trip-expenses/{expense_id}`, `POST /api/v1/trips/{trip_id}/export`: User expense tracker and XSS-safe printable export HTML.

## Phase 6 AI Travel Assistant, RAG & Planner Action Endpoints
- `POST /api/v1/ai/chat`: Grounded RAG + optional configured LLM response (`AIChatResponse` with verified destinations, attractions, budget disclaimer summary, source citations, and optional `proposed_action`; supports `stream=true` SSE).
- `GET /api/v1/ai/conversations?limit=20&offset=0`: Paginated list of the signed-in user's active conversations.
- `GET / DELETE /api/v1/ai/conversations/{conversation_id}`: Fetch full conversation thread or soft-delete it (`owner_id` enforced; 404 across users).
- `POST /api/v1/ai/conversations/{conversation_id}/messages`: Append message to an owned conversation.
- `POST /api/v1/ai/conversations/{conversation_id}/regenerate`: Re-run the latest prompt on an owned conversation.
- `POST /api/v1/ai/actions/confirm`: Explicit user confirmation endpoint validating ownership & executing proposed Phase 5 itinerary actions (`generate_itinerary`, `add_stop`, `relax_day`, `adjust_budget`).
- `GET /api/v1/ai/suggestions?destination_slug=...` & `GET /api/v1/ai/health`: Starter prompt suggestions, provider status (`llm_configured`), feature flag status, and indexed chunk count.
- `POST /api/v1/assistant/chat`, `GET /api/v1/assistant/conversations`: Backwards-compatible aliases delegating to the Phase 6 engine.
- `GET /api/v1/admin/ai-usage` & `POST /api/v1/admin/ai/ingest`: Super-admin token/latency/rate-limit monitoring, provider config summary, and verified RAG re-indexing.

## Phase 7 User Accounts, Dashboard, Saved Collections, Collaboration, Community, Reviews & Notifications
- `POST /api/v1/auth/request-verification`, `POST /api/v1/auth/verify-email`, `POST /api/v1/auth/forgot-password`, `POST /api/v1/auth/reset-password`: Tokenized email verification & password recovery (revokes all prior sessions on password reset).
- `GET / PATCH / DELETE /api/v1/users/me`, `GET /api/v1/users/me/export`, `POST /api/v1/users/me/preferences/clear`, `POST /api/v1/users/me/sessions/revoke-all`, `GET /api/v1/users/me/activity-security`, `GET /api/v1/users/public/{user_id}`: Full profile, privacy visibility (`private`|`public`), preference clearing, audit security log, and non-PII public profile endpoint.
- `POST / DELETE /api/v1/media/upload`, `/api/v1/media/{asset_id}`: Authenticated JPEG/PNG/WebP upload (<=5MB, magic-byte signature validation, local static object storage).
- `GET /api/v1/dashboard/overview`, `GET / POST / DELETE /api/v1/dashboard/activity`: Real DB trip/saved/collection overview KPIs and clearable recent activity log.
- `GET / POST / PATCH / DELETE /api/v1/saved` & `/api/v1/collections`: Saved destinations & attractions with duplicate protection, favorites, notes, and custom collections.
- `GET / POST / PATCH / DELETE /api/v1/trips/{trip_id}/members`, `POST /api/v1/trips/{trip_id}/members/respond`: Owner/Editor/Viewer collaboration invitations and enforcement.
- `GET / POST / GET/{id} / PATCH/{id} / DELETE/{id} /api/v1/community/posts`, `POST /api/v1/community/posts/{id}/like|save|report`: Travel stories & destination tips (private by default until explicitly published; labeled as unverified traveler contributions).
- `GET / POST / PATCH / DELETE /api/v1/reviews`, `POST /api/v1/reviews/{id}/helpful|report`: Paginated reviews with 1-per-user-per-entity enforcement (`409 Conflict`), edit/delete ownership checks, and helpful votes.
- `GET / PATCH /api/v1/notifications`, `POST /api/v1/notifications/read-all`, `GET / PATCH /api/v1/notifications/preferences`: Ownership-scoped notifications and category/SMTP email opt-in preferences.
- `GET / PATCH /api/v1/admin/moderation/posts`, `PATCH /api/v1/admin/moderation/reports/{id}`: Moderator approval/flag/hide controls with audit logging and user notifications.

## Phase 8 Booking Services, Search, Comparison & Redirects
- `POST /api/v1/stays/search` & `GET /api/v1/stays/{listing_id}`: Search verified accommodation providers (Amadeus Hotels, Geoapify directory, plus partner readiness status) with currency conversion and discovery disclaimers.
- `POST /api/v1/flights/search`: Amadeus Flight Offers search with local airport timezone notes, tax separation, and credential honesty.
- `POST /api/v1/transport/search`: Verified rail, intercity bus, nearest airport, local taxi/auto, car rental POI, and OpenRouteService distance/duration estimation.
- `POST /api/v1/activities/search` & `GET /api/v1/activities/{activity_id}`: Verified attraction/activity search labeling free public entries clearly without falsifying paid products.
- `POST /api/v1/services/compare`: Multi-provider price/duration normalization with `"Lowest price among connected providers"` reporting.
- `POST /api/v1/bookings/redirect`: Validates HTTPS domain against trusted provider allowlist, prevents open redirects, records `redirected_to_provider` referral (never `"confirmed"`).
- `GET / POST / PATCH / DELETE /api/v1/bookings`, `POST /api/v1/bookings/manual`, `POST /api/v1/bookings/{id}/attach-to-trip`: User-scoped booking ledger with masked confirmation refs and transparent `estimated`/`confirmed` trip expense attachment.
- `GET /api/v1/providers/status`: Public non-secret provider capability & readiness matrix.

## Phase 9 Payment Gateway, Checkout, Webhooks, Refunds, Invoices & Financials
- `GET /api/v1/payments/gateways`: Public non-secret Stripe & Razorpay capability and configuration matrix.
- `POST /api/v1/bookings/prepare-checkout`: Authoritatively validates a transactable offer (rejecting referral-only/free listings) and builds a server-calculated `Order`.
- `GET /api/v1/checkout/booking/{booking_id}`, `POST /api/v1/checkout`, `GET /api/v1/checkout/{order_id}`, `POST /api/v1/checkout/{order_id}/retry`: Ownership-verified hosted checkout creation, order status, and idempotent payment retry.
- `GET /api/v1/payments`, `GET /api/v1/payments/{payment_id}`, `POST /api/v1/payments/{payment_id}/verify`: Server-side payment verification against Stripe/Razorpay APIs (amount & currency matched).
- `POST /api/v1/webhooks/payments/{provider}`: Cryptographically signed (`Stripe-Signature`, `X-Razorpay-Signature`), replay-protected, duplicate-deduplicated, out-of-order-safe webhook ingestion.
- `GET /api/v1/my-bookings/overview`, `POST /api/v1/bookings/{booking_id}/cancel`, `POST /api/v1/bookings/{booking_id}/refund-request`, `GET /api/v1/refunds`, `GET /api/v1/refunds/{refund_id}`: Unified customer bookings, cancellation eligibility evaluation, and refund tracking.
- `GET /api/v1/invoices`, `GET /api/v1/invoices/{invoice_id}/download`: Truthful `Payment Receipt` or `Tax Invoice` download (never fabricates tax IDs).
- `GET /api/v1/admin/financials`, `GET /api/v1/admin/financials/export`, `POST /api/v1/admin/financials/refunds/{id}/process`, `POST /api/v1/admin/financials/payments/{id}/reconcile`, `POST /api/v1/admin/financials/orders/{id}/confirm-provider`: RBAC-protected admin financial control, refund execution, CSV export, and gateway reconciliation.
