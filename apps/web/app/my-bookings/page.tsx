"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  BookMarked,
  Calendar,
  CreditCard,
  Download,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import type { RefundRecordOut, UnifiedBookingItem } from "@tripora/shared-types";
import { api, API_BASE_URL } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";

interface OverviewResponse {
  bookings: UnifiedBookingItem[];
  refunds: RefundRecordOut[];
  cancellations: Array<{
    id: string;
    order_id: string;
    booking_record_id: string;
    status: string;
    eligibility_status: string;
    eligible_refund_amount: number;
    currency_code: string;
    reason: string;
    review_note?: string | null;
    created_at: string;
  }>;
  history: Array<{
    booking_record_id: string;
    from_status?: string | null;
    to_status: string;
    actor_type: string;
    note?: string | null;
    created_at: string;
  }>;
}

const FILTER_TABS = [
  { id: "all", label: "All Bookings" },
  { id: "upcoming", label: "Upcoming" },
  { id: "pending", label: "Pending / Unconfirmed" },
  { id: "past", label: "Past" },
  { id: "cancelled", label: "Cancelled" },
  { id: "failed", label: "Payment Failures" },
  { id: "refunds", label: "Refund History" },
] as const;

export default function MyBookingsPage() {
  const { user, loading: authLoading } = useAuth();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<(typeof FILTER_TABS)[number]["id"]>("all");
  const [selectedBooking, setSelectedBooking] = useState<UnifiedBookingItem | null>(null);
  const [cancelTarget, setCancelTarget] = useState<UnifiedBookingItem | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["my-bookings-unified"],
    queryFn: () => api.get<OverviewResponse>("/my-bookings/overview"),
    enabled: Boolean(user),
  });

  const filteredBookings = useMemo(() => {
    const rows = data?.bookings ?? [];
    const todayIso = new Date().toISOString().slice(0, 10);
    return rows.filter((b) => {
      const pSt = b.order?.payment_status;
      const bSt = b.order?.booking_status || b.status;
      if (tab === "upcoming") {
        return (!b.check_in_date || b.check_in_date >= todayIso) && bSt !== "cancelled";
      }
      if (tab === "past") {
        return Boolean(b.check_out_date && b.check_out_date < todayIso);
      }
      if (tab === "pending") {
        return [
          "redirected_to_provider",
          "pending_payment",
          "booking_pending",
          "cancellation_requested",
        ].includes(bSt);
      }
      if (tab === "cancelled") {
        return ["cancelled", "cancellation_requested", "refunded"].includes(bSt);
      }
      if (tab === "failed") {
        return pSt === "failed" || bSt === "payment_failed" || bSt === "booking_failed";
      }
      return true;
    });
  }, [data?.bookings, tab]);

  const handleRequestCancellation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget || cancelReason.trim().length < 5) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await api.post<{
        booking_status: string;
        eligibility?: { policy_note?: string };
      }>(`/bookings/${cancelTarget.id}/cancel`, {
        reason: cancelReason.trim(),
        request_refund: true,
      });
      setFeedback(
        `Cancellation recorded (${res.booking_status}). ${res.eligibility?.policy_note || ""}`
      );
      setCancelTarget(null);
      setCancelReason("");
      await queryClient.invalidateQueries({ queryKey: ["my-bookings-unified"] });
    } catch (err: unknown) {
      setFeedback(err instanceof Error ? err.message : "Could not submit cancellation request.");
    } finally {
      setBusy(false);
    }
  };

  if (authLoading) {
    return <div className="p-12 text-center text-[#A8B8B0]">Loading your bookings...</div>;
  }

  if (!user) {
    return (
      <div className="flex min-h-screen flex-col bg-[#071411] text-[#F5F3EC]">
        <SiteHeader />
        <main id="main-content" className="flex-1 mx-auto max-w-xl px-4 py-20 text-center space-y-4">
          <h1 className="font-heading text-2xl font-bold">Sign in to view My Bookings &amp; Receipts</h1>
          <Link
            href="/login?next=/my-bookings"
            className="inline-block rounded-full bg-[#E9B86A] px-6 py-2.5 text-sm font-semibold text-[#071411]"
          >
            Sign In
          </Link>
        </main>
        <SiteFooter />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#071411] text-[#F5F3EC]">
      <SiteHeader />
      <main
        id="main-content"
        className="flex-1 mx-auto w-full max-w-[1360px] px-4 py-10 sm:px-6 lg:px-8 space-y-8"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#E9B86A]">
              <BookMarked className="h-3.5 w-3.5" aria-hidden="true" />
              Orders, Payments, Refunds &amp; Partner Referrals
            </span>
            <h1 className="mt-1 font-heading text-3xl font-bold">My Bookings &amp; Receipts</h1>
            <p className="mt-1 text-xs text-[#A8B8B0]">
              Track upcoming travel reservations, verified payment receipts, cancellation requests, and refund timelines.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/bookings"
              className="rounded-full border border-[#F5F3EC]/20 px-4 py-2 text-xs font-medium text-[#F5F3EC] hover:border-[#E9B86A]"
            >
              Record External Reservation
            </Link>
            <Link
              href="/stays"
              className="rounded-full bg-[#E9B86A] px-4 py-2 text-xs font-semibold text-[#071411]"
            >
              Discover Services
            </Link>
          </div>
        </div>

        {feedback && (
          <div className="rounded-xl border border-[#1D7162] bg-[#102B26] px-4 py-3 text-xs text-[#F5F3EC]">
            {feedback}
          </div>
        )}

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[#F5F3EC]/10 pb-3 text-xs">
          {FILTER_TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-full px-3.5 py-1.5 font-medium transition-colors ${
                tab === item.id
                  ? "bg-[#E9B86A] text-[#071411]"
                  : "border border-[#F5F3EC]/15 text-[#A8B8B0] hover:text-[#F5F3EC]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab === "refunds" ? (
          <section className="space-y-4">
            <h2 className="font-heading text-lg font-semibold">Refund History</h2>
            {(data?.refunds ?? []).length === 0 ? (
              <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-8 text-center text-sm text-[#A8B8B0]">
                No refund requests or settlements recorded yet.
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {data?.refunds.map((rf) => (
                  <article
                    key={rf.id}
                    className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-5 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold uppercase text-[#E9B86A]">
                        {rf.refund_type} refund · {rf.payment_gateway}
                      </span>
                      <span className="rounded-full bg-[#173B55] px-2.5 py-0.5 text-[10px] font-medium text-sky-100">
                        {rf.status}
                      </span>
                    </div>
                    <p className="text-base font-bold text-[#F5F3EC]">
                      {rf.currency_code} {rf.amount.toFixed(2)}
                    </p>
                    {rf.reason && <p className="text-[#A8B8B0]">Reason: {rf.reason}</p>}
                    {rf.gateway_refund_id && (
                      <p className="text-[11px] text-[#A8B8B0]">
                        Gateway Refund Ref: <code className="text-[#F5F3EC]">{rf.gateway_refund_id}</code>
                      </p>
                    )}
                    {rf.failure_message && <p className="text-red-300">{rf.failure_message}</p>}
                  </article>
                ))}
              </div>
            )}
          </section>
        ) : isLoading ? (
          <div className="grid gap-4 md:grid-cols-2">
            {[1, 2].map((n) => (
              <div key={n} className="h-48 rounded-2xl bg-[#0b1f1a] animate-pulse" />
            ))}
          </div>
        ) : filteredBookings.length === 0 ? (
          <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-10 text-center space-y-3">
            <p className="text-sm text-[#A8B8B0]">No bookings match this filter.</p>
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {filteredBookings.map((b) => {
              const ord = b.order;
              const bookingStatusLabel = (ord?.booking_status || b.status).replace(/_/g, " ");
              const paymentStatusLabel = (ord?.payment_status || "external_or_unpaid").replace(/_/g, " ");
              const amtDisplay = ord
                ? `${ord.breakdown.currency_code} ${ord.breakdown.total_amount.toFixed(2)}`
                : b.amount != null
                  ? `${b.currency_code} ${b.amount.toFixed(2)}`
                  : "Rate via partner";

              return (
                <article
                  key={b.id}
                  className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#E9B86A]">
                        {b.service_category.replace(/_/g, " ")} · {b.provider_name}
                        {b.booking_reference ? ` · ${b.booking_reference}` : ""}
                      </p>
                      <h2 className="mt-0.5 font-heading text-lg font-bold text-[#F5F3EC]">
                        {b.title}
                      </h2>
                      {b.destination_name && (
                        <p className="text-xs text-[#A8B8B0]">Destination: {b.destination_name}</p>
                      )}
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span className="rounded-full bg-[#102B26] border border-[#F5F3EC]/15 px-2.5 py-0.5 text-[10px] font-medium capitalize text-[#F5F3EC]">
                        Booking: {bookingStatusLabel}
                      </span>
                      {ord && (
                        <span className="rounded-full bg-[#173B55] px-2.5 py-0.5 text-[10px] font-medium capitalize text-sky-100">
                          Payment: {paymentStatusLabel}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-[#A8B8B0]">
                    <span className="inline-flex items-center gap-1 text-[#F5F3EC] font-semibold">
                      <CreditCard className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
                      {amtDisplay}
                    </span>
                    {b.check_in_date && (
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
                        {b.check_in_date}
                        {b.check_out_date ? ` → ${b.check_out_date}` : ""}
                      </span>
                    )}
                    {(ord?.provider_booking_reference || b.confirmation_reference_masked) && (
                      <span>
                        Conf Ref:{" "}
                        <code className="text-[#F5F3EC]">
                          {ord?.provider_booking_reference || b.confirmation_reference_masked}
                        </code>
                      </span>
                    )}
                  </div>

                  {ord?.booking_status === "booking_failed" && (
                    <p className="flex items-start gap-2 rounded-xl border border-amber-400/35 bg-amber-950/40 p-3 text-[11px] text-amber-100">
                      <AlertCircle className="h-4 w-4 shrink-0 text-amber-300" />
                      Payment succeeded, but external supplier confirmation failed. Recovery refund status:{" "}
                      <strong className="ml-1">{ord.payment_status}</strong>.
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F5F3EC]/10 pt-3 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedBooking(b)}
                        className="rounded-lg border border-[#F5F3EC]/20 px-3 py-1.5 text-[#F5F3EC] hover:border-[#E9B86A]"
                      >
                        Booking Details
                      </button>

                      {b.invoice && (
                        <a
                          href={`${API_BASE_URL}/invoices/${b.invoice.id}/download`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-[#1D7162] px-3 py-1.5 font-medium text-[#F5F3EC] hover:bg-[#238775]"
                        >
                          <Download className="h-3 w-3" aria-hidden="true" />
                          {b.invoice.document_type === "tax_invoice" ? "Tax Invoice" : "Receipt"}
                        </a>
                      )}

                      {b.fulfilment_mode === "direct_checkout" &&
                        ord &&
                        ["unpaid", "failed", "pending"].includes(ord.payment_status) && (
                          <Link
                            href={`/checkout/${b.id}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#E9B86A] px-3 py-1.5 font-semibold text-[#071411]"
                          >
                            <RefreshCw className="h-3 w-3" /> Complete / Retry Checkout
                          </Link>
                        )}
                    </div>

                    <div className="flex items-center gap-2">
                      {b.redirect_url && (
                        <a
                          href={b.redirect_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#E9B86A] hover:underline"
                        >
                          Provider <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                      {b.status !== "cancelled" && b.status !== "cancellation_requested" && (
                        <button
                          type="button"
                          onClick={() => setCancelTarget(b)}
                          className="inline-flex items-center gap-1 text-red-300 hover:underline"
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" /> Cancel
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Booking Details Modal */}
        <Modal
          open={Boolean(selectedBooking)}
          onClose={() => setSelectedBooking(null)}
          title={selectedBooking ? `Booking Details — ${selectedBooking.title}` : "Booking Details"}
        >
          {selectedBooking && (
            <div className="space-y-3 text-xs text-[#A8B8B0]">
              <p>
                <strong className="text-[#F5F3EC]">Reference:</strong>{" "}
                {selectedBooking.booking_reference || selectedBooking.id}
              </p>
              <p>
                <strong className="text-[#F5F3EC]">Provider:</strong> {selectedBooking.provider_name}
              </p>
              <p>
                <strong className="text-[#F5F3EC]">Fulfilment Mode:</strong>{" "}
                {selectedBooking.fulfilment_mode || "external_referral"}
              </p>
              {selectedBooking.provider_support_contact && (
                <p>
                  <strong className="text-[#F5F3EC]">Verified Provider Contact:</strong>{" "}
                  {selectedBooking.provider_support_contact}
                </p>
              )}
              {selectedBooking.cancellation_eligibility && (
                <div className="rounded-xl bg-[#071411] p-3 border border-[#F5F3EC]/10 space-y-1">
                  <p className="font-semibold text-[#F5F3EC]">Cancellation &amp; Refund Eligibility</p>
                  <p>Status: {selectedBooking.cancellation_eligibility.eligibility_status}</p>
                  <p>
                    Estimated Eligible Refund: {selectedBooking.currency_code}{" "}
                    {selectedBooking.cancellation_eligibility.eligible_refund_amount.toFixed(2)}
                  </p>
                  <p>{selectedBooking.cancellation_eligibility.policy_note}</p>
                </div>
              )}
              {selectedBooking.order && (
                <div className="rounded-xl bg-[#071411] p-3 border border-[#F5F3EC]/10 space-y-1">
                  <p className="font-semibold text-[#F5F3EC]">
                    Order {selectedBooking.order.order_number}
                  </p>
                  <p>Payment Status: {selectedBooking.order.payment_status}</p>
                  <p>Booking Confirmation Status: {selectedBooking.order.booking_status}</p>
                  <p>
                    Refunded: {selectedBooking.order.breakdown.currency_code}{" "}
                    {selectedBooking.order.breakdown.refunded_amount.toFixed(2)}
                  </p>
                </div>
              )}
              <div className="rounded-xl bg-[#102B26] p-3 flex items-center gap-2 text-[#F5F3EC]">
                <ShieldCheck className="h-4 w-4 text-[#E9B86A]" />
                Tripora never fabricates confirmation references or card records.
              </div>
            </div>
          )}
        </Modal>

        {/* Cancellation Modal */}
        <Modal
          open={Boolean(cancelTarget)}
          onClose={() => setCancelTarget(null)}
          title={cancelTarget ? `Request Cancellation — ${cancelTarget.title}` : "Cancel Booking"}
        >
          {cancelTarget && (
            <form onSubmit={handleRequestCancellation} className="space-y-4 text-xs">
              {cancelTarget.cancellation_eligibility ? (
                <div className="rounded-xl bg-[#071411] p-3 text-[#A8B8B0] space-y-1">
                  <p className="font-semibold text-[#F5F3EC]">
                    Policy Evaluation: {cancelTarget.cancellation_eligibility.eligibility_status}
                  </p>
                  <p>{cancelTarget.cancellation_eligibility.policy_note}</p>
                </div>
              ) : (
                <p className="text-[#A8B8B0]">
                  Submitting cancellation marks your Tripora record as cancelled / cancellation requested. If you paid directly on an external partner site, please also cancel directly on that provider&apos;s portal.
                </p>
              )}
              <div>
                <label htmlFor="cancel-reason" className="block text-[#A8B8B0] mb-1">
                  Reason for Cancellation
                </label>
                <textarea
                  id="cancel-reason"
                  required
                  minLength={5}
                  rows={3}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Schedule changed / alternative travel dates..."
                  className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-[#F5F3EC]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="secondary" onClick={() => setCancelTarget(null)}>
                  Keep Booking
                </Button>
                <Button type="submit" disabled={busy}>
                  {busy ? "Submitting..." : "Submit Cancellation Request"}
                </Button>
              </div>
            </form>
          )}
        </Modal>
      </main>
      <SiteFooter />
    </div>
  );
}
