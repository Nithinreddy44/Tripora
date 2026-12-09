"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Compass, Info, Scale, Search } from "lucide-react";
import type {
  DestinationSummary,
  NormalizedTravelService,
  ServiceSearchResponse,
} from "@tripora/shared-types";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { Button } from "@/components/ui/Button";
import { CurrencySelector } from "@/components/booking/BookingBadges";
import { ServiceResultCard } from "@/components/booking/ServiceResultCard";
import { BookingRedirectModal } from "@/components/booking/BookingRedirectModal";
import { loadCompareItems, toggleCompareItem } from "@/components/booking/ComparisonPanel";

function ActivitiesContent() {
  const params = useSearchParams();
  const { user } = useAuth();
  const [destinations, setDestinations] = useState<DestinationSummary[]>([]);
  const [destSlug, setDestSlug] = useState(params.get("destination") || "rameswaram-india");
  const [q, setQ] = useState("");
  const [familyOnly, setFamilyOnly] = useState(false);
  const [currency, setCurrency] = useState("USD");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ServiceSearchResponse | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [redirectItem, setRedirectItem] = useState<NormalizedTravelService | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setCompareIds(loadCompareItems().map((x) => x.id));
    void api.get<DestinationSummary[]>("/destinations?limit=60").then(setDestinations).catch(() => {});
  }, []);

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setLoading(true);
    setNotice(null);
    try {
      const res = await api.post<ServiceSearchResponse>("/activities/search", {
        destination_slug: destSlug || undefined,
        q: q || undefined,
        family_friendly: familyOnly,
        currency,
      });
      setResult(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void handleSearch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [destSlug, familyOnly, currency]);

  const handleRecordActivity = async (item: NormalizedTravelService) => {
    if (!user) {
      setNotice("Sign in to save activities into My Bookings.");
      return;
    }
    await api.post("/bookings/manual", {
      service_category: "activities",
      provider_name: item.provider_name,
      title: item.name,
      destination_slug: item.destination_slug,
      destination_name: item.destination_name,
      amount: item.price ?? 0,
      currency_code: item.currency || currency,
      pricing_is_estimate: true,
    });
    setNotice(`"${item.name}" saved to My Bookings so you can link it to your itinerary.`);
  };

  return (
    <div className="mx-auto w-full max-w-[1360px] px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#E9B86A]">
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            Verified Activities, Attractions &amp; Tours
          </span>
          <h1 className="mt-1 font-heading text-3xl font-bold">Explore Activities &amp; Experiences</h1>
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
        className="grid gap-3 rounded-3xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-5 sm:grid-cols-2 lg:grid-cols-5 items-end"
      >
        <div>
          <label htmlFor="act-dest" className="block text-[11px] text-[#A8B8B0] mb-1">
            Destination
          </label>
          <select
            id="act-dest"
            value={destSlug}
            onChange={(e) => setDestSlug(e.target.value)}
            className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-xs text-[#F5F3EC]"
          >
            <option value="">All Verified Destinations</option>
            {destinations.map((d) => (
              <option key={d.id} value={d.slug}>
                {d.name}, {d.country_name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="act-q" className="block text-[11px] text-[#A8B8B0] mb-1">
            Keyword
          </label>
          <input
            id="act-q"
            type="search"
            placeholder="e.g. temple, coral, sunset..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-xs text-[#F5F3EC]"
          />
        </div>
        <label className="flex items-center gap-2 rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-xs text-[#F5F3EC]">
          <input
            type="checkbox"
            checked={familyOnly}
            onChange={(e) => setFamilyOnly(e.target.checked)}
          />
          Family-friendly filter
        </label>
        <CurrencySelector value={currency} onChange={setCurrency} />
        <Button type="submit" loading={loading}>
          <Search className="h-3.5 w-3.5" aria-hidden="true" />
          Search Activities
        </Button>
      </form>

      {notice && (
        <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/35 px-4 py-2.5 text-xs text-emerald-200">
          {notice}
        </div>
      )}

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
                onProceedBooking={item.booking_url ? setRedirectItem : undefined}
                onRecordToBooking={(it) => void handleRecordActivity(it)}
              />
            ))}
          </div>
        </div>
      )}

      <BookingRedirectModal item={redirectItem} onClose={() => setRedirectItem(null)} />
    </div>
  );
}

export default function ActivitiesPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#071411] text-[#F5F3EC]">
      <SiteHeader />
      <main id="main-content" className="flex-1">
        <Suspense fallback={<div className="p-12 text-center text-[#A8B8B0]">Loading activities...</div>}>
          <ActivitiesContent />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}
