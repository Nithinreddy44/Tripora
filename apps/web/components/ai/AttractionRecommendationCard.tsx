import React from "react";
import Link from "next/link";
import Image from "next/image";
import { Clock, MapPin } from "lucide-react";
import type { AIAttractionRef } from "@tripora/shared-types";
import { formatDurationMinutes } from "@tripora/shared-utils";

export function AttractionRecommendationCard({ attr }: { attr: AIAttractionRef }) {
  return (
    <article className="flex gap-3 rounded-xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-3 hover:border-[#E9B86A]/45 transition-colors">
      <Link
        href={`/attractions/${attr.slug}`}
        className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-[#071411] block"
      >
        {attr.image_url ? (
          <Image src={attr.image_url} alt={attr.name} fill sizes="64px" className="object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-[#102B26]">
            <MapPin className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
          </div>
        )}
      </Link>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
          <span className="rounded bg-[#E9B86A]/15 px-1.5 py-0.5 font-semibold uppercase text-[#E9B86A]">
            {attr.category}
          </span>
          <span className="inline-flex items-center gap-1 text-[#A8B8B0]">
            <Clock className="h-2.5 w-2.5" aria-hidden="true" />
            {formatDurationMinutes(attr.recommended_duration_minutes)}
          </span>
        </div>
        <h3 className="truncate font-semibold text-xs text-[#F5F3EC]">
          <Link href={`/attractions/${attr.slug}`} className="hover:text-[#E9B86A]">
            {attr.name}
          </Link>
        </h3>
        <p className="text-[11px] text-[#A8B8B0] line-clamp-1">{attr.reason}</p>
        <div className="flex items-center justify-between text-[10px] text-[#A8B8B0]">
          <span>{attr.opening_hours_notes || "Hours unverified locally"}</span>
          <Link href={`/attractions/${attr.slug}`} className="font-semibold text-[#E9B86A] hover:underline">
            View →
          </Link>
        </div>
      </div>
    </article>
  );
}
