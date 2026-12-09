# Tripora — System Architecture

Tripora uses a **modular monolith** architecture to maximize engineering velocity, transactional consistency, and operational simplicity.

## High-Level Components
1. **Frontend (`apps/web`)**: Next.js 15 App Router with Server Components for SEO-friendly destination pages, Client Components for interactive workflows (3D Three.js Journey Portal, MapLibre GL maps, Recharts analytics, Smart Trip Planner, and AI Companion), TanStack Query for server state, and React Hook Form + Zod for client validation.
2. **Backend (`backend/app`)**: FastAPI async API (`/api/v1`) structured by domain modules (`auth`, `users`, `destinations`, `attractions`, `search`, `maps`, `trips`, `saved_places`, `weather`, `assistant`, `reviews`, `admin`) backed by SQLAlchemy 2.0 async ORM and Alembic migrations.
3. **Database & Spatial Layer**: PostgreSQL 16 + PostGIS in production (`docker-compose.yml`), with SQLite `aiosqlite` + Haversine spatial fallback supported seamlessly for zero-Docker local development.
4. **Cache Layer**: `CacheService` backed by Redis in production (`REDIS_URL`) or in-process TTL cache when `REDIS_URL` is unset in local dev.
5. **External Adapter Layer (`backend/app/integrations/`)**: Timeout-guarded, retry-safe adapters for Open-Meteo, OpenRouteService, Geoapify, Open Exchange Rates, and configurable LLM providers, logging usage and latency to `api_usage_logs` and `ai_usage_logs`.
