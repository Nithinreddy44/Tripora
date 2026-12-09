"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck, CheckCircle2 } from "lucide-react";
import type { NotificationItem } from "@tripora/shared-types";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { Button } from "@/components/ui/Button";

interface NotificationPrefs {
  in_app_enabled: boolean;
  email_enabled: boolean;
  trip_updates: boolean;
  community_interactions: boolean;
  moderation_updates: boolean;
  security_alerts: boolean;
}

export default function NotificationsPage() {
  const { user, loading: authLoading } = useAuth();
  const queryClient = useQueryClient();
  const [unreadOnly, setUnreadOnly] = useState(false);

  const { data } = useQuery({
    queryKey: ["notifications-list", unreadOnly],
    queryFn: () =>
      api.get<{ total: number; unread_count: number; notifications: NotificationItem[] }>(
        `/notifications?unread_only=${unreadOnly}&limit=40`
      ),
    enabled: Boolean(user),
  });

  const { data: prefs } = useQuery({
    queryKey: ["notification-prefs"],
    queryFn: () => api.get<NotificationPrefs>("/notifications/preferences"),
    enabled: Boolean(user),
  });

  const toggleRead = async (item: NotificationItem) => {
    await api.patch(`/notifications/${item.id}`, { is_read: !item.is_read });
    await queryClient.invalidateQueries({ queryKey: ["notifications-list"] });
    await queryClient.invalidateQueries({ queryKey: ["my-notifications-summary"] });
  };

  const markAllRead = async () => {
    await api.post("/notifications/read-all", {});
    await queryClient.invalidateQueries({ queryKey: ["notifications-list"] });
    await queryClient.invalidateQueries({ queryKey: ["my-notifications-summary"] });
  };

  const updatePref = async (field: keyof NotificationPrefs, val: boolean) => {
    await api.patch("/notifications/preferences", { [field]: val });
    await queryClient.invalidateQueries({ queryKey: ["notification-prefs"] });
  };

  if (authLoading) {
    return <div className="p-12 text-center text-[#A8B8B0]">Loading notifications...</div>;
  }

  if (!user) {
    return (
      <div className="flex min-h-screen flex-col bg-[#071411] text-[#F5F3EC]">
        <SiteHeader />
        <main id="main-content" className="flex-1 mx-auto max-w-xl px-4 py-20 text-center space-y-4">
          <h1 className="text-2xl font-bold">Sign in to view notifications</h1>
          <Link
            href="/login?next=/notifications"
            className="inline-block rounded-full bg-[#E9B86A] px-6 py-2.5 text-sm font-semibold text-[#071411]"
          >
            Sign In
          </Link>
        </main>
        <SiteFooter />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#071411] text-[#F5F3EC]">
      <SiteHeader />
      <main id="main-content" className="flex-1 mx-auto w-full max-w-5xl px-4 py-10 space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E9B86A]">
              Alerts & Updates
            </p>
            <h1 className="mt-1 font-heading text-3xl font-bold">
              Notifications ({data?.unread_count ?? 0} unread)
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setUnreadOnly((v) => !v)}
              className={`rounded-xl border px-3.5 py-2 text-xs font-medium ${
                unreadOnly
                  ? "border-[#E9B86A] bg-[#102B26] text-[#E9B86A]"
                  : "border-[#F5F3EC]/15 text-[#A8B8B0]"
              }`}
            >
              {unreadOnly ? "Showing Unread" : "All Notifications"}
            </button>
            <Button type="button" size="sm" variant="secondary" onClick={() => void markAllRead()}>
              <CheckCheck className="h-4 w-4" aria-hidden="true" />
              Mark All Read
            </Button>
          </div>
        </div>

        <div className="grid gap-8 lg:grid-cols-12 items-start">
          <section className="lg:col-span-8 space-y-3">
            {(data?.notifications ?? []).length === 0 ? (
              <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-10 text-center space-y-2">
                <Bell className="mx-auto h-6 w-6 text-[#E9B86A]" aria-hidden="true" />
                <p className="text-sm text-[#A8B8B0]">You are all caught up.</p>
              </div>
            ) : (
              data?.notifications.map((n) => (
                <article
                  key={n.id}
                  className={`rounded-2xl border p-4 flex flex-wrap items-start justify-between gap-3 ${
                    n.is_read
                      ? "border-[#F5F3EC]/10 bg-[#0b1f1a]/65"
                      : "border-[#E9B86A]/45 bg-[#102B26]"
                  }`}
                >
                  <div className="space-y-1 flex-1">
                    <div className="flex items-center gap-2 text-[10px] uppercase tracking-wider text-[#E9B86A]">
                      <span>{n.kind.replace(/_/g, " ")}</span>
                      {!n.is_read && <span className="h-2 w-2 rounded-full bg-[#E9B86A]" />}
                    </div>
                    <h2 className="font-semibold text-sm text-[#F5F3EC]">{n.title}</h2>
                    <p className="text-xs text-[#A8B8B0]">{n.body}</p>
                    <p className="text-[10px] text-[#A8B8B0]/70">
                      {new Date(n.created_at).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {n.link_url && (
                      <Link
                        href={n.link_url}
                        className="rounded-lg border border-[#F5F3EC]/15 px-3 py-1.5 text-xs text-[#E9B86A] hover:border-[#E9B86A]"
                      >
                        Open
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => void toggleRead(n)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#F5F3EC]/15 px-2.5 py-1.5 text-xs text-[#A8B8B0] hover:text-[#F5F3EC]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {n.is_read ? "Mark Unread" : "Mark Read"}
                    </button>
                  </div>
                </article>
              ))
            )}
          </section>

          <aside className="lg:col-span-4 rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-5 space-y-4">
            <h2 className="font-heading text-base font-bold text-[#F5F3EC]">
              Notification Preferences
            </h2>
            {prefs && (
              <div className="space-y-2.5 text-xs text-[#F5F3EC]">
                {(
                  [
                    ["in_app_enabled", "In-app notifications"],
                    ["trip_updates", "Trip invitations & sharing activity"],
                    ["community_interactions", "Community post interactions"],
                    ["moderation_updates", "Review & report moderation updates"],
                    ["security_alerts", "Account security alerts"],
                    ["email_enabled", "Optional email delivery (when SMTP configured)"],
                  ] as Array<[keyof NotificationPrefs, string]>
                ).map(([field, label]) => (
                  <label key={field} className="flex items-center justify-between gap-2 rounded-lg bg-[#071411]/60 px-3 py-2">
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      checked={prefs[field]}
                      onChange={(e) => void updatePref(field, e.target.checked)}
                    />
                  </label>
                ))}
              </div>
            )}
          </aside>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
