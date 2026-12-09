import Link from "next/link";
import { Compass, Database, Globe2, ShieldCheck, Sparkles, Users } from "lucide-react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";

export const metadata = {
  title: "About Tripora — Grounded Global Travel Intelligence",
  description:
    "Learn how Tripora combines verified destination records, live Open-Meteo weather, MapLibre maps, and moderated traveler reviews.",
};

const PILLARS = [
  {
    icon: Database,
    title: "Verified Geographic & Transit Data",
    body: "Every destination profile pairs curated regional guides with structured air, rail, and road connectivity, seasonal climate windows, and realistic daily budget ranges.",
  },
  {
    icon: Globe2,
    title: "Open-Meteo Weather & MapLibre Atlas",
    body: "Live 7-day forecasts from Open-Meteo and interactive MapLibre vector maps ensure you plan around real geography and current conditions—never invented travel times.",
  },
  {
    icon: Sparkles,
    title: "Citation-Grounded AI Companion",
    body: "Tripora Intelligence retrieves evidence directly from Tripora's verified destination and attraction database before answering, and displays explicit sources on every reply.",
  },
  {
    icon: ShieldCheck,
    title: "Moderated Reviews & Transparent Commerce",
    body: "Traveler reviews and uploaded photos pass moderation queues before joining public feeds. Partner links are clearly labeled, and ads never appear inside AI conversations.",
  },
];

export default function AboutPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#071411] text-[#F5F3EC]">
      <SiteHeader />
      <main id="main-content" tabIndex={-1} className="flex-1 mx-auto w-full max-w-5xl px-4 py-14 sm:px-6 lg:px-8 space-y-12">
        <section className="space-y-4 max-w-3xl">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-[#E9B86A]">
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            About Tripora
          </span>
          <h1 className="font-heading text-3xl sm:text-5xl font-bold leading-tight">
            Travel Discovery Grounded in Real Geography
          </h1>
          <p className="text-base text-[#A8B8B0] leading-relaxed">
            Tripora was built to replace generic, hallucinated travel listicles with trustworthy
            destination intelligence. From coastal temple towns in Tamil Nadu to alpine passes and
            cultural capitals worldwide, we unite verified attractions, live weather, multilingual
            support, and shareable itineraries in one fast platform.
          </p>
        </section>

        <section className="grid gap-5 md:grid-cols-2">
          {PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <article
                key={pillar.title}
                className="rounded-3xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-6 space-y-2.5"
              >
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#102B26] text-[#E9B86A]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 className="font-heading text-lg font-bold text-[#F5F3EC]">{pillar.title}</h2>
                <p className="text-sm leading-relaxed text-[#A8B8B0]">{pillar.body}</p>
              </article>
            );
          })}
        </section>

        <section className="rounded-3xl border border-[#F5F3EC]/12 bg-[#102B26]/65 p-7 space-y-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#E9B86A]">
            <Users className="h-4 w-4" aria-hidden="true" />
            Editorial &amp; Sustainability Disclosure
          </div>
          <p className="text-sm text-[#F5F3EC]/90 leading-relaxed">
            Tripora is free to browse and plan. We sustain operations through{" "}
            <Link href="/pricing" className="text-[#E9B86A] underline">
              Tripora Premium
            </Link>{" "}
            memberships and clearly marked affiliate partner links on stays, flights, and
            activities. Commercial partnerships never alter attraction rankings or AI travel
            guidance.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/explore"
              className="rounded-full bg-[#E9B86A] px-5 py-2.5 text-sm font-semibold text-[#071411] hover:bg-[#f0c67e]"
            >
              Explore Destinations
            </Link>
            <Link
              href="/plan-trip"
              className="rounded-full border border-[#F5F3EC]/25 px-5 py-2.5 text-sm font-semibold text-[#F5F3EC] hover:border-[#E9B86A]"
            >
              Open Trip Planner
            </Link>
            <Link
              href="/pricing"
              className="rounded-full border border-[#F5F3EC]/25 px-5 py-2.5 text-sm font-semibold text-[#F5F3EC] hover:border-[#E9B86A]"
            >
              View Pricing
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
