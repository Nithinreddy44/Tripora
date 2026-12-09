import React from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, MapPin } from "lucide-react";
import type { AIDestinationRef } from "@tripora/shared-types";

export function DestinationRecommendationCard({ dest }: { dest: AIDestinationRef }) {
  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-[#F5F3EC]/15 bg-[#0b1f1a] hover:border-[#E9B86A]/45 transition-colors">
      <Link
        href={`/destinations/${dest.slug}`}
        className="relative aspect-[16/9] w-full bg-[#071411] block"
      >
        {dest.hero_image_url ? (
          <Image
            src={dest.hero_image_url}
            alt={dest.name}
            fill
            sizes="280px"
            className="object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#173B55] to-[#102B26]">
            <MapPin className="h-5 w-5 text-[#E9B86A]" aria-hidden="true" />
          </div>
        )}
      </Link>
      <div className="p-3.5 space-y-1.5 flex-1 flex flex-col justify-between">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#E9B86A]">
            {dest.country_name}
            {dest.region_name ? ` · ${dest.region_name}` : ""}
          </p>
          <h3 className="font-semibold text-sm text-[#F5F3EC] mt-0.5">{dest.name}</h3>
          <p className="text-[11px] text-[#A8B8B0] mt-1 line-clamp-2">{dest.reason}</p>
        </div>
        <div className="flex items-center justify-between pt-2 border-t border-[#F5F3EC]/8 text-[11px]">
          <span className="text-[#A8B8B0]">
            {dest.recommended_days_min}–{dest.recommended_days_max}d · Best {dest.best_season}
          </span>
          <Link
            href={`/destinations/${dest.slug}`}
            className="inline-flex items-center gap-0.5 font-semibold text-[#E9B86A] hover:underline"
          >
            Guide <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}
