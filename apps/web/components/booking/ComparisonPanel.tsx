"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Scale, Trash2 } from "lucide-react";
import type { NormalizedTravelService } from "@tripora/shared-types";
import { api } from "@/lib/api";
import { CurrencySelector, PriceDisplay, AvailabilityStatus } from "./BookingBadges";

const COMPARE_KEY = "tripora_compare_services_v1";

export function loadCompareItems(): NormalizedTravelService[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(COMPARE_KEY);
    return raw ? (JSON.parse(raw) as NormalizedTravelService[]) : [];
  } catch {
    return [];
  }
}

export function toggleCompareItem(item: NormalizedTravelService): NormalizedTravelService[] {
  const cur = loadCompareItems();
  const exists = cur.some((x) => x.id === item.id);
  const next = exists ? cur.filter((x) => x.id !== item.id) : [...cur.slice(0, 5), item];
  if (typeof window !== "undefined") {
    window.localStorage.setItem(COMPARE_KEY, JSON.stringify(next));
  }
  return next;
}

export function ComparisonPanel() {
  const [items, setItems] = useState<NormalizedTravelService[]>([]);
  const [currency, setCurrency] = useState("USD");
  const [lowestNote, setLowestNote] = useState<string | null>(null);
  const [lowestId, setLowestId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const runCompare = async (list: NormalizedTravelService[], curr: string) => {
    if (list.length === 0) {
      setLowestNote(null);
      setLowestId(null);
      return;
    }
    setLoading(true);
    try {
      const res = await api.post<{
        lowest_price_note: string;
        lowest_price_id?: string | null;
        items: NormalizedTravelService[];
      }>("/services/compare", { items: list, target_currency: curr });
      setItems(res.items);
      setLowestNote(res.lowest_price_note);
      setLowestId(res.lowest_price_id || null);
    } catch {
      setItems(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const saved = loadCompareItems();
    setItems(saved);
    if (saved.length > 0) void runCompare(saved, currency);
  }, [currency]);

  const handleRemove = (id: string) => {
    const next = items.filter((x) => x.id !== id);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(COMPARE_KEY, JSON.stringify(next));
    }
    setItems(next);
    void runCompare(next, currency);
  };

  const handleClear = () => {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(COMPARE_KEY);
    }
    setItems([]);
    setLowestNote(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Scale className="h-5 w-5 text-[#E9B86A]" aria-hidden="true" />
          <div>
            <h2 className="font-heading text-xl font-bold text-[#F5F3EC]">
              Side-by-Side Service Comparison ({items.length})
            </h2>
            {lowestNote && <p className="text-xs text-[#E9B86A] mt-0.5">{lowestNote}</p>}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <CurrencySelector value={currency} onChange={setCurrency} />
          {items.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              className="rounded-xl border border-[#F5F3EC]/15 px-3 py-2 text-xs text-[#A8B8B0] hover:text-red-300"
            >
              Clear All
            </button>
          )}
        </div>
      </div>

      {loading && <p className="text-xs text-[#A8B8B0]">Normalizing currencies & comparing...</p>}

      {items.length === 0 ? (
        <div className="rounded-3xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-12 text-center space-y-4">
          <p className="text-sm text-[#A8B8B0]">
            Select &ldquo;Compare&rdquo; on stays, flights, transport, or activities to compare
            pricing, duration, cancellation terms, and providers side by side.
          </p>
          <div className="flex flex-wrap justify-center gap-3 text-xs">
            <Link href="/stays" className="rounded-full bg-[#E9B86A] px-4 py-2 font-semibold text-[#071411]">
              Search Stays
            </Link>
            <Link href="/transport" className="rounded-full border border-[#F5F3EC]/20 px-4 py-2 text-[#F5F3EC]">
              Explore Transport
            </Link>
            <Link href="/activities" className="rounded-full border border-[#F5F3EC]/20 px-4 py-2 text-[#F5F3EC]">
              Explore Activities
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {items.map((it) => (
            <div
              key={it.id}
              className={`rounded-2xl border p-5 space-y-3 bg-[#0b1f1a] ${
                lowestId === it.id ? "border-[#E9B86A]" : "border-[#F5F3EC]/12"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-[#E9B86A]">
                    {it.provider_name} · {it.service_category}
                  </p>
                  <h3 className="font-heading text-base font-bold text-[#F5F3EC] mt-0.5">
                    {it.name}
                  </h3>
                </div>
                <button
                  type="button"
                  aria-label={`Remove ${it.name} from comparison`}
                  onClick={() => handleRemove(it.id)}
                  className="p-1 text-[#A8B8B0] hover:text-red-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <AvailabilityStatus status={it.availability_status} />
              <div className="flex items-center justify-between pt-2 border-t border-[#F5F3EC]/10">
                <span className="text-xs text-[#A8B8B0]">
                  {it.duration_minutes ? `~${it.duration_minutes} mins` : it.location_label || ""}
                </span>
                <PriceDisplay
                  price={it.price}
                  currency={it.currency}
                  taxes={it.taxes_and_fees}
                  convertedPrice={it.converted_price}
                  convertedCurrency={it.converted_currency}
                  exchangeRateSource={it.exchange_rate_source}
                  isEstimate={it.pricing_is_estimate}
                />
              </div>
              {it.cancellation_policy && (
                <p className="text-[11px] text-[#A8B8B0]">{it.cancellation_policy}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
