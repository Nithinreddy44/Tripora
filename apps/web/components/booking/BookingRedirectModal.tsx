"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink, ShieldCheck } from "lucide-react";
import type { NormalizedTravelService } from "@tripora/shared-types";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { AvailabilityStatus, PriceDisplay } from "./BookingBadges";

export function BookingRedirectModal({
  item,
  onClose,
}: {
  item: NormalizedTravelService | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [redirectResult, setRedirectResult] = useState<{
    booking_id: string;
    redirect_url: string;
    disclaimer: string;
  } | null>(null);

  if (!item) return null;

  const handleProceed = async () => {
    if (!user) {
      router.push("/login");
      return;
    }
    if (!item.booking_url) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.post<{
        booking_id: string;
        redirect_url: string;
        disclaimer: string;
      }>("/bookings/redirect", {
        service_category: item.service_category,
        provider_key: item.provider_key,
        provider_name: item.provider_name,
        provider_listing_id: item.provider_listing_id,
        title: item.name,
        destination_slug: item.destination_slug,
        destination_name: item.destination_name,
        booking_url: item.booking_url,
        amount: item.total_price ?? item.price ?? undefined,
        currency_code: item.currency || "USD",
        pricing_is_estimate: item.pricing_is_estimate,
      });
      setRedirectResult(res);
      window.open(res.redirect_url, "_blank", "noopener,noreferrer");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not validate external booking link.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={Boolean(item)} onClose={onClose} title="Verified Provider Handoff">
      <div className="space-y-4 text-xs text-[#F5F3EC]">
        <div className="rounded-xl border border-[#F5F3EC]/12 bg-[#071411] p-4 space-y-2">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-[#E9B86A]">
                {item.provider_name}
              </p>
              <h3 className="font-heading text-base font-bold">{item.name}</h3>
            </div>
            <PriceDisplay
              price={item.price}
              currency={item.currency}
              taxes={item.taxes_and_fees}
              convertedPrice={item.converted_price}
              convertedCurrency={item.converted_currency}
              isEstimate={item.pricing_is_estimate}
            />
          </div>
          <AvailabilityStatus status={item.availability_status} />
          {item.cancellation_policy && (
            <p className="text-[#A8B8B0]">{item.cancellation_policy}</p>
          )}
        </div>

        <div className="rounded-xl border border-amber-400/30 bg-amber-950/30 p-3 text-amber-200 flex items-start gap-2">
          <ShieldCheck className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
          <p>
            You are continuing to an external provider website ({item.provider_name}). Tripora
            records a referral entry in <strong>My Bookings</strong>, never collects card payments
            here, and never marks external redirects as confirmed bookings.
          </p>
        </div>

        {error && <p className="text-red-400">{error}</p>}

        {redirectResult ? (
          <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/35 p-3 space-y-2 text-emerald-200">
            <p>{redirectResult.disclaimer}</p>
            <div className="flex flex-wrap items-center gap-3">
              <a
                href={redirectResult.redirect_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[#E9B86A] hover:underline"
              >
                Open Provider Page <ExternalLink className="h-3 w-3" />
              </a>
              <Link href="/bookings" className="text-emerald-300 hover:underline">
                View in My Bookings →
              </Link>
            </div>
          </div>
        ) : (
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              loading={busy}
              disabled={!item.booking_url}
              onClick={() => void handleProceed()}
            >
              Continue to {item.provider_name} <ExternalLink className="h-3.5 w-3.5" />
            </Button>
          </div>
        )}
      </div>
    </Modal>
  );
}
