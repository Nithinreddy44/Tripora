# Tripora — Payment Providers, Integration Guides & Capability Matrix

## Payment Provider Capability Matrix

| Provider | Supported Countries | Supported Currencies | Payment Capabilities | Refund Capabilities | Webhook Support | Credentials Required | Sandbox Tested | Live Tested | Approval Requirements |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Stripe Checkout** | US, GB, EU, SG, AU, JP, CA | USD, EUR, GBP, SGD, AUD, JPY, INR | Hosted Checkout Sessions, PaymentIntents, Authorize & Capture | Full & Partial Refunds (`POST /v1/refunds`) | Yes (`Stripe-Signature` HMAC-SHA256 + timestamp replay tolerance) | `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_ENV` | Mocked in automated pytest (`test_phase9_payments.py`); live sandbox keys awaiting deployment env | **Not live-tested** | Stripe merchant account & KYB verification |
| **Razorpay** | IN | INR, USD, EUR, GBP, SGD | Orders, Payment Links (UPI/Cards/Netbanking), Authorize & Capture | Full & Partial Refunds (`POST /v1/payments/{id}/refund`) | Yes (`X-Razorpay-Signature` HMAC-SHA256 raw body verification) | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RAZORPAY_ENV` | Mocked in automated pytest (`test_phase9_payments.py`); live sandbox keys awaiting deployment env | **Not live-tested** | Eligible Indian merchant account, KYC & international currency enablement |

## Stripe Integration Guide
1. Set `STRIPE_SECRET_KEY=sk_test_...`, `STRIPE_PUBLISHABLE_KEY=pk_test_...`, `STRIPE_WEBHOOK_SECRET=whsec_...`, and `STRIPE_ENV=test` (never prefix secrets with `NEXT_PUBLIC_`).
2. Configure webhook destination `POST https://<api-host>/api/v1/webhooks/payments/stripe` subscribed to `checkout.session.completed`, `checkout.session.expired`, `payment_intent.succeeded`, `payment_intent.payment_failed`, `payment_intent.amount_capturable_updated`, `charge.refunded`, and `refund.updated`.
3. Tripora verifies `t=` replay window (`<= 300s`) and HMAC-SHA256 `v1=` using `hmac.compare_digest`, deduplicating `event_id` in `payment_webhook_events`.

## Razorpay Integration Guide
1. Set `RAZORPAY_KEY_ID=rzp_test_...`, `RAZORPAY_KEY_SECRET=...`, `RAZORPAY_WEBHOOK_SECRET=...`, and `RAZORPAY_ENV=test`.
2. Configure webhook endpoint `POST https://<api-host>/api/v1/webhooks/payments/razorpay` subscribed to `payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`, `payment_link.paid`, `refund.created`, and `refund.processed`.
3. Tripora verifies raw body HMAC-SHA256 against `X-Razorpay-Signature` and callback signatures (`order_id|payment_id`) with `hmac.compare_digest`.
