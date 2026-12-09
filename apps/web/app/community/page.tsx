"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bookmark,
  Flag,
  Globe2,
  Heart,
  ImagePlus,
  Lock,
  MessageSquarePlus,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { CommunityPostItem, DestinationSummary } from "@tripora/shared-types";
import { api, API_BASE_URL } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";

function getCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(new RegExp(`(^| )${name}=([^;]+)`));
  return m ? decodeURIComponent(m[2]) : null;
}

export default function CommunityPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<"feed" | "mine" | "saved">("feed");
  const [q, setQ] = useState("");
  const [destSlug, setDestSlug] = useState("");
  const [postTypeFilter, setPostTypeFilter] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [postType, setPostType] = useState<"experience" | "tip" | "discussion">("experience");
  const [destinationId, setDestinationId] = useState("");
  const [tipsRaw, setTipsRaw] = useState("");
  const [tagsRaw, setTagsRaw] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [publishNow, setPublishNow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const { data: destinations = [] } = useQuery({
    queryKey: ["community-destinations"],
    queryFn: () => api.get<DestinationSummary[]>("/destinations?limit=60"),
  });

  const queryKey = ["community-posts", tab, q, destSlug, postTypeFilter, Boolean(user)];
  const { data, isLoading } = useQuery({
    queryKey,
    queryFn: () => {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (destSlug) params.set("destination_slug", destSlug);
      if (postTypeFilter) params.set("post_type", postTypeFilter);
      if (tab === "mine") params.set("mine", "true");
      if (tab === "saved") params.set("saved_only", "true");
      return api.get<{ total: number; posts: CommunityPostItem[] }>(
        `/community/posts?${params.toString()}`
      );
    },
    enabled: tab === "feed" || Boolean(user),
  });

  const handlePhotoUpload = async (file: File) => {
    const form = new FormData();
    form.append("file", file);
    const csrf = getCookie("tripora_csrf");
    const res = await fetch(`${API_BASE_URL}/media/upload`, {
      method: "POST",
      credentials: "include",
      headers: csrf ? { "X-CSRF-Token": csrf } : {},
      body: form,
    });
    if (res.ok) {
      const json = (await res.json()) as { url: string };
      setPhotos((prev) => [...prev, json.url]);
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      await api.post("/community/posts", {
        destination_id: destinationId || undefined,
        post_type: postType,
        title,
        body,
        tips: tipsRaw
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
        tags: tagsRaw
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        photos,
        visibility: publishNow ? "public" : "private",
      });
      setCreateOpen(false);
      setTitle("");
      setBody("");
      setTipsRaw("");
      setTagsRaw("");
      setPhotos([]);
      setPublishNow(false);
      if (!publishNow) setTab("mine");
      setNotice(
        publishNow
          ? "Your travel post is now published to the community feed."
          : "Draft saved privately! Publish it explicitly whenever you are ready."
      );
      await queryClient.invalidateQueries({ queryKey: ["community-posts"] });
    } finally {
      setBusy(false);
    }
  };

  const handlePublishToggle = async (post: CommunityPostItem) => {
    const nextVis = post.visibility === "public" ? "private" : "public";
    await api.patch(`/community/posts/${post.id}`, { visibility: nextVis });
    setNotice(
      nextVis === "public"
        ? `"${post.title}" is now public on the community feed.`
        : `"${post.title}" switched back to private draft.`
    );
    await queryClient.invalidateQueries({ queryKey: ["community-posts"] });
  };

  const handleLike = async (id: string) => {
    if (!user) return;
    await api.post(`/community/posts/${id}/like`, {});
    await queryClient.invalidateQueries({ queryKey: ["community-posts"] });
  };

  const handleSave = async (id: string) => {
    if (!user) return;
    await api.post(`/community/posts/${id}/save`, {});
    await queryClient.invalidateQueries({ queryKey: ["community-posts"] });
  };

  const handleReport = async (id: string) => {
    if (!user) return;
    await api.post(`/community/posts/${id}/report`, { reason: "Inappropriate community post" });
    setNotice("Post reported for moderator review.");
  };

  const handleDelete = async (id: string) => {
    await api.delete(`/community/posts/${id}`);
    await queryClient.invalidateQueries({ queryKey: ["community-posts"] });
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#071411] text-[#F5F3EC]">
      <SiteHeader />
      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 mx-auto w-full max-w-[1360px] px-4 py-10 sm:px-6 lg:px-8 space-y-8"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#E9B86A]">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Travel Community & Destination Tips
            </span>
            <h1 className="mt-1 font-heading text-3xl font-bold">
              Real Traveler Stories & Practical Field Notes
            </h1>
            <p className="mt-1 text-xs text-[#A8B8B0]">
              Community contributions reflect traveler experiences and are clearly distinguished
              from verified Tripora destination guides. New posts remain private until explicitly
              published.
            </p>
          </div>
          {user ? (
            <Button type="button" onClick={() => setCreateOpen(true)}>
              <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
              Share Story or Tip
            </Button>
          ) : (
            <Link
              href="/login?next=/community"
              className="rounded-full bg-[#E9B86A] px-5 py-2.5 text-xs font-semibold text-[#071411]"
            >
              Sign In to Post
            </Link>
          )}
        </div>

        {/* Navigation Tabs & Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F5F3EC]/10 pb-4">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setTab("feed")}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-medium ${
                tab === "feed" ? "bg-[#E9B86A] text-[#071411]" : "text-[#A8B8B0] hover:bg-[#102B26]"
              }`}
            >
              Public Community Feed
            </button>
            {user && (
              <>
                <button
                  type="button"
                  onClick={() => setTab("mine")}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-medium ${
                    tab === "mine"
                      ? "bg-[#E9B86A] text-[#071411]"
                      : "text-[#A8B8B0] hover:bg-[#102B26]"
                  }`}
                >
                  My Posts & Drafts
                </button>
                <button
                  type="button"
                  onClick={() => setTab("saved")}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-medium ${
                    tab === "saved"
                      ? "bg-[#E9B86A] text-[#071411]"
                      : "text-[#A8B8B0] hover:bg-[#102B26]"
                  }`}
                >
                  Saved Stories
                </button>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#A8B8B0]"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search community posts"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search tips or tags..."
                className="rounded-xl border border-[#F5F3EC]/15 bg-[#0b1f1a] pl-8 pr-3 py-1.5 text-xs text-[#F5F3EC]"
              />
            </div>
            <select
              aria-label="Filter by destination"
              value={destSlug}
              onChange={(e) => setDestSlug(e.target.value)}
              className="rounded-xl border border-[#F5F3EC]/15 bg-[#0b1f1a] px-3 py-1.5 text-xs text-[#F5F3EC]"
            >
              <option value="">All Destinations</option>
              {destinations.map((d) => (
                <option key={d.id} value={d.slug}>
                  {d.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by post type"
              value={postTypeFilter}
              onChange={(e) => setPostTypeFilter(e.target.value)}
              className="rounded-xl border border-[#F5F3EC]/15 bg-[#0b1f1a] px-3 py-1.5 text-xs text-[#F5F3EC]"
            >
              <option value="">All Formats</option>
              <option value="experience">Travel Stories</option>
              <option value="tip">Destination Tips</option>
              <option value="discussion">Discussions</option>
            </select>
          </div>
        </div>

        {notice && (
          <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/35 px-4 py-2.5 text-xs text-emerald-200">
            {notice}
          </div>
        )}

        {isLoading ? (
          <p className="text-sm text-[#A8B8B0]">Loading community posts...</p>
        ) : (data?.posts ?? []).length === 0 ? (
          <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-12 text-center space-y-3">
            <p className="text-sm text-[#A8B8B0]">No community stories match your current view.</p>
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {data?.posts.map((post) => (
              <article
                key={post.id}
                className="flex flex-col justify-between rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-5 space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                    <span className="rounded-full bg-[#102B26] px-2.5 py-0.5 font-semibold uppercase tracking-wider text-[#E9B86A]">
                      {post.post_type}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-medium ${
                        post.visibility === "public"
                          ? "bg-emerald-950/60 text-emerald-300 border border-emerald-400/30"
                          : "bg-slate-900 text-slate-300 border border-slate-700"
                      }`}
                    >
                      {post.visibility === "public" ? (
                        <Globe2 className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <Lock className="h-3 w-3" aria-hidden="true" />
                      )}
                      {post.visibility === "public" ? "Published" : "Private Draft"}
                    </span>
                  </div>

                  {post.photos.length > 0 && (
                    <div className="overflow-hidden rounded-xl border border-[#F5F3EC]/10 aspect-[16/9]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={post.photos[0]}
                        alt={post.title}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  )}

                  <div>
                    {post.destination && (
                      <Link
                        href={`/destinations/${post.destination.slug}`}
                        className="text-[11px] font-medium text-[#E9B86A] hover:underline"
                      >
                        {post.destination.name}
                      </Link>
                    )}
                    <h2 className="mt-0.5 font-heading text-lg font-bold text-[#F5F3EC]">
                      {post.title}
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-[#A8B8B0] whitespace-pre-line">
                      {post.body}
                    </p>
                  </div>

                  {post.tips.length > 0 && (
                    <ul className="rounded-xl bg-[#102B26]/65 p-3 space-y-1 text-[11px] text-[#F5F3EC]/90">
                      <li className="font-semibold text-[#E9B86A]">Practical Tips:</li>
                      {post.tips.map((t) => (
                        <li key={t}>• {t}</li>
                      ))}
                    </ul>
                  )}

                  {post.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {post.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full border border-[#F5F3EC]/15 px-2 py-0.5 text-[10px] text-[#A8B8B0]"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}

                  <p className="text-[10px] text-[#A8B8B0]/85 border-t border-[#F5F3EC]/8 pt-2">
                    {post.contribution_label} · By{" "}
                    {post.author.public_profile_enabled && post.author.id ? (
                      <Link
                        href={`/travelers/${post.author.id}`}
                        className="text-[#E9B86A] hover:underline font-medium"
                      >
                        {post.author.display_name}
                      </Link>
                    ) : (
                      <span>{post.author.display_name}</span>
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F5F3EC]/10 pt-3 text-xs">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!user}
                      onClick={() => void handleLike(post.id)}
                      className={`inline-flex items-center gap-1 rounded px-2 py-1 ${
                        post.viewer_liked ? "text-rose-400" : "text-[#A8B8B0] hover:text-[#F5F3EC]"
                      }`}
                    >
                      <Heart className={`h-3.5 w-3.5 ${post.viewer_liked ? "fill-current" : ""}`} />
                      {post.likes_count}
                    </button>
                    <button
                      type="button"
                      disabled={!user}
                      onClick={() => void handleSave(post.id)}
                      className={`inline-flex items-center gap-1 rounded px-2 py-1 ${
                        post.viewer_saved ? "text-[#E9B86A]" : "text-[#A8B8B0] hover:text-[#F5F3EC]"
                      }`}
                    >
                      <Bookmark
                        className={`h-3.5 w-3.5 ${post.viewer_saved ? "fill-current" : ""}`}
                      />
                      {post.saves_count}
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    {post.is_owner ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void handlePublishToggle(post)}
                          className="rounded-lg bg-[#E9B86A]/15 border border-[#E9B86A]/40 px-2.5 py-1 text-[11px] font-semibold text-[#E9B86A]"
                        >
                          {post.visibility === "public" ? "Make Private" : "Publish Post"}
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${post.title}`}
                          onClick={() => void handleDelete(post.id)}
                          className="p-1 text-[#A8B8B0] hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    ) : (
                      user && (
                        <button
                          type="button"
                          onClick={() => void handleReport(post.id)}
                          className="inline-flex items-center gap-1 text-[11px] text-[#A8B8B0] hover:text-amber-300"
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

        <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Share Travel Experience or Tip">
          <form onSubmit={handleCreatePost} className="space-y-4 text-xs text-[#F5F3EC]">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="cp-type" className="block text-[#A8B8B0] mb-1">
                  Post Type
                </label>
                <select
                  id="cp-type"
                  value={postType}
                  onChange={(e) => setPostType(e.target.value as "experience" | "tip" | "discussion")}
                  className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-[#F5F3EC]"
                >
                  <option value="experience">Travel Story</option>
                  <option value="tip">Destination Tip</option>
                  <option value="discussion">Traveler Discussion</option>
                </select>
              </div>
              <div>
                <label htmlFor="cp-dest" className="block text-[#A8B8B0] mb-1">
                  Destination
                </label>
                <select
                  id="cp-dest"
                  value={destinationId}
                  onChange={(e) => setDestinationId(e.target.value)}
                  className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-[#F5F3EC]"
                >
                  <option value="">General / Global</option>
                  {destinations.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}, {d.country_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="cp-title" className="block text-[#A8B8B0] mb-1">
                Headline
              </label>
              <input
                id="cp-title"
                type="text"
                required
                minLength={3}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Early morning temple walk across Rameswaram..."
                className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-[#F5F3EC]"
              />
            </div>

            <div>
              <label htmlFor="cp-body" className="block text-[#A8B8B0] mb-1">
                Experience / Guidance
              </label>
              <textarea
                id="cp-body"
                rows={4}
                required
                minLength={10}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Describe what worked best, route timings, local etiquette..."
                className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-[#F5F3EC]"
              />
            </div>

            <div>
              <label htmlFor="cp-tips" className="block text-[#A8B8B0] mb-1">
                Practical Tips (one per line, optional)
              </label>
              <textarea
                id="cp-tips"
                rows={2}
                value={tipsRaw}
                onChange={(e) => setTipsRaw(e.target.value)}
                placeholder="Arrive before 6:00 AM for sunrise calm."
                className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-[#F5F3EC]"
              />
            </div>

            <div>
              <label htmlFor="cp-tags" className="block text-[#A8B8B0] mb-1">
                Tags (comma-separated, optional)
              </label>
              <input
                id="cp-tags"
                type="text"
                value={tagsRaw}
                onChange={(e) => setTagsRaw(e.target.value)}
                placeholder="rameswaram, sunrise, transit"
                className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-[#F5F3EC]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#F5F3EC]/20 bg-[#071411] px-3 py-1.5 hover:border-[#E9B86A]">
                <ImagePlus className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
                Attach Travel Photo
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handlePhotoUpload(f);
                  }}
                />
              </label>
              {photos.length > 0 && <span className="text-emerald-300">{photos.length} attached</span>}
            </div>

            <label className="flex items-center gap-2 rounded-xl border border-[#F5F3EC]/12 bg-[#071411] p-3">
              <input
                type="checkbox"
                checked={publishNow}
                onChange={(e) => setPublishNow(e.target.checked)}
              />
              <span>Publish publicly immediately (unchecked saves safely as a private draft)</span>
            </label>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" loading={busy}>
                {publishNow ? "Publish Post" : "Save Private Draft"}
              </Button>
            </div>
          </form>
        </Modal>
      </main>
      <SiteFooter />
    </div>
  );
}
