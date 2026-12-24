"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useQuery } from "@tanstack/react-query";
import {
  Compass,
  Globe2,
  MapPin,
  Search,
  Sparkles,
  Calendar,
  Wallet,
  ArrowRight,
  RotateCcw,
  ShieldCheck,
  ChevronDown,
} from "lucide-react";
import type { DestinationSummary } from "@tripora/shared-types";
import { api } from "@/lib/api";
import { DestinationCard } from "@/components/ui/DestinationCard";
import { SmartImage } from "@/components/ui/SmartImage";
import { FilterPill } from "@/components/ui/Button";

export interface InternationalCountryItem {
  iso_code: string;
  iso2: string;
  slug: string;
  name: string;
  flag: string;
  capital: string;
  region: string;
  default_currency: string;
  languages: string[];
  timezone_hint: string;
  description: string;
  best_season: string;
  recommended_days: string;
  budget_usd: number;
  local_food: string[];
  festivals: string[];
  hero_image_url: string | null;
  styles: string[];
  destination_count: number;
  popular_destinations: Array<{
    slug: string;
    name: string;
    tagline: string;
    best_season?: string | null;
    recommended_days_min: number;
    recommended_days_max: number;
    estimated_daily_budget_usd?: number | null;
  }>;
}

export interface InternationalRegionItem {
  name: string;
  slug: string;
  country_count: number;
  destination_count: number;
  sample_countries: Array<{ slug: string; name: string; flag: string }>;
  hero_image_url: string | null;
}

export interface InternationalOverviewResponse {
  regions: InternationalRegionItem[];
  countries: InternationalCountryItem[];
  featured_destinations: DestinationSummary[];
  total_countries: number;
  total_destinations: number;
  last_verified: string;
}

interface SearchResponse {
  destinations: DestinationSummary[];
  countries: InternationalCountryItem[];
  total_destinations: number;
  total_countries: number;
  last_verified: string;
}

const STYLE_FILTERS = [
  { id: "all", label: "All Styles" },
  { id: "adventure", label: "Adventure" },
  { id: "heritage", label: "Heritage" },
  { id: "beaches", label: "Beaches" },
  { id: "mountains", label: "Mountains" },
  { id: "wildlife", label: "Wildlife" },
  { id: "food", label: "Food & Culture" },
  { id: "family", label: "Family Travel" },
  { id: "honeymoon", label: "Honeymoon" },
  { id: "backpacking", label: "Backpacking" },
];

export function InternationalClient({
  initialOverview,
}: {
  initialOverview: InternationalOverviewResponse | null;
}) {
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState("");
  const [region, setRegion] = useState("all");
  const [budget, setBudget] = useState("all");
  const [duration, setDuration] = useState("all");
  const [season, setSeason] = useState("all");
  const [style, setStyle] = useState("all");

  const { data: overview } = useQuery({
    queryKey: ["international-overview"],
    queryFn: () => api.get<InternationalOverviewResponse>("/international/overview"),
    initialData: initialOverview ?? undefined,
    staleTime: 60_000,
  });

  const hasActiveFilters =
    query.trim() !== "" ||
    region !== "all" ||
    budget !== "all" ||
    duration !== "all" ||
    season !== "all" ||
    style !== "all";

  const {
    data: searchData,
    isLoading: isSearching,
    isError: searchError,
    refetch: refetchSearch,
  } = useQuery({
    queryKey: ["international-search", query, region, budget, duration, season, style],
    queryFn: () => {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (region !== "all") params.set("region", region);
      if (budget !== "all") params.set("budget", budget);
      if (duration !== "all") params.set("duration", duration);
      if (season !== "all") params.set("season", season);
      if (style !== "all") params.set("style", style);
      return api.get<SearchResponse>(`/international/search?${params.toString()}`);
    },
    enabled: hasActiveFilters,
  });

  const displayedCountries = useMemo(() => {
    if (hasActiveFilters && searchData) return searchData.countries;
    return overview?.countries ?? [];
  }, [hasActiveFilters, searchData, overview]);

  const displayedDestinations = useMemo(() => {
    if (hasActiveFilters && searchData) return searchData.destinations;
    return overview?.featured_destinations ?? [];
  }, [hasActiveFilters, searchData, overview]);

  const resetFilters = () => {
    setSearchInput("");
    setQuery("");
    setRegion("all");
    setBudget("all");
    setDuration("all");
    setSeason("all");
    setStyle("all");
  };

  return (
    <main className="flex-1">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-[#F5F3EC]/10 bg-[#071411]">
        <div className="absolute inset-0">
          <Image
            src="/images/destinations/amalfi.png"
            alt="Explore the World with Tripora"
            fill
            priority
            className="object-cover opacity-45"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#071411]/80 via-[#071411]/75 to-[#071411]" />
        </div>

        <div className="tripora-hero-overlay relative mx-auto max-w-[1360px] px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#E9B86A]/45 bg-[#102B26]/90 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#E9B86A]">
              <Globe2 className="h-3.5 w-3.5" aria-hidden="true" />
              International Atlas · {overview?.total_countries ?? 44} Countries
            </span>
            <Link
              href="/india"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#F5F3EC]/25 bg-white/95 px-4 py-1.5 text-xs font-semibold text-[#102B26] shadow-sm hover:bg-[#E9B86A] hover:border-[#E9B86A] transition-colors"
            >
              Looking for domestic trips? Explore India
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <h1 className="font-heading text-3xl sm:text-5xl font-bold tracking-tight text-[#F5F3EC] max-w-3xl">
            Explore the World with Tripora
          </h1>
          <p className="mt-4 max-w-2xl text-sm sm:text-base text-[#F5F3EC]/85 leading-relaxed">
            Discover global countries, iconic cities, cultural heritage, island escapes, visa
            guidance, and estimated travel budgets across Asia, Europe, the Middle East, Africa,
            the Americas, and Oceania.
          </p>

          {/* International Hero Search */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setQuery(searchInput);
            }}
            className="mt-7 flex flex-col sm:flex-row gap-2.5 max-w-3xl rounded-2xl border border-[#F5F3EC]/20 bg-[#0b1f1a]/95 p-2.5 backdrop-blur-md shadow-xl"
          >
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A8B8B0]"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search country, city, cuisine, or landmark (e.g. Japan, Paris, Petra)..."
                className="h-11 w-full rounded-xl bg-transparent pl-10 pr-3 text-sm text-[#F5F3EC] placeholder:text-[#A8B8B0] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#E9B86A] px-6 text-sm font-semibold text-[#102B26] hover:bg-[#f0c782] transition-colors cursor-pointer"
            >
              Search Global
            </button>
            <a
              href="#country-directory"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[#F5F3EC]/25 bg-[#102B26] px-5 text-sm font-semibold text-[#F5F3EC] hover:border-[#E9B86A]/60 transition-colors"
            >
              Explore Countries
            </a>
          </form>
        </div>
      </section>

      <div className="mx-auto max-w-[1360px] px-4 py-10 sm:px-6 lg:px-8 space-y-12">
        {/* Featured Regions (7 Continents / Regions) */}
        <section aria-labelledby="featured-regions-heading">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E9B86A]">
                7 Global Regions
              </p>
              <h2
                id="featured-regions-heading"
                className="mt-1 font-heading text-2xl sm:text-3xl font-bold text-[#F5F3EC]"
              >
                Browse by World Region
              </h2>
            </div>
            {region !== "all" && (
              <button
                type="button"
                onClick={() => setRegion("all")}
                className="text-xs font-semibold text-[#E9B86A] hover:underline cursor-pointer"
              >
                Show all 7 regions
              </button>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
            {(overview?.regions ?? []).map((reg) => {
              const active = region.toLowerCase() === reg.name.toLowerCase();
              return (
                <button
                  key={reg.slug}
                  type="button"
                  onClick={() => setRegion(active ? "all" : reg.name)}
                  className={`group text-left rounded-2xl border p-4 transition-all cursor-pointer ${
                    active
                      ? "border-[#E9B86A] bg-[#102B26] shadow-md"
                      : "border-[#F5F3EC]/12 bg-[#0b1f1a] hover:border-[#E9B86A]/45"
                  }`}
                >
                  <p className="font-heading text-base font-bold text-[#F5F3EC] group-hover:text-[#E9B86A] transition-colors">
                    {reg.name}
                  </p>
                  <p className="mt-1 text-xs text-[#A8B8B0]">
                    {reg.country_count} countries · {reg.destination_count} guides
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5 text-sm">
                    {reg.sample_countries.map((sc) => (
                      <span key={sc.slug} title={sc.name}>
                        {sc.flag}
                      </span>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Multi-Filter Bar */}
        <section className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#F5F3EC]">
              <Compass className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
              Filter International Countries & Destinations
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#F5F3EC]/15 px-3 py-1.5 text-xs font-medium text-[#E9B86A] hover:bg-[#102B26] cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset Filters
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {STYLE_FILTERS.map((sf) => (
              <FilterPill
                key={sf.id}
                active={style === sf.id}
                onClick={() => setStyle(sf.id)}
              >
                {sf.label}
              </FilterPill>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <label htmlFor="intl-region" className="block text-[11px] font-medium text-[#A8B8B0]">
                Region
              </label>
              <div className="relative">
                <select
                  id="intl-region"
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  className="h-10 w-full appearance-none rounded-xl border border-[#F5F3EC]/15 bg-[#071411] pl-3 pr-9 text-xs text-[#F5F3EC] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E9B86A]/60 cursor-pointer"
                >
                  <option value="all">All 7 Regions</option>
                  {(overview?.regions ?? []).map((r) => (
                    <option key={r.slug} value={r.name}>
                      {r.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#A8B8B0]" aria-hidden="true" />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="intl-budget" className="block text-[11px] font-medium text-[#A8B8B0]">
                Daily Budget Tier
              </label>
              <div className="relative">
                <select
                  id="intl-budget"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  className="h-10 w-full appearance-none rounded-xl border border-[#F5F3EC]/15 bg-[#071411] pl-3 pr-9 text-xs text-[#F5F3EC] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E9B86A]/60 cursor-pointer"
                >
                  <option value="all">Any Budget</option>
                  <option value="budget">Budget (≤ $95/day)</option>
                  <option value="standard">Standard ($96 – $180/day)</option>
                  <option value="luxury">Luxury (&gt; $180/day)</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#A8B8B0]" aria-hidden="true" />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="intl-duration" className="block text-[11px] font-medium text-[#A8B8B0]">
                Trip Duration
              </label>
              <div className="relative">
                <select
                  id="intl-duration"
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                  className="h-10 w-full appearance-none rounded-xl border border-[#F5F3EC]/15 bg-[#071411] pl-3 pr-9 text-xs text-[#F5F3EC] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E9B86A]/60 cursor-pointer"
                >
                  <option value="all">Any Duration</option>
                  <option value="short">Short (1–3 days)</option>
                  <option value="medium">Medium (4–6 days)</option>
                  <option value="long">Extended (6+ days)</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#A8B8B0]" aria-hidden="true" />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="intl-season" className="block text-[11px] font-medium text-[#A8B8B0]">
                Best Travel Month / Season
              </label>
              <div className="relative">
                <select
                  id="intl-season"
                  value={season}
                  onChange={(e) => setSeason(e.target.value)}
                  className="h-10 w-full appearance-none rounded-xl border border-[#F5F3EC]/15 bg-[#071411] pl-3 pr-9 text-xs text-[#F5F3EC] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E9B86A]/60 cursor-pointer"
                >
                  <option value="all">Any Season</option>
                  <option value="March">March – May (Spring)</option>
                  <option value="June">June – August (Summer)</option>
                  <option value="September">September – November (Autumn)</option>
                  <option value="December">December – February (Winter)</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#A8B8B0]" aria-hidden="true" />
              </div>
            </div>
          </div>
        </section>

        {searchError && (
          <div className="rounded-xl border border-red-400/30 bg-red-500/10 p-4 flex items-center justify-between text-xs text-red-200">
            <span>Unable to load filtered international results right now.</span>
            <button
              type="button"
              onClick={() => refetchSearch()}
              className="rounded-lg bg-red-500/20 px-3 py-1 font-semibold hover:bg-red-500/30 cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* International Country Directory */}
        <section id="country-directory" aria-labelledby="country-dir-heading" className="scroll-mt-24">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E9B86A]">
                Country Directory
              </p>
              <h2
                id="country-dir-heading"
                className="mt-1 font-heading text-2xl sm:text-3xl font-bold text-[#F5F3EC]"
              >
                {isSearching
                  ? "Searching countries..."
                  : `${displayedCountries.length} Countries & Territories`}
              </h2>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs text-[#A8B8B0]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#1D7162]" aria-hidden="true" />
              Verified metadata · Last updated {overview?.last_verified ?? "2026-12-24"}
            </span>
          </div>

          {displayedCountries.length === 0 ? (
            <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-10 text-center">
              <p className="text-sm text-[#A8B8B0]">
                No international countries matched your active filters.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 rounded-xl bg-[#E9B86A] px-4 py-2 text-xs font-semibold text-[#071411] cursor-pointer"
              >
                Clear All Filters
              </button>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {displayedCountries.map((country) => (
                <Link
                  key={country.slug}
                  href={`/international/${country.slug}`}
                  className="group tripora-card flex flex-col overflow-hidden rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] hover:border-[#E9B86A]/50 transition-all"
                >
                  <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#071411]">
                    <SmartImage
                      src={country.hero_image_url}
                      alt={`${country.name} travel guide`}
                      locationLabel={`${country.flag} ${country.name}`}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                    />
                    <div className="tripora-hero-overlay absolute inset-0 bg-gradient-to-t from-[#071411]/90 via-transparent to-transparent" />
                    <div className="absolute left-3 right-3 bottom-3 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#071411]/85 px-2.5 py-1 text-xs font-semibold text-[#F5F3EC] backdrop-blur-sm">
                        <span>{country.flag}</span>
                        <span>{country.region}</span>
                      </span>
                      <span className="rounded-full bg-[#E9B86A] px-2.5 py-0.5 text-[11px] font-bold text-[#071411]">
                        {country.default_currency}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-heading text-lg font-bold text-[#F5F3EC] group-hover:text-[#E9B86A] transition-colors">
                          {country.name}
                        </h3>
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-[#A8B8B0]">
                          <MapPin className="h-3 w-3 text-[#E9B86A]" aria-hidden="true" />
                          Capital: {country.capital}
                        </p>
                      </div>
                      {country.destination_count > 0 && (
                        <span className="rounded-md bg-[#1D7162]/25 px-2 py-0.5 text-[11px] font-semibold text-[#8cd7c8]">
                          {country.destination_count} guide{country.destination_count > 1 ? "s" : ""}
                        </span>
                      )}
                    </div>

                    <p className="mt-2.5 line-clamp-2 text-xs text-[#A8B8B0] leading-relaxed">
                      {country.description}
                    </p>

                    <div className="mt-auto pt-3 border-t border-[#F5F3EC]/10 flex items-center justify-between text-[11px] text-[#A8B8B0]">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3 text-[#E9B86A]" aria-hidden="true" />
                        {country.recommended_days}
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold text-[#F5F3EC]">
                        <Wallet className="h-3 w-3 text-[#E9B86A]" aria-hidden="true" />
                        ~${country.budget_usd}/day
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* International Destinations Grid */}
        <section aria-labelledby="intl-dests-heading">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E9B86A]">
                Curated City & Region Guides
              </p>
              <h2
                id="intl-dests-heading"
                className="mt-1 font-heading text-2xl sm:text-3xl font-bold text-[#F5F3EC]"
              >
                Featured International Destinations ({displayedDestinations.length})
              </h2>
            </div>
            <Link
              href="/plan-trip"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E9B86A] hover:underline"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Build an International Itinerary
            </Link>
          </div>

          {displayedDestinations.length === 0 ? (
            <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-8 text-center text-xs text-[#A8B8B0]">
              No city guides matched those exact destination filters—select any country card above
              to view its full country dossier, visa references, and local attractions.
            </div>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {displayedDestinations.map((dest) => (
                <DestinationCard key={dest.id} destination={dest} />
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
