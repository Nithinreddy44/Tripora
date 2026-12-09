"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { AdminShell } from "@/components/admin/AdminShell";
import { DestinationMap } from "@/components/maps/DestinationMap";
import type {
  AttractionSummary,
  DataQualitySummary,
  DestinationSummary as DestSum,
} from "@tripora/shared-types";

export default function AdminAttractionsPage() {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [destinationId, setDestinationId] = useState("");
  const [categorySlug, setCategorySlug] = useState("heritage");
  const [description, setDescription] = useState("");
  const [lat, setLat] = useState(9.2881);
  const [lon, setLon] = useState(79.3174);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const { data: attrData } = useQuery({
    queryKey: ["admin-attractions"],
    queryFn: () =>
      api.get<{
        attractions: AttractionSummary[];
        quality_by_id?: Record<string, DataQualitySummary>;
      }>("/admin/attractions"),
  });

  const { data: destData } = useQuery({
    queryKey: ["admin-destinations-select"],
    queryFn: () => api.get<{ destinations: DestSum[] }>("/admin/destinations"),
  });

  const attractions = attrData?.attractions ?? [];
  const destinations = destData?.destinations ?? [];

  const updateAttractionWorkflow = async (
    id: string,
    editorial_status: "published" | "verified" | "needs_update"
  ) => {
    await api.patch(`/admin/attractions/${id}/workflow`, { editorial_status });
    queryClient.invalidateQueries({ queryKey: ["admin-attractions"] });
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetDestId = destinationId || destinations[0]?.id;
    if (!targetDestId) return;
    setStatusMsg(null);
    await api.post("/attractions", {
      destination_id: targetDestId,
      slug,
      name,
      category_slug: categorySlug,
      description,
      latitude: lat,
      longitude: lon,
      is_published: true,
    });
    setName("");
    setSlug("");
    setDescription("");
    setStatusMsg("Attraction saved with verified map coordinates.");
    queryClient.invalidateQueries({ queryKey: ["admin-attractions"] });
  };

  return (
    <AdminShell
      title="Attraction Management"
      subtitle="Manage landmarks, accessibility notes, and click-to-verify map coordinates."
    >
      <div className="grid gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleCreate}
          className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-3 text-sm"
        >
          <h2 className="font-semibold text-slate-900">Add / Pin Verified Attraction</h2>
          <select
            aria-label="Destination"
            value={destinationId || destinations[0]?.id || ""}
            onChange={(e) => setDestinationId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          >
            {destinations.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}, {d.country_name}
              </option>
            ))}
          </select>
          <input
            required
            placeholder="Attraction Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              required
              placeholder="slug-name"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <select
              aria-label="Category"
              value={categorySlug}
              onChange={(e) => setCategorySlug(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2"
            >
              <option value="spiritual">Spiritual</option>
              <option value="heritage">Heritage</option>
              <option value="beaches">Beaches</option>
              <option value="nature">Nature</option>
              <option value="culture">Culture</option>
              <option value="adventure">Adventure</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              step="0.000001"
              aria-label="Latitude"
              value={lat}
              onChange={(e) => setLat(Number(e.target.value))}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="number"
              step="0.000001"
              aria-label="Longitude"
              value={lon}
              onChange={(e) => setLon(Number(e.target.value))}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <textarea
            required
            minLength={10}
            rows={3}
            placeholder="Verified description..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
          {statusMsg && <p className="text-xs text-emerald-700">{statusMsg}</p>}
          <button
            type="submit"
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            Save Attraction
          </button>
        </form>

        <div className="lg:col-span-7 space-y-2">
          <p className="text-xs text-slate-600">
            Click anywhere on the map to update coordinates ({lat}, {lon}).
          </p>
          <DestinationMap
            centerLat={lat}
            centerLon={lon}
            zoom={11}
            heightClass="h-[360px]"
            markers={[{ id: "pin", name: name || "Selected Pin", latitude: lat, longitude: lon }]}
            onMapClickCoordinates={(newLat, newLon) => {
              setLat(newLat);
              setLon(newLon);
            }}
          />
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th scope="col" className="px-4 py-3">Attraction</th>
              <th scope="col" className="px-4 py-3">Category</th>
              <th scope="col" className="px-4 py-3">Coordinates</th>
              <th scope="col" className="px-4 py-3">Status</th>
              <th scope="col" className="px-4 py-3">Quality</th>
              <th scope="col" className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {attractions.map((a) => {
              const q = attrData?.quality_by_id?.[a.id];
              return (
                <tr key={a.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900">{a.name}</td>
                  <td className="px-4 py-3 capitalize text-slate-600">{a.category}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {a.latitude.toFixed(4)}, {a.longitude.toFixed(4)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        a.verification_status === "verified"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-amber-50 text-amber-800"
                      }`}
                    >
                      {q?.editorial_status || a.verification_status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs font-medium text-slate-700">
                    {q ? `${q.score}/100 (${q.grade})` : "—"}
                  </td>
                  <td className="px-4 py-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => updateAttractionWorkflow(a.id, "published")}
                      className="rounded bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white"
                    >
                      Verify &amp; Publish
                    </button>
                    <button
                      type="button"
                      onClick={() => updateAttractionWorkflow(a.id, "needs_update")}
                      className="rounded border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800"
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
    </AdminShell>
  );
}
