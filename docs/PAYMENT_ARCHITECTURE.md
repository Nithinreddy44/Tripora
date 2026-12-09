# Tripora — Phase 9 Payment Architecture & Financial Lifecycle

## 1. Design Principles
- **Zero Card Handling on Tripora Servers:** Card numbers, CVV, and PINs are never collected, serialized, or stored. Checkout uses provider-hosted pages (**Stripe Checkout Sessions**, **Razorpay Payment Links / Orders**).
- **Referral vs. Direct Checkout Separation:** External booking referral listings (`booking_partner`, `expedia_rapid`, `geoapify` discovery, `regional_transit` guidance) are strictly blocked (`400 Bad Request`) from Tripora checkout and continue using partner-site redirects.
- **Payment Success != Booking Confirmation:** A verified `paid` state sets `payment_status = "paid"`, generates a `Payment Receipt` (or `Tax Invoice` when business tax ID is configured), and moves `booking_status` to `booking_pending` for external inventory until confirmed via an authorized provider reference (`booking_confirmed`), or initiates recovery refunds (`booking_failed` -> `refund_pending`) if confirmation fails.
- **Server-Calculated Decimal Accounting:** Every monetary field uses `NUMERIC(12, 2)` and Python `Decimal` (`ROUND_HALF_UP`). Client-submitted amounts or currencies are rejected/ignored.

## 2. Lifecycle & Security Controls
- **States (`Order.status`):** `draft`, `pending_payment`, `payment_processing`, `payment_failed`, `payment_authorized`, `paid`, `booking_pending`, `booking_confirmed`, `booking_failed`, `cancellation_requested`, `cancelled`, `refund_pending`, `partially_refunded`, `refunded`.
- **State Machine Guard (`_PAYMENT_TRANSITIONS`):** Out-of-order webhooks (`authorized` after `paid`, or `paid` after `refunded`) are logged as `ignored_out_of_order` and never regress settled ledger states.
- **Idempotency & Replay Protection:** Unique `idempotency_key` on `orders`, `payments`, and `refunds`; unique `event_id` deduplication on `payment_webhook_events`; HMAC-SHA256 webhook signature validation (`Stripe-Signature` with 300s timestamp replay tolerance, `X-Razorpay-Signature` raw body check).
- **Truthful Documents:** `InvoiceRecord` issues `payment_receipt` by default (`issuer_tax_id = NULL`) and only issues `tax_invoice` when `BUSINESS_LEGAL_NAME` & `BUSINESS_TAX_ID` are configured.
