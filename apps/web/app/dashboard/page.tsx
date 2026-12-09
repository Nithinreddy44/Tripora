"use client";

import React from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  Bell,
  Bookmark,
  BookMarked,
  Calendar,
  Compass,
  FolderHeart,
  MailCheck,
  MapPin,
  Plus,
  Settings,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import type { DestinationSummary, NotificationItem, TripDetail } from "@tripora/shared-types";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useLocale } from "@/lib/locale-context";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { DestinationMap } from "@/components/maps/DestinationMap";
import { Button } from "@/components/ui/Button";

interface DashboardOverview {
  metrics: {
    total_trips: number;
    upcoming_trips: number;
    completed_trips: number;
    saved_destinations: number;
    favorite_attractions: number;
    shared_trips: number;
    collections_count: number;
    unread_notifications: number;
    community_posts_count: number;
    ai_conversations_count: number;
  };
  upcoming_trip?: {
    id: string;
    title: string;
    status: string;
    start_date?: string | null;
    duration_days: number;
    travelers_count: number;
  } | null;
}

interface ActivityResponse {
  tracking_enabled: boolean;
  activities: Array<{
    id: string;
    activity_type: string;
    entity_type: string;
    entity_slug?: string | null;
    title: string;
    created_at: string;
  }>;
}

interface SavedPlaceRow {
  id: string;
  note?: string | null;
  destination?: DestinationSummary | null;
}

export default function CustomerDashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const { formatMoney } = useLocale();
  const queryClient = useQueryClient();

  const { data: overview } = useQuery({
    queryKey: ["dashboard-overview"],
    queryFn: () => api.get<DashboardOverview>("/dashboard/overview"),
    enabled: Boolean(user),
  });

  const { data: activityData } = useQuery({
    queryKey: ["dashboard-activity"],
    queryFn: () => api.get<ActivityResponse>("/dashboard/activity"),
    enabled: Boolean(user),
  });

  const { data: trips = [], isLoading: tripsLoading } = useQuery({
    queryKey: ["my-trips"],
    queryFn: () => api.get<TripDetail[]>("/trips"),
    enabled: Boolean(user),
  });

  const { data: saved = [] } = useQuery({
    queryKey: ["saved-places"],
    queryFn: () => api.get<SavedPlaceRow[]>("/saved"),
    enabled: Boolean(user),
  });

  const { data: notifRes } = useQuery({
    queryKey: ["my-notifications-summary"],
    queryFn: () =>
      api.get<{ unread_count: number; notifications: NotificationItem[] }>("/notifications?limit=6"),
    enabled: Boolean(user),
  });

  const handleClearActivity = async () => {
    await api.delete("/dashboard/activity");
    await queryClient.invalidateQueries({ queryKey: ["dashboard-activity"] });
  };

  const handleDeleteTrip = async (id: string) => {
    await api.delete(`/trips/${id}`);
    await queryClient.invalidateQueries({ queryKey: ["my-trips"] });
    await queryClient.invalidateQueries({ queryKey: ["dashboard-overview"] });
  };

  if (authLoading) {
    return (
      <div className="flex min-h-screen flex-col bg-[#071411]">
        <SiteHeader />
        <main id="main-content" className="flex-1 p-12 text-center text-[#A8B8B0]">
          Loading your dashboard...
        </main>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen flex-col bg-[#071411]">
        <SiteHeader />
        <main id="main-content" tabIndex={-1} className="flex-1 mx-auto max-w-xl px-4 py-20 text-center">
          <h1 className="font-heading text-3xl font-bold text-[#F5F3EC]">
            Sign in to view your travel dashboard
          </h1>
          <p className="mt-3 text-sm text-[#A8B8B0]">
            Access saved destinations, upcoming itineraries, collections, and community stories.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              href="/login?next=/dashboard"
              className="rounded-full bg-[#E9B86A] px-6 py-3 text-sm font-semibold text-[#071411]"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="rounded-full border border-[#F5F3EC]/20 px-6 py-3 text-sm font-medium text-[#F5F3EC]"
            >
              Create Account
            </Link>
          </div>
        </main>
        <SiteFooter />
      </div>
    );
  }

  const m = overview?.metrics;

  return (
    <div className="flex min-h-screen flex-col bg-[#071411]">
      <SiteHeader />
      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 mx-auto w-full max-w-[1360px] px-4 py-10 sm:px-6 lg:px-8 space-y-8"
      >
        {/* Welcome Hero */}
        <section className="rounded-3xl border border-[#F5F3EC]/12 bg-gradient-to-br from-[#102B26] to-[#0b1f1a] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="h-14 w-14 rounded-2xl bg-[#1D7162] border border-[#E9B86A]/40 overflow-hidden flex items-center justify-center shrink-0">
              {user.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={user.avatar_url} alt={user.full_name} className="h-full w-full object-cover" />
              ) : (
                <span className="font-heading text-xl font-bold text-[#F5F3EC]">
                  {user.full_name.charAt(0).toUpperCase()}
                </span>
              )}
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E9B86A]">
                Personal Travel Dashboard
              </p>
              <h1 className="mt-1 font-heading text-2xl sm:text-3xl font-bold text-[#F5F3EC]">
                Welcome back, {user.full_name}
              </h1>
              <p className="mt-1 text-xs text-[#A8B8B0]">
                {m?.total_trips ?? trips.length} trips · {m?.saved_destinations ?? 0} saved destinations ·{" "}
                {m?.collections_count ?? 0} custom collections
              </p>
              {!user.is_verified && (
                <Link
                  href="/verify-email"
                  className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-950/35 px-3 py-1 text-xs font-medium text-amber-200 hover:border-amber-300"
                >
                  <MailCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Verify your email address
                </Link>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Link href="/plan-trip">
              <Button size="sm">
                <Plus className="h-4 w-4" aria-hidden="true" />
                Plan New Trip
              </Button>
            </Link>
            <Link href="/explore">
              <Button variant="secondary" size="sm">
                <Compass className="h-4 w-4" aria-hidden="true" />
                Explore Destinations
              </Button>
            </Link>
            <Link href="/assistant">
              <Button variant="secondary" size="sm">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Open Tripora AI
              </Button>
            </Link>
            <Link href="/dashboard/saved">
              <Button variant="secondary" size="sm">
                <FolderHeart className="h-4 w-4" aria-hidden="true" />
                Saved & Collections
              </Button>
            </Link>
            <Link href="/my-bookings">
              <Button variant="secondary" size="sm">
                <BookMarked className="h-4 w-4" aria-hidden="true" />
                Bookings & Receipts
              </Button>
            </Link>
            <Link href="/profile">
              <Button variant="secondary" size="sm">
                <Settings className="h-4 w-4" aria-hidden="true" />
                Preferences
              </Button>
            </Link>
          </div>
        </section>

        {/* Next Upcoming Trip Highlight */}
        {overview?.upcoming_trip && (
          <section className="rounded-2xl border border-[#E9B86A]/35 bg-[#102B26]/75 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-0.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#E9B86A]">
                Upcoming Itinerary Spotlight · {overview.upcoming_trip.status}
              </span>
              <h2 className="font-heading text-lg font-bold text-[#F5F3EC]">
                {overview.upcoming_trip.title}
              </h2>
              <p className="text-xs text-[#A8B8B0]">
                {overview.upcoming_trip.duration_days} days · {overview.upcoming_trip.travelers_count}{" "}
                travelers
                {overview.upcoming_trip.start_date ? ` · Starts ${overview.upcoming_trip.start_date}` : ""}
              </p>
            </div>
            <Link
              href={`/trips/${overview.upcoming_trip.id}`}
              className="rounded-full bg-[#E9B86A] px-5 py-2 text-xs font-semibold text-[#071411]"
            >
              Open Itinerary →
            </Link>
          </section>
        )}

        {/* 6 Real Database KPIs */}
        <section className="grid gap-4 grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
          {[
            { label: "Total Trips", value: m?.total_trips ?? trips.length },
            { label: "Upcoming", value: m?.upcoming_trips ?? 0 },
            { label: "Completed", value: m?.completed_trips ?? 0 },
            { label: "Saved Places", value: m?.saved_destinations ?? 0 },
            { label: "Favorites", value: m?.favorite_attractions ?? 0 },
            { label: "Shared Trips", value: m?.shared_trips ?? 0 },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl border border-[#F5F3EC]/10 bg-[#102B26]/60 p-4"
            >
              <p className="text-[11px] uppercase tracking-wider text-[#A8B8B0]">{stat.label}</p>
              <p className="mt-1 font-heading text-2xl font-bold text-[#F5F3EC]">{stat.value}</p>
            </div>
          ))}
        </section>

        {/* My Travel Universe — Real Saved & Planned Destinations Map */}
        {saved.some((s) => s.destination) && (
          <section className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-heading text-base font-bold text-[#F5F3EC]">
                  My Travel Universe Map
                </h2>
                <p className="text-xs text-[#A7B7B0]">
                  Plotting only your real saved destinations from Tripora&apos;s catalog (zero fabricated travel history).
                </p>
              </div>
              <Link href="/explore/map" className="text-xs text-[#E9B86A] hover:underline">
                Open Global Map →
              </Link>
            </div>
            <DestinationMap
              centerLat={saved.find((s) => s.destination)?.destination?.latitude ?? 20}
              centerLon={saved.find((s) => s.destination)?.destination?.longitude ?? 78}
              zoom={2}
              heightClass="h-[260px]"
              markers={saved
                .filter((s) => s.destination)
                .map((s) => ({
                  id: s.destination!.id,
                  name: s.destination!.name,
                  latitude: s.destination!.latitude,
                  longitude: s.destination!.longitude,
                  subtitle: `${s.destination!.country_name} · Saved Destination`,
                }))}
            />
          </section>
        )}

        <div className="grid gap-8 lg:grid-cols-3">
          {/* Trips List */}
          <section className="lg:col-span-2 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-xl font-bold text-[#F5F3EC]">Recent Trips</h2>
              <div className="flex items-center gap-3 text-xs">
                <Link href="/dashboard/trips" className="font-semibold text-[#E9B86A] hover:underline">
                  Manage All Trips →
                </Link>
                <Link href="/community" className="inline-flex items-center gap-1 text-[#A8B8B0] hover:text-[#F5F3EC]">
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  Community
                </Link>
              </div>
            </div>

            {tripsLoading ? (
              <div className="rounded-2xl border border-[#F5F3EC]/10 bg-[#102B26]/40 p-8 text-sm text-[#A8B8B0]">
                Loading itineraries...
              </div>
            ) : trips.length === 0 ? (
              <div className="rounded-2xl border border-[#F5F3EC]/10 bg-[#102B26]/40 p-8 text-center">
                <p className="text-sm text-[#A8B8B0]">
                  No itineraries yet. Build your first route from verified attractions.
                </p>
                <Link
                  href="/plan-trip"
                  className="mt-4 inline-block rounded-full bg-[#E9B86A] px-5 py-2 text-xs font-semibold text-[#071411]"
                >
                  Create Itinerary
                </Link>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {trips.slice(0, 6).map((trip) => (
                  <div
                    key={trip.id}
                    className="rounded-2xl border border-[#F5F3EC]/12 bg-[#102B26]/70 p-5 flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center justify-between text-xs text-[#E9B86A]">
                        <span className="uppercase tracking-wider">{trip.destination_name}</span>
                        <span className="rounded-full bg-[#071411] px-2.5 py-0.5 text-[11px] capitalize">
                          {trip.status}
                        </span>
                      </div>
                      <h3 className="mt-2 font-heading text-lg font-semibold text-[#F5F3EC]">
                        {trip.title}
                      </h3>
                      <p className="mt-1 flex items-center gap-2 text-xs text-[#A8B8B0]">
                        <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                        {trip.duration_days} days · {trip.travelers_count} travelers ·{" "}
                        {formatMoney(Number(trip.estimated_total_usd || 0))}
                      </p>
                    </div>

                    <div className="flex items-center justify-between border-t border-[#F5F3EC]/10 pt-3 text-xs">
                      <Link
                        href={`/trips/${trip.id}`}
                        className="font-semibold text-[#E9B86A] hover:underline"
                      >
                        Open Editor →
                      </Link>
                      <button
                        type="button"
                        onClick={() => void handleDeleteTrip(trip.id)}
                        className="inline-flex items-center gap-1 text-[#A8B8B0] hover:text-red-400"
                        aria-label={`Delete ${trip.title}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Right Sidebar: Saved Places, Activity & Notifications */}
          <aside className="space-y-6">
            <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#102B26]/65 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-base font-bold text-[#F5F3EC] flex items-center gap-2">
                  <Bookmark className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
                  Saved Places ({saved.length})
                </h2>
                <Link href="/dashboard/saved" className="text-xs font-semibold text-[#E9B86A] hover:underline">
                  Organize →
                </Link>
              </div>
              {saved.length === 0 ? (
                <p className="text-xs text-[#A8B8B0]">
                  Bookmark destinations & attractions to organize custom collections.
                </p>
              ) : (
                <ul className="space-y-2">
                  {saved.slice(0, 4).map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between rounded-xl bg-[#071411]/60 px-3 py-2 text-xs"
                    >
                      <span className="text-[#F5F3EC] inline-flex items-center gap-1.5 truncate">
                        <MapPin className="h-3.5 w-3.5 text-[#E9B86A] shrink-0" aria-hidden="true" />
                        {item.destination?.name || "Saved Attraction"}
                      </span>
                      <Link href="/dashboard/saved" className="text-[#E9B86A] hover:underline shrink-0">
                        View
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#102B26]/65 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-base font-bold text-[#F5F3EC] flex items-center gap-2">
                  <Activity className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
                  Recent Activity
                </h2>
                {(activityData?.activities?.length ?? 0) > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleClearActivity()}
                    className="text-[11px] text-[#A8B8B0] hover:text-red-300"
                  >
                    Clear History
                  </button>
                )}
              </div>
              {!activityData?.tracking_enabled ? (
                <p className="text-xs text-[#A8B8B0]">Activity tracking is paused in your preferences.</p>
              ) : (activityData?.activities?.length ?? 0) === 0 ? (
                <p className="text-xs text-[#A8B8B0]">No recent activity recorded yet.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {activityData?.activities.slice(0, 5).map((act) => (
                    <li key={act.id} className="rounded-lg bg-[#071411]/55 px-3 py-2 text-[#F5F3EC]/85">
                      {act.title}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#102B26]/65 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-base font-bold text-[#F5F3EC] flex items-center gap-2">
                  <Bell className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
                  Notifications ({notifRes?.unread_count ?? 0} unread)
                </h2>
                <Link href="/notifications" className="text-xs font-semibold text-[#E9B86A] hover:underline">
                  Manage →
                </Link>
              </div>
              {(notifRes?.notifications?.length ?? 0) === 0 ? (
                <p className="text-xs text-[#A8B8B0]">No recent notifications.</p>
              ) : (
                <ul className="space-y-2">
                  {notifRes?.notifications.slice(0, 4).map((n) => (
                    <li key={n.id} className="rounded-xl bg-[#071411]/60 p-3 text-xs">
                      <p className="font-medium text-[#F5F3EC]">{n.title}</p>
                      <p className="text-[#A8B8B0] mt-0.5 line-clamp-2">{n.body}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
