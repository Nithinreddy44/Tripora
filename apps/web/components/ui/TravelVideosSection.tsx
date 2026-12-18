"use client";

import React, { useMemo, useState } from "react";
import { Clapperboard, ExternalLink, Film, Play, Train, Utensils } from "lucide-react";

interface TravelVideoTopic {
  id: string;
  format: "reel" | "guide";
  badge: string;
  title: string;
  description: string;
  watchLabel: string;
  url: string;
  icon: "reel" | "guide" | "transit" | "food";
}

export function TravelVideosSection({
  placeName,
  contextLabel = "Destination",
}: {
  placeName: string;
  contextLabel?: string;
}) {
  const [filter, setFilter] = useState<"all" | "reel" | "guide">("all");

  const cleanPlace = placeName.trim() || "India";
  const tagSlug = cleanPlace
    .split(",")[0]
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");

  const topics = useMemo<TravelVideoTopic[]>(() => {
    const q = (text: string) => encodeURIComponent(text);
    return [
      {
        id: "quick-reel",
        format: "reel",
        badge: "Short Reel · 60s",
        title: `${cleanPlace} in 60 Seconds — First Look`,
        description: `Quick vertical reels showing what ${cleanPlace} looks like in real life, viewpoints, and crowd atmosphere.`,
        watchLabel: "Watch Short Reels",
        url: `https://www.youtube.com/results?search_query=${q(`${cleanPlace} travel shorts reel`)}&sp=EgIYAQ%253D%253D`,
        icon: "reel",
      },
      {
        id: "full-guide",
        format: "guide",
        badge: "Full Video Guide",
        title: `Complete ${cleanPlace} Travel Guide & Itinerary`,
        description: `Step-by-step traveler walkthroughs covering top places to visit, best time of day, and how many days to plan.`,
        watchLabel: "Watch Travel Guides",
        url: `https://www.youtube.com/results?search_query=${q(`${cleanPlace} travel guide itinerary places to visit`)}`,
        icon: "guide",
      },
      {
        id: "transit-guide",
        format: "guide",
        badge: "How to Reach & Transit",
        title: `Trains, Buses & Local Rides in ${cleanPlace}`,
        description: `Helpful arrival vlogs showing railway station/bus stand routes, auto-rickshaw fares, and local transport tips.`,
        watchLabel: "Watch Route Videos",
        url: `https://www.youtube.com/results?search_query=${q(`how to reach ${cleanPlace} by train bus local transport`)}`,
        icon: "transit",
      },
      {
        id: "food-stay-reel",
        format: "reel",
        badge: "Food & Stays Reel",
        title: `${cleanPlace} Street Food, Culture & Budget Stays`,
        description: `Short clips of local dishes to try, vegetarian spots, and budget hostel or hotel neighborhoods.`,
        watchLabel: "Watch Food & Stay Reels",
        url: `https://www.youtube.com/results?search_query=${q(`${cleanPlace} street food budget hotel hostel shorts`)}&sp=EgIYAQ%253D%253D`,
        icon: "food",
      },
    ];
  }, [cleanPlace]);

  const visibleTopics =
    filter === "all" ? topics : topics.filter((t) => t.format === filter);

  const renderIcon = (kind: TravelVideoTopic["icon"]) => {
    switch (kind) {
      case "reel":
        return <Clapperboard className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />;
      case "transit":
        return <Train className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />;
      case "food":
        return <Utensils className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />;
      default:
        return <Film className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />;
    }
  };

  return (
    <section
      aria-label={`Helpful travel videos and reels for ${cleanPlace}`}
      className="rounded-3xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-6 sm:p-8 space-y-5"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#E9B86A]">
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            Travel Videos &amp; Short Reels · {contextLabel}
          </p>
          <h2 className="mt-1 font-heading text-2xl font-bold text-[#F5F3EC]">
            Helpful Traveler Videos &amp; Reels for {cleanPlace}
          </h2>
          <p className="mt-1 text-xs text-[#A8B8B0] max-w-2xl">
            Watch real traveler walkthroughs, short 60-second reels, arrival transit tips, and food guides before you start your journey.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "all", label: "All Videos & Reels" },
              { id: "reel", label: "Short Reels" },
              { id: "guide", label: "Full Guides" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              aria-pressed={filter === tab.id}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                filter === tab.id
                  ? "bg-[#E9B86A] text-[#071411]"
                  : "border border-[#F5F3EC]/15 bg-[#071411] text-[#A8B8B0] hover:text-[#F5F3EC]"
              }`}
            >
              {tab.label}
            </button>
          ))}
          {tagSlug && (
            <a
              href={`https://www.instagram.com/explore/tags/${encodeURIComponent(tagSlug)}/`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-full border border-[#F5F3EC]/15 bg-[#071411] px-3.5 py-1.5 text-xs font-semibold text-[#E9B86A] hover:border-[#E9B86A]"
            >
              Instagram Reels <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {visibleTopics.map((topic) => (
          <article
            key={topic.id}
            className="tripora-card flex flex-col justify-between rounded-2xl border border-[#F5F3EC]/12 bg-[#102B26]/70 p-5 space-y-4"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E9B86A]/30 bg-[#071411] px-2.5 py-0.5 text-[11px] font-semibold text-[#E9B86A]">
                  {renderIcon(topic.icon)}
                  {topic.badge}
                </span>
              </div>
              <h3 className="font-heading text-sm font-bold text-[#F5F3EC] leading-snug">
                {topic.title}
              </h3>
              <p className="text-xs text-[#A8B8B0] leading-relaxed">
                {topic.description}
              </p>
            </div>

            <a
              href={topic.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#E9B86A] px-3.5 py-2 text-xs font-semibold text-[#071411] hover:bg-[#f0c67e]"
            >
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              {topic.watchLabel}
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </article>
        ))}
      </div>
    </section>
  );
}
