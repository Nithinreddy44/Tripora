"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Bus,
  Calendar,
  Check,
  Compass,
  ExternalLink,
  Hotel,
  Loader2,
  MapPin,
  Plane,
  Search,
  Sparkles,
  Train,
  Users,
  Wallet,
  X,
} from "lucide-react";
import type { DestinationSummary, TripDetail } from "@tripora/shared-types";
import { api, ApiError } from "@/lib/api";
import { trackEvent } from "@/lib/analytics";
import { useAuth } from "@/lib/auth-context";
import { useLocale } from "@/lib/locale-context";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { Button } from "@/components/ui/Button";
import { DestinationMap } from "@/components/maps/DestinationMap";

const STEPS = [
  { id: 0, title: "Where & When", subtitle: "Destination & dates", icon: MapPin },
  { id: 1, title: "Who & Budget", subtitle: "Travelers & spend", icon: Users },
  { id: 2, title: "Style & Create", subtitle: "Interests & pace", icon: Sparkles },
] as const;

const INTEREST_OPTIONS: Array<{ slug: string; label: string }> = [
  { slug: "nature", label: "Nature" },
  { slug: "beaches", label: "Beaches" },
  { slug: "mountains", label: "Mountains" },
  { slug: "adventure", label: "Adventure" },
  { slug: "historical_places", label: "Historical places" },
  { slug: "religious_places", label: "Religious places" },
  { slug: "culture", label: "Culture" },
  { slug: "food", label: "Food" },
  { slug: "shopping", label: "Shopping" },
  { slug: "photography", label: "Photography" },
  { slug: "wildlife", label: "Wildlife" },
  { slug: "relaxation", label: "Relaxation" },
  { slug: "family_activities", label: "Family activities" },
  { slug: "nightlife", label: "Nightlife" },
];

const BUDGET_OPTIONS: Array<{
  tier: "budget" | "standard" | "premium" | "luxury";
  label: string;
  hint: string;
}> = [
  { tier: "budget", label: "Budget", hint: "Hostels, street food & public transit" },
  { tier: "standard", label: "Standard", hint: "Comfort hotels, local cafes & cabs" },
  { tier: "premium", label: "Premium", hint: "Boutique stays & curated tours" },
  { tier: "luxury", label: "Luxury", hint: "Resorts, fine dining & private car" },
];

const PACE_OPTIONS: Array<{
  key: "relaxed" | "balanced" | "packed";
  title: string;
  desc: string;
}> = [
  { key: "relaxed", title: "Relaxed", desc: "1–2 stops/day with slow mornings" },
  { key: "balanced", title: "Balanced", desc: "2–3 top sights/day with lunch breaks" },
  { key: "packed", title: "Packed", desc: "4+ clustered stops/day for maximizers" },
];

const TRANSPORT_OPTIONS = [
  { key: "driving", label: "Car / Cab", note: "Road routing when available" },
  { key: "walking", label: "Walking", note: "Great for heritage precincts" },
  { key: "public_transport", label: "Train / Bus", note: "Local transit & rail" },
  { key: "cycling", label: "Cycling", note: "Bike-friendly corridors" },
  { key: "mixed", label: "Mixed", note: "Walking + regional transit" },
];

function normalizeSearchText(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function collapseRepeatedAndVowels(value: string): string {
  return normalizeSearchText(value).replace(/[aeiou]+/g, "").replace(/(.)\1+/g, "$1");
}

function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i++) dp[i][0] = i;
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[a.length][b.length];
}

function scoreDestinationMatch(d: DestinationSummary, rawQuery: string): number {
  const q = rawQuery.toLowerCase().trim();
  if (!q) return 1;
  const name = d.name.toLowerCase();
  const country = d.country_name.toLowerCase();
  const region = (d.region_name ?? "").toLowerCase();
  const slug = d.slug.toLowerCase();

  if (name === q) return 100;
  if (name.startsWith(q)) return 90;
  if (name.includes(q) || country.includes(q) || region.includes(q) || slug.includes(q)) return 75;

  const qNorm = normalizeSearchText(q);
  const nameNorm = normalizeSearchText(name);
  if (qNorm.length >= 3) {
    if (nameNorm.includes(qNorm)) return 65;
    const dist = editDistance(qNorm, nameNorm);
    const maxAllowed = qNorm.length <= 5 ? 1 : 2;
    if (dist <= maxAllowed) return 55 - dist * 5;

    const qCons = collapseRepeatedAndVowels(q);
    const nameCons = collapseRepeatedAndVowels(name);
    if (qCons.length >= 3 && (nameCons === qCons || nameCons.includes(qCons) || qCons.includes(nameCons))) {
      return 50;
    }
  }
  return 0;
}

interface TravelTrainItem {
  id: string;
  provider_name: string;
  train_number?: string | null;
  train_name: string;
  departure_station: string;
  arrival_station: string;
  departure_time?: string | null;
  arrival_time?: string | null;
  duration_minutes?: number | null;
  travel_classes?: string[];
  booking_url?: string | null;
}

interface TravelBusItem {
  id: string;
  provider_name: string;
  operator_name: string;
  bus_type?: string | null;
  boarding_point?: string | null;
  dropping_point?: string | null;
  departure_time?: string | null;
  arrival_time?: string | null;
  duration_minutes?: number | null;
  price_amount?: number | string | null;
  currency?: string;
  booking_url?: string | null;
}

interface TravelServiceItem {
  id: string;
  provider_name: string;
  title: string;
  subtitle?: string | null;
  category: string;
  price_amount?: number | string | null;
  currency?: string | null;
  rating?: number | null;
  booking_url?: string | null;
}

interface LocalTransportItem {
  mode: string;
  title: string;
  notes?: string | null;
  estimated_fare_text?: string | null;
}

interface TravelHubBundle {
  origin_query: string;
  destination_name: string;
  departure_date: string;
  return_date?: string | null;
  outbound_trains: TravelTrainItem[];
  outbound_buses: TravelBusItem[];
  outbound_flights: TravelServiceItem[];
  stays: TravelServiceItem[];
  local_transport: LocalTransportItem[];
}

function formatLocalIsoDate(dt: Date): string {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDaysIso(baseIso: string, days: number): string {
  const dt = new Date(`${baseIso}T12:00:00`);
  dt.setDate(dt.getDate() + Math.max(1, days));
  return formatLocalIsoDate(dt);
}

function computeInclusiveEndDate(startIso: string, days: number): string {
  const dt = new Date(`${startIso}T12:00:00`);
  if (Number.isNaN(dt.getTime())) return "";
  dt.setDate(dt.getDate() + Math.max(1, days) - 1);
  return formatLocalIsoDate(dt);
}

function computeInclusiveStartDate(endIso: string, days: number): string {
  const dt = new Date(`${endIso}T12:00:00`);
  if (Number.isNaN(dt.getTime())) return "";
  dt.setDate(dt.getDate() - (Math.max(1, days) - 1));
  return formatLocalIsoDate(dt);
}

function formatReadableDate(iso: string): string {
  const dt = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(dt);
}

function defaultTomorrowIso(): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + 1);
  return dt.toISOString().slice(0, 10);
}

function PlanTripContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialDestSlug = searchParams.get("destination") || "rameswaram-india";
  const editTripId = searchParams.get("tripId");
  const { user, openAuthModal, refreshUser } = useAuth();
  const { currency, setCurrency, formatMoney } = useLocale();

  useEffect(() => {
    if (editTripId) {
      router.replace(`/trips/${editTripId}`);
    }
  }, [editTripId, router]);

  useEffect(() => {
    trackEvent("plan_trip_start", { source: "wizard" });
  }, []);

  const { data: destinations = [] } = useQuery({
    queryKey: ["destinations-all-planner"],
    queryFn: () => api.get<DestinationSummary[]>("/destinations?limit=100"),
  });

  const [step, setStep] = useState(0);
  const [originCity, setOriginCity] = useState("Hyderabad");
  const [destSearch, setDestSearch] = useState("");
  const [selectedSlug, setSelectedSlug] = useState(initialDestSlug);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [durationDays, setDurationDays] = useState(3);
  const [adultsCount, setAdultsCount] = useState(2);
  const [childrenCount, setChildrenCount] = useState(0);
  const [infantsCount, setInfantsCount] = useState(0);
  const [budgetTier, setBudgetTier] = useState<"budget" | "standard" | "premium" | "luxury">("standard");
  const [customBudget, setCustomBudget] = useState("");
  const [pace, setPace] = useState<"relaxed" | "balanced" | "packed">("balanced");
  const [interests, setInterests] = useState<string[]>([
    "religious_places",
    "historical_places",
    "culture",
  ]);
  const [transportModes, setTransportModes] = useState<string[]>(["driving"]);

  const [trip, setTrip] = useState<TripDetail | null>(null);
  const [travelBundle, setTravelBundle] = useState<TravelHubBundle | null>(null);
  const [travelLoading, setTravelLoading] = useState(false);
  const [activeTravelTab, setActiveTravelTab] = useState<"trains" | "buses" | "stays" | "flights">("trains");
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const filteredDestinations = useMemo(() => {
    const q = destSearch.toLowerCase().trim();
    if (!q) return destinations;
    return destinations
      .map((d) => ({ dest: d, score: scoreDestinationMatch(d, q) }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((entry) => entry.dest);
  }, [destinations, destSearch]);

  const popularQuickPicks = useMemo(() => {
    const featured = destinations.filter((d) => d.is_featured);
    return (featured.length > 0 ? featured : destinations).slice(0, 6);
  }, [destinations]);

  useEffect(() => {
    if (!destSearch.trim() || filteredDestinations.length === 0) return;
    const stillVisible = filteredDestinations.some((d) => d.slug === selectedSlug);
    if (!stillVisible) {
      setSelectedSlug(filteredDestinations[0].slug);
    }
  }, [destSearch, filteredDestinations, selectedSlug]);

  const selectedDest = useMemo(
    () => destinations.find((d) => d.slug === selectedSlug) ?? destinations[0],
    [destinations, selectedSlug]
  );

  useEffect(() => {
    if (!startDate || !endDate) return;
    const s = new Date(startDate);
    const e = new Date(endDate);
    const diff = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
    if (diff >= 1 && diff <= 21) {
      setDurationDays(diff);
    }
  }, [startDate, endDate]);

  const dateValidationError = useMemo(() => {
    if (startDate && endDate) {
      if (endDate < startDate) {
        return "End date cannot be earlier than start date.";
      }
      const s = new Date(startDate);
      const e = new Date(endDate);
      const diff = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
      if (diff > 21) return "Maximum single-itinerary duration is 21 days.";
    }
    return null;
  }, [startDate, endDate]);

  const toggleInterest = (slug: string) => {
    setInterests((prev) =>
      prev.includes(slug) ? (prev.length > 1 ? prev.filter((x) => x !== slug) : prev) : [...prev, slug]
    );
  };

  const toggleTransport = (key: string) => {
    setTransportModes((prev) =>
      prev.includes(key) ? (prev.length > 1 ? prev.filter((x) => x !== key) : prev) : [...prev, key]
    );
  };

  const totalTravelers = adultsCount + childrenCount + infantsCount;

  const loadTravelBundle = async (destSlug: string, customOrigin?: string) => {
    const depDate = startDate || defaultTomorrowIso();
    const retDate = endDate && endDate > depDate ? endDate : addDaysIso(depDate, durationDays);
    setTravelLoading(true);
    try {
      const res = await api.post<TravelHubBundle>("/travel/search", {
        origin_query: (customOrigin ?? originCity).trim() || "Hyderabad",
        destination_slug: destSlug,
        departure_date: depDate,
        return_date: retDate,
        is_round_trip: true,
        adults: Math.max(1, adultsCount),
        children: childrenCount,
        rooms: Math.max(1, Math.ceil((adultsCount + childrenCount) / 2)),
        accommodation_category: budgetTier === "budget" ? "hostel_or_budget" : budgetTier === "luxury" ? "luxury_resort" : "standard_hotel",
        preferred_transport: "all",
        currency,
      });
      setTravelBundle(res);
    } catch {
      setTravelBundle(null);
    } finally {
      setTravelLoading(false);
    }
  };

  const executeGenerate = async () => {
    if (totalTravelers < 1) {
      setErrorMsg("At least 1 traveler is required.");
      return;
    }
    if (dateValidationError) {
      setErrorMsg(dateValidationError);
      return;
    }
    if (!selectedDest) return;
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const generated = await api.post<TripDetail>("/itineraries/generate", {
        destination_id: selectedDest.id,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
        duration_days: durationDays,
        travelers_count: totalTravelers,
        adults_count: adultsCount,
        children_count: childrenCount,
        infants_count: infantsCount,
        budget_tier: budgetTier,
        currency_code: currency,
        custom_budget_usd: customBudget ? Number(customBudget) : undefined,
        pace,
        interests,
        transport_modes: transportModes,
      });
      setTrip(generated);
      setStatusMsg("Your trip plan is ready with trains, buses, and stays.");
      void loadTravelBundle(selectedDest.slug);
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        await refreshUser(true);
        openAuthModal("login", {
          subtitle: "Your session expired. Sign in to generate and save your itinerary.",
          onSuccess: () => void executeGenerate(),
        });
        return;
      }
      setErrorMsg(err instanceof Error ? err.message : "Could not generate itinerary.");
    } finally {
      setBusy(false);
    }
  };

  const handleGenerate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!user) {
      openAuthModal("login", {
        subtitle: "Sign in to generate and save your grounded itinerary.",
        onSuccess: () => void executeGenerate(),
      });
      return;
    }
    await executeGenerate();
  };

  return (
    <div className="mx-auto max-w-[1320px] px-4 pt-8 pb-32 sm:px-6 lg:px-8 lg:pb-12 space-y-7">
      {/* Header */}
      <div className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E9B86A]">
          Smart Trip Planner
        </p>
        <h1 className="mt-2 font-heading text-3xl sm:text-4xl font-bold text-[#F5F3EC]">
          Plan Your Trip in 3 Simple Steps
        </h1>
        <p className="mt-2 text-sm text-[#A8B8B0]">
          Pick your destination, group size, and travel style. We build a day-by-day plan using
          verified places and realistic travel times.
        </p>
      </div>

      {/* 3-Step Visual Progress Bar */}
      <nav aria-label="Planner steps" className="grid grid-cols-3 gap-2.5 sm:gap-4">
        {STEPS.map((s) => {
          const Icon = s.icon;
          const isCurrent = step === s.id;
          const isDone = step > s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setStep(s.id)}
              className={`group flex items-center gap-3 rounded-2xl border p-3 sm:p-4 text-left transition-all ${
                isCurrent
                  ? "border-[#E9B86A] bg-[#102B26] text-[#F5F3EC] shadow-md"
                  : isDone
                    ? "border-emerald-400/35 bg-[#0b1f1a] text-[#F5F3EC]"
                    : "border-[#F5F3EC]/12 bg-[#0b1c18] text-[#A8B8B0] hover:border-[#F5F3EC]/25"
              }`}
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${
                  isCurrent
                    ? "bg-[#E9B86A] text-[#071411]"
                    : isDone
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-[#F5F3EC]/10 text-[#A8B8B0]"
                }`}
              >
                {isDone ? <Check className="h-4 w-4" aria-hidden="true" /> : <Icon className="h-4 w-4" aria-hidden="true" />}
              </span>
              <span className="min-w-0">
                <span className="block text-[10px] font-semibold uppercase tracking-wider opacity-75">
                  Step {s.id + 1} of 3
                </span>
                <span className="block truncate text-xs sm:text-sm font-semibold">{s.title}</span>
                <span className="hidden sm:block truncate text-[11px] opacity-70">{s.subtitle}</span>
              </span>
            </button>
          );
        })}
      </nav>

      <div className="grid gap-8 lg:grid-cols-12 items-start">
        {/* Left/Main Wizard Card */}
        <form
          onSubmit={handleGenerate}
          className="lg:col-span-7 rounded-3xl border border-[#F5F3EC]/15 bg-[#102B26]/80 p-5 sm:p-8 space-y-6"
        >
          {/* STEP 1: WHERE & WHEN */}
          {step === 0 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold text-[#F5F3EC]">Where do you want to go?</h2>
                <p className="mt-1 text-xs text-[#A8B8B0]">
                  Search by city, state, or country — or tap a popular destination below.
                </p>
              </div>

              {/* Unified Search Input */}
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A8B8B0]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="Search destinations"
                  value={destSearch}
                  onChange={(e) => setDestSearch(e.target.value)}
                  placeholder="Type a place (e.g. Shirdi, Goa, Jaipur, Bali)..."
                  className="w-full rounded-xl border border-[#F5F3EC]/20 bg-[#071411] pl-10 pr-10 py-3 text-sm text-[#F5F3EC] placeholder:text-[#A8B8B0]/60 focus:border-[#E9B86A] focus:outline-none"
                />
                {destSearch && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setDestSearch("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#A8B8B0] hover:text-[#F5F3EC]"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>

              {/* Search Results Cards (when typing) OR Popular Quick Picks */}
              {destSearch.trim() ? (
                filteredDestinations.length > 0 ? (
                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#A8B8B0]">
                      Matching Destinations ({filteredDestinations.length})
                    </p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {filteredDestinations.slice(0, 6).map((d) => {
                        const active = d.slug === selectedSlug;
                        return (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => setSelectedSlug(d.slug)}
                            className={`flex items-center gap-3 rounded-xl border p-2.5 text-left transition-all ${
                              active
                                ? "border-[#E9B86A] bg-[#E9B86A]/15 text-[#F5F3EC]"
                                : "border-[#F5F3EC]/12 bg-[#071411]/70 text-[#F5F3EC] hover:border-[#F5F3EC]/30"
                            }`}
                          >
                            {d.hero_image_url ? (
                              <div className="relative h-12 w-14 shrink-0 overflow-hidden rounded-lg">
                                <Image
                                  src={d.hero_image_url}
                                  alt={d.name}
                                  fill
                                  sizes="56px"
                                  className="object-cover"
                                />
                              </div>
                            ) : (
                              <div className="flex h-12 w-14 shrink-0 items-center justify-center rounded-lg bg-[#102B26]">
                                <MapPin className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-semibold">{d.name}</p>
                              <p className="truncate text-[11px] text-[#A8B8B0]">
                                {d.region_name ? `${d.region_name}, ` : ""}
                                {d.country_name}
                              </p>
                            </div>
                            {active && <Check className="h-4 w-4 shrink-0 text-[#E9B86A]" aria-hidden="true" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <p className="rounded-xl border border-[#E9B86A]/30 bg-[#071411]/70 px-3.5 py-2.5 text-xs text-[#E9B86A]">
                    No destination matched &ldquo;{destSearch.trim()}&rdquo; — pick from the full list below.
                  </p>
                )
              ) : (
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#A8B8B0]">
                    Popular Quick Picks
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {popularQuickPicks.map((d) => {
                      const active = d.slug === selectedSlug;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => setSelectedSlug(d.slug)}
                          className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                            active
                              ? "border-[#E9B86A] bg-[#E9B86A] text-[#071411] font-semibold"
                              : "border-[#F5F3EC]/20 bg-[#071411]/70 text-[#F5F3EC] hover:border-[#E9B86A]/50"
                          }`}
                        >
                          {d.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Full Destination Dropdown (compact fallback for all 100 destinations) */}
              <div>
                <label htmlFor="planner-dest" className="block text-xs text-[#A8B8B0] mb-1.5">
                  Or browse all destinations
                </label>
                <select
                  id="planner-dest"
                  value={selectedSlug}
                  onChange={(e) => setSelectedSlug(e.target.value)}
                  className="w-full rounded-xl border border-[#F5F3EC]/20 bg-[#071411] px-3.5 py-2.5 text-sm text-[#F5F3EC]"
                >
                  {destinations.map((d) => (
                    <option key={d.id} value={d.slug}>
                      {d.name} — {d.region_name ? `${d.region_name}, ` : ""}
                      {d.country_name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Selected Destination Preview */}
              {selectedDest && (
                <div className="flex flex-col sm:flex-row gap-4 rounded-2xl border border-[#E9B86A]/35 bg-[#071411]/75 p-4">
                  {selectedDest.hero_image_url && (
                    <div className="relative h-28 sm:w-40 shrink-0 overflow-hidden rounded-xl">
                      <Image
                        src={selectedDest.hero_image_url}
                        alt={selectedDest.name}
                        fill
                        sizes="160px"
                        className="object-cover"
                      />
                    </div>
                  )}
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[#E9B86A]">
                      Selected · {selectedDest.region_name ? `${selectedDest.region_name}, ` : ""}
                      {selectedDest.country_name}
                    </p>
                    <h3 className="font-bold text-[#F5F3EC]">{selectedDest.name}</h3>
                    <p className="text-xs text-[#A8B8B0] line-clamp-2">{selectedDest.summary}</p>
                    <p className="text-[11px] text-[#F5F3EC]/80 pt-1">
                      Recommended: {selectedDest.recommended_days_min}–
                      {selectedDest.recommended_days_max} days · Best season: {selectedDest.best_season}
                    </p>
                  </div>
                </div>
              )}

              {/* Starting From City */}
              <div>
                <label htmlFor="planner-origin-city" className="block text-xs text-[#A8B8B0] mb-1.5">
                  Starting from (for trains, buses &amp; flights)
                </label>
                <input
                  id="planner-origin-city"
                  type="text"
                  value={originCity}
                  onChange={(e) => setOriginCity(e.target.value)}
                  placeholder="e.g. Hyderabad, Mumbai, Bengaluru, Delhi"
                  className="w-full rounded-xl border border-[#F5F3EC]/20 bg-[#071411] px-3.5 py-2.5 text-sm text-[#F5F3EC]"
                />
              </div>

              {/* Trip Duration & Dates */}
              <div className="border-t border-[#F5F3EC]/10 pt-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-[#F5F3EC]">How many days?</h3>
                  <span className="rounded-full bg-[#E9B86A]/15 px-3 py-1 text-xs font-semibold text-[#E9B86A]">
                    {durationDays} {durationDays === 1 ? "day" : "days"}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {[2, 3, 5, 7].map((days) => (
                    <button
                      key={days}
                      type="button"
                      onClick={() => {
                        setDurationDays(days);
                        if (startDate) {
                          setEndDate(computeInclusiveEndDate(startDate, days));
                        }
                      }}
                      className={`rounded-xl border px-4 py-2 text-xs font-semibold transition-colors ${
                        durationDays === days
                          ? "border-[#E9B86A] bg-[#E9B86A] text-[#071411]"
                          : "border-[#F5F3EC]/20 bg-[#071411] text-[#F5F3EC]"
                      }`}
                    >
                      {days} Days
                    </button>
                  ))}
                </div>

                <input
                  id="planner-days"
                  aria-label="Trip duration in days"
                  type="range"
                  min={1}
                  max={14}
                  value={durationDays}
                  onChange={(e) => {
                    const days = Number(e.target.value);
                    setDurationDays(days);
                    if (startDate) {
                      setEndDate(computeInclusiveEndDate(startDate, days));
                    }
                  }}
                  className="w-full accent-[#E9B86A]"
                />

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="planner-start-date" className="block text-xs text-[#A8B8B0] mb-1">
                      Start Date (optional)
                    </label>
                    <input
                      id="planner-start-date"
                      type="date"
                      value={startDate}
                      onChange={(e) => {
                        const nextStart = e.target.value;
                        setStartDate(nextStart);
                        if (nextStart) {
                          setEndDate(computeInclusiveEndDate(nextStart, durationDays));
                        } else {
                          setEndDate("");
                        }
                      }}
                      className="w-full rounded-xl border border-[#F5F3EC]/20 bg-[#071411] px-3 py-2 text-sm text-[#F5F3EC]"
                    />
                  </div>
                  <div>
                    <label htmlFor="planner-end-date" className="block text-xs text-[#A8B8B0] mb-1">
                      End Date (optional)
                    </label>
                    <input
                      id="planner-end-date"
                      type="date"
                      min={startDate || undefined}
                      value={endDate}
                      onChange={(e) => {
                        const nextEnd = e.target.value;
                        setEndDate(nextEnd);
                        if (nextEnd && !startDate) {
                          setStartDate(computeInclusiveStartDate(nextEnd, durationDays));
                        }
                      }}
                      className="w-full rounded-xl border border-[#F5F3EC]/20 bg-[#071411] px-3 py-2 text-sm text-[#F5F3EC]"
                    />
                  </div>
                </div>

                {startDate && endDate && !dateValidationError && (
                  <p className="rounded-xl border border-[#E9B86A]/30 bg-[#071411]/75 px-3.5 py-2 text-xs text-[#F5F3EC]">
                    <span className="text-[#E9B86A] font-semibold">Detected Dates:</span>{" "}
                    {formatReadableDate(startDate)} → {formatReadableDate(endDate)} ({durationDays}{" "}
                    {durationDays === 1 ? "day" : "days"})
                  </p>
                )}

                {dateValidationError && (
                  <p className="rounded-lg border border-red-400/30 bg-red-950/40 px-3 py-2 text-xs text-red-300">
                    {dateValidationError}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* STEP 2: WHO & BUDGET */}
          {step === 1 && (
            <div className="space-y-6">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xl font-bold text-[#F5F3EC]">Who is traveling?</h2>
                  <span className="rounded-full bg-[#E9B86A]/15 px-3 py-1 text-xs font-semibold text-[#E9B86A]">
                    {totalTravelers} {totalTravelers === 1 ? "traveler" : "travelers"}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#A8B8B0]">
                  Helps us estimate daily costs and family-friendly pacing.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                {[
                  { label: "Adults (13+)", val: adultsCount, min: 0, max: 20, set: setAdultsCount },
                  { label: "Children (2–12)", val: childrenCount, min: 0, max: 20, set: setChildrenCount },
                  { label: "Infants (<2)", val: infantsCount, min: 0, max: 10, set: setInfantsCount },
                ].map((row) => (
                  <div
                    key={row.label}
                    className="rounded-2xl border border-[#F5F3EC]/15 bg-[#071411]/75 p-4 space-y-2.5"
                  >
                    <p className="text-xs font-medium text-[#A8B8B0]">{row.label}</p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label={`Decrease ${row.label}`}
                        disabled={row.val <= row.min}
                        onClick={() => row.set(Math.max(row.min, row.val - 1))}
                        className="h-10 w-10 shrink-0 rounded-xl border border-[#F5F3EC]/20 bg-[#0b1c18] text-base font-semibold text-[#F5F3EC] disabled:opacity-35 hover:border-[#E9B86A]"
                      >
                        −
                      </button>
                      <input
                        type="number"
                        aria-label={row.label}
                        min={row.min}
                        max={row.max}
                        value={row.val}
                        onChange={(e) => {
                          const parsed = Number(e.target.value);
                          if (Number.isNaN(parsed)) return;
                          row.set(Math.min(row.max, Math.max(row.min, Math.trunc(parsed))));
                        }}
                        className="w-full min-w-0 rounded-xl border border-[#F5F3EC]/20 bg-[#0b1c18] px-2 py-2 text-center text-sm font-semibold text-[#F5F3EC]"
                      />
                      <button
                        type="button"
                        aria-label={`Increase ${row.label}`}
                        disabled={row.val >= row.max}
                        onClick={() => row.set(Math.min(row.max, row.val + 1))}
                        className="h-10 w-10 shrink-0 rounded-xl border border-[#F5F3EC]/20 bg-[#0b1c18] text-base font-semibold text-[#F5F3EC] disabled:opacity-35 hover:border-[#E9B86A]"
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {totalTravelers < 1 && (
                <p className="rounded-xl border border-red-400/30 bg-red-950/40 px-3.5 py-2.5 text-xs text-red-300">
                  Please select at least 1 traveler (adult, child, or infant).
                </p>
              )}

              {/* Budget Tier */}
              <div className="border-t border-[#F5F3EC]/10 pt-5 space-y-4">
                <div>
                  <h3 className="text-base font-bold text-[#F5F3EC]">Comfort &amp; Budget Style</h3>
                  <p className="mt-0.5 text-xs text-[#A8B8B0]">
                    Choose a style that matches how you like to stay and travel.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {BUDGET_OPTIONS.map((opt) => {
                    const active = budgetTier === opt.tier;
                    return (
                      <button
                        key={opt.tier}
                        type="button"
                        onClick={() => setBudgetTier(opt.tier)}
                        className={`rounded-2xl border p-4 text-left transition-all ${
                          active
                            ? "border-[#E9B86A] bg-[#E9B86A]/15 text-[#F5F3EC]"
                            : "border-[#F5F3EC]/15 bg-[#071411]/75 text-[#A8B8B0] hover:border-[#F5F3EC]/30"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-bold text-[#E9B86A]">{opt.label}</span>
                          {active && <Check className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed">{opt.hint}</p>
                      </button>
                    );
                  })}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="planner-currency" className="block text-xs text-[#A8B8B0] mb-1">
                      Display Currency
                    </label>
                    <select
                      id="planner-currency"
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                      className="w-full rounded-xl border border-[#F5F3EC]/20 bg-[#071411] px-3.5 py-2.5 text-sm text-[#F5F3EC]"
                    >
                      {["INR", "USD", "EUR", "GBP", "JPY", "AUD", "AED", "SGD"].map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="custom-budget" className="block text-xs text-[#A8B8B0] mb-1">
                      Target Total Budget in USD (optional)
                    </label>
                    <input
                      id="custom-budget"
                      type="number"
                      min={0}
                      placeholder="e.g. 400"
                      value={customBudget}
                      onChange={(e) => setCustomBudget(e.target.value)}
                      className="w-full rounded-xl border border-[#F5F3EC]/20 bg-[#071411] px-3.5 py-2.5 text-sm text-[#F5F3EC]"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: STYLE & CREATE */}
          {step === 2 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold text-[#F5F3EC]">What do you want to experience?</h2>
                <p className="mt-1 text-xs text-[#A8B8B0]">
                  Tap all interests that fit your trip, then choose your pace and transport.
                </p>
              </div>

              {/* Interests */}
              <div className="flex flex-wrap gap-2">
                {INTEREST_OPTIONS.map((opt) => {
                  const selected = interests.includes(opt.slug);
                  return (
                    <button
                      key={opt.slug}
                      type="button"
                      onClick={() => toggleInterest(opt.slug)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors ${
                        selected
                          ? "border-[#E9B86A] bg-[#E9B86A] text-[#071411] font-semibold"
                          : "border-[#F5F3EC]/20 bg-[#071411]/75 text-[#F5F3EC] hover:border-[#E9B86A]/50"
                      }`}
                    >
                      {selected && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {/* Pace */}
              <div className="border-t border-[#F5F3EC]/10 pt-5 space-y-3">
                <h3 className="text-base font-bold text-[#F5F3EC]">Daily Pace</h3>
                <div className="grid gap-2.5 sm:grid-cols-3">
                  {PACE_OPTIONS.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setPace(opt.key)}
                      className={`rounded-2xl border p-3.5 text-left transition-colors ${
                        pace === opt.key
                          ? "border-[#E9B86A] bg-[#E9B86A]/15 text-[#F5F3EC]"
                          : "border-[#F5F3EC]/15 bg-[#071411]/75 text-[#A8B8B0]"
                      }`}
                    >
                      <p className="font-semibold text-sm text-[#E9B86A]">{opt.title}</p>
                      <p className="mt-1 text-xs leading-relaxed">{opt.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Transport */}
              <div className="border-t border-[#F5F3EC]/10 pt-5 space-y-3">
                <h3 className="text-base font-bold text-[#F5F3EC]">How will you get around?</h3>
                <div className="flex flex-wrap gap-2">
                  {TRANSPORT_OPTIONS.map((opt) => {
                    const selected = transportModes.includes(opt.key);
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => toggleTransport(opt.key)}
                        title={opt.note}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors ${
                          selected
                            ? "border-[#E9B86A] bg-[#E9B86A]/20 text-[#F5F3EC] font-semibold"
                            : "border-[#F5F3EC]/15 bg-[#071411]/75 text-[#A8B8B0]"
                        }`}
                      >
                        {selected && <Check className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />}
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Final Review Summary */}
              <div className="rounded-2xl border border-[#F5F3EC]/15 bg-[#071411]/80 p-4 text-xs space-y-1.5">
                <p className="font-semibold uppercase tracking-wider text-[#E9B86A] text-[10px]">
                  Trip Summary
                </p>
                <p className="text-[#F5F3EC]">
                  <strong>{selectedDest?.name || "Destination"}</strong> · {durationDays}{" "}
                  {durationDays === 1 ? "day" : "days"}
                  {startDate ? ` starting ${startDate}` : ""} · {totalTravelers}{" "}
                  {totalTravelers === 1 ? "traveler" : "travelers"} ·{" "}
                  <span className="capitalize">{budgetTier}</span> ({currency})
                </p>
              </div>
            </div>
          )}

          {/* Clean Action Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F5F3EC]/12 pt-5">
            <button
              type="button"
              disabled={step === 0}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#F5F3EC]/20 px-4 py-2.5 text-xs font-medium text-[#F5F3EC] disabled:opacity-35 hover:border-[#E9B86A]/50"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back
            </button>

            <div className="flex flex-wrap items-center gap-2.5">
              {step < STEPS.length - 1 ? (
                <div key="step-actions-next" className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => void handleGenerate()}
                    disabled={busy || Boolean(dateValidationError) || totalTravelers < 1}
                    className="rounded-xl px-3 py-2.5 text-xs font-medium text-[#A8B8B0] hover:text-[#E9B86A] disabled:opacity-40"
                  >
                    Quick Submit
                  </button>
                  <Button
                    type="button"
                    onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
                  >
                    Continue
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              ) : (
                <div key="step-actions-submit">
                  <Button type="submit" disabled={busy || Boolean(dateValidationError) || totalTravelers < 1}>
                    {busy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        Submitting...
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-4 w-4" aria-hidden="true" />
                        Submit
                      </>
                    )}
                  </Button>
                </div>
              )}
            </div>
          </div>

          {errorMsg && <p className="text-xs text-red-400">{errorMsg}</p>}
          {statusMsg && trip && (
            <div className="rounded-xl border border-emerald-400/30 bg-emerald-950/35 p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-emerald-300">
              <span>{statusMsg}</span>
              <Link
                href={`/trips/${trip.id}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#E9B86A] px-4 py-2 font-semibold text-[#071411]"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                Open Interactive Editor
              </Link>
            </div>
          )}
        </form>

        {/* Right: Live Trip Snapshot OR Generated Result Preview + Map */}
        <div className="lg:col-span-5 space-y-5">
          {trip ? (
            <div className="rounded-3xl border border-[#F5F3EC]/15 bg-[#102B26]/75 p-6 space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-wider text-[#E9B86A]">
                    Generated Itinerary Ready
                  </p>
                  <h2 className="text-xl font-bold text-[#F5F3EC] mt-1">{trip.title}</h2>
                  <p className="text-xs text-[#A8B8B0] mt-1">
                    {trip.duration_days} days · Est. {formatMoney(Number(trip.estimated_total_usd || 0))}
                  </p>
                </div>
                <Link
                  href={`/trips/${trip.id}`}
                  className="shrink-0 rounded-lg bg-[#E9B86A] px-3.5 py-2 text-xs font-semibold text-[#071411]"
                >
                  Open Editor →
                </Link>
              </div>

              <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
                {trip.days.map((d) => (
                  <div
                    key={d.id}
                    className="rounded-2xl border border-[#F5F3EC]/10 bg-[#071411]/75 p-4 space-y-2"
                  >
                    <p className="text-xs font-semibold text-[#E9B86A]">{d.title}</p>
                    <ul className="space-y-2 text-xs text-[#F5F3EC]">
                      {d.stops.map((s) => (
                        <li key={s.id} className="space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium">
                              {s.start_time && s.end_time
                                ? `${s.start_time}–${s.end_time}`
                                : s.start_time || s.time_of_day}{" "}
                              · {s.title}
                            </span>
                            <span className="shrink-0 text-[#A8B8B0]">{s.duration_minutes}m</span>
                          </div>
                          {s.notes && (
                            <p className="text-[11px] text-[#A8B8B0] pl-1">{s.notes}</p>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-3xl border border-[#F5F3EC]/15 bg-[#102B26]/75 p-6 space-y-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#E9B86A]">
                Your Trip Snapshot
              </p>
              <div className="space-y-2.5 text-sm text-[#A8B8B0]">
                <p className="flex items-center gap-2 text-[#F5F3EC]">
                  <MapPin className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
                  {selectedDest ? `${selectedDest.name}, ${selectedDest.country_name}` : "Select destination"}
                </p>
                <p className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
                  {durationDays} {durationDays === 1 ? "day" : "days"}
                  {startDate ? ` · Starts ${startDate}` : " · Flexible dates"}
                </p>
                <p className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
                  {totalTravelers} {totalTravelers === 1 ? "traveler" : "travelers"} · {pace} pace
                </p>
                <p className="flex items-center gap-2">
                  <Wallet className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
                  <span className="capitalize">{budgetTier}</span> ({currency})
                </p>
                <p className="flex items-center gap-2">
                  <Compass className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
                  {interests.length} interests selected
                </p>
              </div>
            </div>
          )}

          {selectedDest && (
            <DestinationMap
              centerLat={selectedDest.latitude}
              centerLon={selectedDest.longitude}
              zoom={11}
              heightClass="h-[260px]"
              markers={[
                {
                  id: selectedDest.id,
                  name: selectedDest.name,
                  latitude: selectedDest.latitude,
                  longitude: selectedDest.longitude,
                  subtitle: selectedDest.country_name,
                },
              ]}
            />
          )}
        </div>
      </div>

      {/* Post-Submit Complete Travel & Stay Details (Trains, Buses, Hotels, Flights, Local Transit) */}
      {trip && (
        <section
          aria-label="Complete travel and accommodation details"
          className="rounded-3xl border border-[#E9B86A]/30 bg-[#102B26]/80 p-5 sm:p-8 space-y-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#F5F3EC]/10 pb-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#E9B86A]">
                Complete Travel &amp; Stay Guide
              </p>
              <h2 className="mt-1 text-2xl font-bold text-[#F5F3EC]">
                Getting to {selectedDest?.name || trip.title} &amp; Where to Stay
              </h2>
              <p className="mt-1 text-xs text-[#A8B8B0]">
                From <strong className="text-[#F5F3EC]">{originCity || "Hyderabad"}</strong> ·{" "}
                {trip.duration_days} {trip.duration_days === 1 ? "day" : "days"} · {totalTravelers}{" "}
                {totalTravelers === 1 ? "traveler" : "travelers"} · Est. Total{" "}
                <strong className="text-[#E9B86A]">
                  {formatMoney(Number(trip.estimated_total_usd || 0))}
                </strong>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                aria-label="Update starting city"
                value={originCity}
                onChange={(e) => setOriginCity(e.target.value)}
                placeholder="Starting city..."
                className="rounded-xl border border-[#F5F3EC]/20 bg-[#071411] px-3 py-2 text-xs text-[#F5F3EC] w-40"
              />
              <button
                type="button"
                onClick={() => selectedDest && void loadTravelBundle(selectedDest.slug)}
                disabled={travelLoading}
                className="rounded-xl border border-[#E9B86A]/50 bg-[#071411] px-3.5 py-2 text-xs font-semibold text-[#E9B86A] hover:bg-[#E9B86A]/10 disabled:opacity-50"
              >
                {travelLoading ? "Updating..." : "Update Routes"}
              </button>
              <Link
                href={`/trips/${trip.id}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#E9B86A] px-4 py-2 text-xs font-semibold text-[#071411]"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                Open Full Editor
              </Link>
            </div>
          </div>

          {/* Travel Mode Tabs */}
          <div className="flex flex-wrap gap-2">
            {[
              { id: "trains" as const, label: `Trains (${travelBundle?.outbound_trains.length ?? 0})`, icon: Train },
              { id: "buses" as const, label: `Buses (${travelBundle?.outbound_buses.length ?? 0})`, icon: Bus },
              { id: "stays" as const, label: `Hotels & Stays (${travelBundle?.stays.length ?? 0})`, icon: Hotel },
              { id: "flights" as const, label: `Flights & Local (${(travelBundle?.outbound_flights.length ?? 0) + (travelBundle?.local_transport.length ?? 0)})`, icon: Plane },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTravelTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTravelTab(tab.id)}
                  className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold transition-colors ${
                    active
                      ? "border-[#E9B86A] bg-[#E9B86A] text-[#071411]"
                      : "border-[#F5F3EC]/15 bg-[#071411]/75 text-[#F5F3EC] hover:border-[#E9B86A]/50"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {travelLoading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-[#A8B8B0]">
              <Loader2 className="h-4 w-4 animate-spin text-[#E9B86A]" aria-hidden="true" />
              Fetching trains, buses, hotels, and local transport...
            </div>
          ) : (
            <>
              {/* Trains Tab */}
              {activeTravelTab === "trains" && (
                <div className="grid gap-3 md:grid-cols-2">
                  {(travelBundle?.outbound_trains ?? []).length > 0 ? (
                    travelBundle!.outbound_trains.map((t) => (
                      <div
                        key={t.id}
                        className="rounded-2xl border border-[#F5F3EC]/15 bg-[#071411]/80 p-4 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-bold text-[#F5F3EC]">
                              {t.train_number ? `${t.train_number} · ` : ""}
                              {t.train_name}
                            </p>
                            <p className="text-xs text-[#A8B8B0]">
                              {t.departure_station} → {t.arrival_station}
                            </p>
                          </div>
                          <span className="rounded-md bg-[#E9B86A]/15 px-2 py-0.5 text-[10px] font-semibold text-[#E9B86A]">
                            {t.provider_name}
                          </span>
                        </div>
                        <p className="text-xs text-[#F5F3EC]/85">
                          {t.departure_time || "Check schedule"} → {t.arrival_time || "Check arrival"}
                          {t.duration_minutes ? ` · ${Math.floor(t.duration_minutes / 60)}h ${t.duration_minutes % 60}m` : ""}
                        </p>
                        {t.travel_classes && t.travel_classes.length > 0 && (
                          <p className="text-[11px] text-[#A8B8B0]">
                            Classes: {t.travel_classes.join(", ")}
                          </p>
                        )}
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-[#A8B8B0] md:col-span-2">
                      No direct train routes returned for this corridor. Check the{" "}
                      <Link href={`/travel?destination=${selectedDest?.slug ?? ""}`} className="text-[#E9B86A] underline">
                        Travel Hub
                      </Link>{" "}
                      for nearby railway stations.
                    </p>
                  )}
                </div>
              )}

              {/* Buses Tab */}
              {activeTravelTab === "buses" && (
                <div className="grid gap-3 md:grid-cols-2">
                  {(travelBundle?.outbound_buses ?? []).length > 0 ? (
                    travelBundle!.outbound_buses.map((b) => (
                      <div
                        key={b.id}
                        className="rounded-2xl border border-[#F5F3EC]/15 bg-[#071411]/80 p-4 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-bold text-[#F5F3EC]">{b.operator_name}</p>
                            <p className="text-xs text-[#A8B8B0]">{b.bus_type || "Intercity Bus"}</p>
                          </div>
                          {b.price_amount && (
                            <span className="text-xs font-bold text-[#E9B86A]">
                              {b.currency || currency} {b.price_amount}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#F5F3EC]/85">
                          {b.boarding_point || originCity} → {b.dropping_point || selectedDest?.name}
                        </p>
                        <p className="text-[11px] text-[#A8B8B0]">
                          {b.departure_time || "Schedule varies"} → {b.arrival_time || "See operator"}
                        </p>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-[#A8B8B0] md:col-span-2">
                      No bus schedules returned for this route. Try updating your starting city or view{" "}
                      <Link href={`/travel?destination=${selectedDest?.slug ?? ""}`} className="text-[#E9B86A] underline">
                        Travel Hub
                      </Link>
                      .
                    </p>
                  )}
                </div>
              )}

              {/* Hotels & Stays Tab */}
              {activeTravelTab === "stays" && (
                <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {(travelBundle?.stays ?? []).length > 0 ? (
                    travelBundle!.stays.map((s) => (
                      <div
                        key={s.id}
                        className="rounded-2xl border border-[#F5F3EC]/15 bg-[#071411]/80 p-4 space-y-2 flex flex-col justify-between"
                      >
                        <div className="space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-bold text-[#F5F3EC]">{s.title}</p>
                            <Building2 className="h-4 w-4 shrink-0 text-[#E9B86A]" aria-hidden="true" />
                          </div>
                          {s.subtitle && <p className="text-xs text-[#A8B8B0]">{s.subtitle}</p>}
                          <p className="text-[11px] text-[#A8B8B0]">
                            {s.provider_name}
                            {s.rating ? ` · ★ ${s.rating}` : ""}
                          </p>
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-[#F5F3EC]/10">
                          <span className="text-xs font-bold text-[#E9B86A]">
                            {s.price_amount ? `${s.currency || currency} ${s.price_amount}` : "Check rates"}
                          </span>
                          {s.booking_url && (
                            <a
                              href={s.booking_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs font-semibold text-[#F5F3EC] hover:text-[#E9B86A]"
                            >
                              View Stay →
                            </a>
                          )}
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-[#A8B8B0] md:col-span-3">
                      Browse verified hotels and hostels on{" "}
                      <Link href={`/stays?destination=${selectedDest?.slug ?? ""}`} className="text-[#E9B86A] underline">
                        Stays &amp; Hotels
                      </Link>
                      .
                    </p>
                  )}
                </div>
              )}

              {/* Flights & Local Transport Tab */}
              {activeTravelTab === "flights" && (
                <div className="grid gap-3 md:grid-cols-2">
                  {(travelBundle?.outbound_flights ?? []).map((f) => (
                    <div
                      key={f.id}
                      className="rounded-2xl border border-[#F5F3EC]/15 bg-[#071411]/80 p-4 space-y-1.5"
                    >
                      <p className="text-sm font-bold text-[#F5F3EC]">{f.title}</p>
                      {f.subtitle && <p className="text-xs text-[#A8B8B0]">{f.subtitle}</p>}
                      <p className="text-xs font-semibold text-[#E9B86A]">
                        {f.price_amount ? `${f.currency || currency} ${f.price_amount}` : f.provider_name}
                      </p>
                    </div>
                  ))}
                  {(travelBundle?.local_transport ?? []).map((lt, idx) => (
                    <div
                      key={`${lt.mode}-${idx}`}
                      className="rounded-2xl border border-[#F5F3EC]/15 bg-[#071411]/80 p-4 space-y-1.5"
                    >
                      <p className="text-sm font-bold text-[#F5F3EC]">{lt.title}</p>
                      {lt.notes && <p className="text-xs text-[#A8B8B0]">{lt.notes}</p>}
                      {lt.estimated_fare_text && (
                        <p className="text-xs font-semibold text-[#E9B86A]">{lt.estimated_fare_text}</p>
                      )}
                    </div>
                  ))}
                  {(travelBundle?.outbound_flights ?? []).length === 0 &&
                    (travelBundle?.local_transport ?? []).length === 0 && (
                      <p className="text-xs text-[#A8B8B0] md:col-span-2">
                        Check local arrival and flight options in{" "}
                        <Link href={`/travel?destination=${selectedDest?.slug ?? ""}`} className="text-[#E9B86A] underline">
                          Travel Hub
                        </Link>
                        .
                      </p>
                    )}
                </div>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}

export default function PlanTripPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#071411]">
      <SiteHeader />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <Suspense fallback={<div className="p-12 text-center text-[#A8B8B0]">Loading planner...</div>}>
          <PlanTripContent />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}
