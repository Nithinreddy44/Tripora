"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  Compass,
  ExternalLink,
  Loader2,
  MapPin,
  Sparkles,
  Users,
  Wallet,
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
  "Destination",
  "Dates",
  "Travelers",
  "Budget",
  "Interests",
  "Pace",
  "Transport",
  "Generate",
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

const TRANSPORT_OPTIONS = [
  { key: "driving", label: "Driving", note: "Supported by OpenRouteService road routing when configured." },
  { key: "walking", label: "Walking", note: "Supported for short urban & heritage precincts." },
  { key: "cycling", label: "Cycling", note: "Supported along cycle-friendly corridors." },
  { key: "public_transport", label: "Public transport", note: "Timetables vary locally; geodesic distances shown." },
  { key: "mixed", label: "Mixed transport", note: "Combines walking precincts with regional transit." },
];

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
  const [destSearch, setDestSearch] = useState("");
  const [selectedSlug, setSelectedSlug] = useState(initialDestSlug);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [durationDays, setDurationDays] = useState(2);
  const [adultsCount, setAdultsCount] = useState(2);
  const [childrenCount, setChildrenCount] = useState(0);
  const [infantsCount, setInfantsCount] = useState(0);
  const [budgetTier, setBudgetTier] = useState<"budget" | "standard" | "premium" | "luxury">("standard");
  const [customBudget, setCustomBudget] = useState("");
  const [pace, setPace] = useState<"relaxed" | "balanced" | "packed">("balanced");
  const [interests, setInterests] = useState<string[]>([
    "religious_places",
    "beaches",
    "historical_places",
  ]);
  const [transportModes, setTransportModes] = useState<string[]>(["driving"]);

  const [trip, setTrip] = useState<TripDetail | null>(null);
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

  // Sync durationDays automatically when start & end dates are both provided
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
      setStatusMsg("Itinerary generated and saved to your dashboard.");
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
    <div className="mx-auto max-w-[1360px] px-4 pt-10 pb-24 sm:px-6 lg:px-8 lg:pb-10 space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E9B86A]">
          Smart Trip Planner
        </p>
        <h1 className="mt-2 font-heading text-3xl sm:text-4xl font-bold text-[#F5F3EC]">
          Design Your Grounded Multi-Day Itinerary
        </h1>
        <p className="mt-2 text-sm text-[#A8B8B0] max-w-2xl">
          Follow all 8 planning steps or refine preferences below. Every stop uses verified
          database attractions, honest timing checks, and real routing distance.
        </p>
      </div>

      {/* 8-Step Interactive Progress Strip */}
      <nav aria-label="Planner steps" className="flex overflow-x-auto pb-1 sm:grid sm:grid-cols-8 gap-2">
        {STEPS.map((label, idx) => (
          <button
            key={label}
            type="button"
            onClick={() => setStep(idx)}
            className={`shrink-0 min-w-[92px] sm:min-w-0 rounded-xl border px-2.5 py-2 text-left transition-colors ${
              step === idx
                ? "border-[#E9B86A] bg-[#102B26] text-[#F5F3EC]"
                : idx < step
                  ? "border-emerald-400/30 bg-[#0b1f1a] text-emerald-300"
                  : "border-[#F5F3EC]/12 bg-[#0b1c18] text-[#A8B8B0]"
            }`}
          >
            <span className="block text-[10px] uppercase tracking-wider opacity-75">
              Step {idx + 1}
            </span>
            <span className="block truncate text-xs font-semibold">{label}</span>
          </button>
        ))}
      </nav>

      <div className="grid gap-8 lg:grid-cols-12 items-start">
        {/* Left/Main Active Step Wizard Card */}
        <form
          onSubmit={handleGenerate}
          className="lg:col-span-7 rounded-3xl border border-[#F5F3EC]/12 bg-[#102B26]/75 p-6 sm:p-8 space-y-6"
        >
          {/* Step 0: Destination */}
          {step === 0 && (
            <div className="space-y-4">
              <h2 className="text-xl font-bold text-[#F5F3EC]">Step 1 — Choose Destination</h2>
              <input
                type="search"
                aria-label="Filter destinations"
                value={destSearch}
                onChange={(e) => setDestSearch(e.target.value)}
                placeholder="Search destination, region, or country..."
                className="w-full rounded-xl border border-[#F5F3EC]/20 bg-[#071411] px-4 py-2.5 text-sm text-[#F5F3EC]"
              />
              <label htmlFor="planner-dest" className="block text-xs text-[#A8B8B0]">
                Select destination
              </label>
              <select
                id="planner-dest"
                value={selectedSlug}
                onChange={(e) => setSelectedSlug(e.target.value)}
                className="w-full rounded-xl border border-[#F5F3EC]/20 bg-[#071411] px-3.5 py-2.5 text-sm text-[#F5F3EC]"
              >
                {(filteredDestinations.length > 0 ? filteredDestinations : destinations).map((d) => (
                  <option key={d.id} value={d.slug}>
                    {d.name}, {d.country_name}
                  </option>
                ))}
              </select>
              {destSearch.trim() && filteredDestinations.length === 0 && (
                <p className="text-xs text-[#E9B86A]">
                  No destination matched &ldquo;{destSearch.trim()}&rdquo; — showing all destinations.
                </p>
              )}

              {selectedDest && (
                <div className="flex flex-col sm:flex-row gap-4 rounded-2xl border border-[#F5F3EC]/15 bg-[#071411]/70 p-4">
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
                      {selectedDest.region_name ? `${selectedDest.region_name}, ` : ""}
                      {selectedDest.country_name}
                    </p>
                    <h3 className="font-bold text-[#F5F3EC]">{selectedDest.name}</h3>
                    <p className="text-xs text-[#A8B8B0] line-clamp-2">{selectedDest.summary}</p>
                    <p className="text-[11px] text-[#F5F3EC]/80 pt-1">
                      Recommended stay: {selectedDest.recommended_days_min}–
                      {selectedDest.recommended_days_max} days · Best: {selectedDest.best_season}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Step 1: Travel Dates */}
          {step === 1 && (
            <div className="space-y-4">
              <h2 className="text-xl font-bold text-[#F5F3EC]">Step 2 — Travel Dates &amp; Duration</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="planner-start-date" className="block text-xs text-[#A8B8B0] mb-1">
                    Start Date (optional for flexible trips)
                  </label>
                  <input
                    id="planner-start-date"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full rounded-xl border border-[#F5F3EC]/20 bg-[#071411] px-3 py-2 text-sm text-[#F5F3EC]"
                  />
                </div>
                <div>
                  <label htmlFor="planner-end-date" className="block text-xs text-[#A8B8B0] mb-1">
                    End Date
                  </label>
                  <input
                    id="planner-end-date"
                    type="date"
                    min={startDate || undefined}
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full rounded-xl border border-[#F5F3EC]/20 bg-[#071411] px-3 py-2 text-sm text-[#F5F3EC]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="planner-days" className="block text-xs text-[#A8B8B0] mb-1.5">
                  Flexible Trip Duration: <strong className="text-[#E9B86A]">{durationDays} days</strong>
                </label>
                <input
                  id="planner-days"
                  type="range"
                  min={1}
                  max={10}
                  value={durationDays}
                  onChange={(e) => {
                    setEndDate("");
                    setDurationDays(Number(e.target.value));
                  }}
                  className="w-full accent-[#E9B86A]"
                />
              </div>

              {dateValidationError && (
                <p className="rounded-lg border border-red-400/30 bg-red-950/40 px-3 py-2 text-xs text-red-300">
                  {dateValidationError}
                </p>
              )}
            </div>
          )}

          {/* Step 2: Travelers */}
          {step === 2 && (
            <div className="space-y-4">
              <h2 className="text-xl font-bold text-[#F5F3EC]">Step 3 — Travelers</h2>
              <p className="text-xs text-[#A8B8B0]">
                Used strictly to scale daily budget estimates and activity pacing.
              </p>
              <div className="grid gap-4 sm:grid-cols-3">
                {[
                  { label: "Adults (13+)", val: adultsCount, min: 0, max: 20, set: setAdultsCount },
                  { label: "Children (2–12)", val: childrenCount, min: 0, max: 20, set: setChildrenCount },
                  { label: "Infants (<2)", val: infantsCount, min: 0, max: 10, set: setInfantsCount },
                ].map((row) => (
                  <div
                    key={row.label}
                    className="rounded-xl border border-[#F5F3EC]/15 bg-[#071411]/70 p-4 space-y-2.5"
                  >
                    <p className="text-xs text-[#A8B8B0]">{row.label}</p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label={`Decrease ${row.label}`}
                        disabled={row.val <= row.min}
                        onClick={() => row.set(Math.max(row.min, row.val - 1))}
                        className="h-9 w-9 shrink-0 rounded-lg border border-[#F5F3EC]/20 bg-[#0b1c18] text-base font-semibold text-[#F5F3EC] disabled:opacity-35 hover:border-[#E9B86A]"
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
                        className="w-full min-w-0 rounded-lg border border-[#F5F3EC]/20 bg-[#0b1c18] px-2 py-2 text-center text-sm font-semibold text-[#F5F3EC]"
                      />
                      <button
                        type="button"
                        aria-label={`Increase ${row.label}`}
                        disabled={row.val >= row.max}
                        onClick={() => row.set(Math.min(row.max, row.val + 1))}
                        className="h-9 w-9 shrink-0 rounded-lg border border-[#F5F3EC]/20 bg-[#0b1c18] text-base font-semibold text-[#F5F3EC] disabled:opacity-35 hover:border-[#E9B86A]"
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              {totalTravelers < 1 && (
                <p className="rounded-lg border border-red-400/30 bg-red-950/40 px-3 py-2 text-xs text-red-300">
                  Please select at least 1 traveler (adult, child, or infant).
                </p>
              )}
            </div>
          )}

          {/* Step 3: Budget */}
          {step === 3 && (
            <div className="space-y-4">
              <h2 className="text-xl font-bold text-[#F5F3EC]">Step 4 — Budget &amp; Currency</h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(["budget", "standard", "premium", "luxury"] as const).map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setBudgetTier(tier)}
                    className={`rounded-xl border py-3 text-xs font-semibold capitalize ${
                      budgetTier === tier
                        ? "border-[#E9B86A] bg-[#E9B86A] text-[#071411]"
                        : "border-[#F5F3EC]/20 bg-[#071411] text-[#F5F3EC]"
                    }`}
                  >
                    {tier}
                  </button>
                ))}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="custom-budget" className="block text-xs text-[#A8B8B0] mb-1">
                    Optional Custom Target Total (USD)
                  </label>
                  <input
                    id="custom-budget"
                    type="number"
                    min={0}
                    placeholder="Leave blank for destination estimate"
                    value={customBudget}
                    onChange={(e) => setCustomBudget(e.target.value)}
                    className="w-full rounded-xl border border-[#F5F3EC]/20 bg-[#071411] px-3 py-2 text-sm text-[#F5F3EC]"
                  />
                </div>
                <div>
                  <label htmlFor="planner-currency" className="block text-xs text-[#A8B8B0] mb-1">
                    Display Currency
                  </label>
                  <select
                    id="planner-currency"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="w-full rounded-xl border border-[#F5F3EC]/20 bg-[#071411] px-3 py-2 text-sm text-[#F5F3EC]"
                  >
                    {["USD", "INR", "EUR", "JPY"].map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <p className="text-xs text-[#A8B8B0]">
                Estimates are approximate planning figures combining available entry fees and
                destination reference baselines — not guaranteed quotes.
              </p>
            </div>
          )}

          {/* Step 4: Interests */}
          {step === 4 && (
            <div className="space-y-4">
              <h2 className="text-xl font-bold text-[#F5F3EC]">Step 5 — Travel Interests</h2>
              <p className="text-xs text-[#A8B8B0]">
                Select all themes to prioritize during attraction scoring &amp; selection.
              </p>
              <div className="flex flex-wrap gap-2">
                {INTEREST_OPTIONS.map((tag) => (
                  <button
                    key={tag.slug}
                    type="button"
                    onClick={() => toggleInterest(tag.slug)}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                      interests.includes(tag.slug)
                        ? "border-[#E9B86A] bg-[#E9B86A] text-[#071411]"
                        : "border-[#F5F3EC]/20 bg-[#071411] text-[#A8B8B0] hover:text-[#F5F3EC]"
                    }`}
                  >
                    {tag.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Step 5: Travel Pace */}
          {step === 5 && (
            <div className="space-y-4">
              <h2 className="text-xl font-bold text-[#F5F3EC]">Step 6 — Travel Pace</h2>
              <div className="grid gap-3 sm:grid-cols-3">
                {[
                  {
                    key: "relaxed" as const,
                    title: "Relaxed",
                    desc: "Up to 2 core sights/day with built-in coffee & rest breaks.",
                  },
                  {
                    key: "balanced" as const,
                    title: "Balanced",
                    desc: "Up to 3 sights/day balancing landmarks and breathing room.",
                  },
                  {
                    key: "packed" as const,
                    title: "Packed",
                    desc: "Up to 4+ clustered sights/day; includes tight-schedule warnings.",
                  },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setPace(opt.key)}
                    className={`rounded-2xl border p-4 text-left transition-colors ${
                      pace === opt.key
                        ? "border-[#E9B86A] bg-[#E9B86A]/15 text-[#F5F3EC]"
                        : "border-[#F5F3EC]/15 bg-[#071411] text-[#A8B8B0]"
                    }`}
                  >
                    <p className="font-semibold text-sm text-[#E9B86A]">{opt.title}</p>
                    <p className="mt-1 text-xs leading-relaxed">{opt.desc}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Step 6: Transport Preferences */}
          {step === 6 && (
            <div className="space-y-4">
              <h2 className="text-xl font-bold text-[#F5F3EC]">Step 7 — Transportation Preferences</h2>
              <div className="space-y-2.5">
                {TRANSPORT_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => toggleTransport(opt.key)}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3.5 text-left ${
                      transportModes.includes(opt.key)
                        ? "border-[#E9B86A] bg-[#071411] text-[#F5F3EC]"
                        : "border-[#F5F3EC]/12 bg-[#071411]/50 text-[#A8B8B0]"
                    }`}
                  >
                    <div>
                      <p className="font-semibold text-sm">{opt.label}</p>
                      <p className="text-xs opacity-80">{opt.note}</p>
                    </div>
                    {transportModes.includes(opt.key) && (
                      <Check className="h-4 w-4 text-[#E9B86A] shrink-0" aria-hidden="true" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Step 7: Review Summary */}
          {step === 7 && (
            <div className="space-y-4">
              <h2 className="text-xl font-bold text-[#F5F3EC]">Step 8 — Review &amp; Generate</h2>
              <div className="grid gap-3 sm:grid-cols-2 rounded-2xl border border-[#F5F3EC]/15 bg-[#071411]/80 p-4 text-xs">
                <p>
                  <strong className="text-[#E9B86A]">Destination:</strong> {selectedDest?.name}
                </p>
                <p>
                  <strong className="text-[#E9B86A]">Duration:</strong> {durationDays} days
                  {startDate ? ` (from ${startDate})` : ""}
                </p>
                <p>
                  <strong className="text-[#E9B86A]">Travelers:</strong> {adultsCount} adults
                  {childrenCount ? `, ${childrenCount} children` : ""}
                  {infantsCount ? `, ${infantsCount} infants` : ""}
                </p>
                <p>
                  <strong className="text-[#E9B86A]">Budget:</strong> {budgetTier} ({currency})
                </p>
                <p className="sm:col-span-2">
                  <strong className="text-[#E9B86A]">Interests:</strong>{" "}
                  {interests.map((x) => x.replace(/_/g, " ")).join(", ")}
                </p>
                <p className="sm:col-span-2">
                  <strong className="text-[#E9B86A]">Pace &amp; Transit:</strong> {pace} ·{" "}
                  {transportModes.join(", ")}
                </p>
              </div>
            </div>
          )}

          {/* Step Navigation Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F5F3EC]/10 pt-5">
            <button
              type="button"
              disabled={step === 0}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#F5F3EC]/20 px-4 py-2 text-xs text-[#F5F3EC] disabled:opacity-40"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back
            </button>

            <div className="flex items-center gap-2">
              {step < STEPS.length - 1 && (
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E9B86A]/45 bg-[#071411] px-4 py-2 text-xs font-semibold text-[#E9B86A]"
                >
                  Next Step
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}

              <Button type="submit" disabled={busy || Boolean(dateValidationError) || totalTravelers < 1}>
                {busy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Generating...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    Generate Grounded Itinerary
                  </>
                )}
              </Button>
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

        {/* Right: Live Planner Snapshot OR Generated Result Preview */}
        <div className="lg:col-span-5 space-y-5">
          {trip ? (
            <div className="rounded-3xl border border-[#F5F3EC]/12 bg-[#0c1e1a] p-6 space-y-5">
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
                    <ul className="space-y-1.5 text-xs text-[#F5F3EC]">
                      {d.stops.map((s) => (
                        <li key={s.id} className="flex items-center justify-between gap-2">
                          <span>
                            {s.start_time || s.time_of_day} · {s.title}
                          </span>
                          <span className="text-[#A8B8B0]">{s.duration_minutes}m</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-3xl border border-[#F5F3EC]/12 bg-[#0c1e1a] p-6 space-y-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#E9B86A]">
                Live Trip Snapshot
              </p>
              <div className="space-y-2.5 text-sm text-[#A8B8B0]">
                <p className="flex items-center gap-2 text-[#F5F3EC]">
                  <MapPin className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
                  {selectedDest ? `${selectedDest.name}, ${selectedDest.country_name}` : "Select destination"}
                </p>
                <p className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
                  {durationDays} days{startDate ? ` · Starts ${startDate}` : " · Flexible dates"}
                </p>
                <p className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
                  {totalTravelers} traveler(s) · {pace} pace
                </p>
                <p className="flex items-center gap-2">
                  <Wallet className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
                  {budgetTier} budget tier ({currency})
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
