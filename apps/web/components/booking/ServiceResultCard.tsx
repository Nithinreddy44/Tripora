"use client";

import React from "react";
import { Clock, ExternalLink, MapPin, Plane, Scale, Train } from "lucide-react";
import type { NormalizedTravelService } from "@tripora/shared-types";
import {
  AvailabilityStatus,
  BookingProviderBadge,
  CancellationPolicy,
  PriceDisplay,
  ProviderAttribution,
} from "./BookingBadges";
import { buildAffiliateBookingUrl } from "@/lib/affiliates";
import { trackEvent } from "@/lib/analytics";

export function ServiceResultCard({
  item,
  selectedForCompare,
  onToggleCompare,
  onProceedBooking,
  onRecordToBooking,
  onStartCheckout,
}: {
  item: NormalizedTravelService;
  selectedForCompare?: boolean;
  onToggleCompare?: (item: NormalizedTravelService) => void;
  onProceedBooking?: (item: NormalizedTravelService) => void;
  onRecordToBooking?: (item: NormalizedTravelService) => void;
  onStartCheckout?: (item: NormalizedTravelService) => void;
}) {
  return (
    <article className="tripora-card flex flex-col justify-between rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-5 space-y-4 hover:border-[#E9B86A]/45">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <BookingProviderBadge providerName={item.provider_name} freshness={item.data_freshness} />
          <AvailabilityStatus status={item.availability_status} />
        </div>

        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <h3 className="font-heading text-base font-bold text-[#F5F3EC]">{item.name}</h3>
            {item.location_label && (
              <p className="inline-flex items-center gap-1 text-xs text-[#A8B8B0]">
                {item.service_category === "flights" ? (
                  <Plane className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
                ) : item.service_category === "transportation" ? (
                  <Train className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
                ) : (
                  <MapPin className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
                )}
                {item.location_label}
                {item.distance_km != null ? ` · ${item.distance_km} km` : ""}
              </p>
            )}
          </div>

          <PriceDisplay
            price={item.price}
            currency={item.currency}
            taxes={item.taxes_and_fees}
            convertedPrice={item.converted_price}
            convertedCurrency={item.converted_currency}
            exchangeRateSource={item.exchange_rate_source}
            isEstimate={item.pricing_is_estimate}
          />
        </div>

        {item.description && (
          <p className="text-xs leading-relaxed text-[#A8B8B0] line-clamp-3">{item.description}</p>
        )}

        {(item.departure_info || item.arrival_info || item.duration_minutes != null) && (
          <div className="rounded-xl bg-[#071411]/70 px-3 py-2 text-[11px] text-[#F5F3EC] space-y-1">
            {item.departure_info && <p>Departure: {item.departure_info}</p>}
            {item.arrival_info && <p>Arrival: {item.arrival_info}</p>}
            {item.duration_minutes != null && (
              <p className="inline-flex items-center gap-1 text-[#A8B8B0]">
                <Clock className="h-3 w-3 text-[#E9B86A]" aria-hidden="true" />
                Est. duration ~{item.duration_minutes} mins
                {item.stops != null ? ` · ${item.stops === 0 ? "Nonstop" : `${item.stops} stops`}` : ""}
              </p>
            )}
            {item.timezone_note && (
              <p className="text-[10px] text-[#A8B8B0]/80">{item.timezone_note}</p>
            )}
          </div>
        )}

        {item.rating != null && (
          <p className="text-xs text-[#E9B86A]">
            Rating: {item.rating}/5 {item.rating_source ? `(${item.rating_source})` : ""}
          </p>
        )}

        <CancellationPolicy policy={item.cancellation_policy} />
        <ProviderAttribution source={item.data_source} lastUpdated={item.last_updated} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F5F3EC]/10 pt-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          {onToggleCompare && (
            <button
              type="button"
              onClick={() => onToggleCompare(item)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-medium ${
                selectedForCompare
                  ? "border-[#E9B86A] bg-[#E9B86A]/15 text-[#E9B86A]"
                  : "border-[#F5F3EC]/15 text-[#A8B8B0] hover:text-[#F5F3EC]"
              }`}
            >
              <Scale className="h-3 w-3" aria-hidden="true" />
              {selectedForCompare ? "In Compare" : "Compare"}
            </button>
          )}
          {onRecordToBooking && (
            <button
              type="button"
              onClick={() => onRecordToBooking(item)}
              className="rounded-lg border border-[#F5F3EC]/15 px-2.5 py-1.5 text-[#F5F3EC] hover:border-[#E9B86A]"
            >
              Save to Bookings
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {item.supports_direct_checkout && onStartCheckout ? (
            <button
              type="button"
              onClick={() => onStartCheckout(item)}
              className="inline-flex items-center gap-1 rounded-lg bg-[#1D7162] px-3.5 py-1.5 font-semibold text-[#F5F3EC] hover:bg-[#238775]"
            >
              Proceed to Checkout
            </button>
          ) : item.booking_url && onProceedBooking ? (
            <button
              type="button"
              onClick={() => {
                trackEvent("booking_click", {
                  category: item.service_category,
                  provider: item.provider_name,
                  title: item.name,
                });
                onProceedBooking(item);
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-[#E9B86A] px-3.5 py-1.5 font-semibold text-[#071411] hover:bg-[#f0c67e]"
            >
              Book this <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </button>
          ) : (
            (() => {
              const aff = buildAffiliateBookingUrl({
                category: item.service_category,
                title: item.name,
                locationLabel: item.location_label,
                directBookingUrl: item.booking_url,
              });
              return (
                <a
                  href={aff.url}
                  target="_blank"
                  rel="sponsored noopener noreferrer"
                  onClick={() =>
                    trackEvent("booking_click", {
                      category: item.service_category,
                      provider: aff.partnerLabel,
                      title: item.name,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-[#E9B86A] px-3.5 py-1.5 font-semibold text-[#071411] hover:bg-[#f0c67e]"
                >
                  Book this via {aff.partnerLabel} <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              );
            })()
          )}
        </div>
      </div>
    </article>
  );
}
