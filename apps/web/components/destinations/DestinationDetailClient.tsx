"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowDown,
  Bookmark,
  Bus,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  CloudSun,
  Compass,
  Globe,
  Info,
  Languages,
  MapPin,
  Plane,
  Search,
  Share2,
  Train,
  Utensils,
  Wallet,
  Check,
} from "lucide-react";
import type { AttractionSummary, DestinationDetail, ExperienceItem } from "@tripora/shared-types";
import { formatDurationMinutes } from "@tripora/shared-utils";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useLocale } from "@/lib/locale-context";
import { DestinationMap } from "@/components/maps/DestinationMap";
import { TourismQualityPanel } from "@/components/ui/TourismQualityPanel";
import { GuideAdSlot } from "@/components/monetization/SponsoredPlacement";
import { ReviewsSection } from "@/components/reviews/ReviewsSection";
import { SaveFavoriteControl } from "@/components/ui/SaveFavoriteControl";
import { DestinationCard } from "@/components/ui/DestinationCard";
import { AttractionCard } from "@/components/ui/AttractionCard";
import { ExperienceCard } from "@/components/ui/ExperienceCard";
import { EditorialReveal } from "@/components/ui/MotionPrimitives";
import { TravelRealityViewer } from "@/components/destinations/TravelRealityViewer";
import { TravelVideosSection } from "@/components/ui/TravelVideosSection";
import { AddToTripModal } from "@/components/trips/AddToTripModal";

interface WeatherResponse {
  source: string;
  status: string;
  error?: string;
  current?: {
    temperature_c?: number;
    humidity_pct?: number;
    wind_kmh?: number;
  } | null;
  daily?: Array<{
    date: string;
    temp_max_c: number | null;
    temp_min_c: number | null;
    precip_prob_pct: number | null;
  }>;
}

interface SavedPlaceRow {
  id: string;
  destination?: { id: string } | null;
  attraction?: { id: string } | null;
}

const BUDGET_TIER_CONFIG: Record<
  "budget" | "standard" | "premium",
  { label: string; factor: number; notes: string }
> = {
  budget: {
    label: "Budget Traveler",
    factor: 0.65,
    notes: "Hostels or simple guesthouses, street stalls, and public local buses/rail.",
  },
  standard: {
    label: "Standard Traveler",
    factor: 1.0,
    notes: "Well-rated 3-star boutique stays, casual dining, and regional transit.",
  },
  premium: {
    label: "Premium Traveler",
    factor: 2.1,
    notes: "4-star / heritage resorts, curated dining, and private car transfers.",
  },
};

const ATTRACTIONS_PER_PAGE = 6;

export function DestinationDetailClient({
  destination,
  initialAttractionSlug,
}: {
  destination: DestinationDetail;
  initialAttractionSlug?: string;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const { currency, setCurrency, formatMoney } = useLocale();

  const [savedDestId, setSavedDestId] = useState<string | null>(null);
  const [savedAttrMap, setSavedAttrMap] = useState<Map<string, string>>(new Map());
  const [savingDest, setSavingDest] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const [budgetTier, setBudgetTier] = useState<"budget" | "standard" | "premium">("standard");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [attrQuery, setAttrQuery] = useState("");
  const [attrSort, setAttrSort] = useState<"recommended" | "nearest" | "alphabetical" | "duration">(
    "recommended"
  );
  const [accessibleOnly, setAccessibleOnly] = useState(false);
  const [freeOnly, setFreeOnly] = useState(false);
  const [attrPage, setAttrPage] = useState(1);
  const [distanceUnit, setDistanceUnit] = useState<"km" | "mi">("km");
  const [tripModalAttr, setTripModalAttr] = useState<AttractionSummary | null>(null);

  const [selectedAttraction, setSelectedAttraction] = useState<AttractionSummary | null>(
    () =>
      (initialAttractionSlug &&
        destination.attractions.find((a) => a.slug === initialAttractionSlug)) ||
      destination.attractions[0] ||
      null
  );

  // Sync saved destination & attraction states for logged-in customer
  useEffect(() => {
    if (!user) {
      setSavedDestId(null);
      setSavedAttrMap(new Map());
      return;
    }
    api
      .get<SavedPlaceRow[]>("/saved-places")
      .then((rows) => {
        const destHit = rows.find((r) => r.destination?.id === destination.id);
        setSavedDestId(destHit?.id ?? null);
        const map = new Map<string, string>();
        rows.forEach((r) => {
          if (r.attraction?.id) map.set(r.attraction.id, r.id);
        });
        setSavedAttrMap(map);
      })
      .catch(() => {});
  }, [user, destination.id]);

  const { data: weather } = useQuery({
    queryKey: ["weather", destination.id],
    queryFn: () => api.get<WeatherResponse>(`/weather/destination/${destination.id}`),
  });

  const { data: experiences = [] } = useQuery({
    queryKey: ["experiences", destination.slug],
    queryFn: () => api.get<ExperienceItem[]>(`/destinations/${destination.slug}/experiences`),
  });

  const attractionCategories = useMemo(() => {
    const cats = new Set<string>();
    destination.attractions.forEach((a) => {
      if (a.category) cats.add(a.category);
    });
    return ["all", ...Array.from(cats)];
  }, [destination.attractions]);

  const filteredAttractions = useMemo(() => {
    const ql = attrQuery.toLowerCase().trim();
    const list = destination.attractions.filter((a) => {
      if (selectedCategory !== "all" && a.category !== selectedCategory) return false;
      if (ql && !a.name.toLowerCase().includes(ql) && !a.description.toLowerCase().includes(ql)) {
        return false;
      }
      if (accessibleOnly && !a.accessibility_notes) return false;
      if (freeOnly && a.estimated_entry_fee != null && Number(a.estimated_entry_fee) > 0) {
        return false;
      }
      return true;
    });

    if (attrSort === "alphabetical") {
      return [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    if (attrSort === "nearest") {
      return [...list].sort((a, b) => (a.distance_km ?? 9999) - (b.distance_km ?? 9999));
    }
    if (attrSort === "duration") {
      return [...list].sort(
        (a, b) => a.recommended_duration_minutes - b.recommended_duration_minutes
      );
    }
    return list;
  }, [destination.attractions, selectedCategory, attrQuery, accessibleOnly, freeOnly, attrSort]);

  useEffect(() => {
    setAttrPage(1);
  }, [selectedCategory, attrQuery, accessibleOnly, freeOnly, attrSort]);

  const totalAttrPages = Math.max(1, Math.ceil(filteredAttractions.length / ATTRACTIONS_PER_PAGE));
  const pagedAttractions = useMemo(() => {
    const start = (attrPage - 1) * ATTRACTIONS_PER_PAGE;
    return filteredAttractions.slice(start, start + ATTRACTIONS_PER_PAGE);
  }, [filteredAttractions, attrPage]);

  const baseDailyUsd = destination.estimated_daily_budget_usd
    ? Number(destination.estimated_daily_budget_usd)
    : null;
  const mapMarkers = useMemo(
    () =>
      filteredAttractions.map((a) => ({
        id: a.id,
        name: a.name,
        latitude: a.latitude,
        longitude: a.longitude,
        category: a.category,
        subtitle: `${a.category} · ${formatDurationMinutes(a.recommended_duration_minutes)}`,
      })),
    [filteredAttractions]
  );

  const activeTierMeta = BUDGET_TIER_CONFIG[budgetTier];
  const dailyEstimateUsd = baseDailyUsd ? Math.round(baseDailyUsd * activeTierMeta.factor) : null;
  const budgetBreakdown = dailyEstimateUsd
    ? [
        { label: "Accommodation", share: 0.42 },
        { label: "Food & Local Dining", share: 0.24 },
        { label: "Local Transportation", share: 0.14 },
        { label: "Activities & Cultural Entry", share: 0.12 },
        { label: "Miscellaneous", share: 0.08 },
      ]
    : [];

  const handleToggleSaveDestination = async () => {
    if (!user) {
      router.push(`/login?next=/destinations/${destination.slug}`);
      return;
    }
    setSavingDest(true);
    try {
      if (savedDestId) {
        await api.delete(`/saved-places/${savedDestId}`);
        setSavedDestId(null);
      } else {
        const res = await api.post<{ id: string }>("/saved-places", {
          destination_id: destination.id,
        });
        setSavedDestId(res.id);
      }
    } finally {
      setSavingDest(false);
    }
  };

  const handleToggleSaveAttraction = async (attr: AttractionSummary) => {
    if (!user) {
      router.push(`/login?next=/destinations/${destination.slug}`);
      return;
    }
    const existing = savedAttrMap.get(attr.id);
    if (existing) {
      await api.delete(`/saved-places/${existing}`);
      setSavedAttrMap((prev) => {
        const next = new Map(prev);
        next.delete(attr.id);
        return next;
      });
    } else {
      const res = await api.post<{ id: string }>("/saved-places", { attraction_id: attr.id });
      setSavedAttrMap((prev) => {
        const next = new Map(prev);
        next.set(attr.id, res.id);
        return next;
      });
    }
  };

  const handleShare = async () => {
    const url = typeof window !== "undefined" ? window.location.href : "";
    if (navigator.share) {
      try {
        await navigator.share({ title: `${destination.name} — TRIPORA`, url });
        return;
      } catch {
        // Fallback to copy
      }
    }
    if (navigator.clipboard && url) {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  const galleryPhotos = (destination.gallery || []).map((g) => ({
    src: g.url,
    alt: g.alt_text || destination.name,
    caption: g.alt_text,
    attribution: g.attribution,
    licenceName: g.licence_name,
    sourceUrl: g.source_page_url,
  }));

  return (
    <div className="bg-[#071411] text-[#F5F3EC]">
      {/* Hero */}
      <section className="relative min-h-[460px] sm:min-h-[540px] flex items-end overflow-hidden border-b border-[#F5F3EC]/10">
        {destination.hero_image_url ? (
          <Image
            src={destination.hero_image_url}
            alt={`${destination.name}, ${destination.country_name}`}
            fill
            priority
            className="object-cover scale-[1.02] transition-transform duration-1000 motion-reduce:transform-none"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#173B55] to-[#071411]" />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#071411] via-[#071411]/65 to-[#071411]/25"
        />
        <div className="tripora-hero-overlay relative mx-auto w-full max-w-[1360px] px-4 py-12 sm:px-6 lg:px-8">
          <nav
            aria-label="Breadcrumb"
            className="mb-4 flex flex-wrap items-center gap-1.5 text-xs text-[#A8B8B0]"
          >
            <Link href="/" className="hover:text-[#F5F3EC]">
              Home
            </Link>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            <Link href="/explore" className="hover:text-[#F5F3EC]">
              Explore
            </Link>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{destination.country_name}</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="font-medium text-[#E9B86A]">{destination.name}</span>
          </nav>

          <div className="flex flex-wrap items-center gap-2 mb-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#102B26]/90 border border-[#E9B86A]/40 px-3.5 py-1 text-xs font-medium text-[#E9B86A]">
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              {destination.region_name ? `${destination.region_name}, ` : ""}
              {destination.country_name}
            </span>
            {destination.travel_styles.map((style) => (
              <span
                key={style}
                className="rounded-full border border-[#F5F3EC]/20 bg-[#071411]/70 px-3 py-1 text-xs capitalize text-[#F5F3EC]"
              >
                {style}
              </span>
            ))}
          </div>

          <h1 className="font-heading text-4xl sm:text-6xl font-bold tracking-tight">
            {destination.name}
          </h1>
          {destination.tagline && (
            <p className="mt-2 font-editorial italic text-xl sm:text-2xl text-[#E9B86A]">
              {destination.tagline}
            </p>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-4 text-sm text-[#F5F3EC]/90">
            <span className="inline-flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
              Recommended: {destination.recommended_days_min}–{destination.recommended_days_max} days
            </span>
            <span className="inline-flex items-center gap-2">
              <Calendar className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
              Best Season: {destination.best_season}
            </span>
            <span className="inline-flex items-center gap-2">
              <Wallet className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
              Est. {formatMoney(destination.estimated_daily_budget_usd)} / day
            </span>
          </div>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              href={`/plan-trip?destination=${destination.slug}`}
              className="rounded-lg bg-[#E9B86A] px-5 py-2.5 text-sm font-semibold text-[#071411] hover:bg-[#f0c67e]"
            >
              Plan This Trip
            </Link>
            <button
              type="button"
              onClick={() => void handleToggleSaveDestination()}
              disabled={savingDest}
              className="inline-flex items-center gap-2 rounded-lg border border-[#F5F3EC]/25 bg-[#102B26]/80 px-5 py-2.5 text-sm font-medium text-[#F5F3EC] hover:border-[#E9B86A]"
            >
              {savedDestId ? (
                <>
                  <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                  Saved
                </>
              ) : (
                <>
                  <Bookmark className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
                  Save Destination
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => void handleShare()}
              className="inline-flex items-center gap-2 rounded-lg border border-[#F5F3EC]/25 bg-[#071411]/75 px-4 py-2.5 text-sm font-medium text-[#F5F3EC] hover:border-[#E9B86A]"
            >
              <Share2 className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
              {copiedLink ? "Link Copied!" : "Share"}
            </button>
            <SaveFavoriteControl destinationId={destination.id} compact />
            <Link
              href={`/assistant?destination=${destination.slug}`}
              className="rounded-lg border border-[#F5F3EC]/25 bg-[#071411]/75 px-4 py-2.5 text-sm font-medium text-[#F5F3EC] hover:bg-[#102B26]"
            >
              Ask AI Companion
            </Link>
            <Link
              href={`/stays?destination=${destination.slug}`}
              className="rounded-lg border border-[#F5F3EC]/25 bg-[#071411]/75 px-4 py-2.5 text-sm font-medium text-[#E9B86A] hover:bg-[#102B26]"
            >
              Find Stays &amp; Transport
            </Link>
            <a
              href="#destination-overview"
              className="ml-auto hidden sm:inline-flex items-center gap-1.5 text-xs text-[#A8B8B0] hover:text-[#E9B86A]"
            >
              Explore guide
              <ArrowDown className="h-3.5 w-3.5 animate-bounce motion-reduce:animate-none" aria-hidden="true" />
            </a>
          </div>
        </div>
      </section>

      <div id="destination-overview" className="mx-auto max-w-[1360px] px-4 py-12 sm:px-6 lg:px-8 space-y-16">
        {/* Overview & Why Visit (Ivory Editorial Band) + Live Weather */}
        <EditorialReveal>
        <section className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-8 space-y-6 tripora-ivory-surface rounded-3xl p-6 sm:p-8 shadow-lg">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-2xl font-bold text-[#071411]">Overview</h2>
                {destination.source_name && (
                  <span className="rounded-full border border-[#102B26]/15 bg-white px-3 py-1 text-[11px] text-[#475569]">
                    Source: <strong className="text-[#071411]">{destination.source_name}</strong> ·{" "}
                    <span className="capitalize">{destination.verification_status.replace("_", " ")}</span>
                  </span>
                )}
              </div>
              <p className="mt-3 text-[#334155] leading-relaxed">{destination.summary}</p>
            </div>

            {destination.why_visit.length > 0 && (
              <div className="rounded-2xl border border-[#102B26]/12 bg-white p-6">
                <h3 className="text-lg font-semibold text-[#102B26] mb-3">
                  Why Visit {destination.name}
                </h3>
                <ul className="grid gap-2.5 sm:grid-cols-2 text-sm text-[#1E293B]">
                  {destination.why_visit.map((reason) => (
                    <li key={reason} className="flex items-start gap-2.5">
                      <Compass className="h-4 w-4 text-[#1D7162] mt-0.5 shrink-0" aria-hidden="true" />
                      <span>{reason}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Key Travel Information Grid */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-[#102B26]/10 bg-white p-4">
                <p className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[#475569]">
                  <Languages className="h-3.5 w-3.5 text-[#1D7162]" aria-hidden="true" />
                  Language
                </p>
                <p className="mt-1 font-semibold text-sm uppercase text-[#071411]">
                  {destination.local_language || "Local regional language"}
                </p>
              </div>
              <div className="rounded-2xl border border-[#102B26]/10 bg-white p-4">
                <p className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[#475569]">
                  <Wallet className="h-3.5 w-3.5 text-[#1D7162]" aria-hidden="true" />
                  Local Currency
                </p>
                <p className="mt-1 font-semibold text-sm text-[#071411]">
                  {destination.local_currency || destination.default_currency || "USD"}
                </p>
              </div>
              <div className="rounded-2xl border border-[#102B26]/10 bg-white p-4">
                <p className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[#475569]">
                  <Globe className="h-3.5 w-3.5 text-[#1D7162]" aria-hidden="true" />
                  Timezone
                </p>
                <p className="mt-1 font-semibold text-sm text-[#071411]">{destination.timezone || "Local UTC"}</p>
              </div>
              <div className="rounded-2xl border border-[#102B26]/10 bg-white p-4">
                <p className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[#475569]">
                  <MapPin className="h-3.5 w-3.5 text-[#1D7162]" aria-hidden="true" />
                  Coordinates
                </p>
                <p className="mt-1 font-semibold text-sm text-[#071411]">
                  {destination.latitude.toFixed(2)}, {destination.longitude.toFixed(2)}
                </p>
              </div>
            </div>

            {(destination.historical_background ||
              destination.geography_notes ||
              destination.customs_notes ||
              destination.safety_advisory ||
              (destination.events_and_festivals && destination.events_and_festivals.length > 0)) && (
              <div className="grid gap-4 sm:grid-cols-2">
                {destination.historical_background && (
                  <div className="rounded-2xl border border-[#102B26]/10 bg-white p-5 space-y-1.5">
                    <h3 className="font-semibold text-sm text-[#071411]">Historical Background</h3>
                    <p className="text-xs leading-relaxed text-[#475569]">
                      {destination.historical_background}
                    </p>
                  </div>
                )}
                {destination.geography_notes && (
                  <div className="rounded-2xl border border-[#102B26]/10 bg-white p-5 space-y-1.5">
                    <h3 className="font-semibold text-sm text-[#071411]">Geography &amp; Setting</h3>
                    <p className="text-xs leading-relaxed text-[#475569]">
                      {destination.geography_notes}
                    </p>
                  </div>
                )}
                {destination.customs_notes && (
                  <div className="rounded-2xl border border-[#102B26]/10 bg-white p-5 space-y-1.5">
                    <h3 className="font-semibold text-sm text-[#071411]">Local Customs</h3>
                    <p className="text-xs leading-relaxed text-[#475569]">
                      {destination.customs_notes}
                    </p>
                  </div>
                )}
                {destination.safety_advisory && (
                  <div className="rounded-2xl border border-[#102B26]/10 bg-white p-5 space-y-1.5">
                    <h3 className="font-semibold text-sm text-[#071411]">Safety &amp; Visitor Guidance</h3>
                    <p className="text-xs leading-relaxed text-[#475569]">
                      {destination.safety_advisory}
                    </p>
                  </div>
                )}
                {destination.events_and_festivals && destination.events_and_festivals.length > 0 && (
                  <div className="sm:col-span-2 rounded-2xl border border-[#102B26]/10 bg-white p-5 space-y-2">
                    <h3 className="font-semibold text-sm text-[#071411]">Events &amp; Festivals</h3>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {destination.events_and_festivals.map((ev) => (
                        <div key={ev.name} className="rounded-xl bg-[#F5F3EC] p-3 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <strong className="text-[#071411]">{ev.name}</strong>
                            {ev.season_or_months && (
                              <span className="text-[11px] text-[#1D7162]">{ev.season_or_months}</span>
                            )}
                          </div>
                          {ev.description && (
                            <p className="mt-1 text-[#475569]">{ev.description}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <TourismQualityPanel
              targetType="destination"
              targetId={destination.id}
              quality={destination.quality_summary}
              officialWebsiteUrl={destination.official_website_url}
              sourceName={destination.source_name}
            />
          </div>

          {/* Live Open-Meteo Weather & Seasonal Climate */}
          <aside className="lg:col-span-4 space-y-5">
            <div className="rounded-3xl border border-[#F5F3EC]/12 bg-[#102B26]/75 p-6">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-semibold text-[#F5F3EC] inline-flex items-center gap-2">
                  <CloudSun className="h-5 w-5 text-[#E9B86A]" aria-hidden="true" />
                  Climate &amp; Weather
                </h3>
                <span className="text-[11px] uppercase tracking-wider text-[#A8B8B0]">
                  Open-Meteo
                </span>
              </div>
              {weather?.status === "live" && weather.current ? (
                <div className="space-y-3">
                  <div className="flex items-baseline justify-between">
                    <span className="text-3xl font-bold text-[#E9B86A]">
                      {weather.current.temperature_c}°C
                    </span>
                    <span className="text-xs text-[#A8B8B0]">
                      Humidity {weather.current.humidity_pct}% · Wind {weather.current.wind_kmh} km/h
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5 pt-2 border-t border-[#F5F3EC]/10 text-center text-xs">
                    {weather.daily?.slice(0, 5).map((d) => (
                      <div key={d.date} className="rounded-xl bg-[#071411]/60 p-2">
                        <span className="block text-[10px] text-[#A8B8B0]">{d.date.slice(5)}</span>
                        <span className="font-semibold text-[#F5F3EC]">
                          {d.temp_max_c !== null ? `${Math.round(d.temp_max_c)}°` : "—"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[#A8B8B0]">
                  Live forecast temporarily unavailable offline. Recommended seasonal window:{" "}
                  <strong className="text-[#F5F3EC]">{destination.best_season}</strong>.
                </p>
              )}
              <p className="mt-3 border-t border-[#F5F3EC]/10 pt-3 text-xs text-[#A8B8B0]">
                <strong className="text-[#F5F3EC]">Seasonal Window:</strong> {destination.best_season}
              </p>
            </div>

            <div className="rounded-3xl border border-[#F5F3EC]/12 bg-[#102B26]/65 p-6">
              <h3 className="font-semibold text-[#F5F3EC] inline-flex items-center gap-2 mb-2">
                <Info className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
                Planning Snapshot
              </h3>
              <p className="text-xs text-[#A8B8B0] leading-relaxed">
                {destination.budget_assumptions ||
                  "Daily estimates are informational planning guidance only. Confirm accommodation and attraction fees before booking."}
              </p>
              {destination.updated_at && (
                <p className="mt-2 text-[11px] text-[#A8B8B0]/80">
                  Last updated: {new Date(destination.updated_at).toLocaleDateString()}
                </p>
              )}
            </div>
          </aside>
        </section>
        </EditorialReveal>

        {/* Estimated Daily Budget Planner */}
        {dailyEstimateUsd !== null && (
          <section className="rounded-3xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E9B86A]">
                  Estimated Daily Expenses
                </p>
                <h2 className="mt-1 text-2xl font-bold text-[#F5F3EC]">
                  Travel Budget Estimator (~{formatMoney(dailyEstimateUsd)} / day)
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(["budget", "standard", "premium"] as const).map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setBudgetTier(tier)}
                    aria-pressed={budgetTier === tier}
                    className={`rounded-lg px-3.5 py-2 text-xs font-semibold capitalize transition-colors ${
                      budgetTier === tier
                        ? "bg-[#E9B86A] text-[#071411]"
                        : "border border-[#F5F3EC]/15 bg-[#071411] text-[#A8B8B0] hover:text-[#F5F3EC]"
                    }`}
                  >
                    {tier}
                  </button>
                ))}
                <select
                  aria-label="Budget currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="rounded-lg border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-xs text-[#F5F3EC]"
                >
                  {["USD", "INR", "EUR", "JPY"].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {budgetBreakdown.map((item) => (
                <div
                  key={item.label}
                  className="rounded-2xl border border-[#F5F3EC]/10 bg-[#071411]/70 p-4"
                >
                  <p className="text-xs text-[#A8B8B0]">{item.label}</p>
                  <p className="mt-1 text-lg font-bold text-[#E9B86A]">
                    {formatMoney(Math.round(dailyEstimateUsd * item.share))}
                  </p>
                  <p className="mt-0.5 text-[10px] text-[#A8B8B0]/80">Est. / day</p>
                </div>
              ))}
            </div>

            <p className="text-xs text-[#A8B8B0]">
              <strong className="text-[#F5F3EC]">{activeTierMeta.label}:</strong> {activeTierMeta.notes}{" "}
              All figures are approximate estimates — not confirmed live ticket or hotel prices.
            </p>
          </section>
        )}

        {/* Attraction Discovery System & Interactive Map */}
        <section className="space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E9B86A]">
                Attraction Discovery &amp; Coordinates
              </p>
              <h2 className="mt-1 text-2xl sm:text-3xl font-bold text-[#F5F3EC]">
                Must-Visit Attractions &amp; Interactive Map
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#A8B8B0]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="Filter attractions within destination"
                  value={attrQuery}
                  onChange={(e) => setAttrQuery(e.target.value)}
                  placeholder="Search attractions..."
                  className="rounded-lg border border-[#F5F3EC]/15 bg-[#0b1c18] pl-8 pr-3 py-1.5 text-xs text-[#F5F3EC] placeholder:text-[#A8B8B0]/65"
                />
              </div>

              <select
                aria-label="Sort attractions"
                value={attrSort}
                onChange={(e) =>
                  setAttrSort(
                    e.target.value as "recommended" | "nearest" | "alphabetical" | "duration"
                  )
                }
                className="rounded-lg border border-[#F5F3EC]/15 bg-[#0b1c18] px-3 py-1.5 text-xs text-[#F5F3EC]"
              >
                <option value="recommended">Recommended</option>
                <option value="nearest">Nearest to Center</option>
                <option value="alphabetical">Alphabetical</option>
                <option value="duration">Visit Duration</option>
              </select>

              <button
                type="button"
                onClick={() => setAccessibleOnly((v) => !v)}
                aria-pressed={accessibleOnly}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                  accessibleOnly
                    ? "bg-[#E9B86A] text-[#071411]"
                    : "border border-[#F5F3EC]/15 bg-[#0b1c18] text-[#A8B8B0]"
                }`}
              >
                Accessibility Notes
              </button>

              <button
                type="button"
                onClick={() => setFreeOnly((v) => !v)}
                aria-pressed={freeOnly}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                  freeOnly
                    ? "bg-[#E9B86A] text-[#071411]"
                    : "border border-[#F5F3EC]/15 bg-[#0b1c18] text-[#A8B8B0]"
                }`}
              >
                No Listed Fee
              </button>

              <button
                type="button"
                onClick={() => setDistanceUnit((u) => (u === "km" ? "mi" : "km"))}
                className="rounded-lg border border-[#F5F3EC]/15 bg-[#0b1c18] px-2.5 py-1.5 text-xs text-[#E9B86A]"
              >
                {distanceUnit}
              </button>
            </div>
          </div>

          {attractionCategories.length > 2 && (
            <div className="flex flex-wrap gap-1.5">
              {attractionCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                    selectedCategory === cat
                      ? "bg-[#E9B86A] text-[#071411]"
                      : "border border-[#F5F3EC]/15 bg-[#0b1c18] text-[#A8B8B0] hover:text-[#F5F3EC]"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7 space-y-3">
              <DestinationMap
                centerLat={selectedAttraction?.latitude ?? destination.latitude}
                centerLon={selectedAttraction?.longitude ?? destination.longitude}
                zoom={12}
                heightClass="h-[460px]"
                markers={mapMarkers}
                selectedMarkerId={selectedAttraction?.id ?? null}
                enableClustering={true}
                onSelectMarker={(m) => {
                  const found = filteredAttractions.find((a) => a.id === m.id);
                  if (found) setSelectedAttraction(found);
                }}
              />

              {selectedAttraction && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E9B86A]/35 bg-[#0b1f1a] px-4 py-3 text-xs">
                  <div>
                    <span className="uppercase tracking-wider text-[#E9B86A] mr-2">
                      {selectedAttraction.category}
                    </span>
                    <strong className="text-sm text-[#F5F3EC]">{selectedAttraction.name}</strong>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setTripModalAttr(selectedAttraction)}
                      className="rounded-lg border border-[#F5F3EC]/20 px-3 py-1.5 font-medium text-[#F5F3EC] hover:border-[#E9B86A]"
                    >
                      Add to Trip
                    </button>
                    <Link
                      href={`/attractions/${selectedAttraction.slug}`}
                      className="rounded-lg bg-[#E9B86A] px-3 py-1.5 font-semibold text-[#071411]"
                    >
                      View Details
                    </Link>
                  </div>
                </div>
              )}
            </div>

            <div className="lg:col-span-5 flex flex-col justify-between gap-3">
              {pagedAttractions.length === 0 ? (
                <div className="rounded-xl border border-[#F5F3EC]/12 bg-[#0c1e1a] p-8 text-center text-sm text-[#A8B8B0]">
                  No attractions match your active filters.
                </div>
              ) : (
                <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
                  {pagedAttractions.map((attr) => (
                    <AttractionCard
                      key={attr.id}
                      attraction={attr}
                      active={selectedAttraction?.id === attr.id}
                      distanceUnit={distanceUnit}
                      isSaved={savedAttrMap.has(attr.id)}
                      onLocate={(a) => setSelectedAttraction(a)}
                      onToggleSave={(a) => void handleToggleSaveAttraction(a)}
                      onAddToTrip={(a) => setTripModalAttr(a)}
                    />
                  ))}
                </div>
              )}

              {totalAttrPages > 1 && (
                <div className="flex items-center justify-between pt-2 text-xs text-[#A8B8B0]">
                  <button
                    type="button"
                    disabled={attrPage <= 1}
                    onClick={() => setAttrPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#F5F3EC]/15 px-3 py-1.5 text-[#F5F3EC] disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    Prev
                  </button>
                  <span>
                    Page {attrPage} of {totalAttrPages}
                  </span>
                  <button
                    type="button"
                    disabled={attrPage >= totalAttrPages}
                    onClick={() => setAttrPage((p) => Math.min(totalAttrPages, p + 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#F5F3EC]/15 px-3 py-1.5 text-[#F5F3EC] disabled:opacity-40"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Travel Reality Mode & Verified Visual Archive */}
        {galleryPhotos.length > 0 && (
          <EditorialReveal>
            <TravelRealityViewer
              photos={galleryPhotos}
              destinationName={destination.name}
              latitude={destination.latitude}
              longitude={destination.longitude}
            />
          </EditorialReveal>
        )}

        {/* Helpful Travel Videos & Short Reels */}
        <EditorialReveal>
          <TravelVideosSection placeName={destination.name} contextLabel="Destination" />
        </EditorialReveal>

        {/* Best Experiences */}
        {experiences.length > 0 && (
          <section className="space-y-6 border-t border-[#F5F3EC]/10 pt-12">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E9B86A]">
                Curated Highlights
              </p>
              <h2 className="mt-1 text-2xl sm:text-3xl font-bold text-[#F5F3EC]">
                Best Experiences in {destination.name}
              </h2>
            </div>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {experiences.slice(0, 6).map((exp) => (
                <ExperienceCard
                  key={exp.id}
                  title={exp.title}
                  location={exp.location}
                  description={exp.description}
                  imageUrl={exp.image_url || destination.hero_image_url || "/images/destinations/rameswaram.png"}
                  href={exp.href}
                  duration={exp.duration || undefined}
                />
              ))}
            </div>
          </section>
        )}

        {/* Getting There: Flights, Trains & Buses */}
        {destination.transit_details &&
          (destination.transit_details.flights.length > 0 ||
            destination.transit_details.trains.length > 0 ||
            destination.transit_details.buses.length > 0) && (
            <section className="space-y-6 border-t border-[#F5F3EC]/10 pt-12">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E9B86A]">
                  Connectivity &amp; Routes
                </p>
                <h2 className="mt-1 text-2xl sm:text-3xl font-bold text-[#F5F3EC]">
                  Getting There: Flights, Trains &amp; Buses
                </h2>
                <p className="mt-1 text-xs text-[#A8B8B0]">
                  Reference hub connections. Confirm live timetables and fares with official
                  carriers prior to travel.
                </p>
              </div>

              <div className="grid gap-6 md:grid-cols-3">
                {/* Flights */}
                <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0c1e1a] p-6 space-y-4">
                  <div className="flex items-center gap-2.5 text-[#E9B86A]">
                    <Plane className="h-5 w-5" aria-hidden="true" />
                    <h3 className="font-semibold text-[#F5F3EC]">By Flight</h3>
                  </div>
                  {destination.transit_details.flights.length === 0 ? (
                    <p className="text-xs text-[#A8B8B0]">No direct commercial airport listed.</p>
                  ) : (
                    <ul className="space-y-4">
                      {destination.transit_details.flights.map((f) => (
                        <li key={f.hub_name} className="space-y-1 border-t border-[#F5F3EC]/8 pt-3 first:border-t-0 first:pt-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-sm text-[#F5F3EC]">{f.hub_name}</span>
                            {f.hub_code && (
                              <span className="rounded bg-[#102B26] px-2 py-0.5 font-mono text-[11px] text-[#E9B86A]">
                                {f.hub_code}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#A8B8B0] leading-relaxed">{f.summary}</p>
                          {f.estimated_transfer && (
                            <p className="text-[11px] text-[#F5F3EC]/80">
                              Transfer: {f.estimated_transfer}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Trains */}
                <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0c1e1a] p-6 space-y-4">
                  <div className="flex items-center gap-2.5 text-[#E9B86A]">
                    <Train className="h-5 w-5" aria-hidden="true" />
                    <h3 className="font-semibold text-[#F5F3EC]">By Train &amp; Rail</h3>
                  </div>
                  {destination.transit_details.trains.length === 0 ? (
                    <p className="text-xs text-[#A8B8B0]">No passenger rail line listed.</p>
                  ) : (
                    <ul className="space-y-4">
                      {destination.transit_details.trains.map((t) => (
                        <li key={t.hub_name} className="space-y-1 border-t border-[#F5F3EC]/8 pt-3 first:border-t-0 first:pt-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-sm text-[#F5F3EC]">{t.hub_name}</span>
                            {t.hub_code && (
                              <span className="rounded bg-[#102B26] px-2 py-0.5 font-mono text-[11px] text-[#E9B86A]">
                                {t.hub_code}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#A8B8B0] leading-relaxed">{t.summary}</p>
                          {t.estimated_transfer && (
                            <p className="text-[11px] text-[#F5F3EC]/80">
                              Access: {t.estimated_transfer}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Buses */}
                <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0c1e1a] p-6 space-y-4">
                  <div className="flex items-center gap-2.5 text-[#E9B86A]">
                    <Bus className="h-5 w-5" aria-hidden="true" />
                    <h3 className="font-semibold text-[#F5F3EC]">By Bus &amp; Road</h3>
                  </div>
                  {destination.transit_details.buses.length === 0 ? (
                    <p className="text-xs text-[#A8B8B0]">Regional road transfers apply.</p>
                  ) : (
                    <ul className="space-y-4">
                      {destination.transit_details.buses.map((b) => (
                        <li key={b.hub_name} className="space-y-1 border-t border-[#F5F3EC]/8 pt-3 first:border-t-0 first:pt-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-sm text-[#F5F3EC]">{b.hub_name}</span>
                            {b.hub_code && (
                              <span className="rounded bg-[#102B26] px-2 py-0.5 font-mono text-[11px] text-[#E9B86A]">
                                {b.hub_code}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#A8B8B0] leading-relaxed">{b.summary}</p>
                          {b.estimated_transfer && (
                            <p className="text-[11px] text-[#F5F3EC]/80">
                              Last-mile: {b.estimated_transfer}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {destination.transit_details.local_notes && (
                <p className="rounded-xl border border-[#F5F3EC]/10 bg-[#102B26]/60 px-4 py-3 text-xs text-[#A8B8B0]">
                  <strong className="text-[#F5F3EC]">Local transit note:</strong>{" "}
                  {destination.transit_details.local_notes}
                </p>
              )}
            </section>
          )}

        {/* Local Experiences, Food, Culture & Tips */}
        <section className="grid gap-6 md:grid-cols-3">
          <div className="rounded-3xl border border-[#F5F3EC]/12 bg-[#102B26]/65 p-6">
            <h3 className="flex items-center gap-2 font-semibold text-[#E9B86A] mb-3">
              <Compass className="h-5 w-5" aria-hidden="true" />
              Local Experiences
            </h3>
            <ul className="space-y-2.5 text-sm text-[#A8B8B0]">
              {destination.local_experiences.map((item) => (
                <li key={item}>• {item}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-3xl border border-[#F5F3EC]/12 bg-[#102B26]/65 p-6">
            <h3 className="flex items-center gap-2 font-semibold text-[#E9B86A] mb-3">
              <Utensils className="h-5 w-5" aria-hidden="true" />
              Food &amp; Culture
            </h3>
            <ul className="space-y-2 text-sm text-[#A8B8B0] mb-3">
              {destination.food_and_cuisine.map((item) => (
                <li key={item}>• {item}</li>
              ))}
            </ul>
            <p className="text-xs text-[#A8B8B0] border-t border-[#F5F3EC]/10 pt-3">
              {destination.culture_and_traditions}
            </p>
          </div>

          <div className="rounded-3xl border border-[#F5F3EC]/12 bg-[#102B26]/65 p-6">
            <h3 className="flex items-center gap-2 font-semibold text-[#E9B86A] mb-3">
              <Train className="h-5 w-5" aria-hidden="true" />
              Getting There &amp; Travel Tips
            </h3>
            <p className="text-sm text-[#A8B8B0] leading-relaxed mb-3">
              {destination.transportation_info}
            </p>
            <ul className="space-y-1.5 text-xs text-[#A8B8B0] border-t border-[#F5F3EC]/10 pt-3">
              {destination.travel_tips.map((tip) => (
                <li key={tip}>• {tip}</li>
              ))}
            </ul>
          </div>
        </section>

        {/* FAQs & Reviews */}
        <section className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-6 space-y-4">
            <h2 className="text-2xl font-bold text-[#F5F3EC]">Frequently Asked Questions</h2>
            <div className="space-y-3">
              {destination.faqs.map((faq) => (
                <div
                  key={faq.question}
                  className="rounded-2xl border border-[#F5F3EC]/12 bg-[#102B26]/60 p-5"
                >
                  <h3 className="font-semibold text-[#F5F3EC]">{faq.question}</h3>
                  <p className="mt-2 text-sm text-[#A8B8B0]">{faq.answer}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6">
            <ReviewsSection destinationId={destination.id} targetLabel={destination.name} />
          </div>
        </section>

        {/* Nearby Destinations with Verified Geographical Distances */}
        {destination.nearby_destinations.length > 0 && (
          <section className="border-t border-[#F5F3EC]/10 pt-12">
            <div className="mb-6 flex items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E9B86A]">
                  Regional Connections
                </p>
                <h2 className="mt-1 text-2xl font-bold text-[#F5F3EC]">Nearby Destinations</h2>
              </div>
              <Link href="/explore" className="text-xs font-semibold text-[#E9B86A] hover:underline">
                View All →
              </Link>
            </div>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {destination.nearby_destinations.map((d) => (
                <div key={d.id} className="space-y-1.5">
                  <DestinationCard destination={d} />
                  {d.distance_km != null && (
                    <p className="px-1 text-xs text-[#A8B8B0]">
                      Approx. <strong className="text-[#F5F3EC]">{d.distance_km} km</strong> away
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        <GuideAdSlot destinationName={destination.name} regionName={destination.region_name} />
      </div>

      <AddToTripModal
        open={Boolean(tripModalAttr)}
        onClose={() => setTripModalAttr(null)}
        attraction={tripModalAttr}
        destinationSlug={destination.slug}
      />
    </div>
  );
}
