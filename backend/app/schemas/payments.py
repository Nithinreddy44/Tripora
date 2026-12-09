"""Phase 9 Payment, Checkout, Webhook, Cancellation, Refund & Invoice Schemas."""

import uuid
from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, Field


class PrepareCheckoutIn(BaseModel):
    service_id: str = Field(min_length=2, max_length=160)
    provider_key: str = Field(min_length=2, max_length=64)
    service_category: str = Field(min_length=2, max_length=48)
    destination_slug: str | None = None
    check_in_date: date | None = None
    check_out_date: date | None = None
    travelers_count: int = Field(default=1, ge=1, le=12)
    target_currency: str | None = Field(default=None, min_length=3, max_length=8)


class CheckoutInitIn(BaseModel):
    booking_id: uuid.UUID
    payment_gateway: str = Field(pattern="^(stripe|razorpay)$")
    terms_accepted: bool
    idempotency_key: str | None = Field(default=None, min_length=8, max_length=120)
    return_currency: str | None = Field(default=None, min_length=3, max_length=8)


class CheckoutRetryIn(BaseModel):
    payment_gateway: str | None = Field(default=None, pattern="^(stripe|razorpay)$")
    terms_accepted: bool = True
    idempotency_key: str | None = Field(default=None, min_length=8, max_length=120)


class PaymentVerifyIn(BaseModel):
    gateway_session_id: str | None = None
    gateway_order_id: str | None = None
    gateway_payment_id: str | None = None
    gateway_signature: str | None = None
    simulate_provider_booking_failure: bool = False


class CancelBookingIn(BaseModel):
    reason: str = Field(min_length=5, max_length=400)
    request_refund: bool = True


class RefundRequestIn(BaseModel):
    reason: str = Field(min_length=5, max_length=400)
    requested_amount: Decimal | None = Field(default=None, gt=0)


class AdminRefundActionIn(BaseModel):
    approve: bool
    refund_amount: Decimal | None = Field(default=None, gt=0)
    review_note: str = Field(min_length=3, max_length=400)


class FinancialBreakdownOut(BaseModel):
    base_amount: Decimal
    taxes_amount: Decimal
    provider_fee_amount: Decimal
    platform_fee_amount: Decimal
    discount_amount: Decimal
    total_amount: Decimal
    refunded_amount: Decimal = Decimal("0.00")
    currency_code: str
    original_provider_amount: Decimal | None = None
    original_provider_currency: str | None = None
    fx_rate_used: Decimal | None = None
    fx_rate_source: str | None = None
    fx_rate_timestamp: datetime | None = None
    pricing_is_estimate: bool = False


class OrderOut(BaseModel):
    id: uuid.UUID
    order_number: str
    booking_record_id: uuid.UUID
    trip_id: uuid.UUID | None = None
    status: str
    payment_status: str
    booking_status: str
    fulfilment_model: str
    merchant_of_record: str
    provider_key: str
    provider_name: str
    service_category: str
    destination_slug: str | None = None
    destination_name: str | None = None
    travel_start_date: date | None = None
    travel_end_date: date | None = None
    travelers_count: int
    breakdown: FinancialBreakdownOut
    cancellation_policy: str | None = None
    is_refundable: bool = False
    terms_accepted: bool = False
    offer_expires_at: datetime | None = None
    provider_booking_reference: str | None = None
    failure_reason: str | None = None
    created_at: datetime
    updated_at: datetime
