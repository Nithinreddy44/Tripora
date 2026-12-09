# Tripora — Environment Variables

Copy `.env.example` to `.env` before running locally or deploying.

- `APP_ENV`: `development` | `staging` | `production` (auto-seeding dev test accounts runs **only** in `development`).
- `JWT_SECRET_KEY`: High-entropy 64+ char secret required in staging/production.
- `DATABASE_URL`: `postgresql+asyncpg://...` in production/Docker; `sqlite+aiosqlite:///./tripora_dev.db` for zero-Docker local dev.
- `REDIS_URL`: `redis://...` in production/Docker; leave empty for in-memory TTL cache locally.
- `NEXT_PUBLIC_API_URL`: Public browser base URL for `/api/v1`.
- `NEXT_PUBLIC_MAPLIBRE_STYLE_URL`: MapLibre vector style URL.
- `GEOAPIFY_API_KEY`, `OPENROUTESERVICE_API_KEY`, `AI_PROVIDER` (`disabled` | `openai` | `gemini`), `AI_API_KEY`, `AI_MODEL`, `AI_BASE_URL`, `AI_TIMEOUT_SECONDS`, `AI_MAX_OUTPUT_TOKENS`, `AI_DAILY_USER_LIMIT`: Server-side only integration settings and quotas.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL`: Optional email delivery settings (when unset, notification emails are skipped safely without failing API requests; development mode returns token preview locally for verification/reset flows).
- `UPLOAD_DIR`, `MAX_UPLOAD_BYTES`: Local uploaded photo storage path (`uploads`) and max size limit (`5242880` bytes = 5MB).
- `AMADEUS_CLIENT_ID`, `AMADEUS_CLIENT_SECRET`, `AMADEUS_ENV` (`test` | `production`): Official Amadeus Self-Service OAuth2 credentials (server-side only).
- `EXPEDIA_API_KEY`, `BOOKING_PARTNER_TOKEN`, `VIATOR_API_KEY`: Official commercial partner API credentials (server-side only; adapters remain in `awaiting_partner_approval` discovery mode when unset).
- `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_ENV` (`test` | `live`): Server-side Stripe Checkout & webhook credentials (never expose secret keys to `NEXT_PUBLIC_*`).
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RAZORPAY_ENV` (`test` | `live`): Server-side Razorpay merchant credentials for eligible Indian merchant accounts.
- `PAYMENT_PLATFORM_FEE_BPS`, `BUSINESS_LEGAL_NAME`, `BUSINESS_TAX_ID`: Platform service fee basis points (defaults to `0`), legal billing entity, and optional tax registration number (`Tax Invoice` vs `Payment Receipt`).
