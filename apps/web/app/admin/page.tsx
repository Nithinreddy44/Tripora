"use client";

import React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { api } from "@/lib/api";
import { AdminShell } from "@/components/admin/AdminShell";
import { DestinationMap } from "@/components/maps/DestinationMap";

interface OverviewData {
  metrics: {
    total_users: number;
    active_users: number;
    total_destinations: number;
    verified_destinations: number;
    total_attractions: number;
    total_trips: number;
    ai_requests: number;
    api_requests_24h: number;
    pending_reviews: number;
    pending_reports: number;
  };
  destination_popularity: Array<{
    name: string;
    country: string;
    views: number;
    latitude: number;
    longitude: number;
  }>;
}

export default function AdminOverviewPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-overview"],
    queryFn: () => api.get<OverviewData>("/admin/overview"),
  });

  const { data: analytics } = useQuery({
    queryKey: ["admin-analytics"],
    queryFn: () =>
      api.get<{
        trips_count: number;
        avg_trip_duration_days: number;
        budget_distribution: Array<{ tier: string; count: number }>;
      }>("/admin/analytics"),
  });

  return (
    <AdminShell
      title="TRIPORA CONTROL CENTER"
      subtitle="Everything happening across your global travel platform."
    >
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="h-24 rounded-xl bg-slate-200 animate-pulse" />
          ))}
        </div>
      ) : error || !data ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
          Could not load administrative metrics. Confirm your session permissions.
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { href: "/admin/financials", title: "Financials & Refunds", desc: "Orders, gateway reconciliation & refunds" },
              { href: "/admin/moderation", title: "Moderation Queue", desc: "Community posts & user reports" },
              { href: "/admin/providers", title: "API & Booking Providers", desc: "Rate limits, credentials & latency" },
              { href: "/admin/settings", title: "Flags & Audit Logs", desc: "Feature toggles & security trail" },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-xl border border-slate-200 bg-white p-4 hover:border-slate-400 transition-colors"
              >
                <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                <p className="mt-0.5 text-xs text-slate-500">{item.desc}</p>
              </Link>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              { label: "Total Users", value: data.metrics.total_users },
              { label: "Verified Destinations", value: `${data.metrics.verified_destinations}/${data.metrics.total_destinations}` },
              { label: "Total Attractions", value: data.metrics.total_attractions },
              { label: "Trips Created", value: data.metrics.total_trips },
              { label: "AI & API Calls (24h)", value: `${data.metrics.ai_requests} / ${data.metrics.api_requests_24h}` },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
                <p className="mt-1.5 text-2xl font-bold text-slate-900">{kpi.value}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <section className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-sm font-semibold text-slate-900 mb-4">
                Destination Popularity (Views)
              </h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.destination_popularity}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#475569" }} />
                    <YAxis tick={{ fontSize: 12, fill: "#475569" }} allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="views" fill="#1D7162" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-sm font-semibold text-slate-900 mb-4">
                Trip Budget Tier Distribution (Avg {analytics?.avg_trip_duration_days ?? 0} days)
              </h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics?.budget_distribution ?? []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="tier" tick={{ fontSize: 12, fill: "#475569" }} />
                    <YAxis tick={{ fontSize: 12, fill: "#475569" }} allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#173B55" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                Aggregated Global Destination Coverage (Privacy-Safe)
              </h2>
              <span className="text-xs text-slate-500">
                Pending reviews: {data.metrics.pending_reviews} · Reports: {data.metrics.pending_reports}
              </span>
            </div>
            <DestinationMap
              centerLat={20}
              centerLon={60}
              zoom={1.8}
              heightClass="h-[320px]"
              markers={data.destination_popularity.map((d) => ({
                id: d.name,
                name: d.name,
                latitude: d.latitude,
                longitude: d.longitude,
                subtitle: `${d.country} · ${d.views} views`,
              }))}
            />
          </section>
        </>
      )}
    </AdminShell>
  );
}
