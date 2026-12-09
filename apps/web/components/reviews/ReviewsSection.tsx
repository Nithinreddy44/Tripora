"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, Edit3, Flag, Star, ThumbsUp, Trash2, X } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/Button";

interface ReviewItem {
  id: string;
  rating: number;
  title: string;
  body: string;
  photos: string[];
  helpful_count: number;
  viewer_helpful: boolean;
  is_verified_visit: boolean;
  moderation_status: string;
  is_owner: boolean;
  author_name: string;
  created_at: string;
}

interface ReviewsSectionProps {
  destinationId?: string;
  attractionId?: string;
  targetLabel: string;
}

export function ReviewsSection({ destinationId, attractionId, targetLabel }: ReviewsSectionProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [photoInput, setPhotoInput] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const queryKey = ["reviews", destinationId || "", attractionId || "", Boolean(user)];
  const { data } = useQuery({
    queryKey,
    queryFn: () => {
      const params = new URLSearchParams();
      if (destinationId) params.set("destination_id", destinationId);
      if (attractionId) params.set("attraction_id", attractionId);
      if (user) params.set("include_mine", "true");
      return api.get<{ total: number; reviews: ReviewItem[] }>(`/reviews?${params.toString()}`);
    },
  });

  const reviews = data?.reviews ?? [];
  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
      : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (editingId) {
        await api.patch(`/reviews/${editingId}`, { rating, title, body, photos });
        setNotice("Review updated and submitted for moderation.");
        setEditingId(null);
      } else {
        await api.post("/reviews", {
          destination_id: destinationId || undefined,
          attraction_id: attractionId || undefined,
          rating,
          title,
          body,
          photos,
        });
        setNotice("Review submitted! It appears to you now and joins the public feed once approved.");
      }
      setTitle("");
      setBody("");
      setPhotos([]);
      setPhotoInput("");
      setRating(5);
      await queryClient.invalidateQueries({ queryKey });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not submit review.");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    await api.delete(`/reviews/${id}`);
    if (editingId === id) {
      setEditingId(null);
      setTitle("");
      setBody("");
    }
    await queryClient.invalidateQueries({ queryKey });
  };

  const handleHelpful = async (id: string) => {
    if (!user) return;
    await api.post(`/reviews/${id}/helpful`, {});
    await queryClient.invalidateQueries({ queryKey });
  };

  const handleReport = async (id: string) => {
    if (!user) return;
    await api.post(`/reviews/${id}/report`, { reason: "Inappropriate or spam content" });
    setNotice("Report submitted for moderation review.");
  };

  return (
    <section className="rounded-3xl border border-[#F5F3EC]/12 bg-[#0b1f1a]/90 p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E9B86A]">
            Community Reviews
          </p>
          <h2 className="mt-1 font-heading text-2xl font-bold text-[#F5F3EC]">
            Traveler Impressions of {targetLabel}
          </h2>
          <p className="text-xs text-[#A8B8B0] mt-1">
            Moderated traveler contributions — unverified reviews are labeled separately from verified
            Tripora editorial records.
          </p>
        </div>
        {avgRating && (
          <div className="rounded-2xl border border-[#E9B86A]/35 bg-[#102B26] px-4 py-2 text-right">
            <p className="font-heading text-xl font-bold text-[#E9B86A]">{avgRating} / 5</p>
            <p className="text-[11px] text-[#A8B8B0]">{reviews.length} visible reviews</p>
          </div>
        )}
      </div>

      {user ? (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-[#F5F3EC]/12 bg-[#102B26]/65 p-5 space-y-3"
        >
          <h3 className="text-sm font-semibold text-[#F5F3EC]">
            {editingId ? "Edit Your Review" : `Review ${targetLabel}`}
          </h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="rev-rating" className="block text-xs text-[#A8B8B0] mb-1">
                Rating (1–5)
              </label>
              <select
                id="rev-rating"
                value={rating}
                onChange={(e) => setRating(Number(e.target.value))}
                className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-xs text-[#F5F3EC]"
              >
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {n} Stars
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="rev-title" className="block text-xs text-[#A8B8B0] mb-1">
                Review Headline
              </label>
              <input
                id="rev-title"
                type="text"
                minLength={3}
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Summarize your visit..."
                className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-xs text-[#F5F3EC]"
              />
            </div>
          </div>
          <div>
            <label htmlFor="rev-body" className="block text-xs text-[#A8B8B0] mb-1">
              Written Review
            </label>
            <textarea
              id="rev-body"
              rows={3}
              minLength={10}
              required
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Share honest tips on timing, accessibility, or atmosphere..."
              className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-xs text-[#F5F3EC]"
            />
          </div>
          <div className="space-y-2">
            <span className="block text-xs text-[#A8B8B0]">
              Traveler Photos (optional — reviewed by moderators before public display)
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#F5F3EC]/20 bg-[#071411] px-3 py-1.5 text-xs text-[#F5F3EC] hover:border-[#E9B86A]">
                <Camera className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
                {uploadingPhoto ? "Uploading..." : "Upload Photo"}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={uploadingPhoto}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setUploadingPhoto(true);
                    setError(null);
                    try {
                      const formData = new FormData();
                      formData.append("file", file);
                      const res = await fetch("/api/v1/media/upload", {
                        method: "POST",
                        body: formData,
                        credentials: "include",
                      });
                      if (!res.ok) throw new Error("Upload failed");
                      const uploaded = (await res.json()) as { url: string };
                      setPhotos((prev) => [...prev.slice(0, 4), uploaded.url]);
                    } catch {
                      setError("Could not upload photo. You can also paste an image URL.");
                    } finally {
                      setUploadingPhoto(false);
                    }
                  }}
                />
              </label>
              <input
                type="url"
                value={photoInput}
                onChange={(e) => setPhotoInput(e.target.value)}
                placeholder="Or paste photo URL (https://...)"
                className="flex-1 min-w-[180px] rounded-lg border border-[#F5F3EC]/15 bg-[#071411] px-3 py-1.5 text-xs text-[#F5F3EC]"
              />
              <button
                type="button"
                onClick={() => {
                  if (photoInput.trim().startsWith("http")) {
                    setPhotos((prev) => [...prev.slice(0, 4), photoInput.trim()]);
                    setPhotoInput("");
                  }
                }}
                className="rounded-lg border border-[#F5F3EC]/20 px-3 py-1.5 text-xs text-[#E9B86A] hover:border-[#E9B86A]"
              >
                Add URL
              </button>
            </div>
            {photos.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {photos.map((url, idx) => (
                  <div key={`${url}-${idx}`} className="relative h-14 w-14 overflow-hidden rounded-lg border border-[#F5F3EC]/20">
                    <img src={url} alt={`Traveler upload ${idx + 1}`} className="h-full w-full object-cover" />
                    <button
                      type="button"
                      aria-label="Remove photo"
                      onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                      className="absolute right-0.5 top-0.5 rounded-full bg-black/70 p-0.5 text-white"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          {error && <p className="text-xs text-red-400">{error}</p>}
          {notice && <p className="text-xs text-emerald-300">{notice}</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" loading={busy}>
              {editingId ? "Update Review" : "Submit Review"}
            </Button>
            {editingId && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setEditingId(null);
                  setTitle("");
                  setBody("");
                }}
              >
                Cancel Edit
              </Button>
            )}
          </div>
        </form>
      ) : (
        <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#102B26]/50 p-4 text-xs text-[#A8B8B0] flex flex-wrap items-center justify-between gap-2">
          <span>Sign in to share a verified or community review for {targetLabel}.</span>
          <Link href="/login" className="font-semibold text-[#E9B86A] hover:underline">
            Sign In →
          </Link>
        </div>
      )}

      {reviews.length === 0 ? (
        <p className="text-sm text-[#A8B8B0]">
          No approved reviews published yet for {targetLabel}.
        </p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {reviews.map((rev) => (
            <article
              key={rev.id}
              className="rounded-2xl border border-[#F5F3EC]/12 bg-[#102B26]/55 p-4 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-[#E9B86A] text-xs font-semibold">
                    <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    <span>{rev.rating}/5</span>
                    <span className="text-[#A8B8B0] font-normal">· {rev.author_name}</span>
                  </div>
                  <h3 className="mt-1 font-semibold text-sm text-[#F5F3EC]">{rev.title}</h3>
                </div>
                <span className="rounded-full border border-[#F5F3EC]/15 px-2 py-0.5 text-[10px] uppercase text-[#A8B8B0]">
                  {rev.is_verified_visit
                    ? "Verified Visit"
                    : rev.moderation_status === "pending"
                      ? "Pending Review"
                      : "Community"}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-[#F5F3EC]/85">{rev.body}</p>
              {rev.photos && rev.photos.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {rev.photos.map((photoUrl, idx) => (
                    <img
                      key={`${rev.id}-photo-${idx}`}
                      src={photoUrl}
                      alt={`Traveler photo by ${rev.author_name} for ${targetLabel}`}
                      loading="lazy"
                      className="h-16 w-20 rounded-lg border border-[#F5F3EC]/15 object-cover"
                    />
                  ))}
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F5F3EC]/10 text-[11px] text-[#A8B8B0]">
                <button
                  type="button"
                  disabled={!user}
                  onClick={() => void handleHelpful(rev.id)}
                  className={`inline-flex items-center gap-1 rounded px-2 py-1 ${
                    rev.viewer_helpful ? "bg-[#E9B86A]/20 text-[#E9B86A]" : "hover:bg-[#F5F3EC]/10"
                  }`}
                >
                  <ThumbsUp className="h-3 w-3" aria-hidden="true" />
                  Helpful ({rev.helpful_count})
                </button>
                <div className="flex items-center gap-2">
                  {rev.is_owner ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(rev.id);
                          setRating(rev.rating);
                          setTitle(rev.title);
                          setBody(rev.body);
                        }}
                        className="inline-flex items-center gap-1 text-[#E9B86A] hover:underline"
                      >
                        <Edit3 className="h-3 w-3" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(rev.id)}
                        className="inline-flex items-center gap-1 text-red-400 hover:underline"
                      >
                        <Trash2 className="h-3 w-3" /> Delete
                      </button>
                    </>
                  ) : (
                    user && (
                      <button
                        type="button"
                        onClick={() => void handleReport(rev.id)}
                        className="inline-flex items-center gap-1 hover:text-amber-300"
                      >
                        <Flag className="h-3 w-3" /> Report
                      </button>
                    )
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
