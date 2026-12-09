"use client";

import React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { AdminShell } from "@/components/admin/AdminShell";

export default function AdminSettingsPage() {
  const queryClient = useQueryClient();

  const { data: settingsData } = useQuery({
    queryKey: ["admin-settings"],
    queryFn: () =>
      api.get<{
        feature_flags: Array<{ key: string; description: string; is_enabled: boolean }>;
      }>("/admin/settings"),
  });

  const { data: auditData } = useQuery({
    queryKey: ["admin-audit-logs"],
    queryFn: () =>
      api.get<{
        logs: Array<{
          id: string;
          action: string;
          resource_type: string;
          resource_id?: string | null;
          created_at: string;
        }>;
      }>("/admin/audit-logs?limit=30"),
  });

  const toggleFlag = async (key: string, current: boolean) => {
    await api.patch(`/admin/settings/flags/${key}`, { is_enabled: !current });
    queryClient.invalidateQueries({ queryKey: ["admin-settings"] });
    queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
  };

  return (
    <AdminShell
      title="System Settings & Audit Trail"
      subtitle="Control platform feature flags and review immutable administrative audit logs."
    >
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900">Feature Flags</h2>
        <div className="divide-y divide-slate-200">
          {(settingsData?.feature_flags ?? []).map((f) => (
            <div key={f.key} className="py-3 flex items-center justify-between gap-4">
              <div>
                <p className="font-mono text-xs font-semibold text-slate-900">{f.key}</p>
                <p className="text-xs text-slate-500">{f.description}</p>
              </div>
              <button
                type="button"
                onClick={() => toggleFlag(f.key, f.is_enabled)}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold ${
                  f.is_enabled
                    ? "bg-emerald-600 text-white"
                    : "border border-slate-300 text-slate-700"
                }`}
              >
                {f.is_enabled ? "Enabled" : "Disabled"}
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">Recent Audit Events</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500 uppercase">
              <tr>
                <th scope="col" className="px-3 py-2">Action</th>
                <th scope="col" className="px-3 py-2">Resource</th>
                <th scope="col" className="px-3 py-2">Timestamp (UTC)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {(auditData?.logs ?? []).map((log) => (
                <tr key={log.id}>
                  <td className="px-3 py-2 font-mono font-medium text-slate-900">{log.action}</td>
                  <td className="px-3 py-2 text-slate-600">
                    {log.resource_type} {log.resource_id ? `(${log.resource_id.slice(0, 8)}…)` : ""}
                  </td>
                  <td className="px-3 py-2 text-slate-500">
                    {new Date(log.created_at).toISOString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </AdminShell>
  );
}
