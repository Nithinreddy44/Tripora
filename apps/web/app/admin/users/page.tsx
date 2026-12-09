"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { AdminShell } from "@/components/admin/AdminShell";

interface AdminUserRow {
  id: string;
  email: string;
  full_name: string;
  roles: string[];
  is_active: boolean;
  is_verified: boolean;
  is_suspended: boolean;
  created_at: string;
}

export default function AdminUsersPage() {
  const queryClient = useQueryClient();
  const [q, setQ] = useState("");

  const { data } = useQuery({
    queryKey: ["admin-users", q],
    queryFn: () =>
      api.get<{ users: AdminUserRow[] }>(`/admin/users?q=${encodeURIComponent(q)}`),
  });

  const users = data?.users ?? [];

  const toggleSuspend = async (u: AdminUserRow) => {
    if (u.is_suspended) {
      await api.patch(`/admin/users/${u.id}/restore`);
    } else {
      await api.patch(`/admin/users/${u.id}/suspend?reason=Admin+action`);
    }
    queryClient.invalidateQueries({ queryKey: ["admin-users"] });
  };

  return (
    <AdminShell
      title="User & Role Management"
      subtitle="Search accounts, review roles, and enforce suspension controls."
    >
      <input
        type="search"
        aria-label="Search users by email or name"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search users..."
        className="w-full sm:w-80 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm"
      />

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th scope="col" className="px-4 py-3">User</th>
              <th scope="col" className="px-4 py-3">Roles</th>
              <th scope="col" className="px-4 py-3">Status</th>
              <th scope="col" className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {users.map((u) => (
              <tr key={u.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <p className="font-medium text-slate-900">{u.full_name || "Traveler"}</p>
                  <p className="text-xs text-slate-500">{u.email}</p>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1">
                    {u.roles.map((r) => (
                      <span
                        key={r}
                        className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700"
                      >
                        {r}
                      </span>
                    ))}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      u.is_suspended
                        ? "bg-red-50 text-red-700"
                        : "bg-emerald-50 text-emerald-700"
                    }`}
                  >
                    {u.is_suspended ? "Suspended" : "Active"}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => toggleSuspend(u)}
                    className="rounded border border-slate-300 px-3 py-1 text-xs font-medium hover:bg-slate-100"
                  >
                    {u.is_suspended ? "Restore" : "Suspend"}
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
