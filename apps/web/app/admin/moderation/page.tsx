"use client";

import React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { AdminShell } from "@/components/admin/AdminShell";

export default function AdminModerationPage() {
  const queryClient = useQueryClient();

  const { data: revData } = useQuery({
    queryKey: ["admin-reviews"],
    queryFn: () =>
      api.get<{
        reviews: Array<{
          id: string;
          rating: number;
          title: string;
          body: string;
          moderation_status: string;
        }>;
      }>("/admin/moderation/reviews"),
  });

  const { data: postData } = useQuery({
    queryKey: ["admin-posts"],
    queryFn: () =>
      api.get<{
        posts: Array<{
          id: string;
          post_type: string;
          title: string;
          body: string;
          visibility: string;
          moderation_status: string;
        }>;
      }>("/admin/moderation/posts"),
  });

  const { data: repData } = useQuery({
    queryKey: ["admin-reports"],
    queryFn: () =>
      api.get<{
        reports: Array<{
          id: string;
          target_type: string;
          reason: string;
          details?: string | null;
          status: string;
        }>;
      }>("/admin/moderation/reports"),
  });

  const updateReview = async (id: string, status: "approved" | "rejected" | "flagged") => {
    await api.patch(`/admin/moderation/reviews/${id}`, { status });
    await queryClient.invalidateQueries({ queryKey: ["admin-reviews"] });
  };

  const updatePost = async (id: string, status: "approved" | "rejected" | "flagged") => {
    await api.patch(`/admin/moderation/posts/${id}`, { status });
    await queryClient.invalidateQueries({ queryKey: ["admin-posts"] });
  };

  const resolveReport = async (id: string, status: "resolved" | "rejected") => {
    await api.patch(`/admin/moderation/reports/${id}`, {
      status,
      reason: status === "resolved" ? "Reviewed and resolved by moderator" : "Dismissed after review",
    });
    await queryClient.invalidateQueries({ queryKey: ["admin-reports"] });
  };

  return (
    <AdminShell
      title="Content Moderation"
      subtitle="Review community posts, traveler reviews, and reported content with full audit trails."
    >
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900">Traveler Reviews Queue</h2>
        {(revData?.reviews ?? []).length === 0 ? (
          <p className="text-sm text-slate-500">No reviews awaiting moderation.</p>
        ) : (
          <div className="space-y-3">
            {revData?.reviews.map((r) => (
              <div
                key={r.id}
                className="rounded-lg border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4"
              >
                <div>
                  <p className="font-semibold text-slate-900">
                    {r.title} ({r.rating}/5)
                  </p>
                  <p className="text-xs text-slate-600 mt-1">{r.body}</p>
                  <span className="mt-1 inline-block text-[11px] uppercase text-slate-500">
                    Status: {r.moderation_status}
                  </span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void updateReview(r.id, "approved")}
                    className="rounded bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => void updateReview(r.id, "flagged")}
                    className="rounded bg-amber-600 px-3 py-1.5 text-xs font-medium text-white"
                  >
                    Flag
                  </button>
                  <button
                    type="button"
                    onClick={() => void updateReview(r.id, "rejected")}
                    className="rounded bg-red-600 px-3 py-1.5 text-xs font-medium text-white"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900">Community Posts Moderation</h2>
        {(postData?.posts ?? []).length === 0 ? (
          <p className="text-sm text-slate-500">No community posts submitted yet.</p>
        ) : (
          <div className="space-y-3">
            {postData?.posts.map((p) => (
              <div
                key={p.id}
                className="rounded-lg border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4"
              >
                <div>
                  <p className="font-semibold text-slate-900">
                    {p.title}{" "}
                    <span className="text-xs font-normal text-slate-500">
                      ({p.post_type} · {p.visibility})
                    </span>
                  </p>
                  <p className="text-xs text-slate-600 mt-1 line-clamp-2">{p.body}</p>
                  <span className="mt-1 inline-block text-[11px] uppercase text-slate-500">
                    Moderation: {p.moderation_status}
                  </span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void updatePost(p.id, "approved")}
                    className="rounded bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => void updatePost(p.id, "flagged")}
                    className="rounded bg-amber-600 px-3 py-1.5 text-xs font-medium text-white"
                  >
                    Flag
                  </button>
                  <button
                    type="button"
                    onClick={() => void updatePost(p.id, "rejected")}
                    className="rounded bg-red-600 px-3 py-1.5 text-xs font-medium text-white"
                  >
                    Hide
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">User Reports</h2>
        {(repData?.reports ?? []).length === 0 ? (
          <p className="text-sm text-slate-500">No open reports.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {repData?.reports.map((rep) => (
              <li
                key={rep.id}
                className="rounded border border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <p className="font-medium text-slate-900">
                    {rep.target_type}: {rep.reason}{" "}
                    <span className="text-xs uppercase text-slate-500">({rep.status})</span>
                  </p>
                  {rep.details && <p className="text-xs text-slate-600">{rep.details}</p>}
                </div>
                {rep.status === "pending" && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void resolveReport(rep.id, "resolved")}
                      className="rounded bg-emerald-600 px-3 py-1 text-xs font-medium text-white"
                    >
                      Resolve
                    </button>
                    <button
                      type="button"
                      onClick={() => void resolveReport(rep.id, "rejected")}
                      className="rounded border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700"
                    >
                      Dismiss
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </AdminShell>
  );
}
