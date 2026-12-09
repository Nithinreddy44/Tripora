"use client";

import React from "react";
import { CheckCircle2, Info, ShieldAlert, Sparkles } from "lucide-react";

export function BookingProviderBadge({
  providerName,
  freshness,
}: {
  providerName: string;
  freshness?: string;
}) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#F5F3EC]/15 bg-[#071411] px-2.5 py-0.5 text-[10px] font-medium text-[#E9B86A]">
      <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
      {providerName}
      {freshness ? ` · ${freshness.replace(/_/g, " ")}` : ""}
    </span>
  );
}

export function AvailabilityStatus({ status }: { status: string }) {
  const styles: Record<string, { label: string; cls: string }> = {
    live_available: {
      label: "Live Inventory",
      cls: "bg-emerald-950/60 text-emerald-300 border-emerald-400/35",
    },
    free_public_access: {
      label: "Free / Public Access",
      cls: "bg-emerald-950/50 text-emerald-200 border-emerald-400/30",
    },
    discovery_only: {
      label: "Discovery Directory (Verify Rates)",
      cls: "bg-amber-950/50 text-amber-200 border-amber-400/30",
    },
    route_guidance: {
      label: "Route & Hub Guidance",
      cls: "bg-[#173B55]/60 text-sky-200 border-sky-400/30",
    },
    unavailable: {
      label: "Unavailable",
      cls: "bg-red-950/50 text-red-300 border-red-400/30",
    },
  };
  const cfg = styles[status] || styles.discovery_only;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-medium ${cfg.cls}`}>
      {status === "live_available" ? (
        <CheckCircle2 className="h-2.5 w-2.5" aria-hidden="true" />
      ) : (
        <Info className="h-2.5 w-2.5" aria-hidden="true" />
      )}
      {cfg.label}
    </span>
  );
}

export function PriceDisplay({
  price,
  currency,
  taxes,
  convertedPrice,
  convertedCurrency,
  exchangeRateSource,
  isEstimate,
}: {
  price?: number | string | null;
  currency?: string | null;
  taxes?: number | string | null;
  convertedPrice?: number | string | null;
  convertedCurrency?: string | null;
  exchangeRateSource?: string | null;
  isEstimate: boolean;
}) {
  if (price === null || price === undefined || !currency) {
    return (
      <div className="text-right">
        <p className="text-xs font-medium text-[#A8B8B0]">Rate unavailable via API</p>
        <p className="text-[10px] text-[#A8B8B0]/80">Check provider at redirect</p>
      </div>
    );
  }
  const numPrice = Number(price);
  if (numPrice === 0) {
    return (
      <div className="text-right">
        <p className="font-heading text-sm font-bold text-emerald-300">Free Entry</p>
      </div>
    );
  }
  return (
    <div className="text-right space-y-0.5">
      <p className="font-heading text-base font-bold text-[#E9B86A]">
        {currency} {numPrice.toFixed(2)}
        <span className="ml-1 text-[10px] font-normal text-[#A8B8B0]">
          {isEstimate ? "est." : "live"}
        </span>
      </p>
      {taxes != null && Number(taxes) > 0 && (
        <p className="text-[10px] text-[#A8B8B0]">
          incl. ~{currency} {Number(taxes).toFixed(2)} taxes/fees
        </p>
      )}
      {convertedPrice != null && convertedCurrency && convertedCurrency !== currency && (
        <p className="text-[10px] text-[#A8B8B0]" title={exchangeRateSource || undefined}>
          ≈ {convertedCurrency} {Number(convertedPrice).toFixed(2)} est.
        </p>
      )}
    </div>
  );
}

export function CancellationPolicy({ policy }: { policy?: string | null }) {
  if (!policy) return null;
  return (
    <p className="text-[11px] text-[#A8B8B0] inline-flex items-center gap-1">
      <ShieldAlert className="h-3 w-3 text-[#E9B86A] shrink-0" aria-hidden="true" />
      <span>{policy}</span>
    </p>
  );
}

export function ProviderAttribution({
  source,
  lastUpdated,
}: {
  source: string;
  lastUpdated: string;
}) {
  return (
    <p className="text-[10px] text-[#A8B8B0]/80">
      Source: {source} · Updated {new Date(lastUpdated).toLocaleDateString()}
    </p>
  );
}

export function CurrencySelector({
  value,
  onChange,
  id = "booking-currency-select",
}: {
  value: string;
  onChange: (curr: string) => void;
  id?: string;
}) {
  return (
    <select
      id={id}
      aria-label="Comparison currency"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-xs text-[#F5F3EC]"
    >
      <option value="USD">USD ($)</option>
      <option value="INR">INR (₹)</option>
      <option value="EUR">EUR (€)</option>
      <option value="GBP">GBP (£)</option>
      <option value="JPY">JPY (¥)</option>
    </select>
  );
}
