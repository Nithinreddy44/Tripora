"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, Globe, MapPin, Maximize2, Minimize2, Pause, Play } from "lucide-react";
import type { DestinationSummary } from "@tripora/shared-types";

const LazyCanvas = dynamic(() => import("./JourneyPortalCanvas"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center">
      <div className="h-64 w-64 rounded-full border border-[#E9B86A]/20 bg-radial from-[#1D7162]/25 via-[#102B26]/30 to-transparent animate-pulse" />
    </div>
  ),
});

interface JourneyPortalGlobeProps {
  destinations: DestinationSummary[];
  selected: DestinationSummary | null;
  onSelect: (dest: DestinationSummary) => void;
  zoomLevel?: "earth" | "continent" | "country" | "region" | "destination";
  onChangeZoom?: (z: "earth" | "continent" | "country" | "region" | "destination") => void;
}

export function JourneyPortalGlobe({
  destinations,
  selected,
  onSelect,
  zoomLevel = "earth",
  onChangeZoom,
}: JourneyPortalGlobeProps) {
  const [paused, setPaused] = useState(false);
  const [webglReady, setWebglReady] = useState<boolean | null>(null);
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [pointerOffset, setPointerOffset] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) setPaused(true);

    const checkViewport = () => setIsMobileViewport(window.innerWidth < 768);
    checkViewport();
    window.addEventListener("resize", checkViewport);

    try {
      const canvas = document.createElement("canvas");
      const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
      setWebglReady(Boolean(gl));
    } catch {
      setWebglReady(false);
    }

    return () => window.removeEventListener("resize", checkViewport);
  }, []);

  const showInteractive3D = webglReady === true && !isMobileViewport;

  return (
    <div
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse") return;
        const rect = e.currentTarget.getBoundingClientRect();
        setPointerOffset({
          x: (e.clientX - rect.left) / rect.width - 0.5,
          y: (e.clientY - rect.top) / rect.height - 0.5,
        });
      }}
      className="relative h-[420px] sm:h-[520px] lg:h-[610px] w-full select-none"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-12 rounded-full bg-[radial-gradient(circle,rgba(56,189,248,0.18)_0%,rgba(23,59,85,0.12)_50%,transparent_75%)] blur-2xl"
      />
      {/* 3D Ground Contact Shadow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-14 left-1/2 h-10 w-60 -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(7,20,17,0.32)_0%,rgba(7,20,17,0.10)_50%,transparent_78%)] blur-xl"
      />

      {showInteractive3D ? (
        <LazyCanvas
          destinations={destinations}
          selectedSlug={selected?.slug ?? null}
          onSelect={onSelect}
          paused={paused}
          pointerOffset={pointerOffset}
          zoomLevel={zoomLevel}
        />
      ) : (
        <div className="flex h-full flex-col items-center justify-center px-6 text-center">
          <div className="relative mb-6 flex h-40 w-40 items-center justify-center rounded-full border border-[#E9B86A]/35 bg-gradient-to-br from-[#173B55] via-[#102B26] to-[#071411] shadow-[0_0_50px_rgba(29,113,98,0.35)]">
            <Globe className="h-16 w-16 text-[#E9B86A]/90" aria-hidden="true" />
          </div>
          <p className="text-xs uppercase tracking-[0.16em] text-[#A8B8B0] mb-3">
            Select a destination
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {destinations.map((dest) => (
              <button
                key={dest.id}
                type="button"
                onClick={() => onSelect(dest)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  selected?.slug === dest.slug
                    ? "bg-[#E9B86A] text-[#071411]"
                    : "border border-[#F5F3EC]/20 bg-[#102B26] text-[#F5F3EC]"
                }`}
              >
                {dest.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {showInteractive3D && (
        <div className="absolute top-3 right-3 z-10 flex items-center gap-2">
          {onChangeZoom && (
            <button
              type="button"
              onClick={() => onChangeZoom(zoomLevel === "destination" ? "earth" : "destination")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#F5F3EC]/15 bg-[#071411]/80 px-3 py-1.5 text-xs font-medium text-[#A8B8B0] hover:text-[#F5F3EC] backdrop-blur-md cursor-pointer"
            >
              {zoomLevel === "destination" ? (
                <>
                  <Minimize2 className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
                  <span>Globe View</span>
                </>
              ) : (
                <>
                  <Maximize2 className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
                  <span>Focus Pin</span>
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#F5F3EC]/15 bg-[#071411]/80 px-3 py-1.5 text-xs font-medium text-[#A8B8B0] hover:text-[#F5F3EC] backdrop-blur-md cursor-pointer"
          >
            {paused ? (
              <>
                <Play className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
                <span>Resume</span>
              </>
            ) : (
              <>
                <Pause className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
                <span>Pause</span>
              </>
            )}
          </button>
        </div>
      )}

      {selected && (
        <div className="tripora-glass absolute bottom-1 left-3 right-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-[370px] z-20 rounded-xl p-3.5 shadow-[0_20px_44px_-16px_rgba(7,20,17,0.45)]">
          <div className="flex items-center gap-3.5">
            {selected.hero_image_url && (
              <div className="relative h-16 w-20 shrink-0 overflow-hidden rounded-lg border border-[#F5F3EC]/15">
                <Image
                  src={selected.hero_image_url}
                  alt={selected.name}
                  fill
                  sizes="80px"
                  className="object-cover"
                />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="inline-flex items-center gap-1 text-[11px] uppercase tracking-[0.14em] text-[#E9B86A]">
                <MapPin className="h-3 w-3" aria-hidden="true" />
                {selected.country_name} · {selected.recommended_days_min}–{selected.recommended_days_max}d
              </p>
              <h3 className="text-base font-bold text-[#F5F3EC] truncate">{selected.name}</h3>
              <p className="mt-0.5 text-xs text-[#A8B8B0] line-clamp-1">
                {selected.tagline || selected.summary}
              </p>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 pt-3 border-t border-[#F5F3EC]/10">
            <Link
              href={`/destinations/${selected.slug}`}
              className="inline-flex items-center gap-1 rounded-lg bg-[#E9B86A] px-3.5 py-1.5 text-xs font-semibold text-[#071411] hover:bg-[#f0c67e]"
            >
              Read Guide
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <Link
              href={`/plan-trip?destination=${selected.slug}`}
              className="inline-flex items-center rounded-lg border border-[#F5F3EC]/20 px-3.5 py-1.5 text-xs font-medium text-[#F5F3EC] hover:bg-[#F5F3EC]/8"
            >
              Plan Route
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
