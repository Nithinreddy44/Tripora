# Tripora — Deployment Guide

Tripora is a split-stack monorepo:
- **Frontend (`apps/web`)**: Next.js 15 App Router (deployable on Vercel).
- **Backend (`backend/`)**: Python FastAPI + PostgreSQL 16 (PostGIS) + Redis (deployable on Railway, Render, Fly.io, AWS ECS, or any container host).

## 1. Deploy the FastAPI Backend

1. Provision managed **PostgreSQL 16 with PostGIS** (`CREATE EXTENSION IF NOT EXISTS postgis;`) and **Redis**.
2. Set production secrets in your container platform (`JWT_SECRET_KEY`, `CSRF_SECRET`, `COOKIE_SECURE=true`, `APP_ENV=production`, `DATABASE_URL`, `REDIS_URL`, `CORS_ORIGINS`, and optional provider keys).
3. Run Alembic migrations before starting the API service:
   ```bash
   cd backend && uv run alembic upgrade head
   ```
4. Verify `GET /api/v1/health` returns `{"status":"ok","database":"connected"}` and monitor Sentry + FastAPI structured JSON logs.

## 2. Deploy the Next.js Frontend on Vercel

The repository includes a root `vercel.json` configured for the npm workspaces monorepo (`buildCommand: "npm run build:web"`, `outputDirectory: "apps/web/.next"`).

1. Connect the repository to Vercel (keep Root Directory as `/` or set it to `apps/web`).
2. Add the following **Environment Variables** in Vercel Project Settings:
   - `INTERNAL_API_URL`: `https://<your-backend-domain>/api/v1` (used by Next.js server-side rendering and `/api/v1/*` proxy rewrites).
   - `NEXT_PUBLIC_API_URL`: `/api/v1` (recommended so browser requests stay same-origin via Next.js rewrites and HTTP-only cookies work cleanly, or set to `https://<your-backend-domain>/api/v1` if CORS/cross-site cookies are configured).
3. Deploy with `vercel --prod` or push to your connected Git branch.
