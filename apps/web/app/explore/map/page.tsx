"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  CalendarPlus,
  ChevronDown,
  ChevronUp,
  Filter,
  List,
  MapPin,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import type { AttractionSummary } from "@tripora/shared-types";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { DestinationMap, type MapBounds } from "@/components/maps/DestinationMap";
import { AttractionCard } from "@/components/ui/AttractionCard";
import { AddToTripModal } from "@/components/trips/AddToTripModal";

const CATEGORY_OPTIONS = [
  "all",
  "spiritual",
  "heritage",
  "beaches",
  "nature",
  "culture",
  "adventure",
  "historical",
  "religious",
  "museum",
  "architecture",
  "wildlife",
  "food",
  "shopping",
  "entertainment",
];

interface SavedPlaceRow {
  id: string;
  attraction?: { id: string } | null;
}

export default function ExploreMapPage() {
  const router = useRouter();
  const { user } = useAuth();

  const [center, setCenter] = useState<{ lat: number; lon: number; zoom: number }>({
    lat: 9.2876,
    lon: 79.3129,
    zoom: 6,
  });
  const [bounds, setBounds] = useState<MapBounds | null>(null);
  const [nearbyCenter, setNearbyCenter] = useState<{ lat: number; lon: number } | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [distanceUnit, setDistanceUnit] = useState<"km" | "mi">("km");
  const [selectedAttraction, setSelectedAttraction] = useState<AttractionSummary | null>(null);
  const [tripModalAttr, setTripModalAttr] = useState<AttractionSummary | null>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const { data: savedRows = [], refetch: refetchSaved } = useQuery({
    queryKey: ["saved-places-map", Boolean(user)],
    queryFn: () => api.get<SavedPlaceRow[]>("/saved-places"),
    enabled: Boolean(user),
  });

  const savedByAttractionId = useMemo(() => {
    const map = new Map<string, string>();
    savedRows.forEach((r) => {
      if (r.attraction?.id) map.set(r.attraction.id, r.id);
    });
    return map;
  }, [savedRows]);

  const { data, isLoading } = useQuery({
    queryKey: ["explore-map-attractions", nearbyCenter, bounds, category, query],
    queryFn: async () => {
      if (nearbyCenter) {
        const params = new URLSearchParams({
          lat: String(nearbyCenter.lat),
          lon: String(nearbyCenter.lon),
          radius_km: "120",
          limit: "60",
        });
        if (category !== "all") params.set("category", category);
        return api.get<{ attractions: AttractionSummary[] }>(`/maps/nearby?${params.toString()}`);
      }
      const params = new URLSearchParams({ limit: "80" });
      if (bounds) {
        params.set("min_lat", String(bounds.minLat));
        params.set("max_lat", String(bounds.maxLat));
        params.set("min_lon", String(bounds.minLon));
        params.set("max_lon", String(bounds.maxLon));
      }
      if (category !== "all") params.set("category", category);
      if (query.trim()) params.set("q", query.trim());
      return api.get<{ attractions: AttractionSummary[] }>(`/maps/attractions?${params.toString()}`);
    },
  });

  const attractions = useMemo(() => data?.attractions ?? [], [data]);

  useEffect(() => {
    if (!selectedAttraction && attractions.length > 0) {
      setSelectedAttraction(attractions[0]);
    }
  }, [attractions, selectedAttraction]);

  const handleToggleSave = async (attr: AttractionSummary) => {
    if (!user) {
      router.push("/login?next=/explore/map");
      return;
    }
    const existingSavedId = savedByAttractionId.get(attr.id);
    if (existingSavedId) {
      await api.delete(`/saved-places/${existingSavedId}`);
    } else {
      await api.post("/saved-places", { attraction_id: attr.id });
    }
    await refetchSaved();
  };

  const handleSelectAttraction = useCallback((attr: AttractionSummary) => {
    setSelectedAttraction(attr);
    setCenter({ lat: attr.latitude, lon: attr.longitude, zoom: 13 });
  }, []);

  const handleBoundsChange = useCallback((nextBounds: MapBounds) => {
    setBounds(nextBounds);
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-[#071411] text-[#F5F3EC]">
      <SiteHeader />

      <main id="main-content" tabIndex={-1} className="flex-1 flex flex-col">
        {/* Top Interactive Toolbar */}
        <section className="border-b border-[#F5F3EC]/12 bg-[#0b1c18] px-4 py-3 sm:px-6">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-1 min-w-[220px] max-w-xl">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#A8B8B0]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="Search mapped attractions"
                  value={query}
                  onChange={(e) => {
                    setNearbyCenter(null);
                    setQuery(e.target.value);
                  }}
                  placeholder="Search landmarks in map area..."
                  className="w-full rounded-lg border border-[#F5F3EC]/15 bg-[#071411] pl-9 pr-3 py-2 text-sm text-[#F5F3EC] placeholder:text-[#A8B8B0]/65"
                />
              </div>

              <button
                type="button"
                onClick={() => setMobileFilterOpen((v) => !v)}
                className="lg:hidden inline-flex items-center gap-1.5 rounded-lg border border-[#F5F3EC]/20 bg-[#071411] px-3 py-2 text-xs font-medium text-[#F5F3EC]"
              >
                <Filter className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
                Filters
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-[#F5F3EC]/15 bg-[#071411] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setDistanceUnit("km")}
                  aria-pressed={distanceUnit === "km"}
                  className={`rounded-md px-2.5 py-1 font-medium ${
                    distanceUnit === "km" ? "bg-[#E9B86A] text-[#071411]" : "text-[#A8B8B0]"
                  }`}
                >
                  km
                </button>
                <button
                  type="button"
                  onClick={() => setDistanceUnit("mi")}
                  aria-pressed={distanceUnit === "mi"}
                  className={`rounded-md px-2.5 py-1 font-medium ${
                    distanceUnit === "mi" ? "bg-[#E9B86A] text-[#071411]" : "text-[#A8B8B0]"
                  }`}
                >
                  mi
                </button>
              </div>

              {nearbyCenter && (
                <button
                  type="button"
                  onClick={() => setNearbyCenter(null)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E9B86A]/40 bg-[#102B26] px-2.5 py-1.5 text-xs text-[#E9B86A]"
                >
                  Clear Near Me
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              )}

              <Link
                href="/explore"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#F5F3EC]/20 px-3 py-1.5 text-xs font-medium text-[#F5F3EC] hover:border-[#E9B86A]"
              >
                <List className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
                Destination Grid
              </Link>
            </div>
          </div>

          {/* Mobile Category Filter Drawer */}
          {mobileFilterOpen && (
            <div className="mt-3 flex flex-wrap gap-1.5 pt-3 border-t border-[#F5F3EC]/10 lg:hidden">
              {CATEGORY_OPTIONS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setCategory(c);
                    setMobileFilterOpen(false);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize ${
                    category === c
                      ? "bg-[#E9B86A] text-[#071411]"
                      : "border border-[#F5F3EC]/15 bg-[#071411] text-[#A8B8B0]"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Main Workspace: Desktop Sidebar + Interactive Map */}
        <section className="relative mx-auto w-full max-w-[1440px] flex-1 grid lg:grid-cols-12">
          {/* Desktop Sidebar */}
          <aside className="hidden lg:flex lg:col-span-4 xl:col-span-4 flex-col border-r border-[#F5F3EC]/10 bg-[#071411] max-h-[calc(100vh-140px)]">
            <div className="p-4 border-b border-[#F5F3EC]/10 space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#E9B86A]">
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  Categories
                </span>
                <span className="text-xs text-[#A8B8B0]">
                  {isLoading ? "Updating..." : `${attractions.length} places in view`}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                {CATEGORY_OPTIONS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCategory(c)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                      category === c
                        ? "bg-[#E9B86A] text-[#071411]"
                        : "border border-[#F5F3EC]/12 bg-[#0b1c18] text-[#A8B8B0] hover:text-[#F5F3EC]"
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {attractions.length === 0 && !isLoading ? (
                <div className="rounded-xl border border-[#F5F3EC]/10 bg-[#0b1c18] p-6 text-center text-sm text-[#A8B8B0]">
                  No attractions found in this map viewport. Pan out or clear category filters.
                </div>
              ) : (
                attractions.map((attr) => (
                  <AttractionCard
                    key={attr.id}
                    attraction={attr}
                    active={selectedAttraction?.id === attr.id}
                    distanceUnit={distanceUnit}
                    isSaved={savedByAttractionId.has(attr.id)}
                    onLocate={handleSelectAttraction}
                    onToggleSave={(a) => void handleToggleSave(a)}
                    onAddToTrip={(a) => setTripModalAttr(a)}
                  />
                ))
              )}
            </div>
          </aside>

          {/* Interactive Map Canvas */}
          <div className="relative lg:col-span-8 xl:col-span-8 p-3 sm:p-4 flex flex-col">
            <DestinationMap
              centerLat={center.lat}
              centerLon={center.lon}
              zoom={center.zoom}
              heightClass="h-[72vh] lg:h-[calc(100vh-175px)] min-h-[460px]"
              markers={attractions.map((a) => ({
                id: a.id,
                name: a.name,
                latitude: a.latitude,
                longitude: a.longitude,
                category: a.category,
                subtitle: a.destination_name || a.category,
                imageUrl: a.image_url,
                slug: a.slug,
              }))}
              selectedMarkerId={selectedAttraction?.id ?? null}
              enableClustering={true}
              showGeolocationControl={true}
              onUserLocation={(lat, lon) => {
                setNearbyCenter({ lat, lon });
                setCenter({ lat, lon, zoom: 10 });
              }}
              onBoundsChange={handleBoundsChange}
              onSelectMarker={(m) => {
                const found = attractions.find((a) => a.id === m.id);
                if (found) handleSelectAttraction(found);
              }}
            />

            {/* Selected Attraction Preview Bar (Desktop Overlay / Mobile Dock) */}
            {selectedAttraction && (
              <div className="mt-3 rounded-2xl border border-[#E9B86A]/35 bg-[#0b1f1a]/95 p-3.5 backdrop-blur flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {selectedAttraction.image_url ? (
                    <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-[#071411]">
                      <Image
                        src={selectedAttraction.image_url}
                        alt={selectedAttraction.name}
                        fill
                        sizes="48px"
                        className="object-cover"
                      />
                    </div>
                  ) : (
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-[#102B26]">
                      <MapPin className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-[11px] uppercase tracking-wider text-[#E9B86A]">
                      {selectedAttraction.category}
                      {selectedAttraction.destination_name ? ` · ${selectedAttraction.destination_name}` : ""}
                    </p>
                    <h2 className="truncate font-semibold text-sm text-[#F5F3EC]">
                      {selectedAttraction.name}
                    </h2>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTripModalAttr(selectedAttraction)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#F5F3EC]/20 px-3 py-1.5 text-xs font-medium text-[#F5F3EC] hover:border-[#E9B86A]"
                  >
                    <CalendarPlus className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
                    Add to Trip
                  </button>
                  <Link
                    href={`/attractions/${selectedAttraction.slug}`}
                    className="rounded-lg bg-[#E9B86A] px-3.5 py-1.5 text-xs font-semibold text-[#071411]"
                  >
                    View Details
                  </Link>
                </div>
              </div>
            )}

            {/* Mobile Bottom Sheet Drawer */}
            <div className="mt-3 lg:hidden rounded-2xl border border-[#F5F3EC]/15 bg-[#0b1f1a] overflow-hidden">
              <button
                type="button"
                onClick={() => setMobileSheetOpen((v) => !v)}
                aria-expanded={mobileSheetOpen}
                className="flex w-full items-center justify-between px-4 py-3 text-xs font-semibold text-[#F5F3EC]"
              >
                <span>{attractions.length} attractions in area</span>
                {mobileSheetOpen ? (
                  <ChevronDown className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
                ) : (
                  <ChevronUp className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
                )}
              </button>
              {mobileSheetOpen && (
                <div className="max-h-[360px] overflow-y-auto p-3 pt-0 space-y-3 border-t border-[#F5F3EC]/10">
                  {attractions.map((attr) => (
                    <AttractionCard
                      key={attr.id}
                      attraction={attr}
                      active={selectedAttraction?.id === attr.id}
                      distanceUnit={distanceUnit}
                      isSaved={savedByAttractionId.has(attr.id)}
                      onLocate={(a) => {
                        handleSelectAttraction(a);
                        setMobileSheetOpen(false);
                      }}
                      onToggleSave={(a) => void handleToggleSave(a)}
                      onAddToTrip={(a) => setTripModalAttr(a)}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />

      <AddToTripModal
        open={Boolean(tripModalAttr)}
        onClose={() => setTripModalAttr(null)}
        attraction={tripModalAttr}
      />
    </div>
  );
}
