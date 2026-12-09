# Tripora — Testing Guide

## Backend (FastAPI + SQLAlchemy)
```bash
cd backend
uv run ruff check app tests
uv run pytest -v
```

## Frontend (TypeScript + Production Build)
```bash
npm run typecheck:web
npm run build:web
```

## End-to-End (Playwright)
With backend (`localhost:8000`) and frontend (`localhost:3000`) running:
```bash
npm run test:e2e
```
Tests verify customer registration, email verification, password reset & session revocation, profile & preference management, Rameswaram destination & map rendering, Smart Trip Planner itinerary generation/collaboration/sharing, saved collections, community posts (private draft to published feed), destination reviews, notifications, stays/flights/transport/activities discovery & currency conversion, open-redirect validation, booking ledger & trip budget sync, AI Companion grounded responses & travel service tools, Phase 9 checkout/payment/webhook/cancellation/refund/receipt/reconciliation & admin financials flows, Admin RBAC & moderation, mobile viewport (`375px`) overflow checks, and `prefers-reduced-motion` behavior.
