"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  Calendar,
  Copy,
  Edit2,
  ExternalLink,
  MessageCircle,
  Plus,
  Printer,
  Share2,
  Trash2,
} from "lucide-react";
import type { TripDetail } from "@tripora/shared-types";
import { api } from "@/lib/api";
import { buildWhatsAppShareUrl, openPrintableTripHtml } from "@/components/trips/TripShareActions";
import { useAuth } from "@/lib/auth-context";
import { useLocale } from "@/lib/locale-context";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";

const STATUS_TABS = [
  { key: "all", label: "All Trips" },
  { key: "upcoming", label: "Upcoming" },
  { key: "ongoing", label: "Ongoing" },
  { key: "completed", label: "Completed" },
  { key: "planning", label: "Drafts" },
  { key: "archived", label: "Archived" },
  { key: "shared", label: "Shared" },
] as const;

export default function DashboardTripsPage() {
  const { user, loading: authLoading } = useAuth();
  const { formatMoney } = useLocale();
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<(typeof STATUS_TABS)[number]["key"]>("all");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [shareMsg, setShareMsg] = useState<string | null>(null);

  const { data: trips = [], isLoading } = useQuery({
    queryKey: ["dashboard-trips"],
    queryFn: () => api.get<TripDetail[]>("/trips"),
    enabled: Boolean(user),
  });

  const filtered = trips.filter((t) => {
    if (statusFilter === "all") return true;
    if (statusFilter === "shared") return t.is_public;
    if (statusFilter === "planning") return t.status === "planning" || t.status === "draft" || t.status === "planned";
    return t.status === statusFilter;
  });

  const handleRename = async (id: string) => {
    if (!renameValue.trim()) return;
    await api.patch(`/trips/${id}`, { title: renameValue.trim() });
    setRenamingId(null);
    await queryClient.invalidateQueries({ queryKey: ["dashboard-trips"] });
  };

  const handleDuplicate = async (id: string) => {
    await api.post(`/trips/${id}/duplicate`, {});
    await queryClient.invalidateQueries({ queryKey: ["dashboard-trips"] });
  };

  const handleArchive = async (id: string) => {
    await api.post(`/trips/${id}/archive`, {});
    await queryClient.invalidateQueries({ queryKey: ["dashboard-trips"] });
  };

  const handleDelete = async (id: string) => {
    await api.delete(`/trips/${id}`);
    await queryClient.invalidateQueries({ queryKey: ["dashboard-trips"] });
  };

  const handleQuickShare = async (id: string) => {
    const res = await api.post<{ share_token: string }>(`/trips/${id}/share`, {});
    const url = `${window.location.origin}/trips/shared/${res.share_token}`;
    try {
      await navigator.clipboard.writeText(url);
      setShareMsg(`Copied read-only link: ${url}`);
    } catch {
      setShareMsg(`Share link ready: ${url}`);
    }
    await queryClient.invalidateQueries({ queryKey: ["dashboard-trips"] });
  };

  const handleExportPrint = async (id: string) => {
    const res = await api.post<{ printable_html?: string; html?: string }>(`/trips/${id}/export`, {});
    const markup = res.printable_html || res.html || "";
    if (markup) {
      if (!openPrintableTripHtml(markup)) {
        window.print();
      }
    } else {
      window.print();
    }
  };

  const handleWhatsAppShare = async (trip: TripDetail) => {
    let token = trip.share_token;
    if (!token) {
      const res = await api.post<{ share_token: string }>(`/trips/${trip.id}/share`, {});
      token = res.share_token;
      await queryClient.invalidateQueries({ queryKey: ["dashboard-trips"] });
    }
    const url = `${window.location.origin}/trips/shared/${token}`;
    const waUrl = buildWhatsAppShareUrl({
      title: trip.title,
      destinationName: trip.destination_name,
      durationDays: trip.duration_days,
      shareUrl: url,
    });
    window.open(waUrl, "_blank", "noopener,noreferrer");
  };

  if (authLoading) {
    return <div className="p-12 text-center text-[#A8B8B0]">Loading trips...</div>;
  }

  if (!user) {
    return (
      <div className="flex min-h-screen flex-col bg-[#071411] text-[#F5F3EC]">
        <SiteHeader />
        <main id="main-content" className="flex-1 mx-auto max-w-xl px-4 py-20 text-center space-y-4">
          <h1 className="text-2xl font-bold">Sign in to manage your trips</h1>
          <Link
            href="/login?next=/dashboard/trips"
            className="inline-block rounded-full bg-[#E9B86A] px-6 py-2.5 text-sm font-semibold text-[#071411]"
          >
            Sign In
          </Link>
        </main>
        <SiteFooter />
      </div>
    );
  }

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
              My Trips & Collaboration
            </p>
            <h1 className="mt-1 font-heading text-3xl font-bold">Your Saved Itineraries</h1>
          </div>
          <Link
            href="/plan-trip"
            className="inline-flex items-center gap-2 rounded-full bg-[#E9B86A] px-5 py-2.5 text-xs font-semibold text-[#071411]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Plan New Trip
          </Link>
        </div>

        <div className="flex flex-wrap gap-1.5 border-b border-[#F5F3EC]/10 pb-3">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-medium ${
                statusFilter === tab.key
                  ? "bg-[#E9B86A] text-[#071411]"
                  : "text-[#A8B8B0] hover:bg-[#102B26] hover:text-[#F5F3EC]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {shareMsg && (
          <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/35 px-4 py-2.5 text-xs text-emerald-200 break-all">
            {shareMsg}
          </div>
        )}

        {isLoading ? (
          <p className="text-sm text-[#A8B8B0]">Loading trips...</p>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0c1e1a] p-10 text-center space-y-3">
            <p className="text-sm text-[#A8B8B0]">No itineraries in this section.</p>
            <Link
              href="/plan-trip"
              className="inline-block rounded-full bg-[#E9B86A] px-5 py-2 text-xs font-semibold text-[#071411]"
            >
              Create First Itinerary
            </Link>
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((t) => (
              <article
                key={t.id}
                className="flex flex-col justify-between rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-5 space-y-4"
              >
                <div>
                  <div className="flex items-center justify-between text-xs text-[#E9B86A]">
                    <span className="uppercase tracking-wider">{t.destination_name}</span>
                    <div className="flex items-center gap-1.5">
                      {t.is_public && (
                        <span className="rounded-full bg-[#1D7162]/40 px-2 py-0.5 text-[10px] text-emerald-200">
                          Shared
                        </span>
                      )}
                      <span className="rounded-full bg-[#102B26] px-2.5 py-0.5 text-[11px] capitalize">
                        {t.status}
                      </span>
                    </div>
                  </div>

                  {renamingId === t.id ? (
                    <div className="mt-2 flex gap-1.5">
                      <input
                        type="text"
                        aria-label="Rename trip title"
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        className="flex-1 rounded-lg border border-[#E9B86A]/45 bg-[#071411] px-2.5 py-1 text-xs text-[#F5F3EC]"
                      />
                      <button
                        type="button"
                        onClick={() => void handleRename(t.id)}
                        className="rounded-lg bg-[#E9B86A] px-2.5 py-1 text-xs font-semibold text-[#071411]"
                      >
                        Save
                      </button>
                    </div>
                  ) : (
                    <h2 className="mt-2 font-heading text-lg font-bold text-[#F5F3EC]">{t.title}</h2>
                  )}

                  <p className="mt-1 flex items-center gap-1.5 text-xs text-[#A8B8B0]">
                    <Calendar className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
                    {t.duration_days} days · {t.travelers_count} travelers ·{" "}
                    {formatMoney(Number(t.estimated_total_usd || 0))}
                  </p>
                  <p className="mt-1 text-[11px] text-[#A8B8B0]">
                    {t.start_date ? `Dates: ${t.start_date} → ${t.end_date || ""}` : "Flexible dates"} ·
                    Updated {new Date(t.updated_at).toLocaleDateString()}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F5F3EC]/10 pt-3 text-xs">
                  <Link
                    href={`/trips/${t.id}`}
                    className="inline-flex items-center gap-1 font-semibold text-[#E9B86A] hover:underline"
                  >
                    Open / Edit <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </Link>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingId(t.id);
                        setRenameValue(t.title);
                      }}
                      title="Rename"
                      className="rounded p-1.5 text-[#A8B8B0] hover:bg-[#102B26] hover:text-[#F5F3EC]"
                    >
                      <Edit2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleQuickShare(t.id)}
                      title="Share Read-Only Link"
                      className="rounded p-1.5 text-[#A8B8B0] hover:bg-[#102B26] hover:text-[#E9B86A]"
                    >
                      <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleWhatsAppShare(t)}
                      title="Share on WhatsApp"
                      aria-label="Share on WhatsApp"
                      className="rounded p-1.5 text-emerald-300 hover:bg-[#102B26] hover:text-emerald-200"
                    >
                      <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExportPrint(t.id)}
                      title="Export PDF / Print"
                      className="rounded p-1.5 text-[#A8B8B0] hover:bg-[#102B26] hover:text-[#F5F3EC]"
                    >
                      <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDuplicate(t.id)}
                      title="Duplicate"
                      className="rounded p-1.5 text-[#A8B8B0] hover:bg-[#102B26] hover:text-[#F5F3EC]"
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleArchive(t.id)}
                      title="Archive"
                      className="rounded p-1.5 text-[#A8B8B0] hover:bg-[#102B26] hover:text-amber-300"
                    >
                      <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(t.id)}
                      title="Delete"
                      className="rounded p-1.5 text-[#A8B8B0] hover:bg-[#102B26] hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
