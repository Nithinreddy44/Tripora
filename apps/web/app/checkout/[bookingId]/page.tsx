"use client";

import React, { use, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  CreditCard,
  Info,
  Lock,
  RefreshCw,
  ShieldCheck,
  Users,
} from "lucide-react";
import type { CheckoutContextResponse } from "@tripora/shared-types";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { Button } from "@/components/ui/Button";

export default function CheckoutPage({
  params,
}: {
  params: Promise<{ bookingId: string }>;
}) {
  const { bookingId } = use(params);
  const searchParams = useSearchParams();
  const returnStatus = searchParams.get("status");
  const { user, loading: authLoading } = useAuth();
  const queryClient = useQueryClient();

  const [selectedGateway, setSelectedGateway] = useState<"stripe" | "razorpay">("stripe");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["checkout-booking", bookingId],
    queryFn: () => api.get<CheckoutContextResponse>(`/checkout/booking/${bookingId}`),
    enabled: Boolean(user && bookingId),
  });

  // Automatically pick a configured gateway if available
  useEffect(() => {
    if (!data?.gateways) return;
    const configured = data.gateways.find((g) => g.configured);
    if (configured && (configured.provider_key === "stripe" || configured.provider_key === "razorpay")) {
      setSelectedGateway(configured.provider_key);
    }
  }, [data?.gateways]);

  // If returned from provider callback URL, trigger server-side payment verification (never trust URL params alone)
  const latestPayment = data?.payments?.[0];
  useEffect(() => {
    if (returnStatus !== "verifying" || !latestPayment || latestPayment.status === "paid") return;
    let active = true;
    void api
      .post(`/payments/${latestPayment.id}/verify`, {
        gateway_session_id: latestPayment.gateway_session_id,
        gateway_order_id: latestPayment.gateway_order_id,
        gateway_payment_id: latestPayment.gateway_payment_id,
      })
      .then(async () => {
        if (!active) return;
        setActionNotice("Payment status verified directly with the payment gateway.");
        await queryClient.invalidateQueries({ queryKey: ["checkout-booking", bookingId] });
      })
      .catch((err: unknown) => {
        if (!active) return;
        setActionError(err instanceof Error ? err.message : "Could not verify payment with gateway.");
      });
    return () => {
      active = false;
    };
  }, [returnStatus, latestPayment, bookingId, queryClient]);

  const handleLaunchCheckout = async () => {
    setActionError(null);
    setActionNotice(null);
    if (!termsAccepted) {
      setActionError("Please review and accept the cancellation policy & terms before continuing.");
      return;
    }
    setActionBusy(true);
    try {
      const res = await api.post<{
        order: { id: string; order_number: string };
        payment: { id: string; status: string; checkout_url?: string | null; failure_message?: string | null };
      }>("/checkout", {
        booking_id: bookingId,
        payment_gateway: selectedGateway,
        terms_accepted: termsAccepted,
      });
      await queryClient.invalidateQueries({ queryKey: ["checkout-booking", bookingId] });
      if (res.payment.checkout_url) {
        window.location.href = res.payment.checkout_url;
      } else {
        setActionNotice(
          `Gateway session initialized (${res.order.order_number}). Complete checkout on the configured provider URL.`
        );
      }
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "Unable to start checkout.");
    } finally {
      setActionBusy(false);
    }
  };

  const handleRetryCheckout = async () => {
    if (!data?.order) return;
    setActionError(null);
    setActionBusy(true);
    try {
      const res = await api.post<{
        payment: { checkout_url?: string | null };
      }>(`/checkout/${data.order.id}/retry`, {
        payment_gateway: selectedGateway,
        terms_accepted: true,
      });
      await queryClient.invalidateQueries({ queryKey: ["checkout-booking", bookingId] });
      if (res.payment.checkout_url) {
        window.location.href = res.payment.checkout_url;
      }
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "Retry failed.");
    } finally {
      setActionBusy(false);
    }
  };

  if (authLoading) {
    return <div className="p-12 text-center text-[#A8B8B0]">Verifying secure session...</div>;
  }

  if (!user) {
    return (
      <div className="flex min-h-screen flex-col bg-[#071411] text-[#F5F3EC]">
        <SiteHeader />
        <main id="main-content" className="flex-1 mx-auto max-w-xl px-4 py-20 text-center space-y-4">
          <Lock className="mx-auto h-10 w-10 text-[#E9B86A]" aria-hidden="true" />
          <h1 className="font-heading text-2xl font-bold">Sign in to access Tripora Checkout</h1>
          <p className="text-sm text-[#A8B8B0]">
            Checkout sessions are strictly tied to your authenticated customer account and order ownership.
          </p>
          <Link
            href={`/login?next=/checkout/${bookingId}`}
            className="inline-block rounded-full bg-[#E9B86A] px-6 py-2.5 text-sm font-semibold text-[#071411]"
          >
            Sign In to Continue
          </Link>
        </main>
        <SiteFooter />
      </div>
    );
  }

  const order = data?.order;
  const activeGateway = data?.gateways.find((g) => g.provider_key === selectedGateway);

  return (
    <div className="flex min-h-screen flex-col bg-[#071411] text-[#F5F3EC]">
      <SiteHeader />
      <main
        id="main-content"
        className="flex-1 mx-auto w-full max-w-[1160px] px-4 py-10 sm:px-6 lg:px-8 space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#F5F3EC]/10 pb-4">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#E9B86A]">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Secure Server-Calculated Checkout
            </span>
            <h1 className="mt-1 font-heading text-2xl sm:text-3xl font-bold">
              Review &amp; Complete Booking Payment
            </h1>
          </div>
          <Link
            href="/my-bookings"
            className="rounded-full border border-[#F5F3EC]/20 px-4 py-2 text-xs text-[#A8B8B0] hover:text-[#F5F3EC]"
          >
            Back to My Bookings
          </Link>
        </div>

        {isLoading && (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7 h-72 rounded-2xl bg-[#0b1f1a] animate-pulse" />
            <div className="lg:col-span-5 h-72 rounded-2xl bg-[#0b1f1a] animate-pulse" />
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-red-500/40 bg-red-950/40 p-6 text-sm text-red-200">
            Could not load checkout record. Confirm the booking belongs to your account.
          </div>
        )}

        {data && !data.eligible_for_checkout && (
          <div className="rounded-2xl border border-[#E9B86A]/45 bg-[#102B26] p-6 space-y-3">
            <div className="flex items-start gap-3">
              <Info className="h-5 w-5 text-[#E9B86A] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <h2 className="font-heading text-lg font-semibold text-[#F5F3EC]">
                  Tripora Checkout Unavailable for External Referral
                </h2>
                <p className="text-sm text-[#A8B8B0]">{data.ineligible_reason}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-3 pt-2">
              {data.booking.redirect_url && (
                <a
                  href={data.booking.redirect_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#E9B86A] px-5 py-2 text-xs font-semibold text-[#071411]"
                >
                  Open External Partner Booking Site <ArrowRight className="h-3.5 w-3.5" />
                </a>
              )}
              <Link
                href="/my-bookings"
                className="rounded-full border border-[#F5F3EC]/20 px-5 py-2 text-xs text-[#F5F3EC]"
              >
                Return to My Bookings
              </Link>
            </div>
          </div>
        )}

        {data && data.eligible_for_checkout && order && (
          <div className="grid gap-6 lg:grid-cols-12 items-start">
            {/* Left column: Booking Details, Gateway Selection & Terms */}
            <section className="lg:col-span-7 space-y-5">
              {/* Status Alerts */}
              {returnStatus === "cancelled" && (
                <div className="rounded-2xl border border-amber-400/40 bg-amber-950/40 p-4 text-xs text-amber-100 flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0" />
                  Gateway checkout was cancelled before completion. No payment was captured. You may retry safely below.
                </div>
              )}

              {order.payment_status === "paid" && (
                <div className="rounded-2xl border border-emerald-400/40 bg-emerald-950/40 p-5 space-y-2">
                  <p className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-200">
                    <CheckCircle2 className="h-4 w-4" />
                    Payment Verified ({order.breakdown.currency_code} {order.breakdown.total_amount.toFixed(2)})
                  </p>
                  <p className="text-xs text-[#A8B8B0]">
                    Booking Confirmation Status:{" "}
                    <strong className="text-[#F5F3EC] uppercase">{order.booking_status.replace(/_/g, " ")}</strong>
                    {order.provider_booking_reference
                      ? ` · Provider Ref: ${order.provider_booking_reference}`
                      : " — Final supplier confirmation is tracked independently from payment."}
                  </p>
                  <Link
                    href="/my-bookings"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#E9B86A] underline"
                  >
                    View Booking Details &amp; Receipt in My Bookings →
                  </Link>
                </div>
              )}

              {order.status === "payment_failed" && (
                <div className="rounded-2xl border border-red-400/40 bg-red-950/40 p-4 space-y-2 text-xs text-red-100">
                  <p className="font-semibold">Previous payment attempt did not succeed</p>
                  <p>{order.failure_reason || "Gateway declined or timed out."}</p>
                  <Button type="button" onClick={() => void handleRetryCheckout()} disabled={actionBusy}>
                    <RefreshCw className="h-3.5 w-3.5" /> Retry Checkout Safely
                  </Button>
                </div>
              )}

              {/* Service Summary Card */}
              <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#E9B86A]">
                      {order.service_category.replace(/_/g, " ")} · Order {order.order_number}
                    </p>
                    <h2 className="mt-1 font-heading text-xl font-bold text-[#F5F3EC]">
                      {data.booking.title}
                    </h2>
                    <p className="text-xs text-[#A8B8B0]">
                      Provider: <strong className="text-[#F5F3EC]">{order.provider_name}</strong>
                      {order.destination_name ? ` · ${order.destination_name}` : ""}
                    </p>
                  </div>
                  <span className="rounded-full bg-[#173B55] px-3 py-1 text-[11px] font-medium text-sky-100">
                    {order.status.replace(/_/g, " ")}
                  </span>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 rounded-xl bg-[#071411]/80 p-4 text-xs text-[#A8B8B0]">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
                    <span>
                      Dates:{" "}
                      <strong className="text-[#F5F3EC]">
                        {order.travel_start_date || "Flexible"}
                        {order.travel_end_date ? ` → ${order.travel_end_date}` : ""}
                      </strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
                    <span>
                      Travelers: <strong className="text-[#F5F3EC]">{order.travelers_count}</strong>
                    </span>
                  </div>
                </div>

                <div className="rounded-xl border border-[#F5F3EC]/10 bg-[#102B26]/60 p-4 text-xs space-y-1.5">
                  <p className="font-semibold text-[#F5F3EC]">Fulfilment &amp; Merchant Disclosure</p>
                  <p className="text-[#A8B8B0]">
                    Merchant / Fulfilment Party: <strong className="text-[#F5F3EC]">{order.merchant_of_record}</strong>
                  </p>
                  <p className="text-[#A8B8B0]">
                    Cancellation Policy:{" "}
                    <span className="text-[#F5F3EC]">{order.cancellation_policy || "Standard supplier terms apply."}</span>
                  </p>
                </div>
              </div>

              {/* Payment Gateway Selection */}
              {order.payment_status !== "paid" && (
                <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-heading text-base font-semibold flex items-center gap-2">
                      <CreditCard className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
                      Select Authorized Payment Gateway
                    </h2>
                    <span className="text-[11px] text-[#A8B8B0]">Hosted checkout · No card data stored on Tripora</span>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    {data.gateways.map((gw) => {
                      const isSel = selectedGateway === gw.provider_key;
                      return (
                        <label
                          key={gw.provider_key}
                          className={`cursor-pointer rounded-xl border p-4 text-xs space-y-1.5 transition-colors ${
                            isSel
                              ? "border-[#E9B86A] bg-[#102B26]"
                              : "border-[#F5F3EC]/12 bg-[#071411] hover:border-[#F5F3EC]/30"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="flex items-center gap-2 font-semibold text-[#F5F3EC]">
                              <input
                                type="radio"
                                name="payment-gateway"
                                value={gw.provider_key}
                                checked={isSel}
                                onChange={() => setSelectedGateway(gw.provider_key as "stripe" | "razorpay")}
                              />
                              {gw.display_name}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                gw.configured
                                  ? "bg-emerald-950 text-emerald-300"
                                  : "bg-amber-950 text-amber-200"
                              }`}
                            >
                              {gw.configured ? `${gw.environment} ready` : "Unconfigured"}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#A8B8B0]">
                            Currencies: {gw.supported_currencies.join(", ")}
                          </p>
                          <p className="text-[10px] text-[#A8B8B0]/80">{gw.refund_timeline_note}</p>
                        </label>
                      );
                    })}
                  </div>

                  {activeGateway && !activeGateway.configured && (
                    <div className="rounded-xl border border-amber-400/35 bg-amber-950/35 p-3.5 text-xs text-amber-100 space-y-1">
                      <p className="font-semibold">
                        {activeGateway.display_name} is awaiting server-side credentials
                      </p>
                      <p className="text-amber-200/80">
                        Required environment keys: {activeGateway.credentials_required.join(", ")}.{" "}
                        {activeGateway.approval_requirements} Tripora never simulates unconfigured charges.
                      </p>
                    </div>
                  )}

                  <label className="flex items-start gap-2.5 text-xs text-[#A8B8B0] cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={termsAccepted}
                      onChange={(e) => setTermsAccepted(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      I confirm the traveler details, acknowledge that payment verification is separate from supplier reservation confirmation for external inventory, and accept the{" "}
                      <Link href="/terms" className="text-[#E9B86A] underline">
                        Terms &amp; Cancellation Policy
                      </Link>
                      .
                    </span>
                  </label>

                  {actionError && (
                    <p role="alert" className="text-xs text-red-300 bg-red-950/50 rounded-lg p-3">
                      {actionError}
                    </p>
                  )}
                  {actionNotice && (
                    <p className="text-xs text-emerald-300 bg-emerald-950/50 rounded-lg p-3">
                      {actionNotice}
                    </p>
                  )}

                  <Button
                    type="button"
                    disabled={actionBusy || !activeGateway?.configured}
                    onClick={() => void handleLaunchCheckout()}
                    className="w-full"
                  >
                    <Lock className="h-4 w-4" aria-hidden="true" />
                    {actionBusy
                      ? "Creating Secure Gateway Session..."
                      : activeGateway?.configured
                        ? `Pay ${order.breakdown.currency_code} ${order.breakdown.total_amount.toFixed(2)} via ${activeGateway.display_name}`
                        : `${activeGateway?.display_name ?? "Gateway"} Credentials Not Configured`}
                  </Button>
                </div>
              )}
            </section>

            {/* Right column: Server-Calculated Financial Breakdown */}
            <aside className="lg:col-span-5 rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-6 space-y-4">
              <h2 className="font-heading text-lg font-bold">Order Price Breakdown</h2>
              <div className="space-y-2.5 text-xs border-b border-[#F5F3EC]/10 pb-4">
                <div className="flex justify-between">
                  <span className="text-[#A8B8B0]">
                    Base service ({order.travelers_count} traveler{order.travelers_count > 1 ? "s" : ""})
                  </span>
                  <span className="font-medium">
                    {order.breakdown.currency_code} {order.breakdown.base_amount.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#A8B8B0]">Taxes</span>
                  <span>
                    {order.breakdown.currency_code} {order.breakdown.taxes_amount.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#A8B8B0]">Provider Fees</span>
                  <span>
                    {order.breakdown.currency_code} {order.breakdown.provider_fee_amount.toFixed(2)}
                  </span>
                </div>
                {order.breakdown.platform_fee_amount > 0 && (
                  <div className="flex justify-between">
                    <span className="text-[#A8B8B0]">Tripora Platform Service Fee</span>
                    <span>
                      {order.breakdown.currency_code} {order.breakdown.platform_fee_amount.toFixed(2)}
                    </span>
                  </div>
                )}
                {order.breakdown.discount_amount > 0 && (
                  <div className="flex justify-between text-emerald-300">
                    <span>Discounts</span>
                    <span>
                      -{order.breakdown.currency_code} {order.breakdown.discount_amount.toFixed(2)}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-baseline justify-between">
                <span className="text-sm font-semibold">Total Payable</span>
                <span className="font-heading text-2xl font-bold text-[#E9B86A]">
                  {order.breakdown.currency_code} {order.breakdown.total_amount.toFixed(2)}
                </span>
              </div>

              {order.breakdown.original_provider_currency &&
                order.breakdown.original_provider_currency !== order.breakdown.currency_code && (
                  <div className="rounded-xl bg-[#071411] p-3 text-[11px] text-[#A8B8B0] space-y-1">
                    <p>
                      Original provider price:{" "}
                      <strong className="text-[#F5F3EC]">
                        {order.breakdown.original_provider_currency}{" "}
                        {order.breakdown.original_provider_amount?.toFixed(2)}
                      </strong>
                    </p>
                    <p>
                      Conversion estimate via {order.breakdown.fx_rate_source || "FX API"} (Rate:{" "}
                      {order.breakdown.fx_rate_used}). Final card settlement depends on issuer &amp; gateway FX.
                    </p>
                  </div>
                )}

              <p className="text-[11px] text-[#A8B8B0] leading-relaxed">
                All totals are computed exclusively on Tripora&apos;s backend in ISO-4217 currency precision. Client-side price edits are rejected.
              </p>
            </aside>
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
