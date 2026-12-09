"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, RefreshCw, ShieldCheck } from "lucide-react";
import type { OrderSummary, PaymentGatewayStatus, PaymentRecordOut, RefundRecordOut } from "@tripora/shared-types";
import { api, API_BASE_URL } from "@/lib/api";
import { AdminShell } from "@/components/admin/AdminShell";

interface AdminFinancialsResponse {
  metrics: {
    total_orders: number;
    successful_payments: number;
    failed_payments: number;
    pending_transactions: number;
    booking_confirmation_failures: number;
    pending_cancellations: number;
    refunds_total_count: number;
    platform_fee_bps: number;
    platform_revenue_by_currency?: Record<string, number> | null;
  };
  gateways: PaymentGatewayStatus[];
  orders: OrderSummary[];
  payments: PaymentRecordOut[];
  refunds: RefundRecordOut[];
  webhooks: Array<{
    id: string;
    provider: string;
    event_id?: string | null;
    event_type: string;
    signature_valid: boolean;
    processing_status: string;
    error_message?: string | null;
    created_at: string;
  }>;
  reconciliations: Array<{
    id: string;
    payment_id?: string | null;
    payment_gateway: string;
    reconciliation_status: string;
    local_status: string;
    gateway_status?: string | null;
    discrepancy_note?: string | null;
    checked_at: string;
  }>;
}

export default function AdminFinancialsPage() {
  const queryClient = useQueryClient();
  const [gateway, setGateway] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("");
  const [searchQ, setSearchQ] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const queryStr = new URLSearchParams();
  if (gateway) queryStr.set("gateway", gateway);
  if (paymentStatus) queryStr.set("payment_status", paymentStatus);
  if (searchQ.trim()) queryStr.set("q", searchQ.trim());

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-financials", gateway, paymentStatus, searchQ],
    queryFn: () => api.get<AdminFinancialsResponse>(`/admin/financials?${queryStr.toString()}`),
  });

  const handleReconcile = async (paymentId: string) => {
    setNotice(null);
    try {
      const res = await api.post<{ reconciliation_status: string; discrepancy_note?: string | null }>(
        `/admin/financials/payments/${paymentId}/reconcile`,
        {}
      );
      setNotice(`Reconciliation result: ${res.reconciliation_status}${res.discrepancy_note ? ` — ${res.discrepancy_note}` : ""}`);
      await queryClient.invalidateQueries({ queryKey: ["admin-financials"] });
    } catch (err: unknown) {
      setNotice(err instanceof Error ? err.message : "Reconciliation request failed.");
    }
  };

  const handleProcessRefund = async (refundId: string, approve: boolean) => {
    setNotice(null);
    try {
      await api.post(`/admin/financials/refunds/${refundId}/process`, {
        approve,
        review_note: approve ? "Approved by operations administrator" : "Declined per supplier terms",
      });
      setNotice(`Refund ${approve ? "processed via gateway" : "declined"}.`);
      await queryClient.invalidateQueries({ queryKey: ["admin-financials"] });
    } catch (err: unknown) {
      setNotice(err instanceof Error ? err.message : "Refund action failed.");
    }
  };

  return (
    <AdminShell
      title="Financial Operations & Payments"
      subtitle="Monitor transactions, booking confirmation integrity, refunds, webhooks, and gateway reconciliation."
    >
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
          {notice}
        </div>
      )}

      {isLoading ? (
        <div className="h-40 rounded-xl bg-slate-200 animate-pulse" />
      ) : error || !data ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
          Financial operations require `admin:financials:read` permissions.
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Total Orders", value: data.metrics.total_orders },
              { label: "Successful Payments", value: data.metrics.successful_payments },
              { label: "Failed / Pending", value: `${data.metrics.failed_payments} / ${data.metrics.pending_transactions}` },
              { label: "Confirmation Failures / Refunds", value: `${data.metrics.booking_confirmation_failures} / ${data.metrics.refunds_total_count}` },
            ].map((kpi) => (
              <div key={kpi.label} className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">{kpi.value}</p>
              </div>
            ))}
          </div>

          {/* Gateway Capability Status (Zero Secrets) */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-700" />
                Configured Payment Gateways (Server Secrets Protected)
              </h2>
              <a
                href={`${API_BASE_URL}/admin/financials/export`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" /> Export Ledger CSV
              </a>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {data.gateways.map((gw) => (
                <div key={gw.provider_key} className="rounded-lg border border-slate-200 p-4 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <strong className="text-sm text-slate-900">{gw.display_name}</strong>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        gw.configured ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {gw.configured ? `${gw.environment} configured` : "awaiting credentials"}
                    </span>
                  </div>
                  <p className="text-slate-600">
                    Countries: {gw.supported_countries.join(", ")} | Currencies: {gw.supported_currencies.join(", ")}
                  </p>
                  <p className="text-slate-500">
                    Webhook Secret: {gw.webhook_secret_configured ? "Configured" : "Not configured"} · Partial Refunds: {gw.supports_partial_refund ? "Yes" : "No"}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Filters */}
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 text-xs">
            <input
              type="search"
              placeholder="Search order #, provider, or destination"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 min-w-[220px]"
            />
            <select
              aria-label="Filter gateway"
              value={gateway}
              onChange={(e) => setGateway(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5"
            >
              <option value="">All Gateways</option>
              <option value="stripe">Stripe</option>
              <option value="razorpay">Razorpay</option>
            </select>
            <select
              aria-label="Filter payment status"
              value={paymentStatus}
              onChange={(e) => setPaymentStatus(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5"
            >
              <option value="">All Payment Statuses</option>
              <option value="unpaid">Unpaid</option>
              <option value="pending">Pending</option>
              <option value="authorized">Authorized</option>
              <option value="paid">Paid</option>
              <option value="failed">Failed</option>
              <option value="refund_pending">Refund Pending</option>
              <option value="partially_refunded">Partially Refunded</option>
              <option value="refunded">Refunded</option>
            </select>
          </div>

          {/* Orders & Transactions */}
          <section className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
            <div className="border-b border-slate-200 px-5 py-3">
              <h2 className="text-sm font-semibold text-slate-900">Orders &amp; Booking Status</h2>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5">Order</th>
                  <th className="px-4 py-2.5">Provider</th>
                  <th className="px-4 py-2.5">Payment</th>
                  <th className="px-4 py-2.5">Booking</th>
                  <th className="px-4 py-2.5">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.orders.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                      No payment orders match the active filters.
                    </td>
                  </tr>
                ) : (
                  data.orders.map((o) => (
                    <tr key={o.id}>
                      <td className="px-4 py-2.5 font-medium text-slate-900">{o.order_number}</td>
                      <td className="px-4 py-2.5 text-slate-600">{o.provider_name}</td>
                      <td className="px-4 py-2.5">{o.payment_status}</td>
                      <td className="px-4 py-2.5">{o.booking_status}</td>
                      <td className="px-4 py-2.5 font-semibold">
                        {o.breakdown.currency_code} {o.breakdown.total_amount.toFixed(2)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </section>

          {/* Payments & Reconciliation */}
          <section className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
            <div className="border-b border-slate-200 px-5 py-3">
              <h2 className="text-sm font-semibold text-slate-900">Gateway Transactions &amp; Reconciliation</h2>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5">Gateway</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Amount</th>
                  <th className="px-4 py-2.5">Gateway Ref</th>
                  <th className="px-4 py-2.5">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-2.5 uppercase font-medium">{p.payment_gateway}</td>
                    <td className="px-4 py-2.5">{p.status}</td>
                    <td className="px-4 py-2.5">
                      {p.currency_code} {p.amount.toFixed(2)}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px]">
                      {p.gateway_payment_id || p.gateway_order_id || p.gateway_session_id || "—"}
                    </td>
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => void handleReconcile(p.id)}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-[11px] hover:bg-slate-50"
                      >
                        <RefreshCw className="h-3 w-3" /> Reconcile
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* Refunds & Webhook Logs */}
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 text-xs">
              <h2 className="text-sm font-semibold text-slate-900">Refund Requests</h2>
              {data.refunds.length === 0 ? (
                <p className="text-slate-500">No refunds recorded.</p>
              ) : (
                data.refunds.map((rf) => (
                  <div key={rf.id} className="rounded-lg border border-slate-200 p-3 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-slate-900">
                        {rf.currency_code} {rf.amount.toFixed(2)} ({rf.refund_type} · {rf.payment_gateway})
                      </p>
                      <p className="text-slate-500">Status: {rf.status}</p>
                    </div>
                    {rf.status === "requested" && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void handleProcessRefund(rf.id, true)}
                          className="rounded bg-emerald-700 px-2.5 py-1 text-white"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleProcessRefund(rf.id, false)}
                          className="rounded border border-red-300 px-2.5 py-1 text-red-700"
                        >
                          Decline
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 text-xs">
              <h2 className="text-sm font-semibold text-slate-900">Recent Webhook Events</h2>
              {data.webhooks.length === 0 ? (
                <p className="text-slate-500">No webhook events received yet.</p>
              ) : (
                data.webhooks.map((w) => (
                  <div key={w.id} className="rounded-lg border border-slate-200 p-3 space-y-0.5">
                    <div className="flex justify-between">
                      <strong>{w.provider} · {w.event_type}</strong>
                      <span className={w.signature_valid ? "text-emerald-700" : "text-red-700"}>
                        {w.processing_status}
                      </span>
                    </div>
                    {w.error_message && <p className="text-red-600">{w.error_message}</p>}
                  </div>
                ))
              )}
            </section>
          </div>
        </>
      )}
    </AdminShell>
  );
}
