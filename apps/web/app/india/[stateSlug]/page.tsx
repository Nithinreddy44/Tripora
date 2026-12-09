import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Compass, MapPin, ShieldCheck } from "lucide-react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";

const SERVER_API =
  process.env.INTERNAL_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://127.0.0.1:8000/api/v1";

interface StateDetailPayload {
  state: {
    id: string;
    slug: string;
    name: string;
    region_type: string;
    iso_code?: string | null;
    local_name?: string | null;
    capital?: string | null;
  };
  coverage_note: string;
  districts: Array<{ id: string; slug: string; name: string }>;
  destinations: Array<{
    id: string;
    slug: string;
    name: string;
    tagline?: string | null;
    best_season: string;
  }>;
  attractions: Array<{
    id: string;
    slug: string;
    name: string;
    category_name: string;
    description: string;
    opening_hours_notes: string;
    entry_fee_notes: string;
    verification_status: string;
  }>;
  circuits: Array<{
    slug: string;
    name: string;
    summary: string;
    stops: string[];
  }>;
}

async function fetchStateDetail(slug: string): Promise<StateDetailPayload | null> {
  try {
    const res = await fetch(`${SERVER_API}/india/states/${encodeURIComponent(slug)}`, {
      cache: "no-store",
    });
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ stateSlug: string }>;
}): Promise<Metadata> {
  const { stateSlug } = await params;
  const data = await fetchStateDetail(stateSlug);
  if (!data) return { title: "State Directory Not Found" };
  return {
    title: `${data.state.name} Tourism Directory — Districts & Attractions`,
    description: data.coverage_note,
  };
}

export default async function IndiaStatePage({
  params,
}: {
  params: Promise<{ stateSlug: string }>;
}) {
  const { stateSlug } = await params;
  const data = await fetchStateDetail(stateSlug);
  if (!data) notFound();

  return (
    <div className="flex min-h-screen flex-col bg-[#071411] text-[#F5F3EC]">
      <SiteHeader />
      <main id="main-content" tabIndex={-1} className="flex-1 mx-auto w-full max-w-[1360px] px-4 py-10 sm:px-6 lg:px-8 space-y-10">
        <div>
          <Link
            href="/india"
            className="inline-flex items-center gap-1.5 text-xs text-[#E9B86A] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Explore India
          </Link>
          <div className="mt-4 space-y-2">
            <span className="text-xs font-semibold uppercase tracking-widest text-[#E9B86A]">
              {data.state.region_type.replace(/_/g, " ")} · {data.state.iso_code}
            </span>
            <h1 className="font-heading text-3xl sm:text-5xl font-bold">
              {data.state.name}
              {data.state.local_name ? (
                <span className="ml-3 text-xl font-normal text-[#A8B8B0]">
                  ({data.state.local_name})
                </span>
              ) : null}
            </h1>
            <p className="text-sm text-[#A8B8B0]">
              Capital: {data.state.capital || "Information not currently verified"} ·{" "}
              {data.coverage_note}
            </p>
          </div>
        </div>

        {/* Districts */}
        <section className="space-y-3">
          <h2 className="font-heading text-lg font-bold">
            Indexed Districts ({data.districts.length})
          </h2>
          <div className="flex flex-wrap gap-2">
            {data.districts.map((d) => (
              <span
                key={d.id}
                className="inline-flex items-center gap-1 rounded-full border border-[#F5F3EC]/15 bg-[#0b1f1a] px-3.5 py-1.5 text-xs text-[#F5F3EC]"
              >
                <MapPin className="h-3 w-3 text-[#E9B86A]" aria-hidden="true" />
                {d.name}
              </span>
            ))}
          </div>
        </section>

        {/* Destinations */}
        <section className="space-y-4">
          <h2 className="font-heading text-xl font-bold">
            Destinations in {data.state.name} ({data.destinations.length})
          </h2>
          {data.destinations.length === 0 ? (
            <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-6 text-sm text-[#A8B8B0]">
              Destination enrichment for {data.state.name} is in progress. Use{" "}
              <Link href="/assistant" className="text-[#E9B86A] underline">
                Tripora AI
              </Link>{" "}
              or{" "}
              <Link href="/travel" className="text-[#E9B86A] underline">
                Travel Hub
              </Link>{" "}
              to plan routes.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {data.destinations.map((dest) => (
                <Link
                  key={dest.id}
                  href={`/destinations/${dest.slug}`}
                  className="rounded-2xl border border-[#F5F3EC]/12 bg-[#102B26]/65 p-5 space-y-2 hover:border-[#E9B86A]/55"
                >
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#E9B86A]">
                    <Compass className="h-3 w-3" /> {dest.best_season}
                  </span>
                  <h3 className="font-heading text-lg font-bold text-[#F5F3EC]">{dest.name}</h3>
                  {dest.tagline && <p className="text-xs text-[#A8B8B0]">{dest.tagline}</p>}
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Attractions */}
        {data.attractions.length > 0 && (
          <section className="space-y-4">
            <h2 className="font-heading text-xl font-bold">
              Published Attractions ({data.attractions.length})
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              {data.attractions.map((a) => (
                <article
                  key={a.id}
                  className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold uppercase text-[#E9B86A]">{a.category_name}</span>
                    <span className="inline-flex items-center gap-1 text-emerald-300">
                      <ShieldCheck className="h-3 w-3" /> {a.verification_status}
                    </span>
                  </div>
                  <h3 className="font-heading text-base font-bold">{a.name}</h3>
                  <p className="text-xs text-[#A8B8B0] leading-relaxed">{a.description}</p>
                  <p className="text-[11px] text-[#A8B8B0]">
                    Hours: {a.opening_hours_notes} · Entry: {a.entry_fee_notes}
                  </p>
                </article>
              ))}
            </div>
          </section>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
