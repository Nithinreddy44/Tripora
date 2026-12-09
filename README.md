# TRIPORA — Global Travel Discovery, Planning & AI Travel Assistant Platform

**Tagline:** *Discover the world. Plan your journey. Experience more.*

Tripora is a full-stack monorepo travel intelligence platform combining a cinematic Next.js App Router customer experience (featuring a lazy-loaded React Three Fiber 3D Journey Portal globe, GSAP scroll storytelling, MapLibre GL interactive maps, Smart Trip Planner, and RAG-grounded AI Travel Companion) with a FastAPI modular monolith backend, PostgreSQL/PostGIS-ready schema, and an RBAC-protected Admin Control Center (`/admin`).

---

## Monorepo Layout

```text
tripora/
├── apps/
│   ├── web/            # Next.js App Router, React 19, TypeScript, Tailwind CSS v4, R3F, MapLibre, Recharts
│   └── mobile/         # Future Expo / React Native architecture placeholder
├── backend/            # FastAPI modular monolith, SQLAlchemy 2 async, Alembic, Argon2id, pytest
├── packages/
│   ├── api-client/     # Shared typed HTTP client with CSRF header support
│   ├── design-tokens/  # Brand colors, typography, spacing, and motion tokens
│   ├── shared-types/   # Shared TypeScript domain contracts
│   ├── shared-utils/   # Currency, duration, and distance formatters
│   └── validation/     # Shared Zod schemas
├── docs/               # Complete architecture, schema, API, security, and testing docs
├── .github/workflows/  # CI pipeline (lint, typecheck, pytest, Next.js build)
├── docker-compose.yml  # PostGIS + Redis + FastAPI + Next.js stack
└── .env.example        # Environment variables template
```

## Quick Start (Zero-Docker Local Development)

### Run Everything Together (Recommended)
```bash
npm install
cd backend && uv sync && uv run alembic upgrade head && cd ..

# Production build & start both API (:8000) and Web (:3000)
npm run build:web
npm start

# Or start both in hot-reload development mode
npm run dev
```

### Or Run Services Separately
#### 1. Backend (FastAPI + SQLite Dev Mode)
```bash
cd backend
uv sync
uv run alembic upgrade head
uv run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```
- Interactive OpenAPI Docs: `http://localhost:8000/api/v1/docs`
- Development seed accounts (created automatically when `APP_ENV=development`):
  - **Traveler:** `traveler@tripora.dev` / `TriporaTravel2026!`
  - **Super Admin:** `admin@tripora.dev` / `TriporaAdmin2026!`

### 2. Frontend (Next.js)
```bash
npm install
npm run dev:web
```
- Customer Experience: `http://localhost:3000`
- Admin Control Center: `http://localhost:3000/admin`

### 3. Docker (PostgreSQL + PostGIS + Redis)
```bash
cp .env.example .env
docker compose up --build
```

## Testing & Verification

```bash
# Backend unit & API integration tests + lint
cd backend && uv run ruff check app tests && uv run pytest -v

# Frontend typecheck & production build
npm run typecheck:web && npm run build:web

# Playwright E2E tests (with backend & frontend running)
npm run test:e2e
```

- `docs/PHASE_6_IMPLEMENTATION.md`, `docs/PHASE_7_IMPLEMENTATION.md`, `docs/PHASE_8_IMPLEMENTATION.md`, `docs/PHASE_9_IMPLEMENTATION.md`, `docs/PAYMENT_ARCHITECTURE.md`, `docs/PAYMENT_PROVIDERS.md`, `docs/BOOKING_ARCHITECTURE.md`, `docs/PROVIDER_INTEGRATION_GUIDE.md`, `docs/AI_ARCHITECTURE.md`, and `docs/RAG_AND_INGESTION.md` detail the RAG knowledge engine, customer dashboard, saved collections, trip collaboration, travel community, notifications, stays/flights/transport/activities integration, Stripe/Razorpay checkout & webhook architecture, refunds, receipts, and financial operations.
- See [docs/DEVELOPMENT_ROADMAP.md](./docs/DEVELOPMENT_ROADMAP.md) for phase status and [docs/ENVIRONMENT_VARIABLES.md](./docs/ENVIRONMENT_VARIABLES.md) for external provider credentials.
