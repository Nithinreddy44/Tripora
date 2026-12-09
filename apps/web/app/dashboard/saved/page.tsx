"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bookmark,
  CalendarPlus,
  Edit2,
  FolderPlus,
  Heart,
  MapPin,
  Search,
  Trash2,
} from "lucide-react";
import type {
  AttractionSummary,
  DestinationSummary,
  SavedCollectionSummary,
} from "@tripora/shared-types";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { AddToTripModal } from "@/components/trips/AddToTripModal";
import { Button } from "@/components/ui/Button";

interface SavedEntry {
  id: string;
  note?: string | null;
  is_favorite: boolean;
  collections: Array<{ id: string; name: string }>;
  destination?: DestinationSummary | null;
  attraction?: AttractionSummary | null;
}

export default function DashboardSavedPage() {
  const { user, loading: authLoading } = useAuth();
  const queryClient = useQueryClient();

  const [q, setQ] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>("all");

  const [newColName, setNewColName] = useState("");
  const [newColPublic, setNewColPublic] = useState(false);
  const [renamingColId, setRenamingColId] = useState<string | null>(null);
  const [renameColName, setRenameColName] = useState("");

  const [noteEdits, setNoteEdits] = useState<Record<string, string>>({});
  const [tripModalAttr, setTripModalAttr] = useState<AttractionSummary | null>(null);

  const { data: saved = [] } = useQuery({
    queryKey: ["saved-items", q, favoritesOnly],
    queryFn: () => {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (favoritesOnly) params.set("favorites_only", "true");
      return api.get<SavedEntry[]>(`/saved?${params.toString()}`);
    },
    enabled: Boolean(user),
  });

  const { data: collections = [] } = useQuery({
    queryKey: ["saved-collections"],
    queryFn: () => api.get<SavedCollectionSummary[]>("/collections"),
    enabled: Boolean(user),
  });

  const handleCreateCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newColName.trim()) return;
    await api.post("/collections", { name: newColName.trim(), is_public: newColPublic });
    setNewColName("");
    setNewColPublic(false);
    await queryClient.invalidateQueries({ queryKey: ["saved-collections"] });
  };

  const handleRenameCollection = async (colId: string) => {
    if (!renameColName.trim()) return;
    await api.patch(`/collections/${colId}`, { name: renameColName.trim() });
    setRenamingColId(null);
    await queryClient.invalidateQueries({ queryKey: ["saved-collections"] });
    await queryClient.invalidateQueries({ queryKey: ["saved-items"] });
  };

  const handleDeleteCollection = async (colId: string) => {
    await api.delete(`/collections/${colId}`);
    if (selectedCollectionId === colId) setSelectedCollectionId("all");
    await queryClient.invalidateQueries({ queryKey: ["saved-collections"] });
    await queryClient.invalidateQueries({ queryKey: ["saved-items"] });
  };

  const handleAddToCollection = async (colId: string, savedId: string) => {
    if (!colId) return;
    await api.post(`/collections/${colId}/items`, { saved_place_id: savedId });
    await queryClient.invalidateQueries({ queryKey: ["saved-collections"] });
    await queryClient.invalidateQueries({ queryKey: ["saved-items"] });
  };

  const handleRemoveFromCollection = async (colId: string, savedId: string) => {
    await api.delete(`/collections/${colId}/items/${savedId}`);
    await queryClient.invalidateQueries({ queryKey: ["saved-collections"] });
    await queryClient.invalidateQueries({ queryKey: ["saved-items"] });
  };

  const handleSaveNote = async (savedId: string) => {
    await api.patch(`/saved/${savedId}`, { note: noteEdits[savedId] ?? "" });
    await queryClient.invalidateQueries({ queryKey: ["saved-items"] });
  };

  const handleToggleFav = async (item: SavedEntry) => {
    await api.patch(`/saved/${item.id}`, { is_favorite: !item.is_favorite });
    await queryClient.invalidateQueries({ queryKey: ["saved-items"] });
  };

  const handleRemoveSaved = async (savedId: string) => {
    await api.delete(`/saved/${savedId}`);
    await queryClient.invalidateQueries({ queryKey: ["saved-items"] });
    await queryClient.invalidateQueries({ queryKey: ["saved-collections"] });
  };

  if (authLoading) {
    return <div className="p-12 text-center text-[#A8B8B0]">Loading saved items...</div>;
  }

  if (!user) {
    return (
      <div className="flex min-h-screen flex-col bg-[#071411] text-[#F5F3EC]">
        <SiteHeader />
        <main id="main-content" className="flex-1 mx-auto max-w-xl px-4 py-20 text-center space-y-4">
          <h1 className="text-2xl font-bold">Sign in to view saved destinations & collections</h1>
          <Link
            href="/login?next=/dashboard/saved"
            className="inline-block rounded-full bg-[#E9B86A] px-6 py-2.5 text-sm font-semibold text-[#071411]"
          >
            Sign In
          </Link>
        </main>
        <SiteFooter />
      </div>
    );
  }

  const visibleItems =
    selectedCollectionId === "all"
      ? saved
      : saved.filter((item) => item.collections.some((c) => c.id === selectedCollectionId));

  return (
    <div className="flex min-h-screen flex-col bg-[#071411] text-[#F5F3EC]">
      <SiteHeader />
      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 mx-auto w-full max-w-[1360px] px-4 py-10 sm:px-6 lg:px-8 space-y-8"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E9B86A]">
              Saved Places & Custom Collections
            </p>
            <h1 className="mt-1 font-heading text-3xl font-bold">Saved Travel Ideas</h1>
          </div>
          <Link
            href="/explore"
            className="rounded-full border border-[#F5F3EC]/20 px-4 py-2 text-xs font-medium hover:border-[#E9B86A]"
          >
            Explore More Places →
          </Link>
        </div>

        <div className="grid gap-8 lg:grid-cols-12 items-start">
          {/* Collections Sidebar */}
          <aside className="lg:col-span-4 rounded-3xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-5 space-y-5">
            <h2 className="font-heading text-base font-bold text-[#F5F3EC]">My Collections</h2>

            <form onSubmit={handleCreateCollection} className="space-y-2.5">
              <div className="flex gap-2">
                <input
                  type="text"
                  aria-label="Collection name"
                  placeholder="New collection (e.g. Temple Trail)..."
                  value={newColName}
                  onChange={(e) => setNewColName(e.target.value)}
                  className="flex-1 rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-xs text-[#F5F3EC]"
                />
                <Button type="submit" size="sm">
                  <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Create
                </Button>
              </div>
              <label className="flex items-center gap-2 text-[11px] text-[#A8B8B0]">
                <input
                  type="checkbox"
                  checked={newColPublic}
                  onChange={(e) => setNewColPublic(e.target.checked)}
                />
                Show on my public traveler profile (if enabled)
              </label>
            </form>

            <ul className="space-y-1.5 text-xs">
              <li>
                <button
                  type="button"
                  onClick={() => setSelectedCollectionId("all")}
                  className={`w-full rounded-xl px-3 py-2 text-left font-medium ${
                    selectedCollectionId === "all"
                      ? "bg-[#E9B86A]/20 text-[#E9B86A] border border-[#E9B86A]/40"
                      : "hover:bg-[#102B26] text-[#F5F3EC]"
                  }`}
                >
                  All Saved Items ({saved.length})
                </button>
              </li>
              {collections.map((col) => (
                <li
                  key={col.id}
                  className={`rounded-xl border px-3 py-2 space-y-1.5 ${
                    selectedCollectionId === col.id
                      ? "bg-[#E9B86A]/15 border-[#E9B86A]/40"
                      : "border-transparent hover:bg-[#102B26]"
                  }`}
                >
                  {renamingColId === col.id ? (
                    <div className="flex gap-1">
                      <input
                        type="text"
                        value={renameColName}
                        onChange={(e) => setRenameColName(e.target.value)}
                        className="flex-1 rounded border border-[#E9B86A]/50 bg-[#071411] px-2 py-1 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => void handleRenameCollection(col.id)}
                        className="rounded bg-[#E9B86A] px-2 py-1 font-semibold text-[#071411]"
                      >
                        Save
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedCollectionId(col.id)}
                        className="flex-1 text-left font-medium truncate text-[#F5F3EC]"
                      >
                        {col.name} ({col.items_count})
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          aria-label={`Rename ${col.name}`}
                          onClick={() => {
                            setRenamingColId(col.id);
                            setRenameColName(col.name);
                          }}
                          className="p-1 text-[#A8B8B0] hover:text-[#E9B86A]"
                        >
                          <Edit2 className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${col.name}`}
                          onClick={() => void handleDeleteCollection(col.id)}
                          className="p-1 text-[#A8B8B0] hover:text-red-400"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </aside>

          {/* Saved Places Grid & Controls */}
          <section className="lg:col-span-8 space-y-5">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search
                  className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#A8B8B0]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="Search saved items"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search saved destinations, attractions, or notes..."
                  className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#0b1f1a] pl-9 pr-3 py-2 text-xs text-[#F5F3EC]"
                />
              </div>
              <button
                type="button"
                onClick={() => setFavoritesOnly((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium ${
                  favoritesOnly
                    ? "border-rose-400/50 bg-rose-950/40 text-rose-200"
                    : "border-[#F5F3EC]/15 bg-[#0b1f1a] text-[#A8B8B0]"
                }`}
              >
                <Heart className={`h-3.5 w-3.5 ${favoritesOnly ? "fill-current" : ""}`} />
                Favorites Only
              </button>
            </div>

            {visibleItems.length === 0 ? (
              <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-10 text-center space-y-3">
                <Bookmark className="mx-auto h-6 w-6 text-[#E9B86A]" aria-hidden="true" />
                <p className="text-sm text-[#A8B8B0]">
                  No saved items match this filter yet.
                </p>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {visibleItems.map((item) => {
                  const title =
                    item.destination?.name || item.attraction?.name || "Saved Location";
                  const subtitle = item.destination
                    ? `${item.destination.country_name} · Destination`
                    : `${item.attraction?.category || "Attraction"}`;
                  const href = item.destination
                    ? `/destinations/${item.destination.slug}`
                    : item.attraction
                      ? `/attractions/${item.attraction.slug}`
                      : "/explore";

                  return (
                    <article
                      key={item.id}
                      className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-[#E9B86A]">
                            {subtitle}
                          </p>
                          <h3 className="mt-0.5 font-semibold text-base text-[#F5F3EC]">
                            <Link href={href} className="hover:text-[#E9B86A] inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
                              {title}
                            </Link>
                          </h3>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleToggleFav(item)}
                            aria-label={`Toggle favorite ${title}`}
                            className={`rounded-lg p-1.5 ${
                              item.is_favorite ? "text-rose-400" : "text-[#A8B8B0] hover:text-rose-300"
                            }`}
                          >
                            <Heart className={`h-4 w-4 ${item.is_favorite ? "fill-current" : ""}`} />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleRemoveSaved(item.id)}
                            aria-label={`Remove ${title}`}
                            className="rounded-lg p-1.5 text-[#A8B8B0] hover:text-red-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      {/* Personal Note */}
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          aria-label={`Personal note for ${title}`}
                          value={noteEdits[item.id] ?? item.note ?? ""}
                          onChange={(e) =>
                            setNoteEdits((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          placeholder="Add a personal trip note..."
                          className="flex-1 rounded-lg border border-[#F5F3EC]/12 bg-[#071411] px-2.5 py-1.5 text-xs text-[#F5F3EC]"
                        />
                        <button
                          type="button"
                          onClick={() => void handleSaveNote(item.id)}
                          className="rounded-lg border border-[#F5F3EC]/20 px-2.5 py-1 text-[11px] hover:border-[#E9B86A]"
                        >
                          Save Note
                        </button>
                      </div>

                      {/* Collections */}
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        {item.collections.map((c) => (
                          <span
                            key={c.id}
                            className="inline-flex items-center gap-1 rounded-full bg-[#102B26] px-2.5 py-0.5 text-[#E9B86A]"
                          >
                            {c.name}
                            <button
                              type="button"
                              onClick={() => void handleRemoveFromCollection(c.id, item.id)}
                              aria-label={`Remove from ${c.name}`}
                              className="hover:text-red-300"
                            >
                              ×
                            </button>
                          </span>
                        ))}
                        {collections.length > 0 && (
                          <select
                            aria-label={`Add ${title} to collection`}
                            value=""
                            onChange={(e) => void handleAddToCollection(e.target.value, item.id)}
                            className="rounded-lg border border-[#F5F3EC]/15 bg-[#071411] px-2 py-0.5 text-[11px] text-[#A8B8B0]"
                          >
                            <option value="">+ Add to collection</option>
                            {collections.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>

                      {item.attraction && (
                        <button
                          type="button"
                          onClick={() => setTripModalAttr(item.attraction!)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E9B86A] hover:underline"
                        >
                          <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                          Add to Trip
                        </button>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        <AddToTripModal
          open={Boolean(tripModalAttr)}
          attraction={tripModalAttr}
          onClose={() => setTripModalAttr(null)}
        />
      </main>
      <SiteFooter />
    </div>
  );
}
