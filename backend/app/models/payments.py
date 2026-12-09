"""Phase 9 Payment Gateway, Order, Refund, Cancellation, Invoice & Reconciliation Models."""

import uuid
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.base import TimestampMixin, UUIDPrimaryKeyMixin


class Order(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "orders"

    order_number: Mapped[str] = mapped_column(String(48), unique=True, index=True, nullable=False)
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    booking_record_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("booking_records.id", ondelete="CASCADE"), index=True, nullable=False
    )
    trip_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("trips.id", ondelete="SET NULL"), index=True, nullable=True
    )
    status: Mapped[str] = mapped_column(
        String(36), default="pending_payment", server_default="pending_payment", index=True, nullable=False
    )
    payment_status: Mapped[str] = mapped_column(
        String(32), default="unpaid", server_default="unpaid", index=True, nullable=False
    )
    booking_status: Mapped[str] = mapped_column(
        String(36), default="awaiting_payment", server_default="awaiting_payment", index=True, nullable=False
    )
    fulfilment_model: Mapped[str] = mapped_column(
        String(32), default="external_inventory", server_default="external_inventory", nullable=False
    )
    merchant_of_record: Mapped[str] = mapped_column(String(160), nullable=False)
    provider_key: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    provider_name: Mapped[str] = mapped_column(String(120), nullable=False)
    service_category: Mapped[str] = mapped_column(String(48), nullable=False)
    destination_slug: Mapped[str | None] = mapped_column(String(160), nullable=True)
    destination_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    travel_start_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    travel_end_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    travelers_count: Mapped[int] = mapped_column(Integer, default=1, server_default="1", nullable=False)

    base_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    taxes_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0.00"), nullable=False)
    provider_fee_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0.00"), nullable=False)
    platform_fee_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0.00"), nullable=False)
    discount_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0.00"), nullable=False)
    total_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    refunded_amount: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), default=Decimal("0.00"), server_default="0.00", nullable=False
    )
    currency_code: Mapped[str] = mapped_column(String(8), nullable=False)

    original_provider_amount: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    original_provider_currency: Mapped[str | None] = mapped_column(String(8), nullable=True)
    fx_rate_used: Mapped[Decimal | None] = mapped_column(Numeric(14, 6), nullable=True)
    fx_rate_source: Mapped[str | None] = mapped_column(String(120), nullable=True)
    fx_rate_timestamp: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    pricing_is_estimate: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="0", nullable=False
    )

    cancellation_policy: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_refundable: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="0", nullable=False
    )
    terms_accepted: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="0", nullable=False
    )
    offer_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    idempotency_key: Mapped[str | None] = mapped_column(String(120), unique=True, nullable=True)
    provider_booking_reference: Mapped[str | None] = mapped_column(String(120), nullable=True)
    failure_reason: Mapped[str | None] = mapped_column(String(400), nullable=True)


class OrderItem(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "order_items"

    order_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("orders.id", ondelete="CASCADE"), index=True, nullable=False
    )
    service_id: Mapped[str] = mapped_column(String(160), nullable=False)
    provider_key: Mapped[str] = mapped_column(String(64), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    service_category: Mapped[str] = mapped_column(String(48), nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, default=1, server_default="1", nullable=False)
    unit_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    tax_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0.00"), nullable=False)
    fee_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0.00"), nullable=False)
    discount_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0.00"), nullable=False)
    total_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    currency_code: Mapped[str] = mapped_column(String(8), nullable=False)
    metadata_json: Mapped[str] = mapped_column(Text, default="{}", server_default="{}", nullable=False)


class Payment(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "payments"

    order_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("orders.id", ondelete="CASCADE"), index=True, nullable=False
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    payment_gateway: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    status: Mapped[str] = mapped_column(
        String(32), default="created", server_default="created", index=True, nullable=False
    )
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    currency_code: Mapped[str] = mapped_column(String(8), nullable=False)
    authorized_amount: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    captured_amount: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    gateway_order_id: Mapped[str | None] = mapped_column(String(160), index=True, nullable=True)
    gateway_session_id: Mapped[str | None] = mapped_column(String(160), index=True, nullable=True)
    gateway_payment_id: Mapped[str | None] = mapped_column(String(160), unique=True, nullable=True)
    checkout_url: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    payment_method_type: Mapped[str | None] = mapped_column(String(48), nullable=True)
    idempotency_key: Mapped[str | None] = mapped_column(String(120), unique=True, nullable=True)
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    failure_code: Mapped[str | None] = mapped_column(String(80), nullable=True)
    failure_message: Mapped[str | None] = mapped_column(String(400), nullable=True)


class PaymentAttempt(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "payment_attempts"

    payment_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("payments.id", ondelete="CASCADE"), index=True, nullable=False
    )
    attempt_number: Mapped[int] = mapped_column(Integer, default=1, server_default="1", nullable=False)
    payment_gateway: Mapped[str] = mapped_column(String(32), nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False)
    gateway_reference: Mapped[str | None] = mapped_column(String(160), nullable=True)
    idempotency_key: Mapped[str] = mapped_column(String(120), nullable=False)
    latency_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    error_message: Mapped[str | None] = mapped_column(String(400), nullable=True)


class PaymentWebhookEvent(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "payment_webhook_events"

    provider: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    event_id: Mapped[str | None] = mapped_column(String(180), unique=True, nullable=True)
    event_type: Mapped[str] = mapped_column(String(80), index=True, nullable=False)
    signature_valid: Mapped[bool] = mapped_column(Boolean, default=False, server_default="0", nullable=False)
    gateway_order_id: Mapped[str | None] = mapped_column(String(160), nullable=True)
    gateway_payment_id: Mapped[str | None] = mapped_column(String(160), nullable=True)
    processing_status: Mapped[str] = mapped_column(String(40), index=True, nullable=False)
    payload_summary: Mapped[str | None] = mapped_column(String(500), nullable=True)
    error_message: Mapped[str | None] = mapped_column(String(400), nullable=True)
    processed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class CancellationRequest(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "cancellation_requests"

    order_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("orders.id", ondelete="CASCADE"), index=True, nullable=False
    )
    booking_record_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("booking_records.id", ondelete="CASCADE"), index=True, nullable=False
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    status: Mapped[str] = mapped_column(
        String(32), default="requested", server_default="requested", index=True, nullable=False
    )
    reason: Mapped[str] = mapped_column(String(400), nullable=False)
    eligibility_status: Mapped[str] = mapped_column(String(48), nullable=False)
    eligible_refund_amount: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), default=Decimal("0.00"), server_default="0.00", nullable=False
    )
    currency_code: Mapped[str] = mapped_column(String(8), nullable=False)
    policy_snapshot: Mapped[str | None] = mapped_column(Text, nullable=True)
    reviewed_by_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    review_note: Mapped[str | None] = mapped_column(String(400), nullable=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class RefundRecord(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "refunds"

    order_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("orders.id", ondelete="CASCADE"), index=True, nullable=False
    )
    payment_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("payments.id", ondelete="CASCADE"), index=True, nullable=False
    )
    cancellation_request_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("cancellation_requests.id", ondelete="SET NULL"), nullable=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    payment_gateway: Mapped[str] = mapped_column(String(32), nullable=False)
    gateway_refund_id: Mapped[str | None] = mapped_column(String(160), unique=True, nullable=True)
    refund_type: Mapped[str] = mapped_column(String(24), nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    currency_code: Mapped[str] = mapped_column(String(8), nullable=False)
    status: Mapped[str] = mapped_column(
        String(32), default="requested", server_default="requested", index=True, nullable=False
    )
    reason: Mapped[str | None] = mapped_column(String(400), nullable=True)
    idempotency_key: Mapped[str | None] = mapped_column(String(120), unique=True, nullable=True)
    processed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    failure_message: Mapped[str | None] = mapped_column(String(400), nullable=True)


class BookingStatusHistory(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "booking_status_history"

    booking_record_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("booking_records.id", ondelete="CASCADE"), index=True, nullable=False
    )
    order_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("orders.id", ondelete="SET NULL"), index=True, nullable=True
    )
    from_status: Mapped[str | None] = mapped_column(String(36), nullable=True)
    to_status: Mapped[str] = mapped_column(String(36), nullable=False)
    actor_type: Mapped[str] = mapped_column(String(24), nullable=False)
    actor_id: Mapped[uuid.UUID | None] = mapped_column(Uuid(as_uuid=True), nullable=True)
    note: Mapped[str | None] = mapped_column(String(400), nullable=True)


class InvoiceRecord(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "invoices"

    order_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("orders.id", ondelete="CASCADE"), unique=True, index=True, nullable=False
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    invoice_number: Mapped[str] = mapped_column(String(60), unique=True, index=True, nullable=False)
    document_type: Mapped[str] = mapped_column(String(32), nullable=False)
    issuer_legal_name: Mapped[str] = mapped_column(String(160), nullable=False)
    issuer_tax_id: Mapped[str | None] = mapped_column(String(80), nullable=True)
    merchant_of_record: Mapped[str] = mapped_column(String(160), nullable=False)
    customer_name: Mapped[str] = mapped_column(String(160), nullable=False)
    customer_email: Mapped[str] = mapped_column(String(255), nullable=False)
    service_description: Mapped[str] = mapped_column(String(400), nullable=False)
    provider_name: Mapped[str] = mapped_column(String(120), nullable=False)
    base_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    tax_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    fee_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    discount_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    total_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    currency_code: Mapped[str] = mapped_column(String(8), nullable=False)
    payment_status: Mapped[str] = mapped_column(String(32), nullable=False)
    transaction_reference: Mapped[str | None] = mapped_column(String(160), nullable=True)
    issued_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class PaymentProviderMetadata(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "payment_provider_metadata"

    provider_key: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    display_name: Mapped[str] = mapped_column(String(80), nullable=False)
    supported_countries_json: Mapped[str] = mapped_column(Text, default="[]", server_default="[]", nullable=False)
    supported_currencies_json: Mapped[str] = mapped_column(Text, default="[]", server_default="[]", nullable=False)
    supports_partial_refund: Mapped[bool] = mapped_column(Boolean, default=True, server_default="1", nullable=False)
    supports_manual_capture: Mapped[bool] = mapped_column(Boolean, default=True, server_default="1", nullable=False)
    supports_webhooks: Mapped[bool] = mapped_column(Boolean, default=True, server_default="1", nullable=False)
    environment: Mapped[str] = mapped_column(String(24), default="test", server_default="test", nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)


class ReconciliationRecord(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "reconciliation_records"

    order_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("orders.id", ondelete="SET NULL"), index=True, nullable=True
    )
    payment_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("payments.id", ondelete="SET NULL"), index=True, nullable=True
    )
    payment_gateway: Mapped[str] = mapped_column(String(32), nullable=False)
    gateway_payment_id: Mapped[str | None] = mapped_column(String(160), nullable=True)
    local_status: Mapped[str] = mapped_column(String(32), nullable=False)
    gateway_status: Mapped[str | None] = mapped_column(String(32), nullable=True)
    local_amount: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    gateway_amount: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    currency_code: Mapped[str | None] = mapped_column(String(8), nullable=True)
    reconciliation_status: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    discrepancy_note: Mapped[str | None] = mapped_column(String(400), nullable=True)
    checked_by_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    checked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
