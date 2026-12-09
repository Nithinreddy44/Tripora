"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BookMarked, Plus, ShieldCheck } from "lucide-react";
import type { BookingRecordItem, TripDetail } from "@tripora/shared-types";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { BookingHistoryCard } from "@/components/booking/BookingHistoryCard";

export default function BookingsPage() {
  const { user, loading: authLoading } = useAuth();
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState("");
  const [modalOpen, setModalOpen] = useState(false);

  const [category, setCategory] = useState("accommodation");
  const [providerName, setProviderName] = useState("");
  const [title, setTitle] = useState("");
  const [confRef, setConfRef] = useState("");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const { data } = useQuery({
    queryKey: ["my-bookings", statusFilter],
    queryFn: () =>
      api.get<{ bookings: BookingRecordItem[] }>(
        statusFilter ? `/bookings?status=${encodeURIComponent(statusFilter)}` : "/bookings"
      ),
    enabled: Boolean(user),
  });

  const { data: trips = [] } = useQuery({
    queryKey: ["bookings-my-trips"],
    queryFn: () => api.get<TripDetail[]>("/trips"),
    enabled: Boolean(user),
  });

  const handleRecordManual = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/bookings/manual", {
        service_category: category,
        provider_name: providerName,
        title,
        confirmation_reference: confRef || undefined,
        check_in_date: checkIn || undefined,
        check_out_date: checkOut || undefined,
        amount: amount ? Number(amount) : undefined,
        currency_code: currency,
        pricing_is_estimate: false,
        notes: notes || undefined,
      });
      setModalOpen(false);
      setProviderName("");
      setTitle("");
      setConfRef("");
      setAmount("");
      setNotes("");
      await queryClient.invalidateQueries({ queryKey: ["my-bookings"] });
    } finally {
      setBusy(false);
    }
  };

  const handleAttachTrip = async (
    bookingId: string,
    tripId: string,
    expenseCategory: string,
    confirmed: boolean
  ) => {
    await api.post(`/bookings/${bookingId}/attach-to-trip`, {
      trip_id: tripId,
      expense_category: expenseCategory,
      mark_as_confirmed: confirmed,
    });
    await queryClient.invalidateQueries({ queryKey: ["my-bookings"] });
  };

  const handleMarkStatus = async (bookingId: string, status: string) => {
    await api.patch(`/bookings/${bookingId}`, { status });
    await queryClient.invalidateQueries({ queryKey: ["my-bookings"] });
  };

  const handleDelete = async (bookingId: string) => {
    await api.delete(`/bookings/${bookingId}`);
    await queryClient.invalidateQueries({ queryKey: ["my-bookings"] });
  };

  if (authLoading) {
    return <div className="p-12 text-center text-[#A8B8B0]">Loading bookings...</div>;
  }

  if (!user) {
    return (
      <div className="flex min-h-screen flex-col bg-[#071411] text-[#F5F3EC]">
        <SiteHeader />
        <main id="main-content" className="flex-1 mx-auto max-w-xl px-4 py-20 text-center space-y-4">
          <h1 className="text-2xl font-bold">Sign in to manage booking referrals &amp; records</h1>
          <Link
            href="/login?next=/bookings"
            className="inline-block rounded-full bg-[#E9B86A] px-6 py-2.5 text-sm font-semibold text-[#071411]"
          >
            Sign In
          </Link>
        </main>
        <SiteFooter />
      </div>
    );
  }

  const bookings = data?.bookings ?? [];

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
              Referrals &amp; External Reservations
            </span>
            <h1 className="mt-1 font-heading text-3xl font-bold">My Booking Ledger</h1>
            <p className="mt-1 text-xs text-[#A8B8B0]">
              External provider redirects remain clearly marked as unconfirmed referrals until you
              record your confirmation reference.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/my-bookings"
              className="rounded-full border border-[#E9B86A]/45 px-4 py-2 text-xs font-semibold text-[#E9B86A] hover:bg-[#102B26]"
            >
              Unified My Bookings &amp; Receipts →
            </Link>
            <Button type="button" onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Record External Booking
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b border-[#F5F3EC]/10 pb-3 text-xs">
          {[
            { k: "", l: "All Records" },
            { k: "redirected_to_provider", l: "Redirect Referrals (Unconfirmed)" },
            { k: "user_recorded", l: "User-Recorded" },
            { k: "provider_confirmed", l: "Confirmed" },
          ].map((tab) => (
            <button
              key={tab.k}
              type="button"
              onClick={() => setStatusFilter(tab.k)}
              className={`rounded-lg px-3 py-1.5 font-medium ${
                statusFilter === tab.k
                  ? "bg-[#E9B86A] text-[#071411]"
                  : "text-[#A8B8B0] hover:bg-[#102B26]"
              }`}
            >
              {tab.l}
            </button>
          ))}
        </div>

        {bookings.length === 0 ? (
          <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-12 text-center space-y-3">
            <ShieldCheck className="mx-auto h-6 w-6 text-[#E9B86A]" aria-hidden="true" />
            <p className="text-sm text-[#A8B8B0]">
              No booking redirects or manual reservations recorded yet.
            </p>
            <div className="flex justify-center gap-3 pt-2 text-xs">
              <Link href="/stays" className="rounded-full bg-[#E9B86A] px-4 py-2 font-semibold text-[#071411]">
                Browse Stays
              </Link>
              <Link href="/transport" className="rounded-full border border-[#F5F3EC]/20 px-4 py-2">
                Explore Transport
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {bookings.map((b) => (
              <BookingHistoryCard
                key={b.id}
                booking={b}
                trips={trips}
                onAttachTrip={handleAttachTrip}
                onMarkStatus={handleMarkStatus}
                onDelete={handleDelete}
              />
            ))}
          </div>
        )}

        <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Record External Reservation">
          <form onSubmit={handleRecordManual} className="space-y-3 text-xs text-[#F5F3EC]">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="mb-cat" className="block text-[#A8B8B0] mb-1">
                  Category
                </label>
                <select
                  id="mb-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-[#F5F3EC]"
                >
                  <option value="accommodation">Accommodation</option>
                  <option value="flights">Flight</option>
                  <option value="transportation">Train / Bus / Car</option>
                  <option value="activities">Activity / Tour</option>
                </select>
              </div>
              <div>
                <label htmlFor="mb-prov" className="block text-[#A8B8B0] mb-1">
                  Provider Name
                </label>
                <input
                  id="mb-prov"
                  type="text"
                  required
                  placeholder="e.g. Booking.com / IRCTC"
                  value={providerName}
                  onChange={(e) => setProviderName(e.target.value)}
                  className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-[#F5F3EC]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="mb-title" className="block text-[#A8B8B0] mb-1">
                Reservation Title
              </label>
              <input
                id="mb-title"
                type="text"
                required
                placeholder="e.g. Rameswaram Heritage Stay (2 nights)"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-[#F5F3EC]"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="mb-ref" className="block text-[#A8B8B0] mb-1">
                  Confirmation Ref (optional)
                </label>
                <input
                  id="mb-ref"
                  type="text"
                  value={confRef}
                  onChange={(e) => setConfRef(e.target.value)}
                  className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-[#F5F3EC]"
                />
              </div>
              <div>
                <label htmlFor="mb-amt" className="block text-[#A8B8B0] mb-1">
                  Amount
                </label>
                <input
                  id="mb-amt"
                  type="number"
                  step="0.01"
                  min={0}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-[#F5F3EC]"
                />
              </div>
              <div>
                <label htmlFor="mb-curr" className="block text-[#A8B8B0] mb-1">
                  Currency
                </label>
                <select
                  id="mb-curr"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-[#F5F3EC]"
                >
                  <option value="USD">USD</option>
                  <option value="INR">INR</option>
                  <option value="EUR">EUR</option>
                  <option value="GBP">GBP</option>
                  <option value="JPY">JPY</option>
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="mb-in" className="block text-[#A8B8B0] mb-1">
                  Check-in / Start Date
                </label>
                <input
                  id="mb-in"
                  type="date"
                  value={checkIn}
                  onChange={(e) => setCheckIn(e.target.value)}
                  className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-[#F5F3EC]"
                />
              </div>
              <div>
                <label htmlFor="mb-out" className="block text-[#A8B8B0] mb-1">
                  Check-out / End Date
                </label>
                <input
                  id="mb-out"
                  type="date"
                  value={checkOut}
                  onChange={(e) => setCheckOut(e.target.value)}
                  className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-[#F5F3EC]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="mb-notes" className="block text-[#A8B8B0] mb-1">
                Personal Notes
              </label>
              <textarea
                id="mb-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-[#F5F3EC]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" loading={busy}>
                Save Booking Record
              </Button>
            </div>
          </form>
        </Modal>
      </main>
      <SiteFooter />
    </div>
  );
}
