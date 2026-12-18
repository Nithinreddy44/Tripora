"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowRightLeft,
  Building2,
  Bus,
  Calculator,
  Calendar,
  Compass,
  ExternalLink,
  Info,
  Loader2,
  MapPin,
  Plane,
  Search,
  Sparkles,
  Train,
  Users,
} from "lucide-react";
import type { DestinationSummary, NormalizedTravelService } from "@tripora/shared-types";
import { api } from "@/lib/api";
import { trackEvent } from "@/lib/analytics";
import { ServiceResultCard } from "@/components/booking/ServiceResultCard";
import { TravelVideosSection } from "@/components/ui/TravelVideosSection";

interface TrainResult {
  id: string;
  provider_name: string;
  direction: "outbound" | "return";
  travel_date: string;
  train_number?: string | null;
  train_name: string;
  departure_station: string;
  departure_station_code?: string | null;
  arrival_station: string;
  arrival_station_code?: string | null;
  departure_time?: string | null;
  arrival_time?: string | null;
  duration_minutes?: number | null;
  travel_classes: string[];
  availability_status: string;
  fare_amount?: number | null;
  currency: string;
  freshness_status: string;
  booking_url?: string | null;
  summary: string;
}

interface BusResult {
  id: string;
  provider_name: string;
  direction: "outbound" | "return";
  travel_date: string;
  operator_name: string;
  service_name: string;
  bus_type: string;
  is_government_rtc: boolean;
  boarding_points: string[];
  dropping_points: string[];
  seats_available?: number | null;
  seat_map_available: boolean;
  fare_amount?: number | null;
  currency: string;
  freshness_status: string;
  cancellation_policy?: string | null;
  booking_url?: string | null;
  summary: string;
}

interface LocalTransportOption {
  id: string;
  category: string;
  title: string;
  pickup_location: string;
  destination_label: string;
  estimated_distance_km?: number | null;
  estimated_duration_minutes?: number | null;
  estimated_fare?: number | null;
  currency: string;
  is_estimate: boolean;
  notes: string;
  booking_url?: string | null;
}

interface TravelCostEstimate {
  currency: string;
  exchange_rate_source: string;
  confirmed_total: number;
  live_provider_total: number;
  estimated_total: number;
  user_entered_total: number;
  cost_per_person: number;
  cost_per_day: number;
  breakdown: Record<string, number>;
  combinations: Array<{
    option_id: string;
    label: string;
    transport_mode: string;
    accommodation_tier: string;
    estimated_total: number;
    estimated_per_person: number;
    currency: string;
    tradeoff_summary: string;
  }>;
  disclaimer: string;
}

interface UnifiedTravelResponse {
  search_id?: string | null;
  origin_query: string;
  destination_slug: string;
  destination_name: string;
  departure_date: string;
  return_date?: string | null;
  is_round_trip: boolean;
  travelers_total: number;
  currency: string;
  outbound_trains: TrainResult[];
  return_trains: TrainResult[];
  outbound_buses: BusResult[];
  return_buses: BusResult[];
  outbound_flights: NormalizedTravelService[];
  stays: NormalizedTravelService[];
  local_transport: LocalTransportOption[];
  activities: NormalizedTravelService[];
  cost_estimate: TravelCostEstimate;
  recommendations: Array<{
    title: string;
    reason: string;
    category: string;
    evidence_status: string;
  }>;
  provider_notices: Array<{
    provider_key: string;
    provider_name: string;
    configured: boolean;
    status: string;
    message: string;
  }>;
}

const MODE_TABS = [
  { id: "all", label: "Overview" },
  { id: "trains", label: "Trains" },
  { id: "buses", label: "Buses" },
  { id: "stays", label: "Hostels & Stays" },
  { id: "flights", label: "Flights" },
  { id: "local", label: "Local Transit" },
  { id: "cost", label: "Cost & Combos" },
] as const;

function formatLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getDefaultTravelDates(): { departure: string; returnDate: string } {
  const now = new Date();
  const dep = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const ret = new Date(dep.getFullYear(), dep.getMonth(), dep.getDate() + 4);
  return { departure: formatLocalDate(dep), returnDate: formatLocalDate(ret) };
}

function matchDestinationSlug(query: string, list: DestinationSummary[]): string | null {
  const normalized = query.trim().toLowerCase();
  if (!normalized || list.length === 0) return null;
  const exact = list.find(
    (d) =>
      d.slug.toLowerCase() === normalized ||
      d.name.toLowerCase() === normalized ||
      `${d.name}, ${d.country_name}`.toLowerCase() === normalized
  );
  if (exact) return exact.slug;
  const firstSegment = normalized.split(",")[0]?.trim();
  if (firstSegment) {
    const partial = list.find((d) => d.name.toLowerCase() === firstSegment);
    if (partial) return partial.slug;
  }
  return null;
}

function TrainAvailabilityBadge({ status }: { status: string }) {
  const label = status.replace(/_/g, " ");
  const tone =
    status === "available"
      ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
      : status === "limited_availability" || status === "rac"
        ? "border-amber-400/40 bg-amber-500/15 text-amber-200"
        : "border-[#F5F3EC]/20 bg-[#071411] text-[#A8B8B0]";
  return (
    <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${tone}`}>
      {label}
    </span>
  );
}

function TrainResultCard({ item }: { item: TrainResult }) {
  return (
    <article className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#E9B86A]">
          <Train className="h-3.5 w-3.5" aria-hidden="true" />
          {item.direction} · {item.travel_date}
        </span>
        <TrainAvailabilityBadge status={item.availability_status} />
      </div>
      <div>
        <h3 className="font-heading text-base font-bold text-[#F5F3EC]">
          {item.train_number ? `${item.train_number} · ` : ""}
          {item.train_name}
        </h3>
        <p className="mt-1 text-xs text-[#A8B8B0]">
          {item.departure_station}
          {item.departure_station_code ? ` (${item.departure_station_code})` : ""} →{" "}
          {item.arrival_station}
          {item.arrival_station_code ? ` (${item.arrival_station_code})` : ""}
        </p>
      </div>
      <p className="text-xs text-[#F5F3EC]/85 leading-relaxed">{item.summary}</p>
      {item.travel_classes.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {item.travel_classes.map((cls) => (
            <span
              key={cls}
              className="rounded border border-[#F5F3EC]/15 bg-[#071411] px-2 py-0.5 text-[11px] text-[#A8B8B0]"
            >
              {cls}
            </span>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F5F3EC]/10 pt-3 text-xs">
        <span className="text-[#A8B8B0]">
          {item.fare_amount != null ? `${item.currency} ${item.fare_amount}` : "Check live fare on IRCTC"}
        </span>
        {item.booking_url && (
          <a
            href={item.booking_url}
            target="_blank"
            rel="sponsored noopener noreferrer"
            onClick={() =>
              trackEvent("booking_click", {
                category: "trains",
                provider: item.provider_name,
                title: item.train_name,
              })
            }
            className="inline-flex items-center gap-1 rounded-lg bg-[#E9B86A] px-3.5 py-1.5 font-semibold text-[#071411] hover:bg-[#f0c67e]"
          >
            Check on IRCTC <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        )}
      </div>
    </article>
  );
}

function BusResultCard({ item }: { item: BusResult }) {
  return (
    <article className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#E9B86A]">
          <Bus className="h-3.5 w-3.5" aria-hidden="true" />
          {item.direction} · {item.travel_date}
        </span>
        <span className="rounded-full border border-[#F5F3EC]/15 bg-[#071411] px-2.5 py-0.5 text-[11px] text-[#A8B8B0]">
          {item.is_government_rtc ? "State RTC" : "Partner Bus"}
        </span>
      </div>
      <div>
        <h3 className="font-heading text-base font-bold text-[#F5F3EC]">{item.service_name}</h3>
        <p className="mt-1 text-xs text-[#A8B8B0]">
          {item.operator_name} · {item.bus_type}
        </p>
      </div>
      <p className="text-xs text-[#F5F3EC]/85 leading-relaxed">{item.summary}</p>
      <p className="text-[11px] text-[#A8B8B0]">
        Seat map: {item.seat_map_available ? "Live seat map ready" : "Check live seats on partner"}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F5F3EC]/10 pt-3 text-xs">
        <span className="text-[#A8B8B0]">
          {item.fare_amount != null ? `${item.currency} ${item.fare_amount}` : "Verify fare on partner"}
        </span>
        {item.booking_url && (
          <a
            href={item.booking_url}
            target="_blank"
            rel="sponsored noopener noreferrer"
            onClick={() =>
              trackEvent("booking_click", {
                category: "buses",
                provider: item.provider_name,
                title: item.service_name,
              })
            }
            className="inline-flex items-center gap-1 rounded-lg bg-[#E9B86A] px-3.5 py-1.5 font-semibold text-[#071411] hover:bg-[#f0c67e]"
          >
            View Buses <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        )}
      </div>
    </article>
  );
}

export function TravelHubClient() {
  const searchParams = useSearchParams();
  const defaultDates = useMemo(() => getDefaultTravelDates(), []);

  const urlDestination = searchParams.get("destination")?.trim() || "";
  const urlOrigin = searchParams.get("origin")?.trim() || "";
  const urlDeparture = searchParams.get("departureDate")?.trim() || "";
  const urlReturn = searchParams.get("returnDate")?.trim() || "";
  const validUrlDep = /^\d{4}-\d{2}-\d{2}$/.test(urlDeparture) ? urlDeparture : "";
  const validUrlRet = /^\d{4}-\d{2}-\d{2}$/.test(urlReturn) ? urlReturn : "";

  const [destinations, setDestinations] = useState<DestinationSummary[]>([]);
  const [originQuery, setOriginQuery] = useState(urlOrigin || "Hyderabad, Telangana");
  const [destSlug, setDestSlug] = useState(urlDestination || "rameswaram-india");
  const [departureDate, setDepartureDate] = useState(validUrlDep || defaultDates.departure);
  const [returnDate, setReturnDate] = useState(validUrlRet || defaultDates.returnDate);
  const [isRoundTrip, setIsRoundTrip] = useState(true);
  const [flexibleDates, setFlexibleDates] = useState(false);
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [rooms, setRooms] = useState(1);
  const [stayCategory, setStayCategory] = useState("hostel_or_budget");
  const [preferredTransport, setPreferredTransport] = useState<"all" | "train" | "bus" | "flight">("all");
  const [budgetPerPerson, setBudgetPerPerson] = useState("15000");
  const [currency, setCurrency] = useState("INR");
  const [activeTab, setActiveTab] = useState<(typeof MODE_TABS)[number]["id"]>("all");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<UnifiedTravelResponse | null>(null);

  useEffect(() => {
    void api
      .get<DestinationSummary[]>("/destinations?limit=60")
      .then((list) => {
        setDestinations(list);
        if (urlDestination) {
          const matched = matchDestinationSlug(urlDestination, list);
          if (matched) {
            setDestSlug(matched);
          }
        }
      })
      .catch(() => {});
  }, [urlDestination]);

  const executeSearch = async (overrides?: {
    origin?: string;
    destination?: string;
    departure?: string;
    retDate?: string;
  }) => {
    const activeOrigin = overrides?.origin ?? originQuery;
    const activeDest = overrides?.destination ?? destSlug;
    const activeDep = overrides?.departure ?? departureDate;
    const activeRet = overrides?.retDate ?? returnDate;

    setError(null);
    if (isRoundTrip && (!activeRet || activeRet <= activeDep)) {
      setError("Return date must be after departure date.");
      return;
    }
    setLoading(true);
    try {
      trackEvent("search", {
        origin: activeOrigin,
        destination: activeDest,
        transport: preferredTransport,
      });
      const res = await api.post<UnifiedTravelResponse>("/travel/search", {
        origin_query: activeOrigin,
        destination_slug: activeDest,
        departure_date: activeDep,
        return_date: isRoundTrip ? activeRet : null,
        is_round_trip: isRoundTrip,
        flexible_dates: flexibleDates,
        adults,
        children,
        rooms,
        accommodation_category: stayCategory,
        preferred_transport: preferredTransport,
        budget_per_person: budgetPerPerson ? Number(budgetPerPerson) : null,
        currency,
      });
      setData(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not load travel search results.");
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    await executeSearch();
  };

  useEffect(() => {
    const nextDest = urlDestination || "rameswaram-india";
    const nextOrigin = urlOrigin || "Hyderabad, Telangana";
    const nextDep = validUrlDep || defaultDates.departure;
    const nextRet =
      validUrlRet && validUrlRet > nextDep
        ? validUrlRet
        : nextDep >= defaultDates.returnDate
          ? formatLocalDate(
              new Date(
                Number(nextDep.slice(0, 4)),
                Number(nextDep.slice(5, 7)) - 1,
                Number(nextDep.slice(8, 10)) + 4
              )
            )
          : defaultDates.returnDate;

    const matched = matchDestinationSlug(nextDest, destinations);
    const resolvedDest = matched || nextDest;

    setDestSlug(resolvedDest);
    if (urlOrigin) setOriginQuery(nextOrigin);
    setDepartureDate(nextDep);
    setReturnDate(nextRet);

    void executeSearch({
      origin: nextOrigin,
      destination: resolvedDest,
      departure: nextDep,
      retDate: nextRet,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlDestination, urlOrigin, validUrlDep, validUrlRet]);

  return (
    <div className="mx-auto w-full max-w-[1360px] px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#E9B86A]">
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            End-to-End Travel Hub
          </span>
          <h1 className="mt-1 font-heading text-3xl sm:text-4xl font-bold text-[#F5F3EC]">
            Trains, Buses, Hostels, Hotels &amp; Total Trip Cost
          </h1>
          <p className="mt-1 text-sm text-[#A8B8B0]">
            Compare outbound and return journeys, stays, local transit, and transparent budget
            estimates side by side.
          </p>
        </div>
        <Link
          href="/plan-trip"
          className="inline-flex items-center gap-1.5 rounded-full border border-[#E9B86A]/45 bg-[#102B26] px-4 py-2 text-xs font-semibold text-[#E9B86A] hover:border-[#E9B86A]"
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          Open Trip Planner
        </Link>
      </div>

      {/* Kid-Friendly 4-Step Guide */}
      <section
        aria-label="How Tripora Travel Hub works"
        className="rounded-2xl border border-[#1D7162]/40 bg-[#102B26]/55 p-4 sm:p-5"
      >
        <p className="text-xs font-semibold uppercase tracking-wider text-[#E9B86A]">
          How This Page Works — 4 Simple Steps
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[#F5F3EC]/10 bg-[#071411]/70 p-3">
            <p className="text-xs font-bold text-[#F5F3EC]">1. Pick Where &amp; When</p>
            <p className="mt-1 text-[11px] leading-relaxed text-[#A8B8B0]">
              Choose your starting city, destination, travel dates, and how many people are going.
            </p>
          </div>
          <div className="rounded-xl border border-[#F5F3EC]/10 bg-[#071411]/70 p-3">
            <p className="text-xs font-bold text-[#F5F3EC]">2. Compare How to Travel</p>
            <p className="mt-1 text-[11px] leading-relaxed text-[#A8B8B0]">
              See trains, buses, and flights for both going there and coming back home.
            </p>
          </div>
          <div className="rounded-xl border border-[#F5F3EC]/10 bg-[#071411]/70 p-3">
            <p className="text-xs font-bold text-[#F5F3EC]">3. Pick Stays &amp; Local Rides</p>
            <p className="mt-1 text-[11px] leading-relaxed text-[#A8B8B0]">
              Find hostels or budget hotels to sleep in, plus autos, local buses, or rentals at arrival.
            </p>
          </div>
          <div className="rounded-xl border border-[#F5F3EC]/10 bg-[#071411]/70 p-3">
            <p className="text-xs font-bold text-[#F5F3EC]">4. Check Your Total Budget</p>
            <p className="mt-1 text-[11px] leading-relaxed text-[#A8B8B0]">
              See the estimated cost per person and per day so there are no surprise expenses.
            </p>
          </div>
        </div>
      </section>

      {/* TravelSearchPanel */}
      <form
        onSubmit={handleSearch}
        className="rounded-3xl border border-[#F5F3EC]/12 bg-[#102B26]/75 p-5 sm:p-6 space-y-4"
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block space-y-1 text-xs text-[#A8B8B0]">
            <span>Departure City</span>
            <input
              type="text"
              required
              value={originQuery}
              onChange={(e) => setOriginQuery(e.target.value)}
              placeholder="e.g. Hyderabad, Telangana"
              className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-sm text-[#F5F3EC]"
            />
          </label>

          <label className="block space-y-1 text-xs text-[#A8B8B0]">
            <span>Destination</span>
            <select
              value={destSlug}
              onChange={(e) => setDestSlug(e.target.value)}
              className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-sm text-[#F5F3EC]"
            >
              {destSlug &&
                !destinations.some((d) => d.slug === destSlug) && (
                  <option value={destSlug}>
                    {destSlug === "rameswaram-india" ? "Rameswaram, India" : destSlug}
                  </option>
                )}
              {destinations.map((d) => (
                <option key={d.slug} value={d.slug}>
                  {d.name}, {d.country_name}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1 text-xs text-[#A8B8B0]">
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3 w-3" /> Departure Date
            </span>
            <input
              type="date"
              required
              value={departureDate}
              onChange={(e) => setDepartureDate(e.target.value)}
              className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-sm text-[#F5F3EC]"
            />
          </label>

          <label className="block space-y-1 text-xs text-[#A8B8B0]">
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3 w-3" /> Return Date
            </span>
            <input
              type="date"
              disabled={!isRoundTrip}
              value={returnDate}
              onChange={(e) => setReturnDate(e.target.value)}
              className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-sm text-[#F5F3EC] disabled:opacity-45"
            />
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <label className="block space-y-1 text-xs text-[#A8B8B0]">
            <span className="inline-flex items-center gap-1">
              <Users className="h-3 w-3" /> Adults
            </span>
            <input
              type="number"
              min={1}
              max={12}
              value={adults}
              onChange={(e) => setAdults(Math.max(1, Number(e.target.value)))}
              className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-sm text-[#F5F3EC]"
            />
          </label>

          <label className="block space-y-1 text-xs text-[#A8B8B0]">
            <span>Children</span>
            <input
              type="number"
              min={0}
              max={10}
              value={children}
              onChange={(e) => setChildren(Math.max(0, Number(e.target.value)))}
              className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-sm text-[#F5F3EC]"
            />
          </label>

          <label className="block space-y-1 text-xs text-[#A8B8B0]">
            <span>Rooms</span>
            <input
              type="number"
              min={1}
              max={8}
              value={rooms}
              onChange={(e) => setRooms(Math.max(1, Number(e.target.value)))}
              className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-sm text-[#F5F3EC]"
            />
          </label>

          <label className="block space-y-1 text-xs text-[#A8B8B0]">
            <span>Stay Category</span>
            <select
              value={stayCategory}
              onChange={(e) => setStayCategory(e.target.value)}
              className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-sm text-[#F5F3EC]"
            >
              <option value="hostel_or_budget">Hostel or Budget Hotel</option>
              <option value="hostel">Hostel / Dormitory</option>
              <option value="standard">Standard Hotel / Homestay</option>
              <option value="luxury">Resort / Premium Hotel</option>
            </select>
          </label>

          <label className="block space-y-1 text-xs text-[#A8B8B0]">
            <span>Budget / Person ({currency})</span>
            <input
              type="number"
              min={0}
              value={budgetPerPerson}
              onChange={(e) => setBudgetPerPerson(e.target.value)}
              className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-sm text-[#F5F3EC]"
            />
          </label>

          <label className="block space-y-1 text-xs text-[#A8B8B0]">
            <span>Currency</span>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-sm text-[#F5F3EC]"
            >
              <option value="INR">INR (₹)</option>
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-4 text-xs text-[#A8B8B0]">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={isRoundTrip}
                onChange={(e) => setIsRoundTrip(e.target.checked)}
                className="accent-[#E9B86A]"
              />
              Round-trip
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={flexibleDates}
                onChange={(e) => setFlexibleDates(e.target.checked)}
                className="accent-[#E9B86A]"
              />
              Flexible dates (±2 days)
            </label>
            <select
              aria-label="Preferred transport"
              value={preferredTransport}
              onChange={(e) =>
                setPreferredTransport(e.target.value as "all" | "train" | "bus" | "flight")
              }
              className="rounded-lg border border-[#F5F3EC]/15 bg-[#071411] px-2.5 py-1 text-xs text-[#F5F3EC]"
            >
              <option value="all">All Transport Modes</option>
              <option value="train">Prefer Trains</option>
              <option value="bus">Prefer Buses</option>
              <option value="flight">Prefer Flights</option>
            </select>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-full bg-[#E9B86A] px-6 py-2.5 text-sm font-semibold text-[#071411] hover:bg-[#f0c67e] disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Search className="h-4 w-4" aria-hidden="true" />
            )}
            Search Complete Journey
          </button>
        </div>

        {error && (
          <p className="flex items-center gap-2 text-xs text-red-400">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </p>
        )}
      </form>

      {/* Mode Tabs */}
      <div className="flex flex-wrap gap-2">
        {MODE_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === tab.id
                ? "bg-[#E9B86A] text-[#071411]"
                : "border border-[#F5F3EC]/15 bg-[#0b1f1a] text-[#A8B8B0] hover:text-[#F5F3EC]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {data && (
        <div className="space-y-8">
          {/* Provider Honesty Notices */}
          {data.provider_notices.length > 0 && (
            <div className="rounded-2xl border border-[#E9B86A]/25 bg-[#102B26]/50 p-4 space-y-1.5 text-xs text-[#A8B8B0]">
              <p className="inline-flex items-center gap-1.5 font-semibold text-[#E9B86A]">
                <Info className="h-3.5 w-3.5" aria-hidden="true" />
                Live Provider Status &amp; Transparency
              </p>
              {data.provider_notices.slice(0, 4).map((n, i) => (
                <p key={`${n.provider_key}-${i}`}>
                  <strong className="text-[#F5F3EC]">{n.provider_name}:</strong> {n.message}
                </p>
              ))}
            </div>
          )}

          {/* Live Trip Summary Card */}
          <section
            aria-label="Trip summary"
            className="rounded-3xl border border-[#E9B86A]/35 bg-[#102B26]/80 p-5 sm:p-6 grid gap-5 lg:grid-cols-12 items-center"
          >
            <div className="lg:col-span-7 space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#E9B86A]">
                Live Trip Summary · {data.is_round_trip ? "Round-Trip" : "One-Way"}
              </p>
              <h2 className="font-heading text-xl sm:text-2xl font-bold text-[#F5F3EC]">
                {data.origin_query} → {data.destination_name}
              </h2>
              <div className="flex flex-wrap gap-3 text-xs text-[#A8B8B0]">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F5F3EC]/15 bg-[#071411] px-3 py-1">
                  <Calendar className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
                  {data.departure_date}
                  {data.return_date ? ` → ${data.return_date}` : ""}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F5F3EC]/15 bg-[#071411] px-3 py-1">
                  <Users className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
                  {data.travelers_total} Travelers · {rooms} Room{rooms > 1 ? "s" : ""}
                </span>
              </div>
            </div>

            <div className="lg:col-span-5 grid grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => setActiveTab("trains")}
                className="rounded-2xl border border-[#F5F3EC]/12 bg-[#071411] p-3 text-left hover:border-[#E9B86A] cursor-pointer"
              >
                <p className="text-[10px] uppercase tracking-wider text-[#A8B8B0]">Trains &amp; Buses</p>
                <p className="mt-1 font-heading text-base font-bold text-[#F5F3EC]">
                  {data.outbound_trains.length + data.outbound_buses.length} Routes
                </p>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("stays")}
                className="rounded-2xl border border-[#F5F3EC]/12 bg-[#071411] p-3 text-left hover:border-[#E9B86A] cursor-pointer"
              >
                <p className="text-[10px] uppercase tracking-wider text-[#A8B8B0]">Stays Found</p>
                <p className="mt-1 font-heading text-base font-bold text-[#F5F3EC]">
                  {data.stays.length} Options
                </p>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("cost")}
                className="rounded-2xl border border-[#E9B86A]/35 bg-[#071411] p-3 text-left hover:border-[#E9B86A] cursor-pointer"
              >
                <p className="text-[10px] uppercase tracking-wider text-[#A8B8B0]">Est. Total</p>
                <p className="mt-1 font-heading text-base font-bold text-[#E9B86A]">
                  {data.cost_estimate.currency} {data.cost_estimate.estimated_total.toLocaleString()}
                </p>
              </button>
            </div>
          </section>

          {/* Explainable Recommendations */}
          {data.recommendations.length > 0 && activeTab === "all" && (
            <section className="grid gap-4 md:grid-cols-2">
              {data.recommendations.map((rec) => (
                <div
                  key={rec.title}
                  className="rounded-2xl border border-[#1D7162]/45 bg-[#102B26]/70 p-4 space-y-1"
                >
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#E9B86A]">
                    Recommended ({rec.evidence_status.replace(/_/g, " ")})
                  </p>
                  <h2 className="font-heading text-sm font-bold text-[#F5F3EC]">{rec.title}</h2>
                  <p className="text-xs text-[#A8B8B0]">{rec.reason}</p>
                </div>
              ))}
            </section>
          )}

          {/* Trains (Outbound + Return independently) */}
          {(activeTab === "all" || activeTab === "trains") && (
            <section className="space-y-4">
              <div>
                <h2 className="font-heading text-xl font-bold text-[#F5F3EC] inline-flex items-center gap-2">
                  <Train className="h-5 w-5 text-[#E9B86A]" aria-hidden="true" />
                  Trains ({data.origin_query} ↔ {data.destination_name})
                </h2>
                <p className="mt-1 text-xs text-[#A8B8B0]">
                  Shows the railway station serving your destination for both your going (outbound) and return dates. Click &ldquo;Check on IRCTC&rdquo; to view live train times and book seats.
                </p>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                {data.outbound_trains.map((t) => (
                  <TrainResultCard key={t.id} item={t} />
                ))}
                {data.return_trains.map((t) => (
                  <TrainResultCard key={t.id} item={t} />
                ))}
              </div>
            </section>
          )}

          {/* Buses (Outbound + Return independently) */}
          {(activeTab === "all" || activeTab === "buses") && (
            <section className="space-y-4">
              <div>
                <h2 className="font-heading text-xl font-bold text-[#F5F3EC] inline-flex items-center gap-2">
                  <Bus className="h-5 w-5 text-[#E9B86A]" aria-hidden="true" />
                  Buses &amp; State RTC Coaches
                </h2>
                <p className="mt-1 text-xs text-[#A8B8B0]">
                  Shows government State RTC and private buses between your cities. Click &ldquo;View Buses&rdquo; to check boarding points, AC/Sleeper options, and pick seats.
                </p>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                {data.outbound_buses.map((b) => (
                  <BusResultCard key={b.id} item={b} />
                ))}
                {data.return_buses.map((b) => (
                  <BusResultCard key={b.id} item={b} />
                ))}
              </div>
            </section>
          )}

          {/* Stays & Hostels */}
          {(activeTab === "all" || activeTab === "stays") && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="font-heading text-xl font-bold text-[#F5F3EC] inline-flex items-center gap-2">
                    <Building2 className="h-5 w-5 text-[#E9B86A]" aria-hidden="true" />
                    Hostels, Budget Hotels &amp; Stays
                  </h2>
                  <p className="mt-1 text-xs text-[#A8B8B0]">
                    Hostels offer low-cost shared dorm beds; budget hotels and homestays give you private rooms. Click any stay to check live room availability for your dates.
                  </p>
                </div>
                <Link
                  href={`/stays?destination=${encodeURIComponent(data.destination_slug)}`}
                  className="text-xs font-semibold text-[#E9B86A] hover:underline"
                >
                  Open Full Stays Finder →
                </Link>
              </div>
              {data.stays.length === 0 ? (
                <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-6 text-xs text-[#A8B8B0]">
                  No stay listings matched those filters. Use{" "}
                  <Link href={`/stays?destination=${data.destination_slug}`} className="text-[#E9B86A] underline">
                    Stays Search
                  </Link>{" "}
                  to compare verified partner properties.
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {data.stays.map((s) => (
                    <ServiceResultCard key={s.id} item={s} />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Flights */}
          {(activeTab === "all" || activeTab === "flights") && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="font-heading text-xl font-bold text-[#F5F3EC] inline-flex items-center gap-2">
                    <Plane className="h-5 w-5 text-[#E9B86A]" aria-hidden="true" />
                    Flight Discovery
                  </h2>
                  <p className="mt-1 text-xs text-[#A8B8B0]">
                    If your starting city is far away, flying to the nearest airport saves hours. Compare flight prices with trains and buses before booking.
                  </p>
                </div>
                <Link href="/flights" className="text-xs font-semibold text-[#E9B86A] hover:underline">
                  Open Dedicated Flight Search →
                </Link>
              </div>
              {data.outbound_flights.length === 0 ? (
                <div className="grid gap-4 md:grid-cols-2">
                  <article className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-5 space-y-3">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#E9B86A]">
                      <Plane className="h-3.5 w-3.5" aria-hidden="true" />
                      Google Flights · {data.departure_date}
                    </span>
                    <h3 className="font-heading text-base font-bold text-[#F5F3EC]">
                      {data.origin_query} → {data.destination_name} (Nearest Airport)
                    </h3>
                    <p className="text-xs text-[#A8B8B0] leading-relaxed">
                      Live airline seat counts require Amadeus GDS credentials. You can check real airline schedules, stops, and baggage rules directly on Google Flights for your selected dates.
                    </p>
                    <a
                      href={`https://www.google.com/travel/flights?q=${encodeURIComponent(
                        `Flights from ${data.origin_query} to ${data.destination_name} on ${data.departure_date}`
                      )}`}
                      target="_blank"
                      rel="sponsored noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-[#E9B86A] px-3.5 py-1.5 text-xs font-semibold text-[#071411] hover:bg-[#f0c67e]"
                    >
                      Search Google Flights <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </article>
                  <article className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-5 space-y-3">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#E9B86A]">
                      <Plane className="h-3.5 w-3.5" aria-hidden="true" />
                      Skyscanner · Compare Airlines
                    </span>
                    <h3 className="font-heading text-base font-bold text-[#F5F3EC]">
                      Compare Domestic &amp; Connecting Flights
                    </h3>
                    <p className="text-xs text-[#A8B8B0] leading-relaxed">
                      Great for checking budget carriers (IndiGo, Air India Express, Akasa) and seeing if a flight + local cab is faster than an overnight train.
                    </p>
                    <a
                      href={`https://www.skyscanner.co.in/transport/flights-from/${encodeURIComponent(
                        data.origin_query.split(",")[0].trim().toLowerCase()
                      )}/?utm_source=tripora&utm_medium=affiliate`}
                      target="_blank"
                      rel="sponsored noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E9B86A]/45 bg-[#102B26] px-3.5 py-1.5 text-xs font-semibold text-[#E9B86A] hover:border-[#E9B86A]"
                    >
                      Compare on Skyscanner <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </article>
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {data.outbound_flights.map((f) => (
                    <ServiceResultCard key={f.id} item={f} />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Local Transport */}
          {(activeTab === "all" || activeTab === "local") && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="font-heading text-xl font-bold text-[#F5F3EC] inline-flex items-center gap-2">
                    <MapPin className="h-5 w-5 text-[#E9B86A]" aria-hidden="true" />
                    Local Arrival &amp; City Transport
                  </h2>
                  <p className="mt-1 text-xs text-[#A8B8B0]">
                    Once your train, bus, or flight arrives, here is how you travel from the station to your hotel and nearby tourist attractions.
                  </p>
                </div>
                <Link
                  href={`/transport?destination=${encodeURIComponent(data.destination_slug)}`}
                  className="text-xs font-semibold text-[#E9B86A] hover:underline"
                >
                  Open Transport Guide →
                </Link>
              </div>
              <div className="grid gap-4 md:grid-cols-3">
                {data.local_transport.map((lt) => (
                  <article
                    key={lt.id}
                    className="flex flex-col justify-between rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-5 space-y-3"
                  >
                    <div className="space-y-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#E9B86A]">
                        {lt.category}
                      </p>
                      <h3 className="font-heading text-sm font-bold text-[#F5F3EC]">{lt.title}</h3>
                      <p className="text-xs text-[#A8B8B0]">
                        {lt.pickup_location} → {lt.destination_label}
                      </p>
                      <p className="text-xs text-[#F5F3EC]/85 leading-relaxed">{lt.notes}</p>
                    </div>
                    {lt.booking_url && (
                      <div className="border-t border-[#F5F3EC]/10 pt-3">
                        <a
                          href={lt.booking_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-[#F5F3EC]/20 bg-[#071411] px-3 py-1.5 text-xs font-semibold text-[#E9B86A] hover:border-[#E9B86A]"
                        >
                          Open Route in Maps <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </section>
          )}

          {/* Cost Breakdown & Combinations */}
          {(activeTab === "all" || activeTab === "cost") && (
            <section className="rounded-3xl border border-[#F5F3EC]/12 bg-[#102B26]/65 p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-heading text-xl font-bold text-[#F5F3EC] inline-flex items-center gap-2">
                    <Calculator className="h-5 w-5 text-[#E9B86A]" aria-hidden="true" />
                    Complete Trip Cost Estimate ({data.cost_estimate.currency})
                  </h2>
                  <p className="mt-1 text-xs text-[#A8B8B0]">
                    Adds up travel, stays, and daily food/local rides so you can see how much money to plan per person and per day.
                  </p>
                </div>
                <span className="text-xs text-[#A8B8B0]">
                  FX source: {data.cost_estimate.exchange_rate_source}
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-2xl bg-[#071411] p-4">
                  <p className="text-[11px] text-[#A8B8B0]">Confirmed Bookings</p>
                  <p className="mt-1 font-heading text-xl font-bold text-emerald-300">
                    {data.cost_estimate.currency} {data.cost_estimate.confirmed_total.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#071411] p-4">
                  <p className="text-[11px] text-[#A8B8B0]">Estimated Journey Total</p>
                  <p className="mt-1 font-heading text-xl font-bold text-[#E9B86A]">
                    {data.cost_estimate.currency} {data.cost_estimate.estimated_total.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#071411] p-4">
                  <p className="text-[11px] text-[#A8B8B0]">Est. Cost / Person</p>
                  <p className="mt-1 font-heading text-xl font-bold text-[#F5F3EC]">
                    {data.cost_estimate.currency} {data.cost_estimate.cost_per_person.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#071411] p-4">
                  <p className="text-[11px] text-[#A8B8B0]">Est. Cost / Day</p>
                  <p className="mt-1 font-heading text-xl font-bold text-[#F5F3EC]">
                    {data.cost_estimate.currency} {data.cost_estimate.cost_per_day.toLocaleString()}
                  </p>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                {data.cost_estimate.combinations.map((combo) => (
                  <article
                    key={combo.option_id}
                    className="rounded-2xl border border-[#F5F3EC]/12 bg-[#071411]/80 p-4 space-y-1.5"
                  >
                    <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#E9B86A]">
                      <ArrowRightLeft className="h-3 w-3" /> {combo.transport_mode} + {combo.accommodation_tier}
                    </p>
                    <h3 className="font-heading text-sm font-bold text-[#F5F3EC]">{combo.label}</h3>
                    <p className="text-base font-bold text-[#F5F3EC]">
                      Est. {combo.currency} {combo.estimated_total.toLocaleString()}{" "}
                      <span className="text-xs font-normal text-[#A8B8B0]">
                        ({combo.currency} {combo.estimated_per_person.toLocaleString()}/person)
                      </span>
                    </p>
                    <p className="text-xs text-[#A8B8B0]">{combo.tradeoff_summary}</p>
                  </article>
                ))}
              </div>

              <p className="text-[11px] text-[#A8B8B0]">{data.cost_estimate.disclaimer}</p>
            </section>
          )}

          {/* Helpful Travel Videos & Short Reels */}
          <TravelVideosSection
            placeName={data.destination_name}
            contextLabel="Trip Route"
          />
        </div>
      )}
    </div>
  );
}
