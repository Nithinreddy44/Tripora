import React from "react";
import Link from "next/link";
import Image from "next/image";
import { Bookmark, CalendarPlus, Clock, MapPin, Star } from "lucide-react";
import type { AttractionSummary } from "@tripora/shared-types";
import { formatDurationMinutes } from "@tripora/shared-utils";
import { Badge } from "./Badge";

interface AttractionCardProps {
  attraction: AttractionSummary;
  active?: boolean;
  distanceUnit?: "km" | "mi";
  isSaved?: boolean;
  onLocate?: (attraction: AttractionSummary) => void;
  onToggleSave?: (attraction: AttractionSummary) => void;
  onAddToTrip?: (attraction: AttractionSummary) => void;
  showImage?: boolean;
}

function formatDist(km: number, unit: "km" | "mi"): string {
  if (unit === "mi") {
    return `${(km * 0.621371).toFixed(1)} mi`;
  }
  return `${km.toFixed(1)} km`;
}

export function AttractionCard({
  attraction,
  active = false,
  distanceUnit = "km",
  isSaved = false,
  onLocate,
  onToggleSave,
  onAddToTrip,
  showImage = true,
}: AttractionCardProps) {
  return (
    <article
      className={`group tripora-card rounded-xl border p-4 ${
        active
          ? "border-[#E9B86A] bg-[#102B26] shadow-md shadow-[#E9B86A]/10"
          : "border-[#F5F3EC]/12 bg-[#0c1e1a] hover:border-[#E9B86A]/35"
      }`}
    >
      <div className="flex gap-3.5 items-start">
        {showImage && (
          <Link
            href={`/attractions/${attraction.slug}`}
            className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-[#F5F3EC]/10 bg-[#071411] block"
          >
            {attraction.image_url ? (
              <Image
                src={attraction.image_url}
                alt={attraction.name}
                fill
                loading="lazy"
                sizes="80px"
                className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#173B55] to-[#102B26]">
                <MapPin className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
              </div>
            )}
          </Link>
        )}

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone="gold">{attraction.category}</Badge>
            <span className="inline-flex items-center gap-1 text-[11px] text-[#A8B8B0]">
              <Clock className="h-3 w-3" aria-hidden="true" />
              {formatDurationMinutes(attraction.recommended_duration_minutes)}
            </span>
            {attraction.distance_km != null && (
              <span className="text-[11px] text-[#E9B86A]">
                · {formatDist(attraction.distance_km, distanceUnit)}
              </span>
            )}
            {attraction.verified_rating != null && (
              <span className="inline-flex items-center gap-0.5 text-[11px] text-[#E9B86A]">
                <Star className="h-3 w-3 fill-[#E9B86A]" aria-hidden="true" />
                {attraction.verified_rating}
              </span>
            )}
          </div>

          <h3 className="font-semibold text-[#F5F3EC] leading-snug">
            <Link
              href={`/attractions/${attraction.slug}`}
              className="hover:text-[#E9B86A] transition-colors"
            >
              {attraction.name}
            </Link>
          </h3>

          {attraction.destination_name && (
            <p className="text-[11px] text-[#A8B8B0]">{attraction.destination_name}</p>
          )}
        </div>
      </div>

      <p className="mt-2.5 text-xs text-[#A8B8B0] leading-relaxed line-clamp-2">
        {attraction.description}
      </p>

      <div className="mt-2 space-y-0.5 text-[11px] text-[#A8B8B0]">
        {attraction.opening_hours_notes ? (
          <p>
            <strong className="text-[#F5F3EC]">Hours:</strong> {attraction.opening_hours_notes}
          </p>
        ) : (
          <p className="text-[#A8B8B0]/70">
            <strong className="text-[#F5F3EC]/80">Hours:</strong> Unverified — confirm locally
          </p>
        )}
        {attraction.entry_fee_notes ? (
          <p>
            <strong className="text-[#F5F3EC]">Entry:</strong> {attraction.entry_fee_notes}
          </p>
        ) : attraction.estimated_entry_fee != null ? (
          <p>
            <strong className="text-[#F5F3EC]">Entry:</strong> {attraction.currency_code || ""}{" "}
            {attraction.estimated_entry_fee}
          </p>
        ) : null}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 pt-2 border-t border-[#F5F3EC]/8">
        {onLocate && (
          <button
            type="button"
            onClick={() => onLocate(attraction)}
            className="inline-flex items-center gap-1 rounded-lg border border-[#F5F3EC]/20 px-2.5 py-1.5 text-xs font-medium text-[#F5F3EC] hover:border-[#E9B86A] cursor-pointer"
          >
            <MapPin className="h-3 w-3 text-[#E9B86A]" aria-hidden="true" />
            Locate
          </button>
        )}
        {onToggleSave && (
          <button
            type="button"
            onClick={() => onToggleSave(attraction)}
            aria-pressed={isSaved}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
              isSaved
                ? "border-[#E9B86A] bg-[#E9B86A]/15 text-[#E9B86A]"
                : "border-[#F5F3EC]/20 text-[#F5F3EC] hover:border-[#E9B86A]"
            }`}
          >
            <Bookmark className="h-3 w-3" aria-hidden="true" />
            {isSaved ? "Saved" : "Save"}
          </button>
        )}
        {onAddToTrip && (
          <button
            type="button"
            onClick={() => onAddToTrip(attraction)}
            className="inline-flex items-center gap-1 rounded-lg border border-[#F5F3EC]/20 px-2.5 py-1.5 text-xs font-medium text-[#F5F3EC] hover:border-[#E9B86A] cursor-pointer"
          >
            <CalendarPlus className="h-3 w-3 text-[#E9B86A]" aria-hidden="true" />
            Add to Trip
          </button>
        )}
        <Link
          href={`/attractions/${attraction.slug}`}
          className="ml-auto text-xs font-semibold text-[#E9B86A] hover:underline"
        >
          View Details →
        </Link>
      </div>
    </article>
  );
}
