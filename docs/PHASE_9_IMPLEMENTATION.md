# Tripora — Phase 9 Implementation Checklist

- [x] Extended `Settings` & `.env.example` with server-side Stripe, Razorpay, platform fee BPS (`0` default), legal business name & tax ID fields.
- [x] Added Phase 9 models in `backend/app/models/payments.py` (`Order`, `OrderItem`, `Payment`, `PaymentAttempt`, `PaymentWebhookEvent`, `CancellationRequest`, `RefundRecord`, `BookingStatusHistory`, `InvoiceRecord`, `PaymentProviderMetadata`, `ReconciliationRecord`) & extended `BookingRecord` (`fulfilment_mode`, `booking_reference`, `travelers_count`, `cancellation_policy_summary`, `is_refundable`, `provider_support_contact`).
- [x] Applied Alembic migration `4fdbc7381c41_phase9_payment_gateway_financial_engine.py`.
- [x] Implemented `backend/app/integrations/payment_providers.py` (`StripePaymentGateway`, `RazorpayPaymentGateway`, `PAYMENT_GATEWAY_MATRIX`, minor-unit conversion, HMAC webhook/callback verification).
- [x] Implemented `backend/app/services/financial_service.py` (Decimal pricing & FX metadata, refund eligibility rules, truthful `Payment Receipt` vs `Tax Invoice` generation) & `payment_service.py` (checkout isolation, idempotency, state machine, confirmation vs payment distinction, cancellation/refund workflow, gateway reconciliation, notifications, audit logs).
- [x] Mounted Phase 9 API routes in `backend/app/api/v1/payments.py`, extended `bookings.py`, `users.py` (`/me/export`), `admin.py` (`/admin/financials*`), and Phase 6 `ai_orchestrator.py` (account-scoped booking/payment/refund assistant answers).
- [x] Built `/checkout/[bookingId]`, `/my-bookings`, `/admin/financials`, and checkout CTA support on `ServiceResultCard` / `/stays`.
- [x] Verified with Ruff (`All checks passed!`), Pytest (`32/32` passed including 5 Phase 9 suites in `test_phase9_payments.py`), ESLint, TypeScript `tsc --noEmit`, Next.js build, and Playwright E2E.
