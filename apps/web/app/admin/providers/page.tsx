"use client";

import React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ApiProviderStatus } from "@tripora/shared-types";
import { api } from "@/lib/api";
import { AdminShell } from "@/components/admin/AdminShell";

interface AdminProvidersResponse {
  providers: ApiProviderStatus[];
  booking_metrics?: {
    total_referrals: number;
    total_searches: number;
  };
}

export default function AdminProvidersPage() {
  const queryClient = useQueryClient();

  const { data } = useQuery({
    queryKey: ["admin-providers"],
    queryFn: () => api.get<AdminProvidersResponse>("/admin/providers"),
  });

  const providers = data?.providers ?? [];

  const toggleProvider = async (p: ApiProviderStatus) => {
    await api.patch(`/admin/providers/${p.provider_key}`, { is_enabled: !p.is_enabled });
    await queryClient.invalidateQueries({ queryKey: ["admin-providers"] });
  };

  return (
    <AdminShell
      title="API Provider Health, Booking Services & Quotas"
      subtitle="Monitor geographic, weather, routing, currency, AI, accommodation, flight, transport & activity integrations. Secrets remain server-side."
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs text-slate-500">Registered Providers</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{providers.length}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs text-slate-500">Travel Service Searches</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {data?.booking_metrics?.total_searches ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs text-slate-500">Validated Provider Referrals</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {data?.booking_metrics?.total_referrals ?? 0}
          </p>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th scope="col" className="px-4 py-3">Provider</th>
              <th scope="col" className="px-4 py-3">Category</th>
              <th scope="col" className="px-4 py-3">Health</th>
              <th scope="col" className="px-4 py-3">24h Requests</th>
              <th scope="col" className="px-4 py-3">Error %</th>
              <th scope="col" className="px-4 py-3">Avg Latency</th>
              <th scope="col" className="px-4 py-3">Control</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {providers.map((p) => (
              <tr key={p.id} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-medium text-slate-900">{p.display_name}</td>
                <td className="px-4 py-3 capitalize text-slate-600">
                  {p.category.replace(/_/g, " ")}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      p.status === "healthy"
                        ? "bg-emerald-50 text-emerald-700"
                        : p.status === "unconfigured"
                        ? "bg-amber-50 text-amber-700"
                        : "bg-red-50 text-red-700"
                    }`}
                  >
                    {p.status}
                  </span>
                </td>
                <td className="px-4 py-3">{p.request_count_24h}</td>
                <td className="px-4 py-3">{p.error_rate_24h}%</td>
                <td className="px-4 py-3">
                  {p.avg_latency_ms !== null && p.avg_latency_ms !== undefined
                    ? `${p.avg_latency_ms} ms`
                    : "—"}
                </td>
                <td className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => void toggleProvider(p)}
                    className="rounded border border-slate-300 px-3 py-1 text-xs font-medium hover:bg-slate-100"
                  >
                    {p.is_enabled ? "Disable" : "Enable"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}
