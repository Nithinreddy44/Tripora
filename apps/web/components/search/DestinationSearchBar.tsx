"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ChevronDown, Clock, Compass, Loader2, MapPin, Search, Trash2, X } from "lucide-react";
import type { RecentSearchItem, SearchSuggestionItem } from "@tripora/shared-types";
import { api } from "@/lib/api";
import { trackEvent } from "@/lib/analytics";

interface PopularItem {
  slug: string;
  label: string;
  country_name: string;
  destination_type: string;
  image_url?: string | null;
}

interface DestinationSearchBarProps {
  initialQuery?: string;
  initialDays?: string;
  onSearchSubmit?: (query: string, days: string) => void;
  compact?: boolean;
}

export function DestinationSearchBar({
  initialQuery = "",
  initialDays = "all",
  onSearchSubmit,
  compact = false,
}: DestinationSearchBarProps) {
  const router = useRouter();
  const inputId = useId();
  const daysId = useId();
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);

  const [query, setQuery] = useState(initialQuery);
  const [days, setDays] = useState(initialDays);
  const [suggestions, setSuggestions] = useState<SearchSuggestionItem[]>([]);
  const [recentSearches, setRecentSearches] = useState<RecentSearchItem[]>([]);
  const [popularSearches, setPopularSearches] = useState<PopularItem[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  const loadSuggestions = useCallback(async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) {
      setSuggestions([]);
      setFetchError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setFetchError(null);
    try {
      const res = await api.get<{ suggestions: SearchSuggestionItem[] }>(
        `/search/suggestions?q=${encodeURIComponent(trimmed)}`
      );
      setSuggestions(res.suggestions || []);
      setActiveIndex(-1);
    } catch {
      setSuggestions([]);
      setFetchError("Could not load suggestions. Check your connection and retry.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSuggestions([]);
      setFetchError(null);
      setActiveIndex(-1);
      return;
    }
    const timer = setTimeout(() => {
      void loadSuggestions(trimmed);
    }, 180);
    return () => clearTimeout(timer);
  }, [query, loadSuggestions]);

  // Fetch recent & popular discovery chips when dropdown opens on empty query
  useEffect(() => {
    if (!open || query.trim()) return;
    let cancelled = false;
    api
      .get<{ popular: PopularItem[] }>("/search/popular?limit=5")
      .then((res) => {
        if (!cancelled) setPopularSearches(res.popular || []);
      })
      .catch(() => {});

    api
      .get<{ recent: RecentSearchItem[] }>("/search/recent")
      .then((res) => {
        if (!cancelled) setRecentSearches(res.recent || []);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [open, query]);

  // Close dropdown cleanly on outside pointer click
  useEffect(() => {
    const handleOutside = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", handleOutside);
    return () => document.removeEventListener("pointerdown", handleOutside);
  }, []);

  const navigateToSuggestion = (item: SearchSuggestionItem) => {
    setOpen(false);
    if (item.slug) {
      const qs = item.attraction_slug ? `?attraction=${encodeURIComponent(item.attraction_slug)}` : "";
      router.push(`/destinations/${item.slug}${qs}`);
    } else {
      router.push(`/explore?q=${encodeURIComponent(item.label)}`);
    }
  };

  const handleClearRecent = async () => {
    try {
      await api.delete("/search/recent");
      setRecentSearches([]);
    } catch {
      // Ignore if unauthenticated
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (open && activeIndex >= 0 && suggestions[activeIndex]) {
      navigateToSuggestion(suggestions[activeIndex]);
      return;
    }

    const q = query.trim();
    setOpen(false);
    trackEvent("search", { query: q || "all", days });
    if (onSearchSubmit) {
      onSearchSubmit(q, days);
      return;
    }

    const exact = suggestions[0];
    if (
      exact &&
      exact.slug &&
      exact.type === "destination" &&
      q &&
      q.toLowerCase() === exact.label.split(",")[0].toLowerCase()
    ) {
      router.push(`/destinations/${exact.slug}`);
      return;
    }

    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (days !== "all") params.set("days", days);
    const qs = params.toString();
    router.push(qs ? `/explore?${qs}` : "/explore");
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open || suggestions.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (e.key === "Escape") {
      setOpen(false);
      setActiveIndex(-1);
    }
  };

  const trimmedQuery = query.trim();
  const showEmptyDropdown =
    open && !trimmedQuery && (recentSearches.length > 0 || popularSearches.length > 0);
  const showQueryDropdown = open && trimmedQuery.length > 0;

  return (
    <div ref={containerRef} className="relative w-full">
      <form
        onSubmit={handleSubmit}
        role="search"
        className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-2xl border border-[#F5F3EC]/16 bg-[#0b1c18] p-2 shadow-lg transition-all duration-150 focus-within:border-[#E9B86A]/55 focus-within:shadow-xl"
      >
        {/* Destination Input */}
        <div className="relative flex flex-1 items-center rounded-xl border border-[#F5F3EC]/10 bg-[#102B26]/50 px-3 h-11">
          <label htmlFor={inputId} className="visually-hidden">
            Search destinations by city, country, or attraction
          </label>
          {loading ? (
            <Loader2
              className="pointer-events-none h-4 w-4 text-[#E9B86A] animate-spin shrink-0"
              aria-hidden="true"
            />
          ) : (
            <Search
              className="pointer-events-none h-4 w-4 text-[#A8B8B0] shrink-0"
              aria-hidden="true"
            />
          )}
          <input
            id={inputId}
            type="text"
            role="combobox"
            aria-expanded={open && (suggestions.length > 0 || showEmptyDropdown)}
            aria-controls={listboxId}
            aria-autocomplete="list"
            aria-activedescendant={
              activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined
            }
            value={query}
            onFocus={() => setOpen(true)}
            onKeyDown={handleKeyDown}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            placeholder="Where to? (e.g. Rameswaram, Kyoto, Jaipur)"
            className="w-full bg-transparent px-3 py-2 text-sm text-[#F5F3EC] placeholder:text-[#A8B8B0]/70 focus:outline-none focus-visible:outline-none"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search query"
              onClick={() => {
                setQuery("");
                setSuggestions([]);
                setFetchError(null);
                if (onSearchSubmit) onSearchSubmit("", days);
              }}
              className="rounded-lg p-1.5 text-[#A8B8B0] hover:bg-[#F5F3EC]/10 hover:text-[#F5F3EC] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Duration Selector */}
        <div className="relative sm:w-44 shrink-0">
          <label htmlFor={daysId} className="visually-hidden">
            Trip duration
          </label>
          <select
            id={daysId}
            value={days}
            onChange={(e) => {
              setDays(e.target.value);
              if (onSearchSubmit) onSearchSubmit(query.trim(), e.target.value);
            }}
            className="h-11 w-full appearance-none rounded-xl border border-[#F5F3EC]/12 bg-[#102B26]/50 pl-3 pr-9 text-sm text-[#F5F3EC] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E9B86A]/60 cursor-pointer"
          >
            <option value="all" className="bg-[#0b1c18]">
              Any duration
            </option>
            <option value="short" className="bg-[#0b1c18]">
              1–3 days
            </option>
            <option value="medium" className="bg-[#0b1c18]">
              4–5 days
            </option>
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A8B8B0]" aria-hidden="true" />
        </div>

        {/* Submit Button */}
        <button
          type="submit"
          className="inline-flex h-11 sm:w-auto w-full shrink-0 items-center justify-center rounded-xl bg-[#E9B86A] px-6 text-sm font-semibold text-[#102B26] shadow-sm transition-colors duration-150 hover:bg-[#f0c67e] active:bg-[#dca754] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E9B86A]/70"
        >
          Search
        </button>
      </form>

      {/* Query Autocomplete Panel */}
      {showQueryDropdown && (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Destination suggestions"
          className="absolute left-0 right-0 z-40 mt-1.5 overflow-hidden rounded-xl border border-[#F5F3EC]/15 bg-[#0b1f1a] shadow-2xl"
        >
          {fetchError ? (
            <div className="flex items-center justify-between gap-3 px-4 py-3 text-xs text-red-300">
              <span className="inline-flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                {fetchError}
              </span>
              <button
                type="button"
                onClick={() => void loadSuggestions(trimmedQuery)}
                className="rounded-md border border-red-300/30 px-2.5 py-1 font-medium hover:bg-red-500/10"
              >
                Retry
              </button>
            </div>
          ) : loading && suggestions.length === 0 ? (
            <div className="flex items-center gap-2.5 px-4 py-3 text-xs text-[#A8B8B0]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E9B86A]" aria-hidden="true" />
              Searching global destinations...
            </div>
          ) : suggestions.length === 0 ? (
            <div className="flex items-center justify-between gap-3 px-4 py-3 text-xs text-[#A8B8B0]">
              <span>No destinations found for &ldquo;{trimmedQuery}&rdquo;.</span>
              <Link
                href={`/explore?q=${encodeURIComponent(trimmedQuery)}`}
                onClick={() => setOpen(false)}
                className="font-semibold text-[#E9B86A] hover:underline"
              >
                Browse Atlas →
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-[#F5F3EC]/8">
              {suggestions.map((item, idx) => {
                const active = idx === activeIndex;
                return (
                  <li
                    key={`${item.type}-${item.slug ?? item.label}-${idx}`}
                    id={`${listboxId}-opt-${idx}`}
                    role="option"
                    aria-selected={active}
                  >
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        navigateToSuggestion(item);
                      }}
                      className={`flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm transition-colors ${
                        active
                          ? "bg-[#102B26] text-[#E9B86A]"
                          : "text-[#F5F3EC] hover:bg-[#102B26]/70"
                      }`}
                    >
                      {item.image_url ? (
                        <div className="relative h-9 w-12 shrink-0 overflow-hidden rounded-md bg-[#071411]">
                          <Image
                            src={item.image_url}
                            alt=""
                            fill
                            sizes="48px"
                            className="object-cover"
                          />
                        </div>
                      ) : (
                        <div className="flex h-9 w-12 shrink-0 items-center justify-center rounded-md bg-[#102B26]">
                          <MapPin className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{item.label}</p>
                        {item.subtitle && (
                          <p className="truncate text-xs text-[#A8B8B0]">{item.subtitle}</p>
                        )}
                      </div>
                      {item.destination_type && (
                        <span className="shrink-0 rounded-full border border-[#F5F3EC]/15 px-2 py-0.5 text-[10px] uppercase tracking-wider text-[#A8B8B0]">
                          {item.destination_type}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* Empty-Input Discovery Panel: Recent & Popular */}
      {showEmptyDropdown && (
        <div
          id={listboxId}
          aria-label="Recent and popular searches"
          className="absolute left-0 right-0 z-40 mt-1.5 space-y-3 rounded-xl border border-[#F5F3EC]/15 bg-[#0b1f1a] p-4 shadow-2xl"
        >
          {recentSearches.length > 0 && (
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#A8B8B0]">
                  <Clock className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
                  Recent Searches
                </span>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    void handleClearRecent();
                  }}
                  className="inline-flex items-center gap-1 text-[11px] text-[#A8B8B0] hover:text-[#F5F3EC]"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  Clear
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {recentSearches.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setOpen(false);
                      if (r.destination_slug) {
                        router.push(`/destinations/${r.destination_slug}`);
                      } else {
                        setQuery(r.query);
                      }
                    }}
                    className="rounded-lg border border-[#F5F3EC]/12 bg-[#102B26]/80 px-2.5 py-1 text-xs text-[#F5F3EC] hover:border-[#E9B86A]"
                  >
                    {r.query}
                  </button>
                ))}
              </div>
            </div>
          )}

          {popularSearches.length > 0 && (
            <div>
              <span className="mb-2 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#A8B8B0]">
                <Compass className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
                Popular Destinations
              </span>
              <div className="flex flex-wrap gap-1.5">
                {popularSearches.map((p) => (
                  <button
                    key={p.slug}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setOpen(false);
                      router.push(`/destinations/${p.slug}`);
                    }}
                    className="rounded-lg border border-[#F5F3EC]/15 bg-[#071411]/70 px-3 py-1 text-xs text-[#F5F3EC] hover:border-[#E9B86A] hover:text-[#E9B86A]"
                  >
                    {p.label} · {p.country_name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
