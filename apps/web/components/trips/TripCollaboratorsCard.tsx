"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2, UserPlus, Users } from "lucide-react";
import { api } from "@/lib/api";

interface MembersPayload {
  viewer_role: "owner" | "editor" | "viewer";
  owner: { user_id: string; full_name: string };
  members: Array<{
    id: string;
    user_id: string;
    full_name: string;
    role: "editor" | "viewer";
    invitation_status: "pending" | "accepted" | "declined";
  }>;
}

export function TripCollaboratorsCard({ tripId }: { tripId: string }) {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"editor" | "viewer">("viewer");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const { data } = useQuery({
    queryKey: ["trip-members", tripId],
    queryFn: () => api.get<MembersPayload>(`/trips/${tripId}/members`),
  });

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await api.post(`/trips/${tripId}/members`, { email: email.trim(), role });
      setEmail("");
      await queryClient.invalidateQueries({ queryKey: ["trip-members", tripId] });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not invite collaborator.");
    } finally {
      setBusy(false);
    }
  };

  const handleRoleChange = async (memberId: string, nextRole: "editor" | "viewer") => {
    await api.patch(`/trips/${tripId}/members/${memberId}`, { role: nextRole });
    await queryClient.invalidateQueries({ queryKey: ["trip-members", tripId] });
  };

  const handleRemove = async (memberId: string) => {
    await api.delete(`/trips/${tripId}/members/${memberId}`);
    await queryClient.invalidateQueries({ queryKey: ["trip-members", tripId] });
  };

  const isOwner = data?.viewer_role === "owner";

  return (
    <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="inline-flex items-center gap-2 font-semibold text-sm text-[#F5F3EC]">
          <Users className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
          Collaborators
        </h2>
        <span className="text-[11px] uppercase tracking-wider text-[#A8B8B0]">
          Role: {data?.viewer_role || "owner"}
        </span>
      </div>

      {data && (
        <p className="text-xs text-[#A8B8B0]">
          Owner: <strong className="text-[#F5F3EC]">{data.owner.full_name}</strong>
        </p>
      )}

      {(data?.members?.length ?? 0) > 0 && (
        <ul className="space-y-2 text-xs">
          {data?.members.map((m) => (
            <li
              key={m.id}
              className="flex items-center justify-between gap-2 rounded-lg bg-[#071411]/70 px-3 py-2"
            >
              <div className="min-w-0">
                <p className="truncate font-medium text-[#F5F3EC]">{m.full_name}</p>
                <p className="text-[10px] text-[#A8B8B0] capitalize">{m.invitation_status}</p>
              </div>
              {isOwner ? (
                <div className="flex items-center gap-1.5">
                  <select
                    aria-label={`Role for ${m.full_name}`}
                    value={m.role}
                    onChange={(e) =>
                      void handleRoleChange(m.id, e.target.value as "editor" | "viewer")
                    }
                    className="rounded border border-[#F5F3EC]/15 bg-[#0b1f1a] px-1.5 py-0.5 text-[11px] text-[#F5F3EC]"
                  >
                    <option value="viewer">Viewer</option>
                    <option value="editor">Editor</option>
                  </select>
                  <button
                    type="button"
                    aria-label={`Remove ${m.full_name}`}
                    onClick={() => void handleRemove(m.id)}
                    className="p-1 text-[#A8B8B0] hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <span className="capitalize text-[#E9B86A]">{m.role}</span>
              )}
            </li>
          ))}
        </ul>
      )}

      {isOwner && (
        <form onSubmit={handleInvite} className="space-y-2 pt-1">
          <div className="flex gap-1.5 text-xs">
            <input
              type="email"
              required
              placeholder="Invite traveler email..."
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="flex-1 rounded-lg border border-[#F5F3EC]/15 bg-[#071411] px-2.5 py-1.5 text-[#F5F3EC]"
            />
            <select
              aria-label="Collaborator role"
              value={role}
              onChange={(e) => setRole(e.target.value as "editor" | "viewer")}
              className="rounded-lg border border-[#F5F3EC]/15 bg-[#071411] px-2 py-1.5 text-[#F5F3EC]"
            >
              <option value="viewer">Viewer</option>
              <option value="editor">Editor</option>
            </select>
          </div>
          {error && <p className="text-[11px] text-red-400">{error}</p>}
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E9B86A]/45 px-3 py-1.5 text-xs font-medium text-[#E9B86A] hover:bg-[#102B26]"
          >
            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
            Invite Collaborator
          </button>
        </form>
      )}
    </div>
  );
}
