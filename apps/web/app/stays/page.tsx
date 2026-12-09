"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Building2, Info, Scale, Search } from "lucide-react";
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

function StaysContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();

  const [destinations, setDestinations] = useState<DestinationSummary[]>([]);
  const [destSlug, setDestSlug] = useState(searchParams.get("destination") || "rameswaram-india");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [adults, setAdults] = useState(2);
  const [rooms, setRooms] = useState(1);
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState("recommended");
  const [currency, setCurrency] = useState("USD");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
    setError(null);
    setNotice(null);
    try {
      const res = await api.post<ServiceSearchResponse>("/stays/search", {
        destination_slug: destSlug,
        check_in: checkIn || undefined,
        check_out: checkOut || undefined,
        adults,
        rooms,
        category: category || undefined,
        currency,
        sort,
      });
      setResult(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not query stay providers.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void handleSearch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [destSlug]);

  const handleRecordBooking = async (item: NormalizedTravelService) => {
    if (!user) {
      setNotice("Please sign in to save this property to your bookings ledger.");
      return;
    }
    await api.post("/bookings/manual", {
      service_category: "accommodation",
      provider_name: item.provider_name,
      title: item.name,
      destination_slug: item.destination_slug,
      destination_name: item.destination_name,
      check_in_date: checkIn || undefined,
      check_out_date: checkOut || undefined,
      amount: item.price ?? undefined,
      currency_code: item.currency || currency,
      pricing_is_estimate: true,
      notes: "Saved from Tripora Stays discovery for budget tracking.",
    });
    setNotice(`"${item.name}" saved to My Bookings so you can attach it to a trip budget.`);
  };

  const handleStartCheckout = async (item: NormalizedTravelService) => {
    if (!user) {
      setNotice("Please sign in to proceed to secure checkout.");
      return;
    }
    const res = await api.post<{ booking_id: string }>("/bookings/prepare-checkout", {
      service_id: item.provider_listing_id || item.id,
      provider_key: item.provider_key,
      service_category: item.service_category,
      destination_slug: item.destination_slug || destSlug,
      check_in_date: checkIn || undefined,
      check_out_date: checkOut || undefined,
      travelers_count: adults,
      target_currency: currency,
    });
    router.push(`/checkout/${res.booking_id}`);
  };

  return (
    <div className="mx-auto w-full max-w-[1360px] px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#E9B86A]">
            <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
            Verified Accommodation Discovery
          </span>
          <h1 className="mt-1 font-heading text-3xl font-bold text-[#F5F3EC]">
            Search Stays &amp; Properties
          </h1>
          <p className="mt-1 text-xs text-[#A8B8B0]">
            Connected to Amadeus Hospitality, Geoapify POI directory, and official partner adapters.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/compare"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E9B86A]/45 px-4 py-2 text-xs font-semibold text-[#E9B86A]"
          >
            <Scale className="h-3.5 w-3.5" /> Compare ({compareIds.length})
          </Link>
          <Link
            href="/bookings"
            className="rounded-full border border-[#F5F3EC]/20 px-4 py-2 text-xs font-medium text-[#F5F3EC]"
          >
            My Bookings →
          </Link>
        </div>
      </div>

      {/* AccommodationSearchForm */}
      <form
        onSubmit={handleSearch}
        className="grid gap-3 rounded-3xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-5 sm:grid-cols-2 lg:grid-cols-6 items-end"
      >
        <div>
          <label htmlFor="stay-dest" className="block text-[11px] text-[#A8B8B0] mb-1">
            Destination
          </label>
          <select
            id="stay-dest"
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
          <label htmlFor="stay-checkin" className="block text-[11px] text-[#A8B8B0] mb-1">
            Check-in
          </label>
          <input
            id="stay-checkin"
            type="date"
            value={checkIn}
            onChange={(e) => setCheckIn(e.target.value)}
            className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-xs text-[#F5F3EC]"
          />
        </div>
        <div>
          <label htmlFor="stay-checkout" className="block text-[11px] text-[#A8B8B0] mb-1">
            Check-out
          </label>
          <input
            id="stay-checkout"
            type="date"
            value={checkOut}
            onChange={(e) => setCheckOut(e.target.value)}
            className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-xs text-[#F5F3EC]"
          />
        </div>
        <div>
          <label htmlFor="stay-tier" className="block text-[11px] text-[#A8B8B0] mb-1">
            Category &amp; Guests
          </label>
          <div className="flex gap-1.5">
            <select
              id="stay-tier"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="flex-1 rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-2 py-2 text-xs text-[#F5F3EC]"
            >
              <option value="">Any tier</option>
              <option value="budget">Budget</option>
              <option value="mid_range">Mid-range</option>
              <option value="luxury">Luxury</option>
            </select>
            <input
              type="number"
              min={1}
              max={12}
              aria-label="Adults"
              value={adults}
              onChange={(e) => setAdults(Number(e.target.value))}
              className="w-14 rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-2 py-2 text-xs text-[#F5F3EC]"
            />
            <input
              type="number"
              min={1}
              max={8}
              aria-label="Rooms"
              value={rooms}
              onChange={(e) => setRooms(Number(e.target.value))}
              className="w-14 rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-2 py-2 text-xs text-[#F5F3EC]"
            />
          </div>
        </div>
        <div>
          <label htmlFor="stay-sort" className="block text-[11px] text-[#A8B8B0] mb-1">
            Sort &amp; Currency
          </label>
          <div className="flex gap-1.5">
            <select
              id="stay-sort"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="flex-1 rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-2 py-2 text-xs text-[#F5F3EC]"
            >
              <option value="recommended">Recommended</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="distance_asc">Nearest Center</option>
            </select>
            <CurrencySelector value={currency} onChange={setCurrency} />
          </div>
        </div>
        <Button type="submit" loading={loading} className="w-full">
          <Search className="h-3.5 w-3.5" aria-hidden="true" />
          Search Stays
        </Button>
      </form>

      {notice && (
        <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/35 px-4 py-2.5 text-xs text-emerald-200">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-400/35 bg-red-950/35 px-4 py-2.5 text-xs text-red-200">
          {error}
        </div>
      )}

      {result && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#102B26]/60 p-4 space-y-2 text-xs">
            <p className="inline-flex items-center gap-1.5 font-medium text-[#E9B86A]">
              <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
              {result.pricing_disclaimer}
            </p>
            <div className="flex flex-wrap gap-2">
              {result.provider_notices.map((pn) => (
                <span
                  key={pn.provider_key}
                  className="rounded-full border border-[#F5F3EC]/15 bg-[#071411] px-3 py-1 text-[11px] text-[#A8B8B0]"
                  title={pn.message}
                >
                  {pn.provider_name}: <strong className="text-[#F5F3EC]">{pn.status.replace(/_/g, " ")}</strong>
                </span>
              ))}
            </div>
          </div>

          {result.items.length === 0 ? (
            <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-10 text-center space-y-3">
              <p className="text-sm text-[#F5F3EC]">
                No live stay listings returned right now because external accommodation provider APIs
                are awaiting credentials or partner approval.
              </p>
              <p className="text-xs text-[#A8B8B0]">
                Tripora never fabricates fake hotel rates or rooms. You can still record external
                hotel reservations manually in <Link href="/bookings" className="text-[#E9B86A] underline">My Bookings</Link> to sync with your itinerary budget.
              </p>
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {result.items.map((item) => (
                <ServiceResultCard
                  key={item.id}
                  item={item}
                  selectedForCompare={compareIds.includes(item.id)}
                  onToggleCompare={(it) => setCompareIds(toggleCompareItem(it).map((x) => x.id))}
                  onProceedBooking={setRedirectItem}
                  onRecordToBooking={(it) => void handleRecordBooking(it)}
                  onStartCheckout={(it) => void handleStartCheckout(it)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      <BookingRedirectModal item={redirectItem} onClose={() => setRedirectItem(null)} />
    </div>
  );
}

export default function StaysPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#071411] text-[#F5F3EC]">
      <SiteHeader />
      <main id="main-content" className="flex-1">
        <Suspense fallback={<div className="p-12 text-center text-[#A8B8B0]">Loading stays search...</div>}>
          <StaysContent />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}
