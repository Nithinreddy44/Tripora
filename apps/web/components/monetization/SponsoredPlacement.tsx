"use client";

import React from "react";
import { ExternalLink, Megaphone } from "lucide-react";
import { buildAffiliateBookingUrl, type AffiliateCategory } from "@/lib/affiliates";

export interface SponsoredPlacementProps {
  title: string;
  description: string;
  partnerName: string;
  category: AffiliateCategory;
  destinationName?: string;
  ctaLabel?: string;
}

export function SponsoredPlacement({
  title,
  description,
  partnerName,
  category,
  destinationName,
  ctaLabel = "Explore Partner Offer",
}: SponsoredPlacementProps) {
  const { url } = buildAffiliateBookingUrl({
    category,
    title: destinationName || title,
    locationLabel: destinationName,
  });

  return (
    <aside
      aria-label="Sponsored travel partner placement"
      className="tripora-hero-overlay rounded-2xl border border-[#E9B86A]/30 bg-gradient-to-br from-[#102B26]/80 to-[#071411] p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E9B86A]/45 bg-[#E9B86A]/15 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#E9B86A]">
          <Megaphone className="h-3 w-3" aria-hidden="true" />
          Sponsored
        </span>
        <span className="text-[11px] text-[#A8B8B0]">Partner: {partnerName}</span>
      </div>
      <h3 className="font-heading text-base font-bold text-[#F5F3EC]">{title}</h3>
      <p className="mt-1 text-xs leading-relaxed text-[#A8B8B0]">{description}</p>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <span className="text-[11px] text-[#A8B8B0]/80">
          Affiliate disclosure: Tripora may earn a commission at no extra cost to you.
        </span>
        <a
          href={url}
          target="_blank"
          rel="sponsored noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-full bg-[#E9B86A] px-4 py-2 text-xs font-semibold text-[#071411] hover:bg-[#f0c67e]"
        >
          {ctaLabel} <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </div>
    </aside>
  );
}

/**
 * Guide-page-only ad slot. Never render inside AI chat or trip-editing workspaces.
 */
export function GuideAdSlot({
  destinationName,
  regionName,
}: {
  destinationName: string;
  regionName?: string | null;
}) {
  return (
    <SponsoredPlacement
      title={`Curated stays & local experiences in ${destinationName}`}
      description={`Compare verified partner stays, airport transfers, and guided day tours across ${
        regionName || destinationName
      } with instant partner availability.`}
      partnerName="Tripora Travel Partners"
      category="accommodation"
      destinationName={destinationName}
      ctaLabel={`Book ${destinationName} Stays`}
    />
  );
}
