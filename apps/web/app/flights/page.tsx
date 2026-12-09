"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Info, Plane, Scale, Search } from "lucide-react";
import type { NormalizedTravelService, ServiceSearchResponse } from "@tripora/shared-types";
import { api } from "@/lib/api";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { Button } from "@/components/ui/Button";
import { CurrencySelector } from "@/components/booking/BookingBadges";
import { ServiceResultCard } from "@/components/booking/ServiceResultCard";
import { BookingRedirectModal } from "@/components/booking/BookingRedirectModal";
import { loadCompareItems, toggleCompareItem } from "@/components/booking/ComparisonPanel";

export default function FlightsPage() {
  const [origin, setOrigin] = useState("DEL");
  const [destination, setDestination] = useState("IXM");
  const [departureDate, setDepartureDate] = useState("");
  const [returnDate, setReturnDate] = useState("");
  const [tripType, setTripType] = useState<"one_way" | "round_trip">("one_way");
  const [passengers, setPassengers] = useState(1);
  const [cabinClass, setCabinClass] = useState("ECONOMY");
  const [currency, setCurrency] = useState("USD");

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ServiceSearchResponse | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>(() =>
    loadCompareItems().map((x) => x.id)
  );
  const [redirectItem, setRedirectItem] = useState<NormalizedTravelService | null>(null);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await api.post<ServiceSearchResponse>("/flights/search", {
        origin,
        destination,
        departure_date: departureDate || undefined,
        return_date: tripType === "round_trip" && returnDate ? returnDate : undefined,
        trip_type: tripType,
        passengers,
        cabin_class: cabinClass,
        currency,
      });
      setResult(res);
    } finally {
      setLoading(false);
    }
  };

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
              <Plane className="h-3.5 w-3.5" aria-hidden="true" />
              Amadeus Flight Offers Integration
            </span>
            <h1 className="mt-1 font-heading text-3xl font-bold">Flight Search &amp; Fare Check</h1>
            <p className="mt-1 text-xs text-[#A8B8B0]">
              Enter 3-letter IATA codes (e.g. DEL → IXM for Madurai Airport serving Rameswaram). All
              times reflect local airport timezones.
            </p>
          </div>
          <Link
            href="/compare"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E9B86A]/45 px-4 py-2 text-xs font-semibold text-[#E9B86A]"
          >
            <Scale className="h-3.5 w-3.5" /> Compare ({compareIds.length})
          </Link>
        </div>

        <form
          onSubmit={handleSearch}
          className="grid gap-3 rounded-3xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-5 sm:grid-cols-2 lg:grid-cols-6 items-end"
        >
          <div>
            <label htmlFor="fl-orig" className="block text-[11px] text-[#A8B8B0] mb-1">
              Origin IATA
            </label>
            <input
              id="fl-orig"
              type="text"
              required
              maxLength={10}
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
              className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-xs uppercase text-[#F5F3EC]"
            />
          </div>
          <div>
            <label htmlFor="fl-dest" className="block text-[11px] text-[#A8B8B0] mb-1">
              Destination IATA
            </label>
            <input
              id="fl-dest"
              type="text"
              required
              maxLength={10}
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-xs uppercase text-[#F5F3EC]"
            />
          </div>
          <div>
            <label htmlFor="fl-type" className="block text-[11px] text-[#A8B8B0] mb-1">
              Trip &amp; Departure
            </label>
            <div className="flex gap-1.5">
              <select
                id="fl-type"
                value={tripType}
                onChange={(e) => setTripType(e.target.value as "one_way" | "round_trip")}
                className="rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-2 py-2 text-xs text-[#F5F3EC]"
              >
                <option value="one_way">One-way</option>
                <option value="round_trip">Round-trip</option>
              </select>
              <input
                type="date"
                aria-label="Departure date"
                value={departureDate}
                onChange={(e) => setDepartureDate(e.target.value)}
                className="flex-1 rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-2 py-2 text-xs text-[#F5F3EC]"
              />
            </div>
          </div>
          <div>
            <label htmlFor="fl-ret" className="block text-[11px] text-[#A8B8B0] mb-1">
              Return (if round-trip)
            </label>
            <input
              id="fl-ret"
              type="date"
              disabled={tripType === "one_way"}
              value={returnDate}
              onChange={(e) => setReturnDate(e.target.value)}
              className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-xs text-[#F5F3EC] disabled:opacity-45"
            />
          </div>
          <div>
            <label htmlFor="fl-cabin" className="block text-[11px] text-[#A8B8B0] mb-1">
              Cabin, Pax &amp; Currency
            </label>
            <div className="flex gap-1.5">
              <select
                id="fl-cabin"
                value={cabinClass}
                onChange={(e) => setCabinClass(e.target.value)}
                className="flex-1 rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-2 py-2 text-xs text-[#F5F3EC]"
              >
                <option value="ECONOMY">Economy</option>
                <option value="PREMIUM_ECONOMY">Premium Eco</option>
                <option value="BUSINESS">Business</option>
                <option value="FIRST">First</option>
              </select>
              <input
                type="number"
                min={1}
                max={9}
                aria-label="Passengers"
                value={passengers}
                onChange={(e) => setPassengers(Number(e.target.value))}
                className="w-12 rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-2 py-2 text-xs text-[#F5F3EC]"
              />
              <CurrencySelector value={currency} onChange={setCurrency} />
            </div>
          </div>
          <Button type="submit" loading={loading} className="w-full">
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            Search Flights
          </Button>
        </form>

        {result && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#102B26]/60 p-4 text-xs space-y-2">
              <p className="inline-flex items-center gap-1.5 font-medium text-[#E9B86A]">
                <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
                {result.pricing_disclaimer}
              </p>
              {result.provider_notices.map((pn) => (
                <p key={pn.provider_key} className="text-[#A8B8B0]">
                  {pn.provider_name} ({pn.status.replace(/_/g, " ")}): {pn.message}
                </p>
              ))}
            </div>

            {result.items.length > 0 && (
              <div className="grid gap-5 md:grid-cols-2">
                {result.items.map((item) => (
                  <ServiceResultCard
                    key={item.id}
                    item={item}
                    selectedForCompare={compareIds.includes(item.id)}
                    onToggleCompare={(it) => setCompareIds(toggleCompareItem(it).map((x) => x.id))}
                    onProceedBooking={setRedirectItem}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        <BookingRedirectModal item={redirectItem} onClose={() => setRedirectItem(null)} />
      </main>
      <SiteFooter />
    </div>
  );
}
