"use client";

import React from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { DestinationSummary } from "@tripora/shared-types";
import { useLocale } from "@/lib/locale-context";
import { SmartImage } from "@/components/ui/SmartImage";
import { SaveFavoriteControl } from "@/components/ui/SaveFavoriteControl";

interface DestinationCardProps {
  destination: DestinationSummary;
  tone?: "dark" | "ivory";
}

export function DestinationCard({ destination, tone = "dark" }: DestinationCardProps) {
  const { formatMoney, t } = useLocale();
  const isIvory = tone === "ivory";

  return (
    <article
      className={`group tripora-card flex flex-col overflow-hidden rounded-2xl ${
        isIvory
          ? "bg-white border border-[#102B26]/12 shadow-sm hover:border-[#1D7162]/45 hover:shadow-md"
          : "border border-[#F5F3EC]/12 bg-[#0c1e1a] hover:border-[#E9B86A]/50"
      }`}
    >
      <Link
        href={`/destinations/${destination.slug}`}
        className="relative aspect-[16/10] w-full overflow-hidden bg-[#071411] block"
      >
        <SmartImage
          src={destination.hero_image_url}
          alt={`${destination.name}, ${destination.country_name}`}
          locationLabel={`${destination.name}, ${destination.country_name}`}
          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#071411]/90 via-transparent to-transparent"
        />
        <div className="tripora-hero-overlay absolute bottom-3.5 left-4 right-4 flex items-end justify-between gap-2">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#E9B86A]">
              {destination.country_name}
              {destination.region_name ? ` · ${destination.region_name}` : ""}
            </p>
            <h3 className="text-xl font-bold tracking-tight text-[#F5F3EC]">
              {destination.name}
            </h3>
          </div>
        </div>
      </Link>

      <div className="flex flex-1 flex-col justify-between p-5 gap-4">
        <p className={`text-sm line-clamp-2 leading-relaxed ${isIvory ? "text-[#475569]" : "text-[#A7B7B0]"}`}>
          {destination.summary}
        </p>

        <dl
          className={`grid grid-cols-2 gap-3 border-t pt-3.5 text-xs ${
            isIvory ? "border-[#102B26]/10" : "border-[#F5F3EC]/10"
          }`}
        >
          <div>
            <dt className={`text-[11px] ${isIvory ? "text-[#475569]" : "text-[#A7B7B0]/85"}`}>
              {t("recommended")}
            </dt>
            <dd className={`font-medium mt-0.5 ${isIvory ? "text-[#071411]" : "text-[#F5F3EC]"}`}>
              {destination.recommended_days_min}–{destination.recommended_days_max} days
            </dd>
          </div>
          <div>
            <dt className={`text-[11px] ${isIvory ? "text-[#475569]" : "text-[#A7B7B0]/85"}`}>
              {t("bestSeason")}
            </dt>
            <dd className={`font-medium mt-0.5 truncate ${isIvory ? "text-[#071411]" : "text-[#F5F3EC]"}`}>
              {destination.best_season}
            </dd>
          </div>
        </dl>

        <div
          className={`flex items-center justify-between border-t pt-3.5 ${
            isIvory ? "border-[#102B26]/10" : "border-[#F5F3EC]/10"
          }`}
        >
          <div>
            <span className={`text-[11px] block ${isIvory ? "text-[#475569]" : "text-[#A7B7B0]/85"}`}>
              {t("estDailyBudget")}
            </span>
            <span className={`text-sm font-semibold ${isIvory ? "text-[#071411]" : "text-[#F5F3EC]"}`}>
              {formatMoney(destination.estimated_daily_budget_usd)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <SaveFavoriteControl destinationId={destination.id} compact />
            <Link
              href={`/destinations/${destination.slug}`}
              className={`group/btn inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold transition-colors duration-150 ${
                isIvory
                  ? "bg-[#102B26] text-[#F5F3EC] hover:bg-[#1D7162]"
                  : "bg-[#E9B86A] text-[#102B26] hover:bg-[#f0c67e]"
              }`}
            >
              <span>View Details</span>
              <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover/btn:translate-x-0.5 group-hover/btn:-translate-y-0.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}
