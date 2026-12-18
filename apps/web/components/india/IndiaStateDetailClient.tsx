"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  Compass,
  ExternalLink,
  Loader2,
  MapPin,
  Navigation,
  ShieldCheck,
  Train,
} from "lucide-react";
import { api } from "@/lib/api";
import { DestinationMap, type MapMarkerItem } from "@/components/maps/DestinationMap";
import { TravelVideosSection } from "@/components/ui/TravelVideosSection";

export interface StateDetailPayload {
  state: {
    id: string;
    slug: string;
    name: string;
    region_type: string;
    iso_code?: string | null;
    local_name?: string | null;
    capital?: string | null;
    latitude?: number | null;
    longitude?: number | null;
  };
  coverage_note: string;
  districts: Array<{ id: string; slug: string; name: string }>;
  destinations: Array<{
    id: string;
    slug: string;
    name: string;
    tagline?: string | null;
    best_season: string;
    latitude?: number | null;
    longitude?: number | null;
  }>;
  attractions: Array<{
    id: string;
    slug: string;
    name: string;
    category_name: string;
    description: string;
    latitude?: number | null;
    longitude?: number | null;
    opening_hours_notes: string;
    entry_fee_notes: string;
    verification_status: string;
  }>;
  circuits: Array<{
    slug: string;
    name: string;
    summary: string;
    stops: string[];
  }>;
}

interface DiscoveredPlace {
  name: string;
  category_slug: string;
  latitude: number;
  longitude: number;
  description: string;
  provider: string;
  source_url?: string | null;
  district: string;
}

interface DiscoveredPlacesResponse {
  state_slug: string;
  district?: string | null;
  center: { latitude: number; longitude: number };
  places: DiscoveredPlace[];
}

export function IndiaStateDetailClient({ initialData }: { initialData: StateDetailPayload }) {
  const [selectedDistrict, setSelectedDistrict] = useState<string | null>(null);
  const [selectedMarkerId, setSelectedMarkerId] = useState<string | null>(null);

  const { data: discovered, isFetching } = useQuery({
    queryKey: ["india-state-places", initialData.state.slug, selectedDistrict || "all"],
    queryFn: () =>
      api.get<DiscoveredPlacesResponse>(
        `/india/states/${encodeURIComponent(initialData.state.slug)}/places${
          selectedDistrict ? `?district=${encodeURIComponent(selectedDistrict)}` : ""
        }`
      ),
    staleTime: 1000 * 60 * 15,
  });

  const markers: MapMarkerItem[] = useMemo(() => {
    const items: MapMarkerItem[] = [];
    const seen = new Set<string>();

    for (const a of initialData.attractions) {
      if (a.latitude == null || a.longitude == null) continue;
      seen.add(a.name.trim().toLowerCase());
      items.push({
        id: `attr-${a.id}`,
        name: a.name,
        latitude: a.latitude,
        longitude: a.longitude,
        category: a.category_name,
        subtitle: a.opening_hours_notes,
        slug: a.slug,
      });
    }

    for (const d of initialData.destinations) {
      if (d.latitude == null || d.longitude == null) continue;
      if (seen.has(d.name.trim().toLowerCase())) continue;
      seen.add(d.name.trim().toLowerCase());
      items.push({
        id: `dest-${d.id}`,
        name: d.name,
        latitude: d.latitude,
        longitude: d.longitude,
        category: "Destination",
        subtitle: d.best_season,
        slug: d.slug,
      });
    }

    for (const p of discovered?.places || []) {
      const norm = p.name.trim().toLowerCase();
      if (seen.has(norm)) continue;
      seen.add(norm);
      items.push({
        id: `disc-${p.district}-${norm}`,
        name: p.name,
        latitude: p.latitude,
        longitude: p.longitude,
        category: p.category_slug,
        subtitle: `${p.district} · ${p.provider}`,
      });
    }

    return items;
  }, [initialData.attractions, initialData.destinations, discovered?.places]);

  const activeCenter = useMemo(() => {
    if (selectedMarkerId) {
      const m = markers.find((item) => item.id === selectedMarkerId);
      if (m) return { lat: m.latitude, lon: m.longitude, zoom: 12 };
    }
    if (discovered?.center) {
      return {
        lat: discovered.center.latitude,
        lon: discovered.center.longitude,
        zoom: selectedDistrict ? 11 : 7,
      };
    }
    return {
      lat: initialData.state.latitude ?? 20.5937,
      lon: initialData.state.longitude ?? 78.9629,
      zoom: 6.5,
    };
  }, [selectedMarkerId, markers, discovered?.center, selectedDistrict, initialData.state]);

  const discoveredPlaces = discovered?.places || [];

  return (
    <div className="space-y-10">
      <div>
        <Link
          href="/india"
          className="inline-flex items-center gap-1.5 text-xs text-[#E9B86A] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Explore India
        </Link>
        <div className="mt-4 space-y-2">
          <span className="text-xs font-semibold uppercase tracking-widest text-[#E9B86A]">
            {initialData.state.region_type.replace(/_/g, " ")} · {initialData.state.iso_code}
          </span>
          <h1 className="font-heading text-3xl sm:text-5xl font-bold">
            {initialData.state.name}
            {initialData.state.local_name ? (
              <span className="ml-3 text-xl font-normal text-[#A8B8B0]">
                ({initialData.state.local_name})
              </span>
            ) : null}
          </h1>
          <p className="text-sm text-[#A8B8B0]">
            Capital: {initialData.state.capital || "Information not currently verified"} ·{" "}
            {initialData.coverage_note}
          </p>
        </div>
      </div>

      {/* Districts (clickable to discover tourist place locations in each district) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-lg font-bold">
            Indexed Districts ({initialData.districts.length})
          </h2>
          <span className="text-xs text-[#A8B8B0]">
            Select a district to load tourist place locations on the map
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setSelectedDistrict(null);
              setSelectedMarkerId(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs transition ${
              selectedDistrict === null
                ? "border-[#E9B86A] bg-[#E9B86A]/15 text-[#E9B86A]"
                : "border-[#F5F3EC]/15 bg-[#0b1f1a] text-[#F5F3EC] hover:border-[#E9B86A]/45"
            }`}
          >
            <Compass className="h-3 w-3" aria-hidden="true" />
            All Districts
          </button>
          {initialData.districts.map((d) => {
            const active = selectedDistrict === d.name;
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => {
                  setSelectedDistrict(d.name);
                  setSelectedMarkerId(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs transition ${
                  active
                    ? "border-[#E9B86A] bg-[#E9B86A]/15 text-[#E9B86A]"
                    : "border-[#F5F3EC]/15 bg-[#0b1f1a] text-[#F5F3EC] hover:border-[#E9B86A]/45"
                }`}
              >
                <MapPin className="h-3 w-3 text-[#E9B86A]" aria-hidden="true" />
                {d.name}
              </button>
            );
          })}
        </div>
      </section>

      {/* Interactive Tourist Places Map */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-xl font-bold">
            Tourist Place Locations Map
            {selectedDistrict ? ` — ${selectedDistrict}` : ` — ${initialData.state.name}`}
          </h2>
          <span className="inline-flex items-center gap-1.5 text-xs text-[#A8B8B0]">
            {isFetching ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E9B86A]" />
                Discovering locations...
              </>
            ) : (
              `${markers.length} mapped locations`
            )}
          </span>
        </div>
        <div className="overflow-hidden rounded-2xl border border-[#F5F3EC]/15">
          <DestinationMap
            centerLat={activeCenter.lat}
            centerLon={activeCenter.lon}
            zoom={activeCenter.zoom}
            markers={markers}
            selectedMarkerId={selectedMarkerId}
            onSelectMarker={(m) => setSelectedMarkerId(m.id)}
            heightClass="h-[380px] w-full"
          />
        </div>
      </section>

      {/* Discovered & Verified Tourist Place Locations */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-xl font-bold">
            Tourist Place Locations ({initialData.attractions.length + discoveredPlaces.length})
          </h2>
          {selectedDistrict ? (
            <span className="text-xs text-[#E9B86A]">Filtered to {selectedDistrict}</span>
          ) : null}
        </div>

        {initialData.attractions.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {initialData.attractions.map((attr) => {
              const markerId = `attr-${attr.id}`;
              const isSelected = selectedMarkerId === markerId;
              return (
                <div
                  key={attr.id}
                  className={`flex flex-col justify-between rounded-2xl border p-5 space-y-3 transition ${
                    isSelected
                      ? "border-[#E9B86A] bg-[#102B26]/80"
                      : "border-[#F5F3EC]/12 bg-[#0b1f1a]"
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="uppercase tracking-wider text-[#E9B86A]">
                        {attr.category_name}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#8fb8a8]">
                        <ShieldCheck className="h-3 w-3" /> {attr.verification_status}
                      </span>
                    </div>
                    <Link
                      href={`/attractions/${attr.slug}`}
                      className="block font-heading text-base font-semibold text-[#F5F3EC] hover:text-[#E9B86A]"
                    >
                      {attr.name}
                    </Link>
                    <p className="text-xs text-[#A8B8B0] line-clamp-2">{attr.description}</p>
                    {attr.latitude != null && attr.longitude != null ? (
                      <p className="text-[11px] font-mono text-[#8fb8a8]">
                        {attr.latitude.toFixed(4)}° N, {attr.longitude.toFixed(4)}° E
                      </p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {attr.latitude != null && attr.longitude != null ? (
                      <button
                        type="button"
                        onClick={() => setSelectedMarkerId(markerId)}
                        className="inline-flex items-center gap-1 rounded-full border border-[#F5F3EC]/15 px-3 py-1 text-[11px] text-[#F5F3EC] hover:border-[#E9B86A]"
                      >
                        <Navigation className="h-3 w-3 text-[#E9B86A]" /> Locate
                      </button>
                    ) : null}
                    <Link
                      href={`/attractions/${attr.slug}`}
                      className="inline-flex items-center gap-1 rounded-full bg-[#E9B86A] px-3 py-1 text-[11px] font-semibold text-[#071411]"
                    >
                      Details &amp; Routes
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}

        {discoveredPlaces.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {discoveredPlaces.map((place) => {
              const markerId = `disc-${place.district}-${place.name.trim().toLowerCase()}`;
              const isSelected = selectedMarkerId === markerId;
              return (
                <div
                  key={markerId}
                  className={`flex flex-col justify-between rounded-2xl border p-5 space-y-3 transition ${
                    isSelected
                      ? "border-[#E9B86A] bg-[#102B26]/80"
                      : "border-[#F5F3EC]/12 bg-[#0b1f1a]"
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="uppercase tracking-wider text-[#E9B86A]">
                        {place.category_slug} · {place.district}
                      </span>
                      <span className="text-[#8fb8a8]">{place.provider}</span>
                    </div>
                    <h3 className="font-heading text-base font-semibold text-[#F5F3EC]">
                      {place.name}
                    </h3>
                    <p className="text-xs text-[#A8B8B0] line-clamp-2">{place.description}</p>
                    <p className="text-[11px] font-mono text-[#8fb8a8]">
                      {place.latitude.toFixed(4)}° N, {place.longitude.toFixed(4)}° E
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setSelectedMarkerId(markerId)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#F5F3EC]/15 px-3 py-1 text-[11px] text-[#F5F3EC] hover:border-[#E9B86A]"
                    >
                      <Navigation className="h-3 w-3 text-[#E9B86A]" /> Locate
                    </button>
                    <Link
                      href={`/travel?destination=${encodeURIComponent(
                        place.name &&
                          !place.name.toLowerCase().includes(place.district.toLowerCase())
                          ? `${place.name}, ${place.district}, ${initialData.state.name}`
                          : `${place.district}, ${initialData.state.name}`
                      )}`}
                      className="inline-flex items-center gap-1 rounded-full bg-[#E9B86A] px-3 py-1 text-[11px] font-semibold text-[#071411]"
                    >
                      <Train className="h-3 w-3" /> Trains &amp; Buses
                    </Link>
                    {place.source_url ? (
                      <a
                        href={place.source_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-full border border-[#F5F3EC]/15 px-2.5 py-1 text-[11px] text-[#A8B8B0] hover:text-[#F5F3EC]"
                      >
                        Source <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        ) : !isFetching && initialData.attractions.length === 0 ? (
          <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-6 text-sm text-[#A8B8B0]">
            No tourist place coordinates returned for this selection yet. Try selecting another
            district above or use{" "}
            <Link href="/assistant" className="text-[#E9B86A] underline">
              Tripora AI
            </Link>{" "}
            to explore {initialData.state.name}.
          </div>
        ) : null}
      </section>

      {/* Destinations */}
      {initialData.destinations.length > 0 ? (
        <section className="space-y-4">
          <h2 className="font-heading text-xl font-bold">
            Destinations in {initialData.state.name} ({initialData.destinations.length})
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {initialData.destinations.map((dest) => (
              <Link
                key={dest.id}
                href={`/destinations/${dest.slug}`}
                className="rounded-2xl border border-[#F5F3EC]/12 bg-[#102B26]/65 p-5 space-y-2 hover:border-[#E9B86A]/55"
              >
                <span className="inline-flex items-center gap-1 text-[11px] text-[#E9B86A]">
                  <Compass className="h-3 w-3" /> {dest.best_season}
                </span>
                <h3 className="font-heading text-lg font-semibold text-[#F5F3EC]">{dest.name}</h3>
                {dest.tagline ? (
                  <p className="text-xs text-[#A8B8B0] line-clamp-2">{dest.tagline}</p>
                ) : null}
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {/* Circuits */}
      {initialData.circuits.length > 0 ? (
        <section className="space-y-4">
          <h2 className="font-heading text-xl font-bold">
            Tourism Circuits Touching {initialData.state.name}
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {initialData.circuits.map((c) => (
              <div
                key={c.slug}
                className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-5 space-y-2"
              >
                <h3 className="font-heading text-base font-semibold text-[#F5F3EC]">{c.name}</h3>
                <p className="text-xs text-[#A8B8B0]">{c.summary}</p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {c.stops.map((s) => (
                    <span
                      key={s}
                      className="rounded-full bg-[#102B26] px-2.5 py-0.5 text-[11px] text-[#E9B86A]"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <TravelVideosSection
        placeName={selectedDistrict ? `${selectedDistrict}, ${initialData.state.name}` : initialData.state.name}
        contextLabel={selectedDistrict ? "District" : "State"}
      />
    </div>
  );
}
