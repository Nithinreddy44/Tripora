"use client";

import React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Compass, Lock, MapPin } from "lucide-react";
import { api } from "@/lib/api";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";

interface PublicProfile {
  id: string;
  full_name: string;
  avatar_url?: string | null;
  bio?: string | null;
  home_country_code?: string | null;
  posts: Array<{ id: string; title: string; post_type: string; body: string; likes_count: number }>;
  collections: Array<{ id: string; name: string; description?: string | null; items_count: number }>;
  shared_trips: Array<{ id: string; title: string; duration_days: number }>;
}

export default function PublicTravelerProfilePage() {
  const params = useParams<{ id: string }>();
  const { data, isLoading, isError } = useQuery({
    queryKey: ["public-profile", params.id],
    queryFn: () => api.get<PublicProfile>(`/users/public/${params.id}`),
  });

  return (
    <div className="flex min-h-screen flex-col bg-[#071411] text-[#F5F3EC]">
      <SiteHeader />
      <main id="main-content" className="flex-1 mx-auto w-full max-w-5xl px-4 py-12 space-y-8">
        {isLoading ? (
          <p className="text-sm text-[#A8B8B0]">Loading traveler profile...</p>
        ) : isError || !data ? (
          <div className="rounded-3xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-12 text-center space-y-3">
            <Lock className="mx-auto h-7 w-7 text-[#E9B86A]" aria-hidden="true" />
            <h1 className="font-heading text-2xl font-bold">Profile Private or Unavailable</h1>
            <p className="text-sm text-[#A8B8B0]">
              This traveler keeps their profile private. Only opted-in public profiles are visible.
            </p>
            <Link href="/community" className="inline-block text-xs font-semibold text-[#E9B86A] hover:underline">
              Back to Community Feed →
            </Link>
          </div>
        ) : (
          <>
            <section className="rounded-3xl border border-[#F5F3EC]/12 bg-[#102B26]/75 p-8 flex items-start gap-5">
              <div className="h-16 w-16 rounded-2xl border border-[#E9B86A]/40 bg-[#071411] overflow-hidden flex items-center justify-center shrink-0">
                {data.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={data.avatar_url} alt={data.full_name} className="h-full w-full object-cover" />
                ) : (
                  <span className="font-heading text-2xl font-bold text-[#E9B86A]">
                    {data.full_name.charAt(0).toUpperCase()}
                  </span>
                )}
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E9B86A]">
                  Public Traveler Profile
                </p>
                <h1 className="mt-1 font-heading text-3xl font-bold">{data.full_name}</h1>
                {data.home_country_code && (
                  <p className="mt-1 inline-flex items-center gap-1 text-xs text-[#A8B8B0]">
                    <MapPin className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
                    {data.home_country_code}
                  </p>
                )}
                {data.bio && <p className="mt-2 text-sm text-[#F5F3EC]/90 max-w-2xl">{data.bio}</p>}
              </div>
            </section>

            <section className="space-y-4">
              <h2 className="font-heading text-xl font-bold">Published Community Stories</h2>
              {data.posts.length === 0 ? (
                <p className="text-xs text-[#A8B8B0]">No public community stories yet.</p>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  {data.posts.map((p) => (
                    <article key={p.id} className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-5 space-y-2">
                      <span className="text-[10px] uppercase tracking-wider text-[#E9B86A]">
                        {p.post_type} · Unverified Community
                      </span>
                      <h3 className="font-semibold text-base text-[#F5F3EC]">{p.title}</h3>
                      <p className="text-xs text-[#A8B8B0] line-clamp-3">{p.body}</p>
                    </article>
                  ))}
                </div>
              )}
            </section>

            <div className="grid gap-6 md:grid-cols-2">
              <section className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-5 space-y-3">
                <h2 className="font-heading text-base font-bold flex items-center gap-2">
                  <Compass className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
                  Public Collections
                </h2>
                {data.collections.length === 0 ? (
                  <p className="text-xs text-[#A8B8B0]">No public collections shared.</p>
                ) : (
                  <ul className="space-y-2 text-xs">
                    {data.collections.map((c) => (
                      <li key={c.id} className="rounded-xl bg-[#102B26]/65 px-3 py-2">
                        <strong className="text-[#F5F3EC]">{c.name}</strong> ({c.items_count} places)
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-5 space-y-3">
                <h2 className="font-heading text-base font-bold">Shared Public Trips</h2>
                {data.shared_trips.length === 0 ? (
                  <p className="text-xs text-[#A8B8B0]">No public trips shared.</p>
                ) : (
                  <ul className="space-y-2 text-xs">
                    {data.shared_trips.map((t) => (
                      <li key={t.id} className="rounded-xl bg-[#102B26]/65 px-3 py-2">
                        <strong className="text-[#F5F3EC]">{t.title}</strong> ({t.duration_days} days)
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
