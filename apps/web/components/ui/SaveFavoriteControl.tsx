"use client";

import React, { useEffect, useState } from "react";
import { Bookmark, Heart } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

interface SavedMatch {
  id: string;
  is_favorite?: boolean;
  destination?: { id: string } | null;
  attraction?: { id: string } | null;
}

interface SaveFavoriteControlProps {
  destinationId?: string;
  attractionId?: string;
  compact?: boolean;
  onChanged?: () => void;
}

export function SaveFavoriteControl({
  destinationId,
  attractionId,
  compact = false,
  onChanged,
}: SaveFavoriteControlProps) {
  const { user, openAuthModal } = useAuth();
  const [savedId, setSavedId] = useState<string | null>(null);
  const [isFavorite, setIsFavorite] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    let mounted = true;
    void api
      .get<SavedMatch[]>("/saved")
      .then((rows) => {
        if (!mounted) return;
        const match = rows.find(
          (r) =>
            (destinationId && r.destination?.id === destinationId) ||
            (attractionId && r.attraction?.id === attractionId)
        );
        if (match) {
          setSavedId(match.id);
          setIsFavorite(Boolean(match.is_favorite));
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [user, destinationId, attractionId]);

  const executeSave = async () => {
    setBusy(true);
    try {
      if (savedId) {
        await api.delete(`/saved/${savedId}`);
        setSavedId(null);
        setIsFavorite(false);
      } else {
        const res = await api.post<{ id: string; is_favorite?: boolean }>("/saved", {
          destination_id: destinationId || undefined,
          attraction_id: attractionId || undefined,
        });
        setSavedId(res.id);
        setIsFavorite(Boolean(res.is_favorite));
      }
      onChanged?.();
    } finally {
      setBusy(false);
    }
  };

  const handleToggleSave = async () => {
    if (!user) {
      openAuthModal("login", {
        subtitle: "Sign in to save this place to your Tripora collection.",
        onSuccess: executeSave,
      });
      return;
    }
    await executeSave();
  };

  const handleToggleFavorite = async () => {
    if (!user) {
      openAuthModal("login", {
        subtitle: "Sign in to favorite this place.",
        onSuccess: executeSave,
      });
      return;
    }
    setBusy(true);
    try {
      if (!savedId) {
        const res = await api.post<{ id: string; is_favorite: boolean }>("/saved", {
          destination_id: destinationId || undefined,
          attraction_id: attractionId || undefined,
          is_favorite: true,
        });
        setSavedId(res.id);
        setIsFavorite(true);
      } else {
        const nextFav = !isFavorite;
        await api.patch(`/saved/${savedId}`, { is_favorite: nextFav });
        setIsFavorite(nextFav);
      }
      onChanged?.();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="inline-flex items-center gap-1.5">
      <button
        type="button"
        disabled={busy}
        onClick={() => void handleToggleSave()}
        aria-label={savedId ? "Remove from saved places" : "Save place"}
        className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
          savedId
            ? "border-[#E9B86A]/60 bg-[#E9B86A]/15 text-[#E9B86A]"
            : "border-[#F5F3EC]/20 bg-[#102B26]/80 text-[#F5F3EC] hover:border-[#E9B86A]/50"
        }`}
      >
        <Bookmark className={`h-3.5 w-3.5 ${savedId ? "fill-current" : ""}`} aria-hidden="true" />
        {!compact && (savedId ? "Saved" : "Save")}
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => void handleToggleFavorite()}
        aria-label={isFavorite ? "Unfavorite place" : "Favorite place"}
        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-xs font-medium transition-colors ${
          isFavorite
            ? "border-rose-400/50 bg-rose-950/50 text-rose-300"
            : "border-[#F5F3EC]/20 bg-[#102B26]/80 text-[#A8B8B0] hover:text-rose-300"
        }`}
      >
        <Heart className={`h-3.5 w-3.5 ${isFavorite ? "fill-current" : ""}`} aria-hidden="true" />
        {!compact && (isFavorite ? "Favorited" : "Favorite")}
      </button>
    </div>
  );
}
