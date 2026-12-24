"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Calendar,
  Clock,
  ExternalLink,
  Globe2,
  Languages,
  MapPin,
  ShieldAlert,
  Sparkles,
  Utensils,
  Wallet,
  Compass,
  Hotel,
} from "lucide-react";
import type { DestinationSummary } from "@tripora/shared-types";
import { DestinationCard } from "@/components/ui/DestinationCard";
import { SmartImage } from "@/components/ui/SmartImage";

export interface CountryDetailData {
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
  geography_culture: string;
  history_heritage: string;
  best_season: string;
  recommended_days: string;
  budget_usd: number;
  local_food: string[];
  festivals: string[];
  accommodation_info: string;
  visa_entry_note: string;
  visa_source_url: string;
  safety_advisory: string;
  hero_image_url: string | null;
  image_attribution?: string | null;
  image_licence?: string | null;
  image_source_url?: string | null;
  styles: string[];
  latitude: number;
  longitude: number;
  destinations: DestinationSummary[];
  attractions: Array<{
    id: string;
    slug: string;
    name: string;
    category: string;
    summary: string;
    latitude: number;
    longitude: number;
    recommended_duration_minutes?: number | null;
    destination_slug: string;
    destination_name: string;
  }>;
  nearby_countries: Array<{
    slug: string;
    name: string;
    flag: string;
    capital: string;
    hero_image_url: string | null;
  image_attribution?: string | null;
  image_licence?: string | null;
  image_source_url?: string | null;
  }>;
  currency_info: {
    local_currency: string;
    usd_daily_estimate: number;
    inr_daily_estimate: number | null;
    usd_to_inr_rate: number | null;
    usd_to_local_rate: number | null;
    fx_status: string;
  };
  last_verified: string;
}

export function CountryDetailClient({ country }: { country: CountryDetailData }) {
  return (
    <main className="flex-1">
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-[#F5F3EC]/10 bg-[#071411]">
        <div className="absolute inset-0">
          <SmartImage
            src={country.hero_image_url}
            alt={`${country.name} travel guide`}
            locationLabel={`${country.flag} ${country.name}`}
            priority
            className="h-full w-full object-cover opacity-40"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#071411]/80 via-[#071411]/75 to-[#071411]" />
        </div>

        <div className="tripora-hero-overlay relative mx-auto max-w-[1360px] px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
          <Link
            href="/international"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E9B86A] hover:underline mb-5"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to International Directory
          </Link>

          <div className="flex flex-wrap items-center gap-2.5 mb-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E9B86A]/40 bg-[#102B26]/85 px-3 py-1 text-xs font-semibold text-[#E9B86A]">
              <span>{country.flag}</span>
              <span>{country.region}</span>
            </span>
            <span className="rounded-full border border-[#F5F3EC]/20 bg-[#0b1f1a]/80 px-3 py-1 text-xs text-[#D3DDD8]">
              Capital: {country.capital}
            </span>
            <span className="rounded-full border border-[#F5F3EC]/20 bg-[#0b1f1a]/80 px-3 py-1 text-xs text-[#D3DDD8]">
              Last verified: {country.last_verified}
            </span>
          </div>

          <h1 className="font-heading text-3xl sm:text-5xl font-bold text-[#F5F3EC]">
            {country.flag} {country.name}
          </h1>
          <p className="mt-3 max-w-3xl text-sm sm:text-base text-[#F5F3EC]/85 leading-relaxed">
            {country.description}
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href={`/plan-trip?destination=${encodeURIComponent(country.name)}`}
              className="inline-flex items-center gap-2 rounded-xl bg-[#E9B86A] px-5 py-2.5 text-sm font-semibold text-[#071411] hover:bg-[#f0c782] transition-colors"
            >
              <Compass className="h-4 w-4" aria-hidden="true" />
              Plan {country.name} Trip
            </Link>
            <Link
              href={`/assistant?q=${encodeURIComponent(`Plan an itinerary and visa checklist for ${country.name}`)}`}
              className="inline-flex items-center gap-2 rounded-xl border border-[#F5F3EC]/25 bg-[#102B26]/85 px-5 py-2.5 text-sm font-semibold text-[#F5F3EC] hover:border-[#E9B86A]/50 transition-colors"
            >
              <Sparkles className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
              Ask AI Companion
            </Link>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1360px] px-4 py-10 sm:px-6 lg:px-8 space-y-10">
        {/* Key Essentials Row */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-[#E9B86A]">
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              Best Time to Visit
            </p>
            <p className="mt-2 text-sm font-semibold text-[#F5F3EC]">{country.best_season}</p>
            <p className="mt-1 text-xs text-[#A8B8B0]">Recommended: {country.recommended_days}</p>
          </div>

          <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-[#E9B86A]">
              <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
              Currency & Daily Budget
            </p>
            <p className="mt-2 text-sm font-semibold text-[#F5F3EC]">
              {country.currency_info.local_currency} · ~${country.currency_info.usd_daily_estimate}/day
            </p>
            <p className="mt-1 text-xs text-[#A8B8B0]">
              {country.currency_info.inr_daily_estimate
                ? `Approx. ₹${country.currency_info.inr_daily_estimate.toLocaleString("en-IN")}/day (${country.currency_info.fx_status === "live" ? "live FX" : "FX unavailable"})`
                : "INR conversion unavailable offline"}
            </p>
          </div>

          <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-[#E9B86A]">
              <Languages className="h-3.5 w-3.5" aria-hidden="true" />
              Languages & Timezone
            </p>
            <p className="mt-2 text-sm font-semibold text-[#F5F3EC]">
              {country.languages.join(", ")}
            </p>
            <p className="mt-1 text-xs text-[#A8B8B0]">{country.timezone_hint}</p>
          </div>

          <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-[#E9B86A]">
              <Hotel className="h-3.5 w-3.5" aria-hidden="true" />
              Accommodation Overview
            </p>
            <p className="mt-2 text-xs text-[#D3DDD8] leading-relaxed">
              {country.accommodation_info}
            </p>
          </div>
        </section>

        {/* Geography, Culture, History & Food */}
        <section className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-6 space-y-4">
            <h2 className="font-heading text-xl font-bold text-[#F5F3EC]">
              Geography & Living Culture
            </h2>
            <p className="text-sm text-[#D3DDD8] leading-relaxed">{country.geography_culture}</p>
            <h3 className="font-heading text-base font-bold text-[#F5F3EC] pt-2">
              History & Heritage
            </h3>
            <p className="text-sm text-[#D3DDD8] leading-relaxed">{country.history_heritage}</p>
          </div>

          <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-6 space-y-5">
            <div>
              <h2 className="flex items-center gap-2 font-heading text-xl font-bold text-[#F5F3EC]">
                <Utensils className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
                Local Cuisine & Must-Try Dishes
              </h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {country.local_food.map((dish) => (
                  <span
                    key={dish}
                    className="rounded-full border border-[#F5F3EC]/15 bg-[#071411] px-3 py-1 text-xs text-[#F5F3EC]"
                  >
                    {dish}
                  </span>
                ))}
              </div>
            </div>

            <div>
              <h3 className="font-heading text-base font-bold text-[#F5F3EC]">
                Major Festivals & Cultural Events
              </h3>
              <ul className="mt-2 space-y-1.5 text-sm text-[#D3DDD8] list-disc list-inside">
                {country.festivals.map((fest) => (
                  <li key={fest}>{fest}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Visa & Safety Advisories */}
        <section className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-[#1D7162]/35 bg-[#102B26]/60 p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-heading text-lg font-bold text-[#F5F3EC]">
                <Globe2 className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
                Visa & Entry Guidance
              </h2>
              <span className="text-[11px] text-[#A8B8B0]">Verified {country.last_verified}</span>
            </div>
            <p className="text-sm text-[#D3DDD8] leading-relaxed">{country.visa_entry_note}</p>
            <a
              href={country.visa_source_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E9B86A] hover:underline"
            >
              Official Government / Immigration Source
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>

          <div className="rounded-2xl border border-[#E9B86A]/30 bg-[#0b1f1a] p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-heading text-lg font-bold text-[#F5F3EC]">
                <ShieldAlert className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
                Safety & Local Travel Rules
              </h2>
              <span className="text-[11px] text-[#A8B8B0]">Verified {country.last_verified}</span>
            </div>
            <p className="text-sm text-[#D3DDD8] leading-relaxed">{country.safety_advisory}</p>
          </div>
        </section>

        {/* Destinations in this Country */}
        {country.destinations.length > 0 && (
          <section>
            <h2 className="font-heading text-2xl font-bold text-[#F5F3EC] mb-5">
              Destination Guides in {country.name}
            </h2>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {country.destinations.map((dest) => (
                <DestinationCard key={dest.id} destination={dest} />
              ))}
            </div>
          </section>
        )}

        {/* Attractions */}
        {country.attractions.length > 0 && (
          <section>
            <h2 className="font-heading text-2xl font-bold text-[#F5F3EC] mb-5">
              Verified Landmarks & Attractions
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {country.attractions.map((attr) => (
                <Link
                  key={attr.id}
                  href={`/destinations/${attr.destination_slug}`}
                  className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-5 hover:border-[#E9B86A]/45 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-[#102B26] px-2.5 py-0.5 text-[11px] font-semibold capitalize text-[#E9B86A]">
                      {attr.category}
                    </span>
                    {attr.recommended_duration_minutes && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-[#A8B8B0]">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {attr.recommended_duration_minutes} min
                      </span>
                    )}
                  </div>
                  <h3 className="mt-3 font-heading text-base font-bold text-[#F5F3EC]">
                    {attr.name}
                  </h3>
                  <p className="mt-1.5 text-xs text-[#A8B8B0] line-clamp-2">{attr.summary}</p>
                  <p className="mt-3 flex items-center gap-1 text-[11px] text-[#8cd7c8]">
                    <MapPin className="h-3 w-3" aria-hidden="true" />
                    {attr.destination_name}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Nearby Countries */}
        {country.nearby_countries.length > 0 && (
          <section>
            <h2 className="font-heading text-xl font-bold text-[#F5F3EC] mb-4">
              More Countries in {country.region}
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {country.nearby_countries.map((nc) => (
                <Link
                  key={nc.slug}
                  href={`/international/${nc.slug}`}
                  className="flex items-center gap-3 rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-4 hover:border-[#E9B86A]/50 transition-colors"
                >
                  <span className="text-2xl">{nc.flag}</span>
                  <div>
                    <p className="font-heading text-sm font-bold text-[#F5F3EC]">{nc.name}</p>
                    <p className="text-xs text-[#A8B8B0]">Capital: {nc.capital}</p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
