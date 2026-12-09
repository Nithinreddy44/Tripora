"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Info, Scale, Search, Train } from "lucide-react";
import type {
  DestinationSummary,
  NormalizedTravelService,
  ServiceSearchResponse,
} from "@tripora/shared-types";
import { api } from "@/lib/api";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { Button } from "@/components/ui/Button";
import { ServiceResultCard } from "@/components/booking/ServiceResultCard";
import { BookingRedirectModal } from "@/components/booking/BookingRedirectModal";
import { loadCompareItems, toggleCompareItem } from "@/components/booking/ComparisonPanel";

function TransportContent() {
  const params = useSearchParams();
  const [destinations, setDestinations] = useState<DestinationSummary[]>([]);
  const [destSlug, setDestSlug] = useState(params.get("destination") || "rameswaram-india");
  const [originQuery, setOriginQuery] = useState("");
  const [mode, setMode] = useState("all");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ServiceSearchResponse | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [redirectItem, setRedirectItem] = useState<NormalizedTravelService | null>(null);

  useEffect(() => {
    setCompareIds(loadCompareItems().map((x) => x.id));
    void api.get<DestinationSummary[]>("/destinations?limit=60").then(setDestinations).catch(() => {});
  }, []);

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setLoading(true);
    try {
      const res = await api.post<ServiceSearchResponse>("/transport/search", {
        destination_slug: destSlug,
        origin_query: originQuery || undefined,
        mode,
      });
      setResult(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void handleSearch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [destSlug, mode]);

  return (
    <div className="mx-auto w-full max-w-[1360px] px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#E9B86A]">
            <Train className="h-3.5 w-3.5" aria-hidden="true" />
            Trains, Buses, Airports &amp; Local Transit
          </span>
          <h1 className="mt-1 font-heading text-3xl font-bold">Transportation Discovery</h1>
          <p className="mt-1 text-xs text-[#A8B8B0]">
            Explore verified arrival hubs, distance estimates, rail/bus guidance, and official
            booking handoffs without fabricated schedules.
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
        className="grid gap-3 rounded-3xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-5 sm:grid-cols-2 lg:grid-cols-4 items-end"
      >
        <div>
          <label htmlFor="tr-dest" className="block text-[11px] text-[#A8B8B0] mb-1">
            Destination
          </label>
          <select
            id="tr-dest"
            value={destSlug}
            onChange={(e) => setDestSlug(e.target.value)}
            className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-xs text-[#F5F3EC]"
          >
            {destinations.map((d) => (
              <option key={d.id} value={d.slug}>
                {d.name}, {d.country_name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="tr-orig" className="block text-[11px] text-[#A8B8B0] mb-1">
            Origin city (optional distance check)
          </label>
          <input
            id="tr-orig"
            type="text"
            placeholder="e.g. Jaipur"
            value={originQuery}
            onChange={(e) => setOriginQuery(e.target.value)}
            className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-xs text-[#F5F3EC]"
          />
        </div>
        <div>
          <label htmlFor="tr-mode" className="block text-[11px] text-[#A8B8B0] mb-1">
            Transport Mode
          </label>
          <select
            id="tr-mode"
            value={mode}
            onChange={(e) => setMode(e.target.value)}
            className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-xs text-[#F5F3EC]"
          >
            <option value="all">All Modes</option>
            <option value="train">Trains &amp; Rail Stations</option>
            <option value="bus">Intercity Buses</option>
            <option value="flight_hub">Nearest Airports</option>
            <option value="local_transit">Local Taxis &amp; Autos</option>
            <option value="car_rental">Car Rentals</option>
          </select>
        </div>
        <Button type="submit" loading={loading}>
          <Search className="h-3.5 w-3.5" aria-hidden="true" />
          Find Transport Options
        </Button>
      </form>

      {result && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#102B26]/60 p-4 text-xs text-[#E9B86A] flex items-center gap-2">
            <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{result.pricing_disclaimer}</span>
          </div>

          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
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
        </div>
      )}

      <BookingRedirectModal item={redirectItem} onClose={() => setRedirectItem(null)} />
    </div>
  );
}

export default function TransportPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#071411] text-[#F5F3EC]">
      <SiteHeader />
      <main id="main-content" className="flex-1">
        <Suspense fallback={<div className="p-12 text-center text-[#A8B8B0]">Loading transport discovery...</div>}>
          <TransportContent />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}
