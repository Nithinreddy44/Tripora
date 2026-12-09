"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Calendar, CheckCircle2, ExternalLink, PlusCircle, Trash2 } from "lucide-react";
import type { BookingRecordItem, TripDetail } from "@tripora/shared-types";

export function BookingHistoryCard({
  booking,
  trips,
  onAttachTrip,
  onMarkStatus,
  onDelete,
}: {
  booking: BookingRecordItem;
  trips: TripDetail[];
  onAttachTrip: (bookingId: string, tripId: string, category: string, confirmed: boolean) => Promise<void>;
  onMarkStatus: (bookingId: string, status: string) => Promise<void>;
  onDelete: (bookingId: string) => Promise<void>;
}) {
  const [selectedTripId, setSelectedTripId] = useState(booking.trip_id || trips[0]?.id || "");
  const effectiveTripId = selectedTripId || booking.trip_id || trips[0]?.id || "";
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const statusLabels: Record<string, { label: string; cls: string }> = {
    search_viewed: { label: "Search Viewed", cls: "bg-slate-800 text-slate-300" },
    redirected_to_provider: {
      label: "Redirected (Unconfirmed)",
      cls: "bg-amber-950/60 text-amber-200 border border-amber-400/35",
    },
    user_recorded: {
      label: "User-Recorded Booking",
      cls: "bg-[#173B55] text-sky-100 border border-sky-400/35",
    },
    provider_confirmed: {
      label: "Provider Confirmed",
      cls: "bg-emerald-950/60 text-emerald-300 border border-emerald-400/35",
    },
    cancelled: { label: "Cancelled", cls: "bg-red-950/60 text-red-300" },
  };
  const st = statusLabels[booking.status] || statusLabels.redirected_to_provider;

  const handleAttach = async () => {
    if (!effectiveTripId) return;
    setBusy(true);
    setNotice(null);
    try {
      const cat =
        booking.service_category === "accommodation"
          ? "accommodation"
          : booking.service_category === "activities"
            ? "activities"
            : "local_transportation";
      await onAttachTrip(
        booking.id,
        effectiveTripId,
        cat,
        booking.status === "user_recorded" || booking.status === "provider_confirmed"
      );
      setNotice("Added to trip budget cleanly.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-5 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#E9B86A]">
            {booking.service_category.replace(/_/g, " ")} · {booking.provider_name}
          </p>
          <h3 className="font-heading text-base font-bold text-[#F5F3EC]">{booking.title}</h3>
          {booking.confirmation_reference_masked && (
            <p className="text-[11px] text-[#A8B8B0]">
              Ref: <code className="text-[#F5F3EC]">{booking.confirmation_reference_masked}</code>
            </p>
          )}
        </div>
        <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium ${st.cls}`}>
          {st.label}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-xs text-[#A8B8B0]">
        {booking.amount != null && (
          <strong className="text-[#F5F3EC]">
            {booking.currency_code} {booking.amount.toFixed(2)}{" "}
            <span className="font-normal text-[#A8B8B0]">
              ({booking.pricing_is_estimate ? "est." : "recorded"})
            </span>
          </strong>
        )}
        {booking.check_in_date && (
          <span className="inline-flex items-center gap-1">
            <Calendar className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
            {booking.check_in_date}
            {booking.check_out_date ? ` → ${booking.check_out_date}` : ""}
          </span>
        )}
      </div>

      {booking.notes && <p className="text-xs text-[#A8B8B0]">{booking.notes}</p>}

      {trips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-t border-[#F5F3EC]/10 pt-3 text-xs">
          <select
            aria-label={`Select trip for ${booking.title}`}
            value={effectiveTripId}
            onChange={(e) => setSelectedTripId(e.target.value)}
            className="flex-1 min-w-[170px] rounded-lg border border-[#F5F3EC]/15 bg-[#071411] px-2.5 py-1.5 text-[#F5F3EC]"
          >
            {trips.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleAttach()}
            className="inline-flex items-center gap-1 rounded-lg bg-[#E9B86A] px-3 py-1.5 font-semibold text-[#071411]"
          >
            <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
            Add Estimate to Trip Budget
          </button>
        </div>
      )}

      {notice && (
        <p className="inline-flex items-center gap-1 text-xs text-emerald-300">
          <CheckCircle2 className="h-3.5 w-3.5" /> {notice}{" "}
          {effectiveTripId && (
            <Link href={`/trips/${effectiveTripId}`} className="underline ml-1 text-[#E9B86A]">
              Open Trip →
            </Link>
          )}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-1">
        <div className="flex items-center gap-3">
          {booking.redirect_url && (
            <a
              href={booking.redirect_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[#E9B86A] hover:underline"
            >
              Provider Link <ExternalLink className="h-3 w-3" />
            </a>
          )}
          {booking.status === "redirected_to_provider" && (
            <button
              type="button"
              onClick={() => void onMarkStatus(booking.id, "user_recorded")}
              className="text-sky-300 hover:underline"
            >
              Mark as User-Recorded
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => void onDelete(booking.id)}
          className="inline-flex items-center gap-1 text-[#A8B8B0] hover:text-red-400"
        >
          <Trash2 className="h-3 w-3" /> Delete
        </button>
      </div>
    </article>
  );
}
