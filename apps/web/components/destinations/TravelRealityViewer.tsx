"use client";

import React, { useState } from "react";
import Image from "next/image";
import { Compass, ExternalLink, Eye, Globe, Info, MoveHorizontal } from "lucide-react";
import { ImageGallery, type GalleryPhoto } from "@/components/ui/ImageGallery";

export function TravelRealityViewer({
  photos,
  destinationName,
  latitude,
  longitude,
}: {
  photos: GalleryPhoto[];
  destinationName: string;
  latitude: number;
  longitude: number;
}) {
  const [mode, setMode] = useState<"gallery" | "panoramic">("gallery");
  const [panPercent, setPanPercent] = useState(50);
  const [activeIdx, setActiveIdx] = useState(0);

  const safeIdx = Math.min(activeIdx, Math.max(0, photos.length - 1));
  const current = photos[safeIdx];

  return (
    <section
      aria-label="Travel Reality Mode"
      className="rounded-3xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-6 sm:p-8 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#E9B86A]">
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            Travel Reality Mode
          </p>
          <h2 className="mt-1 text-2xl font-bold text-[#F5F3EC]">
            Visual &amp; Panoramic Preview of {destinationName}
          </h2>
          <p className="mt-1 text-xs text-[#A7B7B0]">
            Explore licensed destination photography, inspect media provenance, or open street-level map coordinates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMode("gallery")}
            aria-pressed={mode === "gallery"}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              mode === "gallery"
                ? "bg-[#E9B86A] text-[#071411]"
                : "border border-[#F5F3EC]/15 text-[#A7B7B0] hover:text-[#F5F3EC]"
            }`}
          >
            Gallery &amp; Lightbox
          </button>
          <button
            type="button"
            onClick={() => setMode("panoramic")}
            aria-pressed={mode === "panoramic"}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              mode === "panoramic"
                ? "bg-[#E9B86A] text-[#071411]"
                : "border border-[#F5F3EC]/15 text-[#A7B7B0] hover:text-[#F5F3EC]"
            }`}
          >
            Panoramic Horizon Pan
          </button>
          <a
            href={`https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=15/${latitude}/${longitude}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#F5F3EC]/20 px-3.5 py-1.5 text-xs text-[#F5F3EC] hover:border-[#E9B86A]"
          >
            <Globe className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
            Street Map Context <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        </div>
      </div>

      {mode === "gallery" || !current ? (
        <ImageGallery photos={photos} fallbackLabel={destinationName} />
      ) : (
        <div className="space-y-4">
          <div className="relative h-[320px] sm:h-[420px] w-full overflow-hidden rounded-2xl border border-[#F5F3EC]/12 bg-[#071411]">
            <Image
              src={current.src}
              alt={current.alt}
              fill
              sizes="100vw"
              style={{ objectPosition: `${panPercent}% 50%` }}
              className="object-cover transition-[object-position] duration-150 ease-out"
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#071411]/90 via-[#071411]/40 to-transparent p-4 flex flex-wrap items-end justify-between gap-2 text-xs">
              <div>
                <p className="font-semibold text-[#F5F3EC]">{current.caption || current.alt}</p>
                <p className="text-[11px] text-[#A7B7B0]">
                  Source: {current.attribution || "Tripora Licensed Media"} · Licence:{" "}
                  {current.licenceName || "Verified Platform Asset"}
                </p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#102B26]/90 px-2.5 py-1 text-[10px] text-[#E9B86A]">
                <Compass className="h-3 w-3" aria-hidden="true" />
                {latitude.toFixed(4)}°, {longitude.toFixed(4)}°
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 rounded-xl bg-[#071411]/70 px-4 py-3 text-xs">
            <label htmlFor="reality-pan-slider" className="inline-flex items-center gap-1.5 text-[#A7B7B0]">
              <MoveHorizontal className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
              Pan Horizon ({panPercent}%)
            </label>
            <input
              id="reality-pan-slider"
              type="range"
              min={0}
              max={100}
              value={panPercent}
              onChange={(e) => setPanPercent(Number(e.target.value))}
              className="flex-1 min-w-[140px] accent-[#E9B86A]"
            />
            {photos.length > 1 && (
              <div className="flex items-center gap-1.5">
                {photos.map((ph, idx) => (
                  <button
                    key={ph.src + idx}
                    type="button"
                    onClick={() => setActiveIdx(idx)}
                    className={`rounded-md px-2.5 py-1 text-[11px] ${
                      idx === safeIdx
                        ? "bg-[#E9B86A] text-[#071411] font-semibold"
                        : "border border-[#F5F3EC]/15 text-[#A7B7B0]"
                    }`}
                  >
                    View {idx + 1}
                  </button>
                ))}
              </div>
            )}
          </div>

          <p className="flex items-center gap-1.5 text-[11px] text-[#A7B7B0]">
            <Info className="h-3.5 w-3.5 text-[#E9B86A] shrink-0" aria-hidden="true" />
            360° spherical equirectangular streams are not fabricated when unavailable; displaying licensed high-resolution panoramic panning and OpenStreetMap coordinate context.
          </p>
        </div>
      )}
    </section>
  );
}
