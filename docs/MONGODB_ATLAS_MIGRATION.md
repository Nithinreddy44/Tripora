# Tripora — MongoDB Atlas Integration & Migration Plan

## 1. Existing Database Inventory (Pre-Migration Check)

- **Active SQLAlchemy Database**: `DATABASE_URL` (defaults to `sqlite+aiosqlite:///./tripora_dev.db` in local dev, or PostgreSQL + PostGIS in production).
- **Dependent Modules**: `auth`, `users`, `destinations`, `attractions`, `countries`, `india`, `trips`, `bookings`, `payments`, `reviews`, `community`, `assistant`, `admin` (all currently depend on SQLAlchemy `AsyncSession`).
- **Safety Rule**: Existing SQLite/PostgreSQL data is **preserved untouched**. No destructive schema drops or table deletions are performed automatically.

## 2. MongoDB Atlas Setup (Required Environment Variables)

Supply these in `backend/.env` or Vercel backend environment variables (never commit `.env` or expose in `NEXT_PUBLIC_*`):

```env
MONGODB_URI="mongodb+srv://<username>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority"
MONGODB_DATABASE="tripora"
```

## 3. Non-Destructive Migration & Verification Steps

1. **Verify Connection Health**:
   - `GET /api/v1/health/mongodb` (expects `{"status": "connected", "database": "tripora", "latency_ms": ...}`).
2. **Initialize All 32 Collections, `$jsonSchema` Validators & `2dsphere` Indexes**:
   - `POST /api/v1/admin/mongodb/init-schema` (requires admin auth).
   - Creates `countries`, `states`, `regions`, `districts`, `cities`, `villages`, `destinations`, `attractions`, `tourism_categories`, `tourism_circuits`, `destination_media`, `food_experiences`, `festivals`, `activities`, `accommodation`, `transport_connections`, `travel_guides`, `weather_information`, `travel_advisories`, `source_records`, `data_verification`, `users`, `user_preferences`, `trips`, `itinerary_days`, `itinerary_stops`, `saved_destinations`, `reviews`, `reports`, `notifications`, `ai_conversations`, `audit_logs`.
3. **Sync Existing Records Without Deleting SQL Data**:
   - `POST /api/v1/admin/mongodb/sync-from-sql` (requires admin auth).
   - Idempotently upserts countries, Indian states/UTs, districts, tourism categories, destinations, attractions, and tourism circuits into MongoDB Atlas with GeoJSON `[longitude, latitude]` coordinates.

## 4. Rollback & Backup Plan

- **Rollback**: Because `tripora_dev.db` / PostgreSQL remains intact during sync, rolling back requires zero data recovery—simply leave `MONGODB_URI` unset or disable MongoDB reads.
- **Atlas Security & Backup Checklist**:
  - Enable Atlas IP Access List restrictions (or Vercel egress IPs / Private Endpoint).
  - Use a dedicated least-privilege database user (`readWrite` on `tripora` database only, not `atlasAdmin`).
  - Enable Atlas Continuous Cloud Backup / scheduled snapshots with point-in-time restore.
