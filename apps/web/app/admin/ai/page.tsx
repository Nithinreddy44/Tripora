"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Database, RefreshCw, ShieldCheck, ToggleLeft, ToggleRight } from "lucide-react";
import { api } from "@/lib/api";
import { AdminShell } from "@/components/admin/AdminShell";

interface AIUsageData {
  total_requests: number;
  failed_requests: number;
  rate_limited_requests: number;
  total_tokens: number;
  estimated_cost_usd: number;
  avg_latency_ms: number;
  provider_config?: {
    provider: string;
    model: string;
    is_configured: boolean;
    ai_assistant_enabled: boolean;
    daily_user_limit: number;
    max_output_tokens: number;
  };
  knowledge_stats?: {
    total_chunks: number;
    destinations_covered: number;
  };
  recent_logs: Array<{
    id: string;
    provider: string;
    model: string;
    input_tokens: number;
    output_tokens: number;
    latency_ms: number;
    success: boolean;
    rate_limited?: boolean;
    created_at: string;
  }>;
}

export default function AdminAIMonitoringPage() {
  const queryClient = useQueryClient();
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey: ["admin-ai-usage"],
    queryFn: () => api.get<AIUsageData>("/admin/ai-usage"),
  });

  const handleToggleAI = async () => {
    const currentlyEnabled = data?.provider_config?.ai_assistant_enabled ?? true;
    setBusyAction("toggle");
    setActionMessage(null);
    try {
      await api.patch("/admin/settings/flags/ai_assistant_enabled", {
        is_enabled: !currentlyEnabled,
      });
      await queryClient.invalidateQueries({ queryKey: ["admin-ai-usage"] });
      setActionMessage(
        !currentlyEnabled ? "AI Travel Assistant enabled." : "AI Travel Assistant disabled."
      );
    } catch (err: unknown) {
      setActionMessage(err instanceof Error ? err.message : "Failed to toggle AI flag.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleReindexKnowledge = async () => {
    setBusyAction("ingest");
    setActionMessage(null);
    try {
      const res = await api.post<{
        indexed_chunks: number;
        skipped_duplicates: number;
        destinations_covered: number;
        attractions_covered: number;
      }>("/admin/ai/ingest", {});
      await queryClient.invalidateQueries({ queryKey: ["admin-ai-usage"] });
      setActionMessage(
        `Indexed ${res.indexed_chunks} chunks (${res.skipped_duplicates} unchanged duplicates skipped) across ${res.destinations_covered} destinations and ${res.attractions_covered} attractions.`
      );
    } catch (err: unknown) {
      setActionMessage(err instanceof Error ? err.message : "Failed to re-index knowledge base.");
    } finally {
      setBusyAction(null);
    }
  };

  const aiEnabled = data?.provider_config?.ai_assistant_enabled ?? true;

  return (
    <AdminShell
      title="AI Operations, RAG Index & Grounding"
      subtitle="Monitor provider status, token usage, rate limits, feature flags, and verified knowledge base ingestion."
    >
      {/* Provider Config & Knowledge Controls */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-700" aria-hidden="true" />
              <h2 className="font-semibold text-slate-900">Provider & Safety Controls</h2>
            </div>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleToggleAI()}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                aiEnabled
                  ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                  : "bg-red-50 text-red-800 border border-red-200"
              }`}
            >
              {aiEnabled ? (
                <ToggleRight className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              ) : (
                <ToggleLeft className="h-4 w-4 text-red-600" aria-hidden="true" />
              )}
              {aiEnabled ? "AI Enabled" : "AI Disabled"}
            </button>
          </div>
          <dl className="grid grid-cols-2 gap-3 text-xs text-slate-600">
            <div>
              <dt className="text-slate-400">Active Provider</dt>
              <dd className="font-medium text-slate-900">
                {data?.provider_config?.provider || "catalog-rag"} (
                {data?.provider_config?.is_configured ? "API Key Active" : "Fallback Mode"})
              </dd>
            </div>
            <div>
              <dt className="text-slate-400">Model</dt>
              <dd className="font-medium text-slate-900">
                {data?.provider_config?.model || "grounded-retrieval-v1"}
              </dd>
            </div>
            <div>
              <dt className="text-slate-400">Daily Limit / User</dt>
              <dd className="font-medium text-slate-900">
                {data?.provider_config?.daily_user_limit ?? 60} requests
              </dd>
            </div>
            <div>
              <dt className="text-slate-400">Max Output Tokens</dt>
              <dd className="font-medium text-slate-900">
                {data?.provider_config?.max_output_tokens ?? 1200}
              </dd>
            </div>
          </dl>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Database className="h-5 w-5 text-emerald-700" aria-hidden="true" />
              <h2 className="font-semibold text-slate-900">Verified RAG Knowledge Base</h2>
            </div>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleReindexKnowledge()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#102B26] px-3.5 py-2 text-xs font-semibold text-[#F5F3EC] hover:bg-[#1D7162] disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${busyAction === "ingest" ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              Re-index Verified Knowledge Base
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs text-slate-600">
            <div>
              <p className="text-slate-400">Indexed Verified Chunks</p>
              <p className="text-lg font-bold text-slate-900">
                {data?.knowledge_stats?.total_chunks ?? 0}
              </p>
            </div>
            <div>
              <p className="text-slate-400">Destinations Covered</p>
              <p className="text-lg font-bold text-slate-900">
                {data?.knowledge_stats?.destinations_covered ?? 0}
              </p>
            </div>
          </div>
          <p className="text-xs text-slate-500">
            Only published & verified destination and attraction records are ingested. Drafts and
            unverified records are excluded automatically.
          </p>
        </div>
      </div>

      {actionMessage && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
          {actionMessage}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
        {[
          { label: "Total AI Requests", value: data?.total_requests ?? 0 },
          { label: "Failed Requests", value: data?.failed_requests ?? 0 },
          { label: "Rate-Limited", value: data?.rate_limited_requests ?? 0 },
          { label: "Total Tokens", value: data?.total_tokens ?? 0 },
          { label: "Avg Latency", value: `${data?.avg_latency_ms ?? 0} ms` },
          { label: "Est. Cost (USD)", value: `$${data?.estimated_cost_usd ?? 0}` },
        ].map((card) => (
          <div key={card.label} className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs text-slate-500">{card.label}</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{card.value}</p>
          </div>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th scope="col" className="px-4 py-3">Provider</th>
              <th scope="col" className="px-4 py-3">Model</th>
              <th scope="col" className="px-4 py-3">Tokens (In/Out)</th>
              <th scope="col" className="px-4 py-3">Latency</th>
              <th scope="col" className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {(data?.recent_logs ?? []).map((log) => (
              <tr key={log.id} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-medium">{log.provider}</td>
                <td className="px-4 py-3 text-slate-600">{log.model}</td>
                <td className="px-4 py-3 text-slate-600">
                  {log.input_tokens} / {log.output_tokens}
                </td>
                <td className="px-4 py-3">{log.latency_ms} ms</td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      log.rate_limited
                        ? "bg-amber-50 text-amber-800"
                        : log.success
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-red-50 text-red-700"
                    }`}
                  >
                    {log.rate_limited ? "Rate Limited" : log.success ? "Success" : "Failed"}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}
