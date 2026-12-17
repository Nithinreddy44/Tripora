"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  Accessibility,
  Bookmark,
  Bus,
  CalendarPlus,
  Check,
  ChevronRight,
  Clock,
  ExternalLink,
  MapPin,
  Navigation,
  Plane,
  Share2,
  ShieldCheck,
  Sparkles,
  Ticket,
  Train,
} from "lucide-react";
import type { AttractionDetail, AttractionSummary, DestinationDetail } from "@tripora/shared-types";
import { formatDurationMinutes } from "@tripora/shared-utils";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { DestinationMap } from "@/components/maps/DestinationMap";
import { ImageGallery } from "@/components/ui/ImageGallery";
import { AttractionCard } from "@/components/ui/AttractionCard";
import { TourismQualityPanel } from "@/components/ui/TourismQualityPanel";
import { AddToTripModal } from "@/components/trips/AddToTripModal";
import { SaveFavoriteControl } from "@/components/ui/SaveFavoriteControl";
import { ReviewsSection } from "@/components/reviews/ReviewsSection";

interface SavedPlaceRow {
  id: string;
  attraction?: { id: string } | null;
}

interface RouteResponse {
  status: string;
  route_available: boolean;
  distance_km: number;
  duration_minutes: number | null;
  message?: string | null;
  geometry?: { coordinates: Array<[number, number]> } | null;
}

export function AttractionDetailClient({
  attraction,
}: {
  attraction: AttractionDetail;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const [savedRecordId, setSavedRecordId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [tripModalAttr, setTripModalAttr] = useState<AttractionSummary | null>(null);
  const [routeTarget, setRouteTarget] = useState<AttractionSummary | null>(null);
  const [routeData, setRouteData] = useState<RouteResponse | null>(null);
  const [destInfo, setDestInfo] = useState<DestinationDetail | null>(null);

  useEffect(() => {
    if (!attraction.destination_slug) return;
    api
      .get<DestinationDetail>(`/destinations/${encodeURIComponent(attraction.destination_slug)}`)
      .then(setDestInfo)
      .catch(() => {});
  }, [attraction.destination_slug]);

  useEffect(() => {
    if (!user) {
      setSavedRecordId(null);
      return;
    }
    api
      .get<SavedPlaceRow[]>("/saved-places")
      .then((rows) => {
        const hit = rows.find((r) => r.attraction?.id === attraction.id);
        setSavedRecordId(hit?.id ?? null);
      })
      .catch(() => {});
  }, [user, attraction.id]);

  const handleToggleSave = async () => {
    if (!user) {
      router.push(`/login?next=/attractions/${attraction.slug}`);
      return;
    }
    setSaving(true);
    try {
      if (savedRecordId) {
        await api.delete(`/saved-places/${savedRecordId}`);
        setSavedRecordId(null);
      } else {
        const res = await api.post<{ id: string }>("/saved-places", {
          attraction_id: attraction.id,
        });
        setSavedRecordId(res.id);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleShare = async () => {
    const url = typeof window !== "undefined" ? window.location.href : "";
    if (navigator.share) {
      try {
        await navigator.share({ title: attraction.name, url });
        return;
      } catch {
        // User cancelled or unsupported
      }
    }
    if (navigator.clipboard && url) {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  const handleRoutePreview = async (target: AttractionSummary) => {
    setRouteTarget(target);
    try {
      const res = await api.get<RouteResponse>(
        `/maps/route?origin_lat=${attraction.latitude}&origin_lon=${attraction.longitude}&dest_lat=${target.latitude}&dest_lon=${target.longitude}&profile=driving-car`
      );
      setRouteData(res);
    } catch {
      setRouteData(null);
    }
  };

  const galleryPhotos = attraction.gallery.map((g) => ({
    src: g.url,
    alt: g.alt_text || attraction.name,
    caption: attraction.name,
    attribution: g.attribution,
    licenceName: g.licence_name,
    sourceUrl: g.source_page_url,
  }));

  const mapMarkers = [
    {
      id: attraction.id,
      name: attraction.name,
      latitude: attraction.latitude,
      longitude: attraction.longitude,
      category: attraction.category,
      subtitle: "Selected attraction",
    },
    ...attraction.nearby_attractions.map((n) => ({
      id: n.id,
      name: n.name,
      latitude: n.latitude,
      longitude: n.longitude,
      category: n.category,
      subtitle: n.distance_km != null ? `${n.distance_km.toFixed(1)} km away` : n.category,
    })),
  ];

  return (
    <div className="bg-[#071411] text-[#F5F3EC]">
      {/* Hero */}
      <section className="relative min-h-[360px] sm:min-h-[440px] flex items-end overflow-hidden border-b border-[#F5F3EC]/10">
        {attraction.image_url ? (
          <Image
            src={attraction.image_url}
            alt={attraction.name}
            fill
            priority
            className="object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#173B55] to-[#071411]" />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#071411] via-[#071411]/65 to-[#071411]/25"
        />
        <div className="tripora-hero-overlay relative mx-auto w-full max-w-[1360px] px-4 py-10 sm:px-6 lg:px-8">
          <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-1.5 text-xs text-[#A8B8B0]">
            <Link href="/" className="hover:text-[#F5F3EC]">
              Home
            </Link>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            <Link href="/explore" className="hover:text-[#F5F3EC]">
              Explore
            </Link>
            {attraction.destination_slug && attraction.destination_name && (
              <>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                <Link
                  href={`/destinations/${attraction.destination_slug}`}
                  className="hover:text-[#F5F3EC]"
                >
                  {attraction.destination_name}
                </Link>
              </>
            )}
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="text-[#E9B86A] font-medium">{attraction.name}</span>
          </nav>

          <div className="flex flex-wrap items-center gap-2 mb-3">
            <span className="rounded-full bg-[#102B26]/90 border border-[#E9B86A]/40 px-3 py-1 text-xs font-medium capitalize text-[#E9B86A]">
              {attraction.category_name || attraction.category}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#0b1c18]/85 border border-[#F5F3EC]/15 px-3 py-1 text-xs text-[#A8B8B0] capitalize">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              {attraction.verification_status.replace("_", " ")}
            </span>
          </div>

          <h1 className="font-heading text-3xl sm:text-5xl font-bold tracking-tight">
            {attraction.name}
          </h1>

          <div className="mt-4 flex flex-wrap items-center gap-4 text-sm text-[#F5F3EC]/85">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
              Suggested visit: {formatDurationMinutes(attraction.recommended_duration_minutes)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
              {attraction.latitude.toFixed(4)}, {attraction.longitude.toFixed(4)}
            </span>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setTripModalAttr(attraction)}
              className="inline-flex items-center gap-2 rounded-lg bg-[#E9B86A] px-5 py-2.5 text-sm font-semibold text-[#071411] hover:bg-[#f0c67e]"
            >
              <CalendarPlus className="h-4 w-4" aria-hidden="true" />
              Add to Trip
            </button>
            <button
              type="button"
              onClick={() => void handleToggleSave()}
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg border border-[#F5F3EC]/25 bg-[#102B26]/85 px-5 py-2.5 text-sm font-medium text-[#F5F3EC] hover:border-[#E9B86A]"
            >
              {savedRecordId ? (
                <>
                  <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                  Saved
                </>
              ) : (
                <>
                  <Bookmark className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
                  Save Attraction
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
            <SaveFavoriteControl attractionId={attraction.id} compact />
            <Link
              href={`/assistant?destination=${attraction.destination_slug}&prompt=${encodeURIComponent(
                `Tell me about ${attraction.name}, best visiting tips, and nearby places to combine.`
              )}`}
              className="inline-flex items-center gap-2 rounded-lg border border-[#E9B86A]/45 bg-[#102B26]/85 px-4 py-2.5 text-sm font-medium text-[#E9B86A] hover:bg-[#102B26]"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Ask Tripora AI
            </Link>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1360px] px-4 py-12 sm:px-6 lg:px-8 space-y-14">
        {/* Description + Visitor Facts */}
        <section className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-6">
            <div>
              <h2 className="text-2xl font-bold text-[#F5F3EC]">About {attraction.name}</h2>
              <p className="mt-3 text-[#A8B8B0] leading-relaxed">{attraction.description}</p>
            </div>

            {galleryPhotos.length > 0 && (
              <ImageGallery photos={galleryPhotos} fallbackLabel={attraction.name} />
            )}
          </div>

          <aside className="lg:col-span-5 space-y-5">
            <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#102B26]/65 p-6 space-y-4">
              <h3 className="font-semibold text-lg text-[#F5F3EC]">Visitor Information</h3>

              <dl className="space-y-3 text-sm">
                <div className="flex items-start gap-3">
                  <Clock className="h-4 w-4 text-[#E9B86A] mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <dt className="text-xs uppercase tracking-wider text-[#A8B8B0]">Opening Hours</dt>
                    <dd className="text-[#F5F3EC]">
                      {attraction.opening_hours_notes || "Not verified — confirm schedule locally before visiting."}
                    </dd>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Ticket className="h-4 w-4 text-[#E9B86A] mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <dt className="text-xs uppercase tracking-wider text-[#A8B8B0]">Entry Fee</dt>
                    <dd className="text-[#F5F3EC]">
                      {attraction.entry_fee_notes ||
                        (attraction.estimated_entry_fee != null
                          ? `${attraction.currency_code || ""} ${attraction.estimated_entry_fee}`
                          : "Fee details not verified — confirm at official entrance.")}
                    </dd>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Accessibility className="h-4 w-4 text-[#E9B86A] mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <dt className="text-xs uppercase tracking-wider text-[#A8B8B0]">Accessibility</dt>
                    <dd className="text-[#F5F3EC]">
                      {attraction.accessibility_notes || "Detailed accessibility audit pending."}
                    </dd>
                  </div>
                </div>

                {attraction.website_url && (
                  <div className="flex items-start gap-3">
                    <ExternalLink className="h-4 w-4 text-[#E9B86A] mt-0.5 shrink-0" aria-hidden="true" />
                    <div>
                      <dt className="text-xs uppercase tracking-wider text-[#A8B8B0]">Official Website</dt>
                      <dd>
                        <a
                          href={attraction.website_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#E9B86A] hover:underline break-all"
                        >
                          {attraction.website_url}
                        </a>
                      </dd>
                    </div>
                  </div>
                )}
              </dl>

              <div className="border-t border-[#F5F3EC]/10 pt-3 text-xs text-[#A8B8B0] space-y-1">
                {attraction.source_name && (
                  <p>
                    <strong className="text-[#F5F3EC]">Source:</strong> {attraction.source_name}
                  </p>
                )}
                {attraction.image_attribution && (
                  <p>
                    <strong className="text-[#F5F3EC]">Media Attribution:</strong>{" "}
                    {attraction.image_attribution}
                  </p>
                )}
                {attraction.updated_at && (
                  <p>
                    <strong className="text-[#F5F3EC]">Last Updated:</strong>{" "}
                    {new Date(attraction.updated_at).toLocaleDateString()}
                  </p>
                )}
              </div>
            </div>

            {(attraction.history_significance ||
              attraction.visitor_rules ||
              attraction.photography_rules ||
              attraction.safety_guidance ||
              (attraction.facilities && attraction.facilities.length > 0)) && (
              <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#102B26]/65 p-5 space-y-3 text-xs">
                <h3 className="font-semibold text-sm text-[#F5F3EC]">
                  Heritage, Facilities &amp; Visitor Rules
                </h3>
                {attraction.history_significance && (
                  <p className="text-[#A8B8B0] leading-relaxed">
                    <strong className="text-[#F5F3EC]">History:</strong> {attraction.history_significance}
                  </p>
                )}
                {attraction.visitor_rules && (
                  <p className="text-[#A8B8B0]">
                    <strong className="text-[#F5F3EC]">Visitor Rules:</strong> {attraction.visitor_rules}
                  </p>
                )}
                {attraction.photography_rules && (
                  <p className="text-[#A8B8B0]">
                    <strong className="text-[#F5F3EC]">Photography:</strong> {attraction.photography_rules}
                  </p>
                )}
                {attraction.safety_guidance && (
                  <p className="text-[#A8B8B0]">
                    <strong className="text-[#F5F3EC]">Safety Guidance:</strong> {attraction.safety_guidance}
                  </p>
                )}
                {attraction.facilities && attraction.facilities.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {attraction.facilities.map((fac) => (
                      <span
                        key={fac}
                        className="rounded-full border border-[#F5F3EC]/15 bg-[#071411]/60 px-2.5 py-0.5 text-[11px] text-[#F5F3EC]"
                      >
                        {fac}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            <TourismQualityPanel
              targetType="attraction"
              targetId={attraction.id}
              quality={attraction.quality_summary}
              officialWebsiteUrl={attraction.website_url}
              sourceName={attraction.source_name}
            />
          </aside>
        </section>

        {/* Map & Nearby Attractions */}
        <section className="space-y-6 border-t border-[#F5F3EC]/10 pt-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E9B86A]">
                Geolocation &amp; Vicinity
              </p>
              <h2 className="mt-1 text-2xl font-bold text-[#F5F3EC]">
                Location &amp; Nearby Attractions
              </h2>
            </div>
            {routeData && routeTarget && (
              <div className="rounded-xl border border-[#E9B86A]/35 bg-[#102B26] px-4 py-2 text-xs text-[#F5F3EC]">
                <strong>{routeTarget.name}:</strong> {routeData.distance_km} km
                {routeData.route_available && routeData.duration_minutes != null
                  ? ` · ~${routeData.duration_minutes} min drive`
                  : " (live turn-by-turn timing unavailable offline)"}
              </div>
            )}
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <DestinationMap
                centerLat={routeTarget?.latitude ?? attraction.latitude}
                centerLon={routeTarget?.longitude ?? attraction.longitude}
                zoom={13}
                heightClass="h-[420px]"
                markers={mapMarkers}
                selectedMarkerId={routeTarget?.id ?? attraction.id}
                routeCoordinates={routeData?.geometry?.coordinates}
                onSelectMarker={(m) => {
                  const hit = attraction.nearby_attractions.find((n) => n.id === m.id);
                  if (hit) void handleRoutePreview(hit);
                }}
              />
            </div>

            <div className="lg:col-span-5 space-y-3 max-h-[420px] overflow-y-auto pr-1">
              {attraction.nearby_attractions.length === 0 ? (
                <p className="text-sm text-[#A8B8B0]">No nearby published attractions indexed.</p>
              ) : (
                attraction.nearby_attractions.map((n) => (
                  <div key={n.id} className="space-y-2">
                    <AttractionCard
                      attraction={n}
                      active={routeTarget?.id === n.id}
                      onLocate={(item) => void handleRoutePreview(item)}
                      onAddToTrip={(item) => setTripModalAttr(item)}
                    />
                  </div>
                ))
              )}
            </div>
          </div>
        </section>

        {/* Train, Bus & Flight Connectivity */}
        {destInfo?.transit_details && (
          <section className="space-y-5 border-t border-[#F5F3EC]/10 pt-10">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-2xl font-bold text-[#F5F3EC]">
                  Train Routes, Bus Routes &amp; How to Reach
                </h2>
                <p className="mt-1 text-sm text-[#A8B8B0]">
                  Verified rail stations, state/RTC bus terminals, and air gateways serving{" "}
                  {attraction.name} ({destInfo.name}).
                </p>
              </div>
              <Link
                href={`/travel?destination=${destInfo.slug}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#E9B86A] px-4 py-2 text-xs font-semibold text-[#071411] hover:bg-[#f0c67e]"
              >
                Search Trains, Buses &amp; Stays <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-5 space-y-3">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#E9B86A]">
                  <Train className="h-4 w-4" aria-hidden="true" /> Train Routes
                </p>
                {destInfo.transit_details.trains?.length ? (
                  <ul className="space-y-3 text-xs">
                    {destInfo.transit_details.trains.map((tr, i) => (
                      <li key={`tr-${i}`} className="space-y-1">
                        <p className="font-semibold text-[#F5F3EC]">
                          {tr.hub_name} {tr.hub_code ? `(${tr.hub_code})` : ""}
                        </p>
                        <p className="text-[#A8B8B0] leading-relaxed">{tr.summary}</p>
                        {tr.estimated_transfer && (
                          <p className="text-[#E9B86A]/90">{tr.estimated_transfer}</p>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[#A8B8B0]">
                    Rail route details not currently verified for this destination.
                  </p>
                )}
              </div>

              <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-5 space-y-3">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#E9B86A]">
                  <Bus className="h-4 w-4" aria-hidden="true" /> Bus Routes
                </p>
                {destInfo.transit_details.buses?.length ? (
                  <ul className="space-y-3 text-xs">
                    {destInfo.transit_details.buses.map((bus, i) => (
                      <li key={`bus-${i}`} className="space-y-1">
                        <p className="font-semibold text-[#F5F3EC]">
                          {bus.hub_name} {bus.hub_code ? `(${bus.hub_code})` : ""}
                        </p>
                        <p className="text-[#A8B8B0] leading-relaxed">{bus.summary}</p>
                        {bus.estimated_transfer && (
                          <p className="text-[#E9B86A]/90">{bus.estimated_transfer}</p>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[#A8B8B0]">
                    Bus terminal details not currently verified for this destination.
                  </p>
                )}
              </div>

              <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-5 space-y-3">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#E9B86A]">
                  <Plane className="h-4 w-4" aria-hidden="true" /> Flights &amp; Local Transit
                </p>
                {destInfo.transit_details.flights?.length ? (
                  <ul className="space-y-3 text-xs">
                    {destInfo.transit_details.flights.map((fl, i) => (
                      <li key={`fl-${i}`} className="space-y-1">
                        <p className="font-semibold text-[#F5F3EC]">
                          {fl.hub_name} {fl.hub_code ? `(${fl.hub_code})` : ""}
                        </p>
                        <p className="text-[#A8B8B0] leading-relaxed">{fl.summary}</p>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {destInfo.transit_details.local_notes && (
                  <p className="border-t border-[#F5F3EC]/10 pt-2 text-xs text-[#A8B8B0]">
                    <strong className="text-[#F5F3EC]">Local Tip:</strong>{" "}
                    {destInfo.transit_details.local_notes}
                  </p>
                )}
              </div>
            </div>
          </section>
        )}

        {/* Related Attractions */}
        {attraction.related_attractions.length > 0 && (
          <section className="space-y-6 border-t border-[#F5F3EC]/10 pt-10">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-2xl font-bold text-[#F5F3EC]">
                More Places in {attraction.destination_name || "This Destination"}
              </h2>
              {attraction.destination_slug && (
                <Link
                  href={`/destinations/${attraction.destination_slug}`}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#E9B86A] hover:underline"
                >
                  <Navigation className="h-4 w-4" aria-hidden="true" />
                  Back to {attraction.destination_name}
                </Link>
              )}
            </div>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {attraction.related_attractions.map((rel) => (
                <AttractionCard
                  key={rel.id}
                  attraction={rel}
                  onAddToTrip={(item) => setTripModalAttr(item)}
                />
              ))}
            </div>
          </section>
        )}

        <ReviewsSection attractionId={attraction.id} targetLabel={attraction.name} />
      </div>

      <AddToTripModal
        open={Boolean(tripModalAttr)}
        onClose={() => setTripModalAttr(null)}
        attraction={tripModalAttr}
        destinationSlug={attraction.destination_slug}
      />
    </div>
  );
}
