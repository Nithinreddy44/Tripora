"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Download, Plus, Search } from "lucide-react";
import type { DataQualitySummary, DestinationSummary } from "@tripora/shared-types";
import { api } from "@/lib/api";
import { AdminShell } from "@/components/admin/AdminShell";
import { Modal } from "@/components/ui/Modal";

interface ImportPreviewResponse {
  found: boolean;
  query?: string;
  error?: string;
  duplicate_existing_slug?: string | null;
  candidate?: {
    name: string;
    slug: string;
    destination_type: string;
    country_name: string | null;
    country_code: string | null;
    region_name: string | null;
    latitude: number;
    longitude: number;
    short_summary: string;
    overview: string;
    verification_status: string;
    is_published: boolean;
    source_name: string;
    source_url: string | null;
    images: Array<{ url: string; attribution_text: string }>;
    attractions: Array<{ name: string; category_slug: string }>;
  };
}

export default function AdminDestinationsPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importQuery, setImportQuery] = useState("");
  const [importLoading, setImportLoading] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importPreview, setImportPreview] = useState<ImportPreviewResponse | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: "",
    slug: "",
    country_iso: "IND",
    region_name: "",
    summary: "",
    latitude: "9.2876",
    longitude: "79.3129",
    best_season: "October – March",
  });
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const { data: qualitySummary } = useQuery({
    queryKey: ["admin-tourism-quality"],
    queryFn: () =>
      api.get<{
        destinations: {
          total: number;
          published: number;
          verified: number;
          average_quality_score: number;
        };
        attractions: {
          total: number;
          published: number;
          verified: number;
          average_quality_score: number;
        };
        india_states_and_uts_indexed: number;
        open_correction_reports: number;
      }>("/admin/tourism-quality"),
  });

  const { data } = useQuery({
    queryKey: ["admin-destinations"],
    queryFn: () =>
      api.get<{
        destinations: DestinationSummary[];
        quality_by_id?: Record<string, DataQualitySummary>;
      }>("/admin/destinations"),
  });

  const destinations = (data?.destinations ?? []).filter(
    (d) =>
      !search.trim() ||
      d.name.toLowerCase().includes(search.toLowerCase()) ||
      d.country_name.toLowerCase().includes(search.toLowerCase())
  );

  const togglePublish = async (d: DestinationSummary) => {
    await api.patch(`/admin/destinations/${d.id}/workflow`, {
      editorial_status: d.is_published ? "draft" : "published",
    });
    queryClient.invalidateQueries({ queryKey: ["admin-destinations"] });
  };

  const verifyDestination = async (d: DestinationSummary) => {
    await api.patch(`/admin/destinations/${d.id}/workflow`, {
      editorial_status: d.is_published ? "published" : "verified",
    });
    queryClient.invalidateQueries({ queryKey: ["admin-destinations"] });
  };

  const markNeedsUpdate = async (d: DestinationSummary) => {
    await api.patch(`/admin/destinations/${d.id}/workflow`, {
      editorial_status: "needs_update",
    });
    queryClient.invalidateQueries({ queryKey: ["admin-destinations"] });
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    try {
      await api.post("/destinations", {
        ...form,
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        is_published: true,
      });
      setCreateOpen(false);
      queryClient.invalidateQueries({ queryKey: ["admin-destinations"] });
    } catch (err: unknown) {
      setErrMsg(err instanceof Error ? err.message : "Failed to create destination");
    }
  };

  const handleImportPreview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importQuery.trim()) return;
    setImportLoading(true);
    setImportError(null);
    setImportNotice(null);
    setImportPreview(null);
    try {
      const res = await api.post<ImportPreviewResponse>("/admin/import/preview", {
        query: importQuery.trim(),
      });
      if (!res.found) {
        setImportError(res.error || "No coordinates or summary resolved from providers.");
      } else {
        setImportPreview(res);
      }
    } catch (err: unknown) {
      setImportError(err instanceof Error ? err.message : "Import preview failed");
    } finally {
      setImportLoading(false);
    }
  };

  const handleImportCommit = async () => {
    if (!importPreview?.candidate) return;
    setImportLoading(true);
    setImportError(null);
    try {
      const created = await api.post<{ slug: string; attractions_imported: number }>(
        "/admin/import/commit",
        { candidate: importPreview.candidate }
      );
      setImportNotice(
        `Saved "${created.slug}" (${created.attractions_imported} attractions) as pending_review.`
      );
      setImportPreview(null);
      setImportQuery("");
      queryClient.invalidateQueries({ queryKey: ["admin-destinations"] });
    } catch (err: unknown) {
      setImportError(err instanceof Error ? err.message : "Failed to save import candidate");
    } finally {
      setImportLoading(false);
    }
  };

  return (
    <AdminShell
      title="Destination Management"
      subtitle="Verify, publish, import from external APIs, and organize global destination profiles."
    >
      {qualitySummary && (
        <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">India States &amp; UTs Indexed</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {qualitySummary.india_states_and_uts_indexed} / 36
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">Destinations (Published / Verified)</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {qualitySummary.destinations.published} / {qualitySummary.destinations.verified}
            </p>
            <p className="text-[11px] text-slate-500">
              Avg quality {qualitySummary.destinations.average_quality_score}/100
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">Attractions (Published / Verified)</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {qualitySummary.attractions.published} / {qualitySummary.attractions.verified}
            </p>
            <p className="text-[11px] text-slate-500">
              Avg quality {qualitySummary.attractions.average_quality_score}/100
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">Open Correction Reports</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {qualitySummary.open_correction_reports}
            </p>
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <input
          type="search"
          aria-label="Filter destinations"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search destinations..."
          className="w-full sm:w-72 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm"
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setImportError(null);
              setImportNotice(null);
              setImportOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Import Destination
          </button>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Destination
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th scope="col" className="px-4 py-3">Destination</th>
              <th scope="col" className="px-4 py-3">Country / Region</th>
              <th scope="col" className="px-4 py-3">Status</th>
              <th scope="col" className="px-4 py-3">Quality</th>
              <th scope="col" className="px-4 py-3">Published</th>
              <th scope="col" className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {destinations.map((d) => {
              const q = data?.quality_by_id?.[d.id];
              return (
                <tr key={d.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900">{d.name}</td>
                  <td className="px-4 py-3 text-slate-600">
                    {d.country_name} {d.region_name ? `· ${d.region_name}` : ""}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        d.verification_status === "verified"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-amber-50 text-amber-800"
                      }`}
                    >
                      {q?.editorial_status || d.verification_status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs font-medium text-slate-700">
                    {q ? `${q.score}/100 (${q.grade})` : "—"}
                  </td>
                  <td className="px-4 py-3">{d.is_published ? "Published" : "Draft"}</td>
                  <td className="px-4 py-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => togglePublish(d)}
                      className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-100"
                    >
                      {d.is_published ? "Unpublish" : "Publish"}
                    </button>
                    {d.verification_status !== "verified" && (
                      <button
                        type="button"
                        onClick={() => verifyDestination(d)}
                        className="rounded bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white"
                      >
                        Verify
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => markNeedsUpdate(d)}
                      className="rounded border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100"
                    >
                      Needs Update
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Destination">
        <form onSubmit={handleCreate} className="space-y-3 text-sm">
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              required
              placeholder="Name (e.g. Madurai)"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="rounded-lg border border-slate-600 bg-[#071411] px-3 py-2 text-[#F5F3EC]"
            />
            <input
              required
              placeholder="Slug (e.g. madurai-india)"
              value={form.slug}
              onChange={(e) => setForm({ ...form, slug: e.target.value })}
              className="rounded-lg border border-slate-600 bg-[#071411] px-3 py-2 text-[#F5F3EC]"
            />
            <input
              required
              placeholder="Country ISO (e.g. IND)"
              value={form.country_iso}
              onChange={(e) => setForm({ ...form, country_iso: e.target.value })}
              className="rounded-lg border border-slate-600 bg-[#071411] px-3 py-2 text-[#F5F3EC]"
            />
            <input
              placeholder="Region (e.g. Tamil Nadu)"
              value={form.region_name}
              onChange={(e) => setForm({ ...form, region_name: e.target.value })}
              className="rounded-lg border border-slate-600 bg-[#071411] px-3 py-2 text-[#F5F3EC]"
            />
            <input
              required
              placeholder="Latitude"
              value={form.latitude}
              onChange={(e) => setForm({ ...form, latitude: e.target.value })}
              className="rounded-lg border border-slate-600 bg-[#071411] px-3 py-2 text-[#F5F3EC]"
            />
            <input
              required
              placeholder="Longitude"
              value={form.longitude}
              onChange={(e) => setForm({ ...form, longitude: e.target.value })}
              className="rounded-lg border border-slate-600 bg-[#071411] px-3 py-2 text-[#F5F3EC]"
            />
          </div>
          <input
            required
            placeholder="Best Season"
            value={form.best_season}
            onChange={(e) => setForm({ ...form, best_season: e.target.value })}
            className="w-full rounded-lg border border-slate-600 bg-[#071411] px-3 py-2 text-[#F5F3EC]"
          />
          <textarea
            required
            minLength={10}
            rows={3}
            placeholder="Destination summary..."
            value={form.summary}
            onChange={(e) => setForm({ ...form, summary: e.target.value })}
            className="w-full rounded-lg border border-slate-600 bg-[#071411] px-3 py-2 text-[#F5F3EC]"
          />
          {errMsg && <p className="text-xs text-red-400">{errMsg}</p>}
          <button
            type="submit"
            className="rounded-full bg-[#E9B86A] px-5 py-2 font-semibold text-[#071411]"
          >
            Save Destination
          </button>
        </form>
      </Modal>

      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Controlled External API Import"
      >
        <div className="space-y-4 text-sm text-[#F5F3EC]">
          <p className="text-xs text-[#A8B8B0]">
            Preview destination summaries, coordinates, Wikimedia attribution, and candidate
            attractions. Imported entries are saved strictly as{" "}
            <strong className="text-[#E9B86A]">pending_review</strong> drafts.
          </p>

          <form onSubmit={handleImportPreview} className="flex gap-2">
            <input
              type="text"
              required
              minLength={2}
              value={importQuery}
              onChange={(e) => setImportQuery(e.target.value)}
              placeholder="Enter destination (e.g. Madurai, Lisbon, Reykjavik)"
              className="flex-1 rounded-lg border border-slate-600 bg-[#071411] px-3 py-2 text-sm text-[#F5F3EC]"
            />
            <button
              type="submit"
              disabled={importLoading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#E9B86A] px-4 py-2 text-xs font-semibold text-[#071411] disabled:opacity-50"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              {importLoading ? "Fetching..." : "Preview"}
            </button>
          </form>

          {importError && <p className="text-xs text-red-400">{importError}</p>}
          {importNotice && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-400/30 bg-emerald-950/40 p-3 text-xs text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              {importNotice}
            </div>
          )}

          {importPreview?.candidate && (
            <div className="space-y-3 rounded-xl border border-[#F5F3EC]/15 bg-[#071411] p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-[#F5F3EC]">{importPreview.candidate.name}</h3>
                  <p className="text-xs text-[#A8B8B0]">
                    {[importPreview.candidate.region_name, importPreview.candidate.country_name]
                      .filter(Boolean)
                      .join(", ") || "Global"}{" "}
                    · ({importPreview.candidate.latitude}, {importPreview.candidate.longitude})
                  </p>
                </div>
                <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-amber-300">
                  {importPreview.candidate.verification_status}
                </span>
              </div>

              <p className="text-xs text-[#A8B8B0] line-clamp-4">
                {importPreview.candidate.overview}
              </p>

              <p className="text-[11px] text-[#E9B86A]">
                Source: {importPreview.candidate.source_name} ·{" "}
                {importPreview.candidate.attractions.length} candidate attractions ·{" "}
                {importPreview.candidate.images.length} Wikimedia images
              </p>

              {importPreview.duplicate_existing_slug ? (
                <div className="flex items-center gap-2 rounded-lg border border-amber-400/30 bg-amber-950/40 p-2.5 text-xs text-amber-200">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Duplicate match found: <strong>{importPreview.duplicate_existing_slug}</strong>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={importLoading}
                  onClick={() => void handleImportCommit()}
                  className="rounded-full bg-[#E9B86A] px-5 py-2 text-xs font-semibold text-[#071411] disabled:opacity-50"
                >
                  Save as Pending Review
                </button>
              )}
            </div>
          )}
        </div>
      </Modal>
    </AdminShell>
  );
}
