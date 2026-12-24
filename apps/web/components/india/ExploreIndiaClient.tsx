"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, Compass, MapPin, RefreshCw, Search, ShieldCheck, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import { DestinationMap, type MapMarkerItem } from "@/components/maps/DestinationMap";

export interface IndiaStateCoverageItem {
  id: string;
  slug: string;
  name: string;
  region_type: "state" | "union_territory";
  iso_code?: string | null;
  local_name?: string | null;
  capital?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  districts_count: number;
  destinations_count: number;
  total_places: number;
  verified_places: number;
  unverified_places: number;
}

export interface IndiaStatesResponse {
  states_count: number;
  union_territories_count: number;
  items: IndiaStateCoverageItem[];
}

export interface IndiaCircuitItem {
  id: string;
  slug: string;
  name: string;
  circuit_type: string;
  is_official_designation: boolean;
  designation_label: string;
  summary: string;
  best_season?: string | null;
  recommended_days: number;
  stops: string[];
}

interface IndiaPlaceSearchItem {
  id: string;
  slug: string;
  name: string;
  local_name?: string | null;
  category_name: string;
  destination_slug: string;
  destination_name: string;
  state_name?: string | null;
  verification_status: string;
  is_hidden_gem: boolean;
}

export function ExploreIndiaClient({
  initialStatesData = null,
  initialCircuits = [],
}: {
  initialStatesData?: IndiaStatesResponse | null;
  initialCircuits?: IndiaCircuitItem[];
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [regionFilter, setRegionFilter] = useState<"all" | "state" | "union_territory">("all");
  const [category, setCategory] = useState("");
  const [hiddenGemsOnly, setHiddenGemsOnly] = useState(false);

  const {
    data: statesData,
    isLoading: statesLoading,
    isError: statesError,
    error: statesErrorObj,
    refetch: refetchStates,
  } = useQuery({
    queryKey: ["india-states"],
    queryFn: () => api.get<IndiaStatesResponse>("/india/states"),
    initialData: initialStatesData ?? undefined,
    retry: 2,
  });

  const { data: circuits = [] } = useQuery({
    queryKey: ["india-circuits"],
    queryFn: () => api.get<IndiaCircuitItem[]>("/india/circuits"),
    initialData: initialCircuits.length > 0 ? initialCircuits : undefined,
  });

  const { data: searchData } = useQuery({
    queryKey: ["india-search", query, category, hiddenGemsOnly],
    queryFn: () => {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (category) params.set("category", category);
      if (hiddenGemsOnly) params.set("hidden_gems_only", "true");
      params.set("limit", "18");
      return api.get<{ total: number; items: IndiaPlaceSearchItem[] }>(
        `/india/search?${params.toString()}`
      );
    },
  });

  const filteredStates = useMemo(() => {
    const items = statesData?.items ?? [];
    return items.filter((s) => {
      if (regionFilter !== "all" && s.region_type !== regionFilter) return false;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        return (
          s.name.toLowerCase().includes(q) ||
          (s.local_name || "").toLowerCase().includes(q) ||
          (s.capital || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [statesData, regionFilter, query]);

  const mapMarkers: MapMarkerItem[] = useMemo(
    () =>
      filteredStates
        .filter((s) => s.latitude != null && s.longitude != null)
        .map((s) => ({
          id: s.id,
          name: s.name,
          slug: s.slug,
          category: s.region_type === "union_territory" ? "Union Territory" : "State",
          latitude: s.latitude as number,
          longitude: s.longitude as number,
          subtitle: `${s.districts_count} districts · ${s.verified_places} verified places`,
        })),
    [filteredStates]
  );

  return (
    <div className="mx-auto w-full max-w-[1360px] px-4 py-10 sm:px-6 lg:px-8 space-y-10">
      <section className="space-y-4">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-[#E9B86A]">
          <Compass className="h-3.5 w-3.5" aria-hidden="true" />
          India Tourism Atlas · {statesData?.states_count ?? 28} States &amp;{" "}
          {statesData?.union_territories_count ?? 8} Union Territories
        </span>
        <h1 className="font-heading text-3xl sm:text-5xl font-bold text-[#F5F3EC]">
          Explore India by State, District &amp; Heritage Circuit
        </h1>
        <p className="max-w-3xl text-sm text-[#A8B8B0]">
          Discover verified spiritual shrines, forts, waterfalls, beaches, and regional hidden gems
          across every Indian state and union territory.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="absolute left-3.5 top-3 h-4 w-4 text-[#A8B8B0]" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search states, cities, temples, waterfalls..."
              className="w-full rounded-full border border-[#F5F3EC]/15 bg-[#0b1f1a] py-2.5 pl-10 pr-4 text-sm text-[#F5F3EC] placeholder:text-[#A8B8B0]/65"
            />
          </div>
          <select
            aria-label="Filter state or union territory"
            value={regionFilter}
            onChange={(e) => setRegionFilter(e.target.value as "all" | "state" | "union_territory")}
            className="rounded-full border border-[#F5F3EC]/15 bg-[#0b1f1a] px-4 py-2.5 text-xs text-[#F5F3EC]"
          >
            <option value="all">All 36 States &amp; UTs</option>
            <option value="state">28 States</option>
            <option value="union_territory">8 Union Territories</option>
          </select>
          <select
            aria-label="Filter attraction category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-full border border-[#F5F3EC]/15 bg-[#0b1f1a] px-4 py-2.5 text-xs text-[#F5F3EC]"
          >
            <option value="">All Categories</option>
            <option value="spiritual">Religious &amp; Spiritual</option>
            <option value="heritage">Historical &amp; Heritage</option>
            <option value="nature">Nature &amp; Landscape</option>
            <option value="beaches">Beaches &amp; Islands</option>
            <option value="adventure">Adventure &amp; Sports</option>
            <option value="wildlife">Wildlife &amp; Parks</option>
            <option value="culture">Cultural &amp; Local</option>
            <option value="food">Food &amp; Culinary</option>
            <option value="family">Family &amp; Recreation</option>
          </select>
          <label className="inline-flex items-center gap-2 rounded-full border border-[#F5F3EC]/15 bg-[#0b1f1a] px-4 py-2.5 text-xs text-[#F5F3EC] cursor-pointer">
            <input
              type="checkbox"
              checked={hiddenGemsOnly}
              onChange={(e) => setHiddenGemsOnly(e.target.checked)}
              className="accent-[#E9B86A]"
            />
            Hidden Gems
          </label>
        </div>
      </section>

      {/* Interactive Map of India */}
      <section className="space-y-3">
        <h2 className="font-heading text-lg font-bold text-[#F5F3EC]">Interactive India Map</h2>
        <DestinationMap
          centerLon={78.9629}
          centerLat={22.5937}
          zoom={4}
          markers={mapMarkers}
          enableClustering={false}
          heightClass="h-[380px]"
          onSelectMarker={(m) => {
            if (m.slug) router.push(`/india/${m.slug}`);
          }}
        />
      </section>

      {/* Live Place Results */}
      {searchData && searchData.items.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-heading text-xl font-bold text-[#F5F3EC]">
            Indexed Tourist Places ({searchData.total})
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {searchData.items.map((place) => (
              <Link
                key={place.id}
                href={`/attractions/${place.slug}`}
                className="tripora-card rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-4 space-y-1.5 hover:border-[#E9B86A]/45"
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-semibold uppercase tracking-wider text-[#E9B86A]">
                    {place.category_name}
                  </span>
                  <span className="inline-flex items-center gap-1 text-emerald-300">
                    <ShieldCheck className="h-3 w-3" /> {place.verification_status}
                  </span>
                </div>
                <h3 className="font-heading text-base font-bold text-[#F5F3EC]">{place.name}</h3>
                <p className="text-xs text-[#A8B8B0]">
                  {place.destination_name}
                  {place.state_name ? ` · ${place.state_name}` : ""}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* State & UT Directory */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-xl font-bold text-[#F5F3EC]">
            State &amp; Union Territory Directory ({filteredStates.length})
          </h2>
          {statesData && (
            <span className="text-xs text-[#A8B8B0]">
              {statesData.items.filter((i) => i.total_places > 0).length} of {statesData.items.length}{" "}
              states &amp; UTs with indexed tourist places
            </span>
          )}
        </div>
        {statesError ? (
          <div className="rounded-2xl border border-red-400/35 bg-[#0b1f1a] p-6 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="inline-flex items-center gap-2 text-sm font-semibold text-red-300">
                <AlertCircle className="h-4 w-4" aria-hidden="true" />
                Could not load India state directory
              </p>
              <p className="text-xs text-[#A8B8B0]">
                {statesErrorObj instanceof Error
                  ? statesErrorObj.message
                  : "Backend API did not respond in time."}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void refetchStates()}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#E9B86A] px-4 py-2 text-xs font-semibold text-[#071411] hover:bg-[#f0c67e] cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry
            </button>
          </div>
        ) : statesLoading && filteredStates.length === 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div
                key={idx}
                className="tripora-skeleton h-28 rounded-2xl border border-[#F5F3EC]/10"
              />
            ))}
          </div>
        ) : filteredStates.length === 0 ? (
          <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-6 text-sm text-[#A8B8B0]">
            No states or union territories matched &ldquo;{query}&rdquo;. Clear filters to see all 36 regions.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {filteredStates.map((st) => (
              <Link
                key={st.id}
                href={`/india/${st.slug}`}
                className="rounded-2xl border border-[#F5F3EC]/12 bg-[#102B26]/55 p-4 space-y-2 hover:border-[#E9B86A]/55 transition-colors"
              >
                <div className="flex items-center justify-between gap-2 text-[10px] uppercase tracking-wider">
                  <span className="text-[#E9B86A]">
                    {st.region_type === "union_territory" ? "Union Territory" : "State"} · {st.iso_code}
                  </span>
                  <span className="text-[#A8B8B0]">{st.districts_count} districts</span>
                </div>
                <div>
                  <h3 className="font-heading text-base font-bold text-[#F5F3EC]">{st.name}</h3>
                  {st.local_name && (
                    <p className="text-xs text-[#A8B8B0]">{st.local_name}</p>
                  )}
                </div>
                <div className="flex items-center justify-between border-t border-[#F5F3EC]/10 pt-2 text-[11px] text-[#A8B8B0]">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3 text-[#E9B86A]" />
                    {st.capital || "Capital"}
                  </span>
                  <span>
                    {st.verified_places}/{st.total_places} verified
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Tourism Circuits */}
      {circuits.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-heading text-xl font-bold text-[#F5F3EC] inline-flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#E9B86A]" aria-hidden="true" />
            Tourism Circuits &amp; Heritage Routes
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {circuits.map((c) => (
              <article
                key={c.id}
                className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="rounded-full border border-[#E9B86A]/35 bg-[#E9B86A]/10 px-2.5 py-0.5 font-semibold text-[#E9B86A]">
                    {c.designation_label}
                  </span>
                  <span className="text-[#A8B8B0]">
                    {c.recommended_days} days · {c.best_season || "Seasonal"}
                  </span>
                </div>
                <h3 className="font-heading text-base font-bold text-[#F5F3EC]">{c.name}</h3>
                <p className="text-xs text-[#A8B8B0] leading-relaxed">{c.summary}</p>
                <p className="text-xs text-[#F5F3EC]/90">
                  <strong>Stops:</strong> {c.stops.join(" → ")}
                </p>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
