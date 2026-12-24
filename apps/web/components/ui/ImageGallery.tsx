"use client";

import React, { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, ExternalLink, ShieldCheck, X } from "lucide-react";
import { SmartImage } from "@/components/ui/SmartImage";

export interface GalleryPhoto {
  src: string;
  alt: string;
  caption?: string | null;
  attribution?: string | null;
  licenceName?: string | null;
  sourceUrl?: string | null;
}

export interface GalleryItem {
  url: string;
  thumbnail_url?: string | null;
  alt_text: string;
  attribution?: string | null;
  source_page_url?: string | null;
  licence_name?: string | null;
  image_category?: string | null;
  verification_status?: string;
}

export function ImageGallery({
  photos,
  fallbackLabel,
  items,
  title,
}: {
  photos?: GalleryPhoto[];
  fallbackLabel?: string;
  items?: GalleryItem[];
  title?: string;
}) {
  const normalized: GalleryItem[] =
    items ??
    (photos ?? []).map((p) => ({
      url: p.src,
      thumbnail_url: p.src,
      alt_text: p.alt || p.caption || fallbackLabel || "Destination photo",
      attribution: p.attribution ?? null,
      source_page_url: p.sourceUrl ?? null,
      licence_name: p.licenceName ?? null,
    }));

  const label = title || fallbackLabel || "Destination";
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  useEffect(() => {
    if (activeIndex === null || !normalized.length) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveIndex(null);
      if (e.key === "ArrowRight")
        setActiveIndex((i) => (i === null ? 0 : (i + 1) % normalized.length));
      if (e.key === "ArrowLeft")
        setActiveIndex((i) => (i === null ? 0 : (i - 1 + normalized.length) % normalized.length));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeIndex, normalized.length]);

  if (!normalized.length) return null;

  const active = activeIndex !== null ? normalized[activeIndex] : null;

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {normalized.map((item, idx) => (
          <button
            key={`${item.url}-${idx}`}
            type="button"
            onClick={() => setActiveIndex(idx)}
            className="group relative aspect-[16/10] overflow-hidden rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] text-left cursor-pointer"
          >
            <SmartImage
              src={item.thumbnail_url || item.url}
              alt={item.alt_text || label}
              locationLabel={label}
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#071411]/90 via-[#071411]/55 to-transparent p-3">
              <p className="line-clamp-1 text-xs font-medium text-[#F5F3EC]">{item.alt_text}</p>
              {item.licence_name && (
                <p className="mt-0.5 flex items-center gap-1 text-[10px] text-[#A8B8B0]">
                  <ShieldCheck className="h-3 w-3 text-[#8cd7c8]" aria-hidden="true" />
                  {item.licence_name}
                </p>
              )}
            </div>
          </button>
        ))}
      </div>

      {active && activeIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={active.alt_text}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => setActiveIndex(null)}
        >
          <div
            className="relative w-full max-w-4xl overflow-hidden rounded-2xl border border-[#F5F3EC]/15 bg-[#071411]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setActiveIndex(null)}
              aria-label="Close full-size image"
              className="absolute right-3 top-3 z-10 rounded-full bg-black/60 p-2 text-white hover:bg-black/80 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="relative aspect-[16/10] w-full bg-black">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={active.url}
                alt={active.alt_text}
                className="h-full w-full object-contain"
              />
              {normalized.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous image"
                    onClick={() =>
                      setActiveIndex((activeIndex - 1 + normalized.length) % normalized.length)
                    }
                    className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-2 text-white hover:bg-black/80 cursor-pointer"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next image"
                    onClick={() => setActiveIndex((activeIndex + 1) % normalized.length)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-2 text-white hover:bg-black/80 cursor-pointer"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F5F3EC]/10 px-5 py-3.5 text-xs">
              <div>
                <p className="font-semibold text-[#F5F3EC]">{active.alt_text}</p>
                {active.attribution && <p className="mt-0.5 text-[#A8B8B0]">{active.attribution}</p>}
              </div>
              {active.source_page_url && (
                <a
                  href={active.source_page_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#E9B86A] hover:underline"
                >
                  Source &amp; Licence
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
