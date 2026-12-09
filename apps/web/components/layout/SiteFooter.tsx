"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Compass, CheckCircle2 } from "lucide-react";

export function SiteFooter() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "subscribed" | "invalid">("idle");

  const handleSubscribe = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.includes("@") || !email.includes(".")) {
      setStatus("invalid");
      return;
    }
    setStatus("subscribed");
    setEmail("");
  };

  return (
    <footer className="border-t border-[#F5F3EC]/10 bg-[#050f0c] text-[#A8B8B0] pb-20 lg:pb-0">
      <div className="mx-auto max-w-[1360px] px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-4">
            <Link href="/" className="inline-flex items-center gap-2.5 text-[#F5F3EC]">
              <Compass className="h-5 w-5 text-[#E9B86A]" aria-hidden="true" />
              <span className="font-heading text-base font-bold tracking-[0.2em]">
                TRIPORA
              </span>
            </Link>
            <p className="text-sm leading-relaxed max-w-xs">
              Discover the world. Plan your journey. Experience more. Verified geographic guides,
              connectivity insights, and transparent itinerary planning.
            </p>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#F5F3EC] mb-4">
              Explore Destinations
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link href="/destinations/rameswaram-india" className="hover:text-[#E9B86A]">
                  Rameswaram, India
                </Link>
              </li>
              <li>
                <Link href="/destinations/jaipur-india" className="hover:text-[#E9B86A]">
                  Jaipur, India
                </Link>
              </li>
              <li>
                <Link href="/destinations/kyoto-japan" className="hover:text-[#E9B86A]">
                  Kyoto, Japan
                </Link>
              </li>
              <li>
                <Link href="/destinations/paris-france" className="hover:text-[#E9B86A]">
                  Paris, France
                </Link>
              </li>
              <li>
                <Link href="/explore" className="hover:text-[#E9B86A]">
                  All 17 Global Destinations
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#F5F3EC] mb-4">
              Travel Planning &amp; Company
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link href="/plan-trip" className="hover:text-[#E9B86A]">
                  Smart Trip Planner
                </Link>
              </li>
              <li>
                <Link href="/assistant" className="hover:text-[#E9B86A]">
                  AI Travel Companion
                </Link>
              </li>
              <li>
                <Link href="/stays" className="hover:text-[#E9B86A]">
                  Stays &amp; Hotels
                </Link>
              </li>
              <li>
                <Link href="/flights" className="hover:text-[#E9B86A]">
                  Flights &amp; Fares
                </Link>
              </li>
              <li>
                <Link href="/transport" className="hover:text-[#E9B86A]">
                  Trains, Buses &amp; Transit
                </Link>
              </li>
              <li>
                <Link href="/activities" className="hover:text-[#E9B86A]">
                  Activities &amp; Tours
                </Link>
              </li>
              <li>
                <Link href="/my-bookings" className="hover:text-[#E9B86A]">
                  My Bookings &amp; Receipts
                </Link>
              </li>
              <li>
                <Link href="/bookings" className="hover:text-[#E9B86A]">
                  External Booking Ledger
                </Link>
              </li>
              <li>
                <Link href="/about" className="hover:text-[#E9B86A]">
                  About Tripora
                </Link>
              </li>
              <li>
                <Link href="/help" className="hover:text-[#E9B86A]">
                  Help &amp; Support
                </Link>
              </li>
              <li>
                <Link href="/admin" className="hover:text-[#E9B86A]">
                  Operations Control Center
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#F5F3EC] mb-4">
              Seasonal Dispatches
            </h3>
            <p className="text-sm mb-3">
              Receive verified seasonal destination updates and curated route notes.
            </p>
            <form onSubmit={handleSubscribe} className="space-y-2" noValidate>
              <label htmlFor="footer-newsletter" className="visually-hidden">
                Email address for travel dispatches
              </label>
              <div className="flex gap-2">
                <input
                  id="footer-newsletter"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (status !== "idle") setStatus("idle");
                  }}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-[#F5F3EC]/15 bg-[#102B26] px-3.5 py-2 text-sm text-[#F5F3EC] placeholder:text-[#A8B8B0]/60"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-[#E9B86A] px-4 py-2 text-sm font-semibold text-[#071411] hover:bg-[#f0c67e] shrink-0"
                >
                  Join
                </button>
              </div>
              {status === "subscribed" && (
                <p className="flex items-center gap-1.5 text-xs text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Subscribed to Tripora seasonal dispatches.
                </p>
              )}
              {status === "invalid" && (
                <p className="text-xs text-amber-400">Please enter a valid email address.</p>
              )}
            </form>
          </div>
        </div>

        <div className="mt-12 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-[#F5F3EC]/10 pt-8 text-xs">
          <p>© {new Date().getFullYear()} TRIPORA. Grounded global travel intelligence.</p>
          <div className="flex items-center gap-6">
            <Link href="/privacy" className="hover:text-[#F5F3EC]">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-[#F5F3EC]">
              Terms
            </Link>
            <Link href="/help" className="hover:text-[#F5F3EC]">
              Support
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}

export { SiteFooter as Footer };
