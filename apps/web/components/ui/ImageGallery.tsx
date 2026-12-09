"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, Expand, ImageOff, X } from "lucide-react";

export interface GalleryPhoto {
  src: string;
  alt: string;
  caption?: string;
  attribution?: string | null;
  licenceName?: string | null;
  sourceUrl?: string | null;
}

export function ImageGallery({
  photos,
  fallbackLabel = "Destination",
}: {
  photos: GalleryPhoto[];
  fallbackLabel?: string;
}) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const touchStartX = useRef<number | null>(null);

  const safeIdx = Math.min(activeIdx, Math.max(0, photos.length - 1));
  const active = photos[safeIdx];

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (lightboxOpen) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [lightboxOpen]);

  useEffect(() => {
    if (!lightboxOpen || photos.length <= 1) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        setActiveIdx((i) => (i + 1) % photos.length);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setActiveIdx((i) => (i - 1 + photos.length) % photos.length);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxOpen, photos.length]);

  if (photos.length === 0) {
    return (
      <div className="flex aspect-[16/9] w-full flex-col items-center justify-center rounded-2xl border border-[#F5F3EC]/12 bg-[#0c1e1a] p-6 text-center text-[#A8B8B0]">
        <ImageOff className="h-8 w-8 text-[#E9B86A]/70 mb-2" aria-hidden="true" />
        <p className="text-sm font-medium text-[#F5F3EC]">{fallbackLabel}</p>
        <p className="mt-1 text-xs">Licensed photography will appear once verified.</p>
      </div>
    );
  }

  const goPrev = () => setActiveIdx((i) => (i - 1 + photos.length) % photos.length);
  const goNext = () => setActiveIdx((i) => (i + 1) % photos.length);

  return (
    <div className="space-y-3">
      <div
        className="group relative aspect-[16/9] w-full overflow-hidden rounded-2xl border border-[#F5F3EC]/12 bg-[#071411]"
        onTouchStart={(e) => {
          touchStartX.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          if (touchStartX.current === null || photos.length <= 1) return;
          const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
          const delta = endX - touchStartX.current;
          if (delta > 45) goPrev();
          else if (delta < -45) goNext();
          touchStartX.current = null;
        }}
      >
        <Image
          src={active.src}
          alt={active.alt}
          fill
          loading="lazy"
          sizes="(max-width: 1024px) 100vw, 75vw"
          className="object-cover transition-transform duration-500 motion-reduce:transition-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#071411]/90 via-transparent to-transparent"
        />

        {/* Top-right expand button */}
        <button
          type="button"
          onClick={() => setLightboxOpen(true)}
          aria-label="Open full-screen photo viewer"
          className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-lg border border-[#F5F3EC]/25 bg-[#071411]/80 px-3 py-1.5 text-xs font-medium text-[#F5F3EC] backdrop-blur hover:border-[#E9B86A] cursor-pointer"
        >
          <Expand className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
          View Gallery
        </button>

        {photos.length > 1 && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous photo"
              className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full border border-[#F5F3EC]/25 bg-[#071411]/75 p-2 text-[#F5F3EC] hover:border-[#E9B86A] cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Next photo"
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full border border-[#F5F3EC]/25 bg-[#071411]/75 p-2 text-[#F5F3EC] hover:border-[#E9B86A] cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </>
        )}

        <div className="absolute bottom-0 inset-x-0 px-4 py-3 flex flex-wrap items-end justify-between gap-2 text-xs text-[#F5F3EC]">
          <div>
            {active.caption && <p className="font-medium">{active.caption}</p>}
            {(active.attribution || active.licenceName) && (
              <p className="mt-0.5 text-[11px] text-[#A8B8B0]">
                {active.attribution}
                {active.licenceName ? ` · Licence: ${active.licenceName}` : ""}
              </p>
            )}
          </div>
          {photos.length > 1 && (
            <span className="rounded bg-[#071411]/80 px-2 py-0.5 text-[11px] text-[#E9B86A]">
              {safeIdx + 1} / {photos.length}
            </span>
          )}
        </div>
      </div>

      {photos.length > 1 && (
        <div className="grid grid-cols-4 sm:grid-cols-6 gap-2.5">
          {photos.map((photo, idx) => (
            <button
              key={`${photo.src}-${idx}`}
              type="button"
              onClick={() => setActiveIdx(idx)}
              aria-label={`View image ${idx + 1}: ${photo.alt}`}
              aria-pressed={idx === safeIdx}
              className={`relative aspect-[16/10] overflow-hidden rounded-lg border transition-all cursor-pointer ${
                idx === safeIdx
                  ? "border-[#E9B86A] ring-2 ring-[#E9B86A]/40"
                  : "border-[#F5F3EC]/12 opacity-70 hover:opacity-100"
              }`}
            >
              <Image
                src={photo.src}
                alt=""
                fill
                loading="lazy"
                sizes="160px"
                className="object-cover"
              />
            </button>
          ))}
        </div>
      )}

      {/* Fullscreen Accessible Lightbox via Native <dialog> */}
      <dialog
        ref={dialogRef}
        onClose={() => setLightboxOpen(false)}
        onClick={(e) => {
          if (e.target === dialogRef.current) setLightboxOpen(false);
        }}
        aria-label={`${active.alt} photo viewer`}
        className="m-auto max-h-[92vh] w-[min(94vw,1120px)] rounded-2xl border border-[#F5F3EC]/20 bg-[#071411] p-4 sm:p-6 text-[#F5F3EC] backdrop:bg-black/85"
      >
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-[#F5F3EC]/10">
          <div className="min-w-0">
            <p className="truncate font-semibold text-sm">{active.caption || active.alt}</p>
            {(active.attribution || active.licenceName) && (
              <p className="truncate text-xs text-[#A8B8B0]">
                {active.attribution}
                {active.licenceName ? ` · ${active.licenceName}` : ""}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="Close gallery viewer"
            className="rounded-lg border border-[#F5F3EC]/20 p-2 text-[#F5F3EC] hover:border-[#E9B86A]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="relative mt-4 aspect-[16/9] w-full overflow-hidden rounded-xl bg-black">
          <Image
            src={active.src}
            alt={active.alt}
            fill
            sizes="90vw"
            className="object-contain"
          />
          {photos.length > 1 && (
            <>
              <button
                type="button"
                onClick={goPrev}
                aria-label="Previous photo"
                className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full border border-[#F5F3EC]/25 bg-[#071411]/85 p-2.5 text-[#F5F3EC] hover:border-[#E9B86A]"
              >
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={goNext}
                aria-label="Next photo"
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full border border-[#F5F3EC]/25 bg-[#071411]/85 p-2.5 text-[#F5F3EC] hover:border-[#E9B86A]"
              >
                <ChevronRight className="h-5 w-5" aria-hidden="true" />
              </button>
            </>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#A8B8B0]">
          <span>Use Left/Right arrow keys or Escape to close.</span>
          {active.sourceUrl && (
            <a
              href={active.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#E9B86A] hover:underline"
            >
              View media source →
            </a>
          )}
        </div>
      </dialog>
    </div>
  );
}
