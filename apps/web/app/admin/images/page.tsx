"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ExternalLink, Flag, RefreshCw, Search, Trash2 } from "lucide-react";
import { AdminShell } from "@/components/admin/AdminShell";
import { api } from "@/lib/api";

interface AdminMediaItem {
  id: string;
  url: string;
  thumbnail_url: string;
  alt_text: string;
  attribution: string | null;
  source_page_url: string | null;
  source_website: string | null;
  creator_name: string | null;
  licence_name: string | null;
  image_category: string;
  verification_status: "verified" | "pending" | "flagged" | "removed";
  last_verified_at: string | null;
  country_name: string | null;
  region_name: string | null;
  city_name: string | null;
  destinations: Array<{ name: string; slug: string }>;
}

const STATUS_TABS = ["all", "verified", "pending", "flagged", "removed"] as const;

export default function AdminImagesPage() {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<(typeof STATUS_TABS)[number]>("all");
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editUrl, setEditUrl] = useState("");
  const [editAlt, setEditAlt] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["admin-images", statusFilter, query],
    queryFn: () => {
      const params = new URLSearchParams();
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (query.trim()) params.set("q", query.trim());
      return api.get<{ total: number; items: AdminMediaItem[] }>(
        `/admin/images?${params.toString()}`
      );
    },
  });

  const updateStatus = async (
    id: string,
    verification_status: "verified" | "flagged" | "removed"
  ) => {
    setBusyId(id);
    try {
      await api.patch(`/admin/images/${id}`, { verification_status });
      await qc.invalidateQueries({ queryKey: ["admin-images"] });
    } finally {
      setBusyId(null);
    }
  };

  const saveReplacement = async (id: string) => {
    if (!editUrl.trim()) return;
    setBusyId(id);
    try {
      await api.patch(`/admin/images/${id}`, {
        url: editUrl.trim(),
        alt_text: editAlt.trim() || undefined,
        verification_status: "verified",
      });
      setEditingId(null);
      await qc.invalidateQueries({ queryKey: ["admin-images"] });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AdminShell
      title="Image Verification & Attribution Review"
      subtitle="Audit destination images, verify licences and attributions, flag mismatches, or replace image URLs."
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize cursor-pointer ${
                  statusFilter === tab
                    ? "bg-[#102B26] text-white"
                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search country, city, alt text..."
                className="rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900"
              />
            </div>
            <button
              type="button"
              onClick={() => refetch()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          </div>
        </div>

        {isLoading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Loading media assets...
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {(data?.items ?? []).map((item) => (
              <div
                key={item.id}
                className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
              >
                <div className="relative aspect-[16/9] bg-slate-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.thumbnail_url || item.url}
                    alt={item.alt_text}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                  <span
                    className={`absolute right-2.5 top-2.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                      item.verification_status === "verified"
                        ? "bg-emerald-600 text-white"
                        : item.verification_status === "flagged"
                        ? "bg-amber-500 text-white"
                        : item.verification_status === "removed"
                        ? "bg-red-600 text-white"
                        : "bg-slate-700 text-white"
                    }`}
                  >
                    {item.verification_status}
                  </span>
                </div>

                <div className="flex flex-1 flex-col p-4 space-y-2.5 text-xs">
                  <div>
                    <p className="font-semibold text-slate-900 line-clamp-1">{item.alt_text}</p>
                    <p className="text-[11px] text-slate-500">
                      {[item.city_name, item.region_name, item.country_name]
                        .filter(Boolean)
                        .join(", ") || "Unassigned location"}
                    </p>
                  </div>

                  {item.destinations.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {item.destinations.map((d) => (
                        <span
                          key={d.slug}
                          className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-700"
                        >
                          {d.name}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="text-[11px] text-slate-600 space-y-0.5">
                    <p>
                      <span className="font-medium">Source:</span> {item.source_website || "—"} ·{" "}
                      <span className="font-medium">Licence:</span> {item.licence_name || "—"}
                    </p>
                    {item.attribution && (
                      <p className="line-clamp-2 text-slate-500">{item.attribution}</p>
                    )}
                    {item.source_page_url && (
                      <a
                        href={item.source_page_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-emerald-700 hover:underline"
                      >
                        Verify on Wikimedia <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>

                  {editingId === item.id ? (
                    <div className="space-y-2 border-t border-slate-100 pt-2">
                      <input
                        type="url"
                        value={editUrl}
                        onChange={(e) => setEditUrl(e.target.value)}
                        placeholder="Verified image URL"
                        className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        value={editAlt}
                        onChange={(e) => setEditAlt(e.target.value)}
                        placeholder="Descriptive alt text"
                        className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => void saveReplacement(item.id)}
                          className="rounded bg-emerald-600 px-3 py-1 text-xs font-semibold text-white cursor-pointer"
                        >
                          Save &amp; Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded border border-slate-200 px-3 py-1 text-xs text-slate-600 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-auto flex flex-wrap gap-1.5 border-t border-slate-100 pt-3">
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => void updateStatus(item.id, "verified")}
                        className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3 w-3" /> Approve
                      </button>
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => void updateStatus(item.id, "flagged")}
                        className="inline-flex items-center gap-1 rounded bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-600 cursor-pointer"
                      >
                        <Flag className="h-3 w-3" /> Flag
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(item.id);
                          setEditUrl(item.url);
                          setEditAlt(item.alt_text);
                        }}
                        className="rounded border border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Replace
                      </button>
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => void updateStatus(item.id, "removed")}
                        className="inline-flex items-center gap-1 rounded bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-700 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" /> Remove
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AdminShell>
  );
}
