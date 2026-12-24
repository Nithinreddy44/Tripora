"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Grid3X3, Map as MapIcon, AlertCircle, ChevronLeft, ChevronRight, ChevronDown } from "lucide-react";
import type { DestinationSummary } from "@tripora/shared-types";
import { api } from "@/lib/api";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { DestinationCard } from "@/components/ui/DestinationCard";
import { FilterPill } from "@/components/ui/Button";
import { DestinationMap } from "@/components/maps/DestinationMap";
import { DestinationSearchBar } from "@/components/search/DestinationSearchBar";
import { GuideAdSlot } from "@/components/monetization/SponsoredPlacement";

const STYLES = ["all", "spiritual", "beaches", "heritage", "nature", "culture", "adventure"];
const PAGE_SIZE = 9;

function ExploreContent() {
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(searchParams.get("q") || "");
  const [daysFilter, setDaysFilter] = useState(searchParams.get("days") || "all");
  const [style, setStyle] = useState(searchParams.get("style") || "all");
  const [continent, setContinent] = useState("all");
  const [country, setCountry] = useState("all");
  const [region, setRegion] = useState("all");
  const [budget, setBudget] = useState("all");
  const [sort, setSort] = useState<"popular" | "alphabetical" | "budget_asc" | "budget_desc">("popular");
  const [page, setPage] = useState(1);
  const [viewMode, setViewMode] = useState<"grid" | "map">("grid");
  const [selectedMapDest, setSelectedMapDest] = useState<DestinationSummary | null>(null);

  useEffect(() => {
    const qParam = searchParams.get("q");
    const sParam = searchParams.get("style");
    const dParam = searchParams.get("days");
    if (qParam !== null) setQuery(qParam);
    if (sParam !== null) setStyle(sParam);
    if (dParam !== null) setDaysFilter(dParam);
  }, [searchParams]);

  // Reset pagination when any filter changes
  useEffect(() => {
    setPage(1);
  }, [query, daysFilter, style, continent, country, region, budget, sort]);

  const { data: rawDestinations = [], isLoading, error, refetch } = useQuery({
    queryKey: ["destinations", query, style, country, continent, region, budget, sort],
    queryFn: () => {
      const params = new URLSearchParams();
      params.set("limit", "100");
      params.set("sort", sort);
      if (query.trim()) params.set("q", query.trim());
      if (style !== "all") params.set("style", style);
      if (country !== "all") params.set("country", country);
      if (continent !== "all") params.set("continent", continent);
      if (region !== "all") params.set("region", region);
      if (budget !== "all") params.set("budget", budget);
      return api.get<DestinationSummary[]>(`/destinations?${params.toString()}`);
    },
  });

  const destinations = useMemo(() => {
    if (daysFilter === "short") {
      return rawDestinations.filter((d) => d.recommended_days_min <= 3);
    }
    if (daysFilter === "medium") {
      return rawDestinations.filter((d) => d.recommended_days_max >= 4);
    }
    return rawDestinations;
  }, [rawDestinations, daysFilter]);

  const totalPages = Math.max(1, Math.ceil(destinations.length / PAGE_SIZE));
  const pagedDestinations = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return destinations.slice(start, start + PAGE_SIZE);
  }, [destinations, page]);

  const countries = useMemo(() => {
    const set = new Set<string>(["India", "Japan", "Italy"]);
    rawDestinations.forEach((d) => set.add(d.country_name));
    return ["all", ...Array.from(set).sort()];
  }, [rawDestinations]);

  const regions = useMemo(() => {
    const set = new Set<string>();
    rawDestinations.forEach((d) => {
      if (d.region_name) set.add(d.region_name);
    });
    return ["all", ...Array.from(set).sort()];
  }, [rawDestinations]);

  const resetAllFilters = () => {
    setQuery("");
    setDaysFilter("all");
    setStyle("all");
    setContinent("all");
    setCountry("all");
    setRegion("all");
    setBudget("all");
    setSort("popular");
    setPage(1);
  };

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E9B86A]">
            Global Atlas
          </p>
          <h1 className="mt-2 font-heading text-3xl sm:text-4xl font-bold text-[#F5F3EC]">
            Explore Verified Destinations
          </h1>
          <p className="mt-2 text-sm text-[#A8B8B0] max-w-2xl">
            Filter destinations by keyword, region, budget tier, duration, or travel theme, or
            explore directly on the MapLibre atlas.
          </p>
        </div>

        <div className="flex flex-nowrap items-center gap-2 overflow-x-auto pb-1 self-start max-w-full">
          <Link
            href="/explore/map"
            className="inline-flex h-[42px] shrink-0 items-center gap-2 rounded-xl border border-[#F5F3EC]/20 bg-[#0b1f1a] px-4 text-xs font-semibold text-[#F5F3EC] transition-colors duration-150 hover:border-[#E9B86A]/60 hover:bg-[#E9B86A]/10 hover:text-[#E9B86A]"
          >
            <MapIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Attraction Map Studio</span>
          </Link>
          <button
            type="button"
            onClick={() => setViewMode("grid")}
            aria-pressed={viewMode === "grid"}
            className={`inline-flex h-[42px] shrink-0 items-center gap-2 rounded-xl px-4 text-xs font-semibold transition-colors duration-150 cursor-pointer ${
              viewMode === "grid"
                ? "bg-[#E9B86A] text-[#102B26] shadow-sm"
                : "border border-[#F5F3EC]/20 bg-[#0b1f1a] text-[#A8B8B0] hover:border-[#E9B86A]/50 hover:text-[#F5F3EC]"
            }`}
          >
            <Grid3X3 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Grid View</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("map")}
            aria-pressed={viewMode === "map"}
            className={`inline-flex h-[42px] shrink-0 items-center gap-2 rounded-xl px-4 text-xs font-semibold transition-colors duration-150 cursor-pointer ${
              viewMode === "map"
                ? "bg-[#E9B86A] text-[#102B26] shadow-sm"
                : "border border-[#F5F3EC]/20 bg-[#0b1f1a] text-[#A8B8B0] hover:border-[#E9B86A]/50 hover:text-[#F5F3EC]"
            }`}
          >
            <MapIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Map View</span>
          </button>
        </div>
      </div>

      {/* India vs International Gateway */}
      <div className="mb-8 grid gap-4 sm:grid-cols-2">
        <Link
          href="/india"
          className="group flex items-center justify-between gap-4 rounded-2xl border border-[#1D7162]/35 bg-[#102B26]/65 p-5 hover:border-[#E9B86A]/55 transition-all"
        >
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#E9B86A]">
              India-First Directory
            </p>
            <h2 className="mt-1 font-heading text-lg font-bold text-[#F5F3EC] group-hover:text-[#E9B86A] transition-colors">
              Explore India (28 States &amp; 8 UTs)
            </h2>
            <p className="mt-1 text-xs text-[#A8B8B0]">
              State-by-state spiritual circuits, heritage forts, hill stations, and hidden gems.
            </p>
          </div>
          <span className="shrink-0 rounded-xl bg-[#E9B86A] px-3.5 py-2 text-xs font-semibold text-[#071411]">
            Open India →
          </span>
        </Link>

        <Link
          href="/international"
          className="group flex items-center justify-between gap-4 rounded-2xl border border-[#F5F3EC]/15 bg-[#0b1f1a] p-5 hover:border-[#E9B86A]/55 transition-all"
        >
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8cd7c8]">
              Global Discovery
            </p>
            <h2 className="mt-1 font-heading text-lg font-bold text-[#F5F3EC] group-hover:text-[#E9B86A] transition-colors">
              Explore International (44+ Countries)
            </h2>
            <p className="mt-1 text-xs text-[#A8B8B0]">
              7 world regions with visa notes, currency estimates, and country dossiers.
            </p>
          </div>
          <span className="shrink-0 rounded-xl border border-[#E9B86A]/45 bg-[#102B26] px-3.5 py-2 text-xs font-semibold text-[#E9B86A]">
            Open Global →
          </span>
        </Link>
      </div>

      {/* Unified Search + Filter Controls */}
      <div className="mb-8 space-y-4">
        <DestinationSearchBar
          initialQuery={query}
          initialDays={daysFilter}
          onSearchSubmit={(q, d) => {
            setQuery(q);
            setDaysFilter(d);
          }}
        />

        <div className="flex flex-col gap-4 border-y border-[#F5F3EC]/10 py-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
              {STYLES.map((s) => (
                <FilterPill
                  key={s}
                  active={style === s}
                  onClick={() => setStyle(s)}
                  className="capitalize"
                >
                  {s}
                </FilterPill>
              ))}
            </div>
            <p className="text-xs font-medium text-[#A8B8B0] shrink-0">
              {isLoading ? "Loading destinations..." : `${destinations.length} destinations`}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="explore-continent" className="block text-[11px] font-medium text-[#A8B8B0]">
                Continent
              </label>
              <div className="relative">
                <select
                  id="explore-continent"
                  value={continent}
                  onChange={(e) => {
                    setContinent(e.target.value);
                    setCountry("all");
                    setRegion("all");
                  }}
                  className="h-10 w-full appearance-none rounded-xl border border-[#F5F3EC]/15 bg-[#0b1c18] pl-3 pr-9 text-xs text-[#F5F3EC] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E9B86A]/60 cursor-pointer"
                >
                  {["all", "Asia", "Europe", "Africa", "North America", "South America", "Oceania"].map(
                    (cont) => (
                      <option key={cont} value={cont}>
                        {cont === "all" ? "All Continents" : cont}
                      </option>
                    )
                  )}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#A8B8B0]" aria-hidden="true" />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="explore-country" className="block text-[11px] font-medium text-[#A8B8B0]">
                Country
              </label>
              <div className="relative">
                <select
                  id="explore-country"
                  value={country}
                  onChange={(e) => {
                    setCountry(e.target.value);
                    setRegion("all");
                  }}
                  className="h-10 w-full appearance-none rounded-xl border border-[#F5F3EC]/15 bg-[#0b1c18] pl-3 pr-9 text-xs text-[#F5F3EC] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E9B86A]/60 cursor-pointer"
                >
                  {countries.map((c) => (
                    <option key={c} value={c}>
                      {c === "all" ? "All Countries" : c}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#A8B8B0]" aria-hidden="true" />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="explore-region" className="block text-[11px] font-medium text-[#A8B8B0]">
                Region
              </label>
              <div className="relative">
                <select
                  id="explore-region"
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  className="h-10 w-full appearance-none rounded-xl border border-[#F5F3EC]/15 bg-[#0b1c18] pl-3 pr-9 text-xs text-[#F5F3EC] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E9B86A]/60 cursor-pointer"
                >
                  {regions.map((r) => (
                    <option key={r} value={r}>
                      {r === "all" ? "All Regions" : r}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#A8B8B0]" aria-hidden="true" />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="explore-budget" className="block text-[11px] font-medium text-[#A8B8B0]">
                Daily Budget
              </label>
              <div className="relative">
                <select
                  id="explore-budget"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  className="h-10 w-full appearance-none rounded-xl border border-[#F5F3EC]/15 bg-[#0b1c18] pl-3 pr-9 text-xs text-[#F5F3EC] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E9B86A]/60 cursor-pointer"
                >
                  <option value="all">Any Budget</option>
                  <option value="budget">Budget (&le; $80/day)</option>
                  <option value="moderate">Moderate ($81 – $185/day)</option>
                  <option value="luxury">Luxury (&gt; $185/day)</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#A8B8B0]" aria-hidden="true" />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="explore-sort" className="block text-[11px] font-medium text-[#A8B8B0]">
                Sort
              </label>
              <div className="relative">
                <select
                  id="explore-sort"
                  value={sort}
                  onChange={(e) =>
                    setSort(e.target.value as "popular" | "alphabetical" | "budget_asc" | "budget_desc")
                  }
                  className="h-10 w-full appearance-none rounded-xl border border-[#F5F3EC]/15 bg-[#0b1c18] pl-3 pr-9 text-xs text-[#F5F3EC] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E9B86A]/60 cursor-pointer"
                >
                  <option value="popular">Popularity</option>
                  <option value="alphabetical">Alphabetical (A–Z)</option>
                  <option value="budget_asc">Budget: Low to High</option>
                  <option value="budget_desc">Budget: High to Low</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#A8B8B0]" aria-hidden="true" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-96 rounded-2xl border border-[#F5F3EC]/10 bg-[#102B26]/40 animate-pulse"
            />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-400/30 bg-red-950/30 p-8 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-red-400 mb-3" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-[#F5F3EC]">Unable to load destinations</h2>
          <p className="mt-1 text-sm text-[#A8B8B0]">
            Check that the Tripora API server is running and try again.
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="mt-4 rounded-lg bg-[#E9B86A] px-5 py-2 text-sm font-semibold text-[#071411]"
          >
            Retry
          </button>
        </div>
      ) : destinations.length === 0 ? (
        <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0c1e1a] p-12 text-center">
          <h2 className="text-xl font-semibold text-[#F5F3EC]">No matching destinations</h2>
          <p className="mt-2 text-sm text-[#A8B8B0]">
            Try clearing your filters or searching for Rameswaram, Jaipur, Kyoto, or Amalfi Coast.
          </p>
          <button
            type="button"
            onClick={resetAllFilters}
            className="mt-5 rounded-lg bg-[#E9B86A] px-5 py-2 text-sm font-semibold text-[#071411]"
          >
            Reset Filters
          </button>
        </div>
      ) : viewMode === "map" ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <DestinationMap
              centerLat={selectedMapDest?.latitude ?? destinations[0].latitude}
              centerLon={selectedMapDest?.longitude ?? destinations[0].longitude}
              zoom={selectedMapDest ? 8 : 3}
              heightClass="h-[520px]"
              markers={destinations.map((d) => ({
                id: d.id,
                name: d.name,
                latitude: d.latitude,
                longitude: d.longitude,
                subtitle: `${d.country_name} · ${d.recommended_days_min}–${d.recommended_days_max} days`,
              }))}
              onSelectMarker={(m) => {
                const found = destinations.find((d) => d.id === m.id);
                if (found) setSelectedMapDest(found);
              }}
            />
          </div>
          <div className="lg:col-span-4 space-y-3 max-h-[520px] overflow-y-auto pr-1">
            {destinations.map((d) => (
              <div
                key={d.id}
                className={`rounded-xl border p-4 transition-colors ${
                  selectedMapDest?.id === d.id
                    ? "border-[#E9B86A] bg-[#102B26]"
                    : "border-[#F5F3EC]/12 bg-[#0c1e1a]"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-semibold text-[#F5F3EC]">{d.name}</h2>
                    <p className="text-xs text-[#E9B86A]">{d.country_name}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedMapDest(d)}
                    className="rounded-lg border border-[#F5F3EC]/20 px-3 py-1 text-xs text-[#F5F3EC] hover:border-[#E9B86A]"
                  >
                    Focus
                  </button>
                </div>
                <p className="mt-2 text-xs text-[#A8B8B0] line-clamp-2">{d.summary}</p>
                <div className="mt-3 flex gap-2">
                  <Link
                    href={`/destinations/${d.slug}`}
                    className="rounded-lg bg-[#E9B86A] px-3.5 py-1.5 text-xs font-semibold text-[#071411]"
                  >
                    Open Guide
                  </Link>
                  <Link
                    href={`/plan-trip?destination=${d.slug}`}
                    className="rounded-lg border border-[#F5F3EC]/20 px-3.5 py-1.5 text-xs text-[#F5F3EC]"
                  >
                    Plan Trip
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {pagedDestinations.map((d) => (
              <DestinationCard key={d.id} destination={d} />
            ))}
          </div>

          {totalPages > 1 && (
            <nav
              aria-label="Explore destinations pagination"
              className="mt-10 flex items-center justify-center gap-3"
            >
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-[#F5F3EC]/15 bg-[#0b1c18] px-3.5 py-2 text-xs font-medium text-[#F5F3EC] disabled:opacity-40 hover:border-[#E9B86A]"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                Previous
              </button>
              <span className="text-xs text-[#A8B8B0]">
                Page <strong className="text-[#F5F3EC]">{page}</strong> of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-[#F5F3EC]/15 bg-[#0b1c18] px-3.5 py-2 text-xs font-medium text-[#F5F3EC] disabled:opacity-40 hover:border-[#E9B86A]"
              >
                Next
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </nav>
          )}
        </>
      )}

      <div className="mt-10">
        <GuideAdSlot destinationName="Global Destinations" regionName="Top Partner Stays & Experiences" />
      </div>
    </div>
  );
}

export default function ExplorePage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#071411]">
      <SiteHeader />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <Suspense fallback={<div className="p-12 text-center text-[#A8B8B0]">Loading atlas...</div>}>
          <ExploreContent />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}
