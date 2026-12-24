"use client";

import React, { useState } from "react";
import { ImageOff, MapPin } from "lucide-react";

interface SmartImageProps {
  src?: string | null;
  alt: string;
  locationLabel?: string;
  className?: string;
  priority?: boolean;
}

/**
 * Verified destination/attraction image with shimmer loading, lazy loading,
 * and an honest placeholder when no verified photograph is available or when loading fails.
 */
export function SmartImage({
  src,
  alt,
  locationLabel,
  className = "h-full w-full object-cover",
  priority = false,
}: SmartImageProps) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#102B26] via-[#0b1f1a] to-[#173B55] px-4 text-center"
      >
        <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E9B86A]/35 bg-[#071411]/60 text-[#E9B86A]">
          <ImageOff className="h-4 w-4" aria-hidden="true" />
        </div>
        <p className="text-xs font-semibold text-[#F5F3EC]">
          {locationLabel || alt}
        </p>
        <span className="inline-flex items-center gap-1 rounded-full border border-[#F5F3EC]/15 bg-[#071411]/70 px-2.5 py-0.5 text-[10px] font-medium text-[#A8B8B0]">
          <MapPin className="h-2.5 w-2.5 text-[#E9B86A]" aria-hidden="true" />
          Verified photo pending
        </span>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden">
      {!loaded && (
        <div className="absolute inset-0 animate-pulse bg-[#102B26]/80" aria-hidden="true" />
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={`${className} transition-opacity duration-300 ${loaded ? "opacity-100" : "opacity-0"}`}
      />
    </div>
  );
}
