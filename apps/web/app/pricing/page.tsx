"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Crown, Download, Sparkles, WifiOff } from "lucide-react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";

const FREE_FEATURES = [
  "Explore all global destination guides & MapLibre maps",
  "Live Open-Meteo weather & seasonal travel windows",
  "Up to 3 AI-assisted trip itineraries per month",
  "Shareable read-only trip links & WhatsApp sharing",
];

const PREMIUM_FEATURES = [
  "Unlimited AI-grounded trip generations & smart edits",
  "One-click Print & PDF itinerary exports",
  "Offline PWA access for saved trips, maps & checklists",
  "Priority access to live stay, flight & transit comparisons",
];

export default function PricingPage() {
  const [annual, setAnnual] = useState(true);

  return (
    <div className="flex min-h-screen flex-col bg-[#071411] text-[#F5F3EC]">
      <SiteHeader />
      <main id="main-content" tabIndex={-1} className="flex-1 mx-auto w-full max-w-5xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E9B86A]/40 bg-[#E9B86A]/10 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-[#E9B86A]">
            <Crown className="h-3.5 w-3.5" aria-hidden="true" />
            Tripora Membership
          </span>
          <h1 className="mt-3 font-heading text-3xl sm:text-4xl font-bold">
            Plan smarter journeys, online or off the grid
          </h1>
          <p className="mt-3 text-sm text-[#A8B8B0]">
            Start free with verified destination intelligence, or upgrade to Tripora Premium for
            PDF exports, offline itinerary access, and unlimited AI trip planning.
          </p>

          <div className="mt-6 inline-flex items-center rounded-full border border-[#F5F3EC]/15 bg-[#102B26] p-1 text-xs">
            <button
              type="button"
              onClick={() => setAnnual(false)}
              className={`rounded-full px-4 py-1.5 font-medium transition-colors ${
                !annual ? "bg-[#E9B86A] text-[#071411]" : "text-[#A8B8B0]"
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setAnnual(true)}
              className={`rounded-full px-4 py-1.5 font-medium transition-colors ${
                annual ? "bg-[#E9B86A] text-[#071411]" : "text-[#A8B8B0]"
              }`}
            >
              Annual (Save 33%)
            </button>
          </div>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-2">
          <section className="rounded-3xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-7 flex flex-col justify-between">
            <div>
              <h2 className="font-heading text-xl font-bold">Explorer</h2>
              <p className="mt-1 text-xs text-[#A8B8B0]">For weekend planners &amp; curious travelers</p>
              <p className="mt-5 font-heading text-4xl font-bold">
                ₹0 <span className="text-sm font-normal text-[#A8B8B0]">/ forever</span>
              </p>
              <ul className="mt-6 space-y-3 text-sm text-[#F5F3EC]/90">
                {FREE_FEATURES.map((feat) => (
                  <li key={feat} className="flex items-start gap-2.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>
            <Link
              href="/register"
              className="mt-8 block w-full rounded-full border border-[#F5F3EC]/25 py-2.5 text-center text-sm font-semibold text-[#F5F3EC] hover:border-[#E9B86A]"
            >
              Start Free
            </Link>
          </section>

          <section className="rounded-3xl border border-[#E9B86A]/50 bg-gradient-to-b from-[#102B26] to-[#071411] p-7 flex flex-col justify-between shadow-lg">
            <div>
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-xl font-bold text-[#E9B86A]">Tripora Premium</h2>
                <span className="rounded-full bg-[#E9B86A] px-2.5 py-0.5 text-[11px] font-bold text-[#071411]">
                  MOST POPULAR
                </span>
              </div>
              <p className="mt-1 text-xs text-[#A8B8B0]">
                Built for frequent travelers, families &amp; multi-city explorers
              </p>
              <p className="mt-5 font-heading text-4xl font-bold">
                {annual ? "₹399" : "₹599"}{" "}
                <span className="text-sm font-normal text-[#A8B8B0]">/ month</span>
              </p>
              {annual && (
                <p className="mt-1 text-xs text-emerald-300">Billed ₹4,788/year (4 months free)</p>
              )}

              <ul className="mt-6 space-y-3 text-sm text-[#F5F3EC]">
                {PREMIUM_FEATURES.map((feat) => (
                  <li key={feat} className="flex items-start gap-2.5">
                    <CheckCircle2 className="h-4 w-4 text-[#E9B86A] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-6 grid grid-cols-3 gap-2 rounded-2xl border border-[#F5F3EC]/10 bg-[#071411]/60 p-3 text-center text-[11px] text-[#A8B8B0]">
                <div>
                  <Download className="mx-auto h-4 w-4 text-[#E9B86A] mb-1" aria-hidden="true" />
                  PDF Export
                </div>
                <div>
                  <WifiOff className="mx-auto h-4 w-4 text-[#E9B86A] mb-1" aria-hidden="true" />
                  Offline PWA
                </div>
                <div>
                  <Sparkles className="mx-auto h-4 w-4 text-[#E9B86A] mb-1" aria-hidden="true" />
                  Unlimited AI
                </div>
              </div>
            </div>

            <Link
              href="/register?plan=premium"
              className="mt-8 block w-full rounded-full bg-[#E9B86A] py-2.5 text-center text-sm font-semibold text-[#071411] hover:bg-[#f0c67e]"
            >
              Upgrade to Premium
            </Link>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
