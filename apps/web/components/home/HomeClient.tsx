"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  Bus,
  Calendar,
  ChevronDown,
  Clock,
  Compass,
  Navigation,
  Plane,
  Play,
  Send,
  Train,
} from "lucide-react";
import type { DestinationSummary } from "@tripora/shared-types";
import { api } from "@/lib/api";
import { useLocale } from "@/lib/locale-context";
import { JourneyPortalGlobe } from "@/components/three/JourneyPortalGlobe";
import { DestinationCard } from "@/components/ui/DestinationCard";
import { ExperienceCard } from "@/components/ui/ExperienceCard";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { DestinationSearchBar } from "@/components/search/DestinationSearchBar";

gsap.registerPlugin(ScrollTrigger);

const TRAVEL_STYLES = [
  { slug: "beaches", title: "Beaches", subtitle: "Coral sandbars & coves", image: "/images/destinations/goa.jpg" },
  { slug: "adventure", title: "Mountains & Adventure", subtitle: "Alpine passes & ridges", image: "/images/destinations/interlaken.jpg" },
  { slug: "culture", title: "Culture", subtitle: "Living traditions & markets", image: "/images/destinations/jaipur.png" },
  { slug: "heritage", title: "History", subtitle: "Fortresses & ancient stone", image: "/images/destinations/hampi.jpg" },
  { slug: "spiritual", title: "Spiritual", subtitle: "Sacred corridors & shrines", image: "/images/destinations/varanasi.jpg" },
  { slug: "nature", title: "Nature", subtitle: "Forests, valleys & tea hills", image: "/images/destinations/munnar.jpg" },
  { slug: "beaches", title: "Coasts & Islands", subtitle: "Cliffside coves & island temples", image: "/images/destinations/bali.jpg" },
  { slug: "culture", title: "Food & Experiences", subtitle: "Regional thalis & street stalls", image: "/images/destinations/streetfood.jpg" },
];

const FEATURED_EXPERIENCES = [
  {
    title: "Dawn Walk at Ramanathaswamy & Agnitheertham",
    location: "Rameswaram, India",
    duration: "3h morning",
    description: "Explore 1,212 carved granite temple pillars and calm Bay of Bengal sunrise waters.",
    imageUrl: "/images/destinations/rameswaram.png",
    href: "/destinations/rameswaram-india",
  },
  {
    title: "Amber Fort Ramparts & Heritage Bazaars",
    location: "Jaipur, India",
    duration: "Half day",
    description: "Cross hilltop Rajput stone gates before wandering craft lanes in the Pink City.",
    imageUrl: "/images/destinations/jaipur.png",
    href: "/destinations/jaipur-india",
  },
  {
    title: "Arashiyama Bamboo & Fushimi Inari Trails",
    location: "Kyoto, Japan",
    duration: "Full day",
    description: "Follow quiet cedar pathways and vermilion torii gates linked by JR commuter rail.",
    imageUrl: "/images/destinations/kyoto.png",
    href: "/destinations/kyoto-japan",
  },
  {
    title: "Sentiero degli Dei Cliffside Footpath",
    location: "Amalfi Coast, Italy",
    duration: "4h hike",
    description: "High Mediterranean ridge views linking terraced hillside villages above Positano.",
    imageUrl: "/images/destinations/amalfi.png",
    href: "/destinations/amalfi-coast-italy",
  },
];

const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Discover your destination",
    desc: "Explore the 3D globe or filter 17 global destinations by continent, season, and travel style.",
  },
  {
    step: "02",
    title: "Build your personalized itinerary",
    desc: "Combine verified attractions, transit times, and transparent daily budget estimates.",
  },
  {
    step: "03",
    title: "Explore with confidence",
    desc: "Check flight, train, and bus hubs, live Open-Meteo forecasts, and interactive MapLibre pins.",
  },
];

const SAMPLE_ITINERARY_DAYS = [
  {
    day: 1,
    label: "Day 1 · Sacred Corridors & Dawn Coast",
    stops: [
      {
        time: "06:15 AM",
        title: "Agnitheertham Sunrise Shoreline",
        duration: "45 min",
        transit: "Walk 5 min",
        note: "Calm morning light overlooking the Bay of Bengal before temple entry.",
      },
      {
        time: "07:30 AM",
        title: "Sri Arulmigu Ramanathaswamy Temple",
        duration: "2h 30m",
        transit: "Auto 12 min",
        note: "Walk the 1,212 carved granite pillar corridors and sacred theerthams.",
      },
      {
        time: "04:00 PM",
        title: "Dr. A.P.J. Abdul Kalam National Memorial",
        duration: "1h 15m",
        transit: "Auto 15 min",
        note: "Aerospace galleries and peaceful island memorial gardens.",
      },
    ],
  },
  {
    day: 2,
    label: "Day 2 · Land's End & Sea Bridges",
    stops: [
      {
        time: "06:45 AM",
        title: "Dhanushkodi & Arichal Munai",
        duration: "2h 00m",
        transit: "Cab 35 min",
        note: "Stand at the sandbar tip where the Gulf of Mannar meets the Bay of Bengal.",
      },
      {
        time: "11:00 AM",
        title: "Gandhamadhana Parvatham",
        duration: "45 min",
        transit: "Cab 20 min",
        note: "Panoramic 360° viewpoint across Pamban Island and lagoons.",
      },
      {
        time: "04:45 PM",
        title: "Pamban Sea Bridge Golden Hour",
        duration: "45 min",
        transit: "Cab 15 min",
        note: "Sunset vista along the sea-crossing engineering span.",
      },
    ],
  },
];

const TRAVEL_STORIES = [
  {
    tag: "Adventure · Rafting",
    title: "Rishikesh Rapids",
    subtitle: "Grade III–IV Ganga rafting & Tapovan",
    image: "/images/destinations/rishikesh.jpg",
    href: "/destinations/rishikesh-india",
  },
  {
    tag: "Alpine · Snow",
    title: "Manali & Solang",
    subtitle: "Paragliding ridges & Atal Tunnel",
    image: "/images/destinations/manali.jpg",
    href: "/destinations/manali-india",
  },
  {
    tag: "Island · Scuba",
    title: "Andaman Reefs",
    subtitle: "Swaraj Dweep coral lagoons",
    image: "/images/destinations/andaman.jpg",
    href: "/destinations/andaman-havelock-india",
  },
  {
    tag: "Water Sports · Hills",
    title: "Vizag & Araku",
    subtitle: "Rushikonda surf & Borra Caves",
    image: "/images/destinations/araku.jpg",
    href: "/destinations/araku-vizag-india",
  },
  {
    tag: "Sacred · Hills",
    title: "Tirupati Seven Hills",
    subtitle: "Tirumala shrine & Talakona Falls",
    image: "/images/destinations/tirupati.jpg",
    href: "/destinations/tirupati-india",
  },
];

const SPOT_FILTERS = [
  { id: "popular", label: "Popular" },
  { id: "india", label: "India" },
  { id: "adventure", label: "Adventure & Sports" },
  { id: "beaches", label: "Beaches & Islands" },
  { id: "spiritual", label: "Spiritual & Heritage" },
] as const;

function getHomeQuickDates(): { dep: string; ret: string } {
  const now = new Date();
  const d1 = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const d2 = new Date(d1.getFullYear(), d1.getMonth(), d1.getDate() + 4);
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return { dep: fmt(d1), ret: fmt(d2) };
}

export function HomeClient({
  initialDestinations,
}: {
  initialDestinations: DestinationSummary[];
}) {
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement>(null);
  const { formatMoney, t } = useLocale();
  const quickDates = useMemo(() => getHomeQuickDates(), []);

  const { data: destinations = initialDestinations } = useQuery({
    queryKey: ["home-destinations"],
    queryFn: () => api.get<DestinationSummary[]>("/destinations?featured=true&limit=24"),
    initialData: initialDestinations.length > 0 ? initialDestinations : undefined,
    staleTime: 60_000,
  });

  const [selectedDest, setSelectedDest] = useState<DestinationSummary | null>(
    () => initialDestinations[0] ?? null
  );
  const [globeZoom, setGlobeZoom] = useState<
    "earth" | "continent" | "country" | "region" | "destination"
  >("earth");
  const [previewDay, setPreviewDay] = useState(0);
  const [spotFilter, setSpotFilter] = useState<(typeof SPOT_FILTERS)[number]["id"]>("popular");

  // Dynamic Quick-Trip Search Widget
  const [quickMode, setQuickMode] = useState<"all" | "trains" | "stays" | "flights">("all");
  const [quickOrigin, setQuickOrigin] = useState("Hyderabad, Telangana");
  const [quickDestSlug, setQuickDestSlug] = useState(
    () => initialDestinations[0]?.slug || "rameswaram-india"
  );
  const [quickDep, setQuickDep] = useState(quickDates.dep);
  const [quickRet, setQuickRet] = useState(quickDates.ret);

  useEffect(() => {
    if (destinations.length > 0 && !selectedDest) {
      setSelectedDest(destinations[0]);
      setQuickDestSlug(destinations[0].slug);
    }
  }, [destinations, selectedDest]);

  const filteredSpots = useMemo(() => {
    if (spotFilter === "popular") return destinations.slice(0, 8);
    if (spotFilter === "india") {
      return destinations
        .filter((d) => d.country_name.toLowerCase().includes("india"))
        .slice(0, 8);
    }
    if (spotFilter === "adventure") {
      return initialDestinations
        .filter((d) => {
          const styles = (d.travel_styles || []).join(" ").toLowerCase();
          return styles.includes("adventure") || styles.includes("nature");
        })
        .slice(0, 8);
    }
    if (spotFilter === "beaches") {
      return initialDestinations
        .filter((d) => {
          const styles = (d.travel_styles || []).join(" ").toLowerCase();
          return styles.includes("beach") || styles.includes("coast");
        })
        .slice(0, 8);
    }
    return initialDestinations
      .filter((d) => {
        const styles = (d.travel_styles || []).join(" ").toLowerCase();
        return styles.includes("spiritual") || styles.includes("heritage");
      })
      .slice(0, 8);
  }, [initialDestinations, spotFilter]);

  // Interactive AI Planner Preview state (connects to real /api/v1/assistant/chat)
  const [aiPrompt, setAiPrompt] = useState(
    "Plan a 3-day trip with heritage, nature, and local food"
  );
  const [aiReply, setAiReply] = useState<string | null>(null);
  const [aiModeLabel, setAiModeLabel] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  useEffect(() => {
    if (initialDestinations.length > 0 && !selectedDest) {
      setSelectedDest(initialDestinations[0]);
    }
  }, [initialDestinations, selectedDest]);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;

    const lenis = new Lenis({ duration: 1.1, smoothWheel: true });
    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    };
    rafId = requestAnimationFrame(raf);

    const ctx = gsap.context(() => {
      gsap.utils.toArray<HTMLElement>(".story-reveal").forEach((el) => {
        gsap.fromTo(
          el,
          { opacity: 0, y: 24 },
          {
            opacity: 1,
            y: 0,
            duration: 0.7,
            ease: "power3.out",
            scrollTrigger: {
              trigger: el,
              start: "top 86%",
              once: true,
            },
          }
        );
      });

      gsap.to(".spotlight-parallax", {
        yPercent: 10,
        ease: "none",
        scrollTrigger: {
          trigger: ".spotlight-section",
          start: "top bottom",
          end: "bottom top",
          scrub: true,
        },
      });
    }, rootRef);

    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
      ctx.revert();
    };
  }, []);

  const handleAiPreview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim() || aiLoading) return;
    setAiLoading(true);
    try {
      const res = await api.post<{
        answer: string;
        llm_configured: boolean;
        provider: string;
      }>("/assistant/chat", {
        destination_slug: selectedDest?.slug || initialDestinations[0]?.slug,
        message: aiPrompt.trim(),
      });
      setAiReply(res.answer);
      setAiModeLabel(
        res.llm_configured
          ? `Connected LLM (${res.provider})`
          : "Catalog RAG Preview (External LLM unconfigured)"
      );
    } catch {
      setAiReply("Backend assistant unavailable right now. Start the FastAPI server to test live grounded replies.");
      setAiModeLabel("Offline Preview");
    } finally {
      setAiLoading(false);
    }
  };

  const spotlightDest = selectedDest ?? initialDestinations[0] ?? null;

  return (
    <div ref={rootRef} className="bg-[#071411] text-[#F5F3EC]">
      {/* 1. HERO + TRIPORA JOURNEY PORTAL */}
      <section className="relative overflow-hidden pt-8 pb-16 sm:pt-12 sm:pb-20">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_75%_40%,rgba(29,113,98,0.16),transparent_60%)]"
        />

        <div className="relative mx-auto w-full max-w-[1360px] px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-8 lg:gap-10 lg:grid-cols-12">
            <div className="min-w-0 w-full lg:col-span-6 space-y-6 z-10">
              <div className="space-y-4">
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#E9B86A]">
                  {t("heroEyebrow")}
                </p>

                <h1 className="font-heading text-4xl font-extrabold tracking-tight text-[#F5F3EC] sm:text-5xl lg:text-6xl leading-[1.06]">
                  {t("heroTitlePrefix")}{" "}
                  <span className="font-editorial italic font-semibold text-[#E9B86A]">
                    {t("heroTitleAccent")}
                  </span>
                </h1>

                <p className="max-w-lg text-base text-[#A8B8B0] leading-relaxed">
                  {t("heroSubtitle")}
                </p>
              </div>

              <div className="max-w-xl">
                <DestinationSearchBar />
              </div>

              {/* Signature Tripora Journey Portal Breadcrumb */}
              <div className="rounded-xl border border-[#F5F3EC]/12 bg-[#0b1c18]/80 p-3.5 max-w-xl">
                <p className="text-[11px] uppercase tracking-[0.16em] text-[#A8B8B0] mb-2">
                  Tripora Journey Portal
                </p>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDest(initialDestinations[0] ?? null);
                      setGlobeZoom("earth");
                    }}
                    className={`cursor-pointer transition-colors ${
                      globeZoom === "earth" ? "font-semibold text-[#E9B86A]" : "text-[#A8B8B0] hover:text-[#F5F3EC]"
                    }`}
                  >
                    Earth
                  </button>
                  <span aria-hidden="true" className="text-[#A8B8B0]/50">→</span>
                  <button
                    type="button"
                    onClick={() => {
                      const asiaDest = initialDestinations.find((d) => d.country_name === "India" || d.country_name === "Japan");
                      if (asiaDest) setSelectedDest(asiaDest);
                      setGlobeZoom("continent");
                    }}
                    className={`cursor-pointer transition-colors ${
                      globeZoom === "continent" ? "font-semibold text-[#E9B86A]" : "text-[#A8B8B0] hover:text-[#F5F3EC]"
                    }`}
                  >
                    {(() => {
                      const c = (spotlightDest?.country_name || "").toLowerCase();
                      if (c.includes("italy") || c.includes("france") || c.includes("switzerland")) return "Europe";
                      if (c.includes("egypt") || c.includes("south africa")) return "Africa";
                      if (c.includes("united states")) return "North America";
                      if (c.includes("peru")) return "South America";
                      if (c.includes("new zealand")) return "Oceania";
                      return "Asia";
                    })()}
                  </button>
                  <span aria-hidden="true" className="text-[#A8B8B0]/50">→</span>
                  <button
                    type="button"
                    onClick={() => {
                      if (spotlightDest) setSelectedDest(spotlightDest);
                      setGlobeZoom("country");
                    }}
                    className={`cursor-pointer transition-colors ${
                      globeZoom === "country" ? "font-semibold text-[#E9B86A]" : "text-[#A8B8B0] hover:text-[#F5F3EC]"
                    }`}
                  >
                    {spotlightDest?.country_name || "Global"}
                  </button>
                  <span aria-hidden="true" className="text-[#A8B8B0]/50">→</span>
                  <button
                    type="button"
                    onClick={() => {
                      if (spotlightDest) setSelectedDest(spotlightDest);
                      setGlobeZoom("region");
                    }}
                    className={`cursor-pointer transition-colors ${
                      globeZoom === "region" ? "font-semibold text-[#E9B86A]" : "text-[#A8B8B0] hover:text-[#F5F3EC]"
                    }`}
                  >
                    {spotlightDest?.region_name || spotlightDest?.country_name || "Region"}
                  </button>
                  <span aria-hidden="true" className="text-[#A8B86A]">→</span>
                  {spotlightDest && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDest(spotlightDest);
                        setGlobeZoom("destination");
                      }}
                      className={`font-semibold cursor-pointer ${
                        selectedDest?.slug === spotlightDest.slug
                          ? "text-[#E9B86A] underline underline-offset-4"
                          : "text-[#F5F3EC] hover:text-[#E9B86A]"
                      }`}
                    >
                      {spotlightDest.name}
                    </button>
                  )}
                  <span aria-hidden="true" className="text-[#A8B8B0]/50">→</span>
                  <Link
                    href={`/destinations/${spotlightDest?.slug || ""}`}
                    className="font-medium text-[#E9B86A] hover:underline"
                  >
                    Explore Destination
                  </Link>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <Link
                  href="/explore"
                  className="inline-flex items-center gap-2 rounded-lg bg-[#1D7162] px-5 py-2.5 text-sm font-semibold text-[#F5F3EC] hover:bg-[#238876]"
                >
                  {t("explore")}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/plan-trip"
                  className="inline-flex items-center gap-2 rounded-lg border border-[#F5F3EC]/20 px-5 py-2.5 text-sm font-medium text-[#F5F3EC] hover:border-[#E9B86A]"
                >
                  {t("planMyTrip")}
                </Link>
              </div>
            </div>

            <div className="min-w-0 w-full lg:col-span-6">
              <JourneyPortalGlobe
                destinations={destinations}
                selected={selectedDest}
                onSelect={(d) => {
                  setSelectedDest(d);
                  setGlobeZoom("destination");
                }}
                zoomLevel={globeZoom}
                onChangeZoom={setGlobeZoom}
              />
            </div>
          </div>
        </div>
      </section>

      {/* 2. FEATURED DESTINATION EDITORIAL SPOTLIGHT */}
      {spotlightDest && (
        <section className="spotlight-section relative overflow-hidden border-t border-[#F5F3EC]/10 py-16 sm:py-24">
          <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8">
            <div className="relative overflow-hidden rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] min-h-[460px] flex items-end">
              {spotlightDest.hero_image_url && (
                <div className="spotlight-parallax absolute -top-10 inset-x-0 -bottom-10">
                  <Image
                    src={spotlightDest.hero_image_url}
                    alt={`${spotlightDest.name}, ${spotlightDest.country_name}`}
                    fill
                    sizes="100vw"
                    className="object-cover"
                  />
                </div>
              )}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#071411] via-[#071411]/65 to-[#071411]/20"
              />

              <div className="tripora-hero-overlay relative z-10 w-full p-6 sm:p-10 lg:p-12 grid gap-8 lg:grid-cols-12 items-end">
                <div className="lg:col-span-7 space-y-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E9B86A]">
                    Featured Destination · {spotlightDest.region_name || spotlightDest.country_name}, {spotlightDest.country_name}
                  </p>
                  <h2 className="font-heading text-3xl sm:text-5xl font-bold text-[#F5F3EC] leading-tight">
                    {spotlightDest.name}:{" "}
                    <span className="font-editorial italic font-normal text-[#E9B86A]">
                      {spotlightDest.tagline || "curated places, routes & local insights."}
                    </span>
                  </h2>
                  <p className="max-w-2xl text-sm sm:text-base text-[#F5F3EC]/85 leading-relaxed">
                    {spotlightDest.summary}
                  </p>
                  <div className="pt-2 flex flex-wrap gap-3">
                    <Link
                      href={`/destinations/${spotlightDest.slug}`}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#E9B86A] px-5 py-2.5 text-sm font-semibold text-[#071411] hover:bg-[#f0c67e]"
                    >
                      Explore Destination
                      <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                    <Link
                      href={`/plan-trip?destination=${spotlightDest.slug}`}
                      className="inline-flex items-center gap-2 rounded-lg border border-[#F5F3EC]/25 bg-[#071411]/70 px-5 py-2.5 text-sm font-medium text-[#F5F3EC] backdrop-blur-md hover:border-[#E9B86A]"
                    >
                      Plan {spotlightDest.recommended_days_min || 2}-Day Route
                    </Link>
                  </div>
                </div>

                <dl className="lg:col-span-5 grid grid-cols-3 border border-[#F5F3EC]/15 rounded-xl bg-[#071411]/80 backdrop-blur-md divide-x divide-[#F5F3EC]/12">
                  <div className="p-4">
                    <dt className="text-[11px] text-[#A8B8B0]">Best season</dt>
                    <dd className="text-sm sm:text-base font-bold text-[#E9B86A] mt-1 line-clamp-2">
                      {spotlightDest.best_season || "Year-round"}
                    </dd>
                  </div>
                  <div className="p-4">
                    <dt className="text-[11px] text-[#A8B8B0]">Ideal stay</dt>
                    <dd className="text-xl font-bold text-[#F5F3EC] mt-1">
                      {spotlightDest.recommended_days_min}–{spotlightDest.recommended_days_max}d
                    </dd>
                  </div>
                  <div className="p-4">
                    <dt className="text-[11px] text-[#A8B8B0]">Est. daily</dt>
                    <dd className="text-xl font-bold text-[#F5F3EC] mt-1">
                      {formatMoney(spotlightDest.estimated_daily_budget_usd)}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 3. TRENDING DESTINATIONS — IVORY EDITORIAL SURFACE */}
      <section
        id="destinations"
        className="story-reveal tripora-ivory-surface border-t border-[#102B26]/10 bg-[#F5F3EC] text-[#071411] py-16 sm:py-24"
      >
        <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#1D7162]">
                {t("trendingDestinations")}
              </p>
              <h2 className="mt-2 font-heading text-3xl sm:text-4xl font-extrabold tracking-tight text-[#071411]">
                WHERE WILL YOUR NEXT STORY BEGIN?
              </h2>
              <p className="mt-2 max-w-2xl text-sm text-[#475569]">
                Explore verified destinations across Asia, Europe, Africa, the Americas, and Oceania.
              </p>
            </div>
            <Link
              href="/explore"
              className="inline-flex items-center gap-2 rounded-full bg-[#102B26] px-4 py-2 text-xs font-semibold text-[#F5F3EC] hover:bg-[#1D7162]"
            >
              Browse all {initialDestinations.length}+ destinations
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {/* Floating Quick-Trip Search Bar (Trains, Stays, Flights, Full Trip) */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const qs = new URLSearchParams({
                destination: quickDestSlug,
                origin: quickOrigin,
                departureDate: quickDep,
                returnDate: quickRet,
              });
              if (quickMode === "stays") {
                router.push(`/stays?destination=${encodeURIComponent(quickDestSlug)}`);
                return;
              }
              if (quickMode === "flights") {
                router.push(`/flights`);
                return;
              }
              router.push(`/travel?${qs.toString()}`);
            }}
            className="rounded-2xl border border-[#102B26]/12 bg-white p-4 sm:p-5 shadow-[0_14px_34px_-18px_rgba(16,43,38,0.22)] space-y-3.5"
          >
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: "all", label: "Complete Trip", icon: Compass },
                  { id: "trains", label: "Trains & Buses", icon: Train },
                  { id: "stays", label: "Hostels & Stays", icon: Building2 },
                  { id: "flights", label: "Flights", icon: Plane },
                ] as const
              ).map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setQuickMode(m.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      quickMode === m.id
                        ? "bg-[#102B26] text-[#F5F3EC]"
                        : "bg-[#F5F3EC] text-[#3D524A] hover:text-[#071411]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    {m.label}
                  </button>
                );
              })}
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end">
              <label className="block space-y-1 text-[11px] font-medium text-[#475569]">
                <span>From City</span>
                <input
                  type="text"
                  value={quickOrigin}
                  onChange={(e) => setQuickOrigin(e.target.value)}
                  className="w-full rounded-xl border border-[#102B26]/15 bg-[#F5F3EC] px-3 py-2 text-sm text-[#071411]"
                  placeholder="Hyderabad, Telangana"
                />
              </label>

              <label className="block space-y-1 text-[11px] font-medium text-[#475569]">
                <span>Destination</span>
                <div className="relative">
                  <select
                    value={quickDestSlug}
                    onChange={(e) => setQuickDestSlug(e.target.value)}
                    className="h-10 w-full appearance-none rounded-xl border border-[#102B26]/15 bg-[#F5F3EC] pl-3 pr-9 text-sm text-[#071411] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E9B86A]/60 cursor-pointer"
                  >
                    {destinations.length === 0 ? (
                      <option value="rameswaram-india">Loading destinations...</option>
                    ) : (
                      destinations.map((d) => (
                        <option key={d.slug} value={d.slug}>
                          {d.name}, {d.country_name}
                        </option>
                      ))
                    )}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#475569]" aria-hidden="true" />
                </div>
              </label>

              <label className="block space-y-1 text-[11px] font-medium text-[#475569]">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3 w-3" /> Depart
                </span>
                <input
                  type="date"
                  value={quickDep}
                  onChange={(e) => setQuickDep(e.target.value)}
                  className="w-full rounded-xl border border-[#102B26]/15 bg-[#F5F3EC] px-3 py-2 text-sm text-[#071411]"
                />
              </label>

              <label className="block space-y-1 text-[11px] font-medium text-[#475569]">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3 w-3" /> Return
                </span>
                <input
                  type="date"
                  value={quickRet}
                  onChange={(e) => setQuickRet(e.target.value)}
                  className="w-full rounded-xl border border-[#102B26]/15 bg-[#F5F3EC] px-3 py-2 text-sm text-[#071411]"
                />
              </label>

              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#E9B86A] px-5 py-2.5 text-sm font-semibold text-[#071411] hover:bg-[#f0c67e] cursor-pointer"
              >
                <Bus className="h-4 w-4" aria-hidden="true" />
                Search Journey
              </button>
            </div>
          </form>

          {/* Travelers Spot Interactive Filter Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Travelers Spot categories">
              {SPOT_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  role="tab"
                  aria-selected={spotFilter === f.id}
                  onClick={() => setSpotFilter(f.id)}
                  className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    spotFilter === f.id
                      ? "bg-[#1D7162] text-[#FFFFFF]"
                      : "border border-[#102B26]/15 bg-white text-[#3D524A] hover:border-[#1D7162]"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <span className="text-xs text-[#475569]">
              Showing {filteredSpots.length} verified spots
            </span>
          </div>

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {filteredSpots.map((dest) => (
              <DestinationCard key={dest.id} destination={dest} tone="ivory" />
            ))}
          </div>
        </div>
      </section>

      {/* 4. EXPLORE BY TRAVEL STYLE (8 CATEGORIES) */}
      <section className="story-reveal border-t border-[#F5F3EC]/10 bg-[#0b1c18] py-16 sm:py-24">
        <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 space-y-10">
          <SectionHeading
            eyebrow={t("exploreByStyle")}
            title="Choose how you want to travel"
            subtitle="Filter destinations across eight curated travel themes."
          />

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {TRAVEL_STYLES.map((style) => (
              <Link
                key={style.title}
                href={`/explore?style=${style.slug}`}
                className="group relative aspect-[16/10] overflow-hidden rounded-xl border border-[#F5F3EC]/12 bg-[#0c1e1a]"
              >
                <Image
                  src={style.image}
                  alt={style.title}
                  fill
                  sizes="(max-width: 768px) 100vw, 25vw"
                  className="object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#071411] via-[#071411]/45 to-transparent"
                />
                <div className="tripora-hero-overlay absolute bottom-4 left-4 right-4">
                  <p className="font-editorial italic text-xs text-[#E9B86A]">{style.subtitle}</p>
                  <h3 className="text-base font-bold text-[#F5F3EC] mt-0.5 flex items-center justify-between">
                    <span>{style.title}</span>
                    <ArrowUpRight className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
                  </h3>
                </div>
              </Link>
            ))}
          </div>

          {/* Vertical Travel Stories & Adventure Reels Strip */}
          <div className="pt-6 space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-[#E9B86A]">
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  Travel Stories &amp; Reels
                </p>
                <h3 className="mt-1 font-heading text-xl sm:text-2xl font-bold text-[#F5F3EC]">
                  India&apos;s Top Tourist &amp; Adventure Spots
                </h3>
              </div>
              <Link href="/india" className="text-xs font-semibold text-[#E9B86A] hover:underline">
                Explore All 28 States &amp; 8 UTs →
              </Link>
            </div>

            <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
              {TRAVEL_STORIES.map((story) => (
                <Link
                  key={story.title}
                  href={story.href}
                  className="group relative aspect-[3/4] overflow-hidden rounded-2xl border border-[#F5F3EC]/12 bg-[#071411]"
                >
                  <Image
                    src={story.image}
                    alt={story.title}
                    fill
                    sizes="(max-width: 768px) 50vw, 20vw"
                    className="object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#071411] via-[#071411]/35 to-transparent"
                  />
                  <div className="tripora-hero-overlay absolute inset-x-0 bottom-0 p-4 space-y-1">
                    <span className="inline-block rounded-full bg-[#E9B86A] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#071411]">
                      {story.tag}
                    </span>
                    <h4 className="font-heading text-base font-bold text-[#F5F3EC]">
                      {story.title}
                    </h4>
                    <p className="text-[11px] text-[#CBD8D2] line-clamp-2">{story.subtitle}</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 5. FEATURED EXPERIENCES */}
      <section className="story-reveal border-t border-[#F5F3EC]/10 py-16 sm:py-24">
        <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 space-y-10">
          <SectionHeading
            eyebrow="Featured Experiences"
            title="Curated moments worth the journey"
            subtitle="Signature walks, heritage monuments, and coastal routes from our verified catalog."
          />

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURED_EXPERIENCES.map((exp) => (
              <ExperienceCard key={exp.title} {...exp} />
            ))}
          </div>
        </div>
      </section>

      {/* 6. HOW TRIPORA WORKS (3 STEPS) + LIVE ROUTE PREVIEW */}
      <section className="story-reveal border-t border-[#F5F3EC]/10 bg-[#0b1c18] py-16 sm:py-24">
        <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 space-y-14">
          <div className="grid gap-6 md:grid-cols-3">
            {HOW_IT_WORKS.map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-[#F5F3EC]/12 bg-[#071411] p-6 space-y-2.5"
              >
                <span className="font-mono text-xs font-semibold text-[#E9B86A]">
                  STEP {item.step}
                </span>
                <h3 className="text-lg font-bold text-[#F5F3EC]">{item.title}</h3>
                <p className="text-sm text-[#A8B8B0] leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-10 lg:grid-cols-12 items-start">
            {/* AI Travel Planner Preview */}
            <div className="lg:col-span-5 space-y-5">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E9B86A]">
                AI Travel Planner Preview
              </p>
              <h2 className="font-heading text-3xl font-bold text-[#F5F3EC]">
                Ask Tripora AI.{" "}
                <span className="font-editorial italic font-normal text-[#E9B86A]">
                  Grounded in real records.
                </span>
              </h2>
              <p className="text-sm text-[#A8B8B0] leading-relaxed">
                Test a live grounded travel query below. Answers draw strictly from verified
                destination and attraction data.
              </p>

              <form onSubmit={handleAiPreview} className="space-y-3">
                <label htmlFor="home-ai-prompt" className="visually-hidden">
                  Ask Tripora AI a travel question
                </label>
                <div className="flex gap-2">
                  <input
                    id="home-ai-prompt"
                    type="text"
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    className="flex-1 rounded-lg border border-[#F5F3EC]/18 bg-[#071411] px-3.5 py-2.5 text-sm text-[#F5F3EC]"
                  />
                  <button
                    type="submit"
                    disabled={aiLoading}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#E9B86A] px-4 py-2.5 text-sm font-semibold text-[#071411] hover:bg-[#f0c67e] cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    {aiLoading ? "..." : "Ask"}
                  </button>
                </div>
              </form>

              {aiReply && (
                <div className="rounded-xl border border-[#F5F3EC]/15 bg-[#071411] p-4 space-y-2 text-xs">
                  {aiModeLabel && (
                    <p className="font-semibold uppercase tracking-wider text-[#E9B86A]">
                      {aiModeLabel}
                    </p>
                  )}
                  <p className="text-[#F5F3EC]/90 whitespace-pre-line leading-relaxed">{aiReply}</p>
                </div>
              )}

              <div className="pt-1 flex flex-wrap gap-3">
                <Link
                  href={spotlightDest ? `/plan-trip?destination=${spotlightDest.slug}` : "/plan-trip"}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#1D7162] px-5 py-2.5 text-sm font-semibold text-[#F5F3EC] hover:bg-[#238876]"
                >
                  Customize in Trip Planner
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/assistant"
                  className="inline-flex items-center gap-2 rounded-lg border border-[#F5F3EC]/20 px-5 py-2.5 text-sm font-medium text-[#F5F3EC] hover:bg-[#F5F3EC]/8"
                >
                  Open Full Companion
                </Link>
              </div>
            </div>

            <div className="lg:col-span-7 rounded-2xl border border-[#F5F3EC]/12 bg-[#071411] p-6 sm:p-8">
              <div className="mb-6 flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#F5F3EC]/10">
                <div>
                  <span className="text-[11px] uppercase tracking-wider text-[#E9B86A]">
                    Sample Rameswaram Route
                  </span>
                  <h3 className="text-lg font-bold text-[#F5F3EC] mt-0.5">
                    {SAMPLE_ITINERARY_DAYS[previewDay].label}
                  </h3>
                </div>
                <div className="inline-flex rounded-lg border border-[#F5F3EC]/15 bg-[#0b1c18] p-1">
                  {SAMPLE_ITINERARY_DAYS.map((d, idx) => (
                    <button
                      key={d.day}
                      type="button"
                      onClick={() => setPreviewDay(idx)}
                      aria-pressed={previewDay === idx}
                      className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        previewDay === idx
                          ? "bg-[#E9B86A] text-[#071411]"
                          : "text-[#A8B8B0] hover:text-[#F5F3EC]"
                      }`}
                    >
                      Day {d.day}
                    </button>
                  ))}
                </div>
              </div>

              <ol className="space-y-4">
                {SAMPLE_ITINERARY_DAYS[previewDay].stops.map((stop, idx) => (
                  <li
                    key={stop.title}
                    className="flex gap-4 rounded-xl border border-[#F5F3EC]/10 bg-[#0c1e1a] p-4"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#102B26] text-xs font-bold text-[#E9B86A]">
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#E9B86A]">
                        <span className="font-semibold">{stop.time}</span>
                        <span className="inline-flex items-center gap-1 text-[#A8B8B0]">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          {stop.duration}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[#A8B8B0]">
                          <Navigation className="h-3 w-3" aria-hidden="true" />
                          {stop.transit}
                        </span>
                      </div>
                      <h4 className="mt-1 font-semibold text-[#F5F3EC]">{stop.title}</h4>
                      <p className="mt-1 text-xs text-[#A8B8B0]">{stop.note}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </section>

      {/* 7. TRAVEL INSPIRATION — IVORY EDITORIAL READING BAND */}
      <section
        id="inspiration"
        className="story-reveal tripora-ivory-surface border-t border-[#102B26]/10 bg-[#F5F3EC] text-[#071411] py-16 sm:py-24"
      >
        <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 space-y-10">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#1D7162]">
              Travel Inspiration
            </p>
            <h2 className="mt-2 font-heading text-3xl sm:text-4xl font-extrabold tracking-tight text-[#071411]">
              Seasonal planning guides
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-[#475569]">
              Practical regional ideas built directly from Tripora&apos;s verified seasonal windows and transit notes.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {[
              {
                tag: "October – March · South India",
                title: "Crossing Pamban to Rameswaram & Dhanushkodi",
                body: "Why early-morning starts unlock cool coastal breezes along Arichal Munai and unhurried darshan inside Ramanathaswamy Temple.",
                href: "/destinations/rameswaram-india",
              },
              {
                tag: "Spring & Autumn · Japan",
                title: "Navigating Kyoto by Shinkansen & Local Rail",
                body: "Combine early dawn shrine walks at Fushimi Inari with Arashiyama bamboo trails using IC-card commuter lines.",
                href: "/destinations/kyoto-japan",
              },
              {
                tag: "Shoulder Season · Mediterranean",
                title: "Ferries vs. Coastal Buses on the Amalfi Coast",
                body: "Plan cliffside towns like Ravello and Positano with Salerno high-speed rail connections and harbor ferries.",
                href: "/destinations/amalfi-coast-italy",
              },
            ].map((guide) => (
              <Link
                key={guide.title}
                href={guide.href}
                className="group rounded-2xl border border-[#102B26]/12 bg-white p-6 shadow-xs transition-all hover:border-[#1D7162]/50 hover:shadow-md flex flex-col justify-between gap-4"
              >
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#1D7162]">
                    {guide.tag}
                  </p>
                  <h3 className="mt-2 text-lg font-bold text-[#071411] group-hover:text-[#1D7162] transition-colors">
                    {guide.title}
                  </h3>
                  <p className="mt-2 text-sm text-[#475569] leading-relaxed">{guide.body}</p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#102B26] group-hover:text-[#1D7162]">
                  Read full destination guide
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
