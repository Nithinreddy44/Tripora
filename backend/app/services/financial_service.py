"""Phase 9 Financial Calculation, Refund Eligibility & Receipt/Invoice Generation Service."""

from __future__ import annotations

import uuid
from datetime import date, datetime, timezone
from decimal import ROUND_HALF_UP, Decimal
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.integrations.currency import get_exchange_rates
from app.models.auth import User
from app.models.payments import InvoiceRecord, Order, Payment

TWO_DP = Decimal("0.01")


def round_money(value: Decimal) -> Decimal:
    return value.quantize(TWO_DP, rounding=ROUND_HALF_UP)


async def compute_order_breakdown(
    db: AsyncSession,
    *,
    provider_unit_amount: Decimal,
    quantity: int,
    provider_currency: str,
    tax_amount_from_provider: Decimal | None = None,
    provider_fee: Decimal | None = None,
    discount_amount: Decimal | None = None,
    target_currency: str | None = None,
) -> dict[str, Any]:
    """Compute exact Decimal financial breakdown on server without floating-point arithmetic."""
    settings = get_settings()
    orig_curr = provider_currency.upper()
    qty = Decimal(str(max(1, quantity)))
    orig_base = round_money(provider_unit_amount * qty)
    orig_tax = round_money((tax_amount_from_provider or Decimal("0.00")) * qty)
    orig_prov_fee = round_money(provider_fee or Decimal("0.00"))
    orig_disc = round_money(discount_amount or Decimal("0.00"))

    platform_bps = Decimal(str(max(0, settings.PAYMENT_PLATFORM_FEE_BPS)))
    orig_platform_fee = round_money((orig_base * platform_bps) / Decimal("10000"))

    orig_total = round_money(
        max(
            Decimal("0.00"),
            orig_base + orig_tax + orig_prov_fee + orig_platform_fee - orig_disc,
        )
    )

    desired_curr = (target_currency or orig_curr).upper()
    fx_rate_used: Decimal | None = None
    fx_source: str | None = None
    fx_ts: datetime | None = None

    if desired_curr != orig_curr:
        rates_data = await get_exchange_rates(db, orig_curr)
        rate_val = rates_data.get("rates", {}).get(desired_curr) if rates_data else None
        if rate_val is not None:
            fx_rate_used = Decimal(str(rate_val))
            fx_source = str(rates_data.get("source") or "Open Exchange Rates")
            fx_ts = datetime.now(timezone.utc)
            base_amount = round_money(orig_base * fx_rate_used)
            taxes_amount = round_money(orig_tax * fx_rate_used)
            provider_fee_amount = round_money(orig_prov_fee * fx_rate_used)
            platform_fee_amount = round_money(orig_platform_fee * fx_rate_used)
            discount_out = round_money(orig_disc * fx_rate_used)
            total_amount = round_money(
                max(
                    Decimal("0.00"),
                    base_amount + taxes_amount + provider_fee_amount + platform_fee_amount - discount_out,
                )
            )
            final_curr = desired_curr
            pricing_is_estimate = True
        else:
            # Never fabricate FX rate if target currency lookup is unavailable; stay in original currency
            base_amount = orig_base
            taxes_amount = orig_tax
            provider_fee_amount = orig_prov_fee
            platform_fee_amount = orig_platform_fee
            discount_out = orig_disc
            total_amount = orig_total
            final_curr = orig_curr
            pricing_is_estimate = False
    else:
        base_amount = orig_base
        taxes_amount = orig_tax
        provider_fee_amount = orig_prov_fee
        platform_fee_amount = orig_platform_fee
        discount_out = orig_disc
        total_amount = orig_total
        final_curr = orig_curr
        pricing_is_estimate = False

    return {
        "base_amount": base_amount,
        "taxes_amount": taxes_amount,
        "provider_fee_amount": provider_fee_amount,
        "platform_fee_amount": platform_fee_amount,
        "discount_amount": discount_out,
        "total_amount": total_amount,
        "currency_code": final_curr,
        "original_provider_amount": orig_total,
        "original_provider_currency": orig_curr,
        "fx_rate_used": fx_rate_used,
        "fx_rate_source": fx_source,
        "fx_rate_timestamp": fx_ts,
        "pricing_is_estimate": pricing_is_estimate,
    }


def evaluate_cancellation_eligibility(order: Order) -> dict[str, Any]:
    """Compute honest refund eligibility from order status, cancellation policy & travel dates."""
    if order.payment_status not in {"paid", "authorized", "partially_refunded"}:
        return {
            "eligibility_status": "non_refundable",
            "eligible_refund_amount": Decimal("0.00"),
            "refund_type": "none",
            "policy_note": "No captured payment exists to refund.",
        }

    remaining_refundable = round_money(max(Decimal("0.00"), order.total_amount - order.refunded_amount))
    if remaining_refundable <= Decimal("0.00"):
        return {
            "eligibility_status": "non_refundable",
            "eligible_refund_amount": Decimal("0.00"),
            "refund_type": "none",
            "policy_note": "Order has already been refunded in full.",
        }

    # If external booking failed AFTER payment succeeded, customer is always eligible for a full recovery refund
    if order.booking_status == "booking_failed":
        return {
            "eligibility_status": "eligible_full",
            "eligible_refund_amount": remaining_refundable,
            "refund_type": "full",
            "policy_note": (
                "Full recovery refund eligible because downstream provider reservation confirmation failed."
            ),
        }

    if not order.is_refundable:
        return {
            "eligibility_status": "provider_review_required",
            "eligible_refund_amount": Decimal("0.00"),
            "refund_type": "none",
            "policy_note": order.cancellation_policy or "Listing marked non-refundable by supplier terms; requires provider/admin review.",
        }

    today = datetime.now(timezone.utc).date()
    if isinstance(order.travel_start_date, date):
        days_until = (order.travel_start_date - today).days
        if days_until >= 2:
            # Provider & gateway processing fees may be excluded on voluntary cancellation; base+tax refundable
            refundable = round_money(max(Decimal("0.00"), remaining_refundable - order.platform_fee_amount))
            rtype = "full" if refundable == remaining_refundable else "partial"
            elig = "eligible_full" if rtype == "full" else "eligible_partial"
            return {
                "eligibility_status": elig,
                "eligible_refund_amount": refundable,
                "refund_type": rtype,
                "policy_note": "Eligible under >=48h advance cancellation terms; timeline depends on payment gateway settlement (5-10 business days).",
            }
        # Within 48 hours of departure: partial refund subject to supplier terms
        partial = round_money(remaining_refundable * Decimal("0.50"))
        return {
            "eligibility_status": "eligible_partial",
            "eligible_refund_amount": partial,
            "refund_type": "partial",
            "policy_note": "Within 48 hours of travel start; 50% partial refund eligibility per cancellation policy.",
        }

    return {
        "eligibility_status": "eligible_full",
        "eligible_refund_amount": remaining_refundable,
        "refund_type": "full",
        "policy_note": "Eligible for refund request subject to supplier and gateway settlement timelines.",
    }


def create_or_update_invoice_for_order(
    *,
    order: Order,
    payment: Payment | None,
    user: User,
    service_title: str,
    existing_invoice: InvoiceRecord | None = None,
) -> InvoiceRecord:
    """Create a truthful Payment Receipt or Tax Invoice (never fabricating tax IDs)."""
    settings = get_settings()
    has_tax_reg = bool(settings.BUSINESS_TAX_ID.strip())
    doc_type = "tax_invoice" if has_tax_reg else "payment_receipt"
    prefix = "TRP-INV" if has_tax_reg else "TRP-RCT"
    customer_name = (
        user.profile.full_name
        if getattr(user, "profile", None) and user.profile.full_name
        else user.email
    )
    tx_ref = payment.gateway_payment_id or payment.gateway_order_id or payment.gateway_session_id if payment else None

    if existing_invoice:
        existing_invoice.payment_status = order.payment_status
        existing_invoice.transaction_reference = tx_ref
        return existing_invoice

    return InvoiceRecord(
        order_id=order.id,
        user_id=order.user_id,
        invoice_number=f"{prefix}-{order.order_number.replace('TRP-ORD-', '')}-{uuid.uuid4().hex[:4].upper()}",
        document_type=doc_type,
        issuer_legal_name=settings.BUSINESS_LEGAL_NAME,
        issuer_tax_id=settings.BUSINESS_TAX_ID.strip() or None,
        merchant_of_record=order.merchant_of_record,
        customer_name=customer_name,
        customer_email=user.email,
        service_description=service_title[:400],
        provider_name=order.provider_name,
        base_amount=order.base_amount,
        tax_amount=order.taxes_amount,
        fee_amount=round_money(order.provider_fee_amount + order.platform_fee_amount),
        discount_amount=order.discount_amount,
        total_amount=order.total_amount,
        currency_code=order.currency_code,
        payment_status=order.payment_status,
        transaction_reference=tx_ref,
        issued_at=datetime.now(timezone.utc),
    )


def render_invoice_html(inv: InvoiceRecord) -> str:
    heading = "Tax Invoice" if inv.document_type == "tax_invoice" else "Payment Receipt"
    tax_line = (
        f"<p><strong>Tax Registration ID:</strong> {inv.issuer_tax_id}</p>"
        if inv.issuer_tax_id
        else "<p><em>Document Notice: Payment Receipt only (not a statutory tax invoice; supplier/merchant tax rules apply).</em></p>"
    )
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>{heading} {inv.invoice_number}</title>
  <style>
    body {{ font-family: Arial, sans-serif; color: #0f172a; max-width: 720px; margin: 32px auto; padding: 24px; border: 1px solid #cbd5e1; }}
    h1 {{ color: #102B26; margin-bottom: 4px; }}
    .meta {{ font-size: 13px; color: #475569; margin-bottom: 20px; }}
    table {{ width: 100%; border-collapse: collapse; margin-top: 16px; }}
    th, td {{ text-align: left; padding: 8px; border-bottom: 1px solid #e2e8f0; font-size: 14px; }}
    .total {{ font-weight: bold; font-size: 16px; color: #102B26; }}
  </style>
</head>
<body>
  <h1>{heading} — {inv.invoice_number}</h1>
  <div class="meta">
    <p><strong>Issued By:</strong> {inv.issuer_legal_name}</p>
    <p><strong>Merchant / Fulfilment Party:</strong> {inv.merchant_of_record}</p>
    {tax_line}
    <p><strong>Customer:</strong> {inv.customer_name} ({inv.customer_email})</p>
    <p><strong>Issued At (UTC):</strong> {inv.issued_at.isoformat()}</p>
    <p><strong>Payment Status:</strong> {inv.payment_status} | <strong>Transaction Ref:</strong> {inv.transaction_reference or 'N/A'}</p>
  </div>
  <table>
    <tr><th>Description</th><th>Amount ({inv.currency_code})</th></tr>
    <tr><td>{inv.service_description} ({inv.provider_name}) — Base</td><td>{inv.base_amount:.2f}</td></tr>
    <tr><td>Taxes</td><td>{inv.tax_amount:.2f}</td></tr>
    <tr><td>Provider &amp; Platform Fees</td><td>{inv.fee_amount:.2f}</td></tr>
    <tr><td>Discounts</td><td>-{inv.discount_amount:.2f}</td></tr>
    <tr class="total"><td>Total Payable / Paid</td><td>{inv.currency_code} {inv.total_amount:.2f}</td></tr>
  </table>
</body>
</html>"""
