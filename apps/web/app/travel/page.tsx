import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { TravelHubClient } from "@/components/travel/TravelHubClient";

export const metadata: Metadata = {
  title: "Trains, Buses, Hostels, Hotels & Trip Cost Hub",
  description:
    "Search outbound and return trains, state RTC buses, flights, hostels, budget hotels, and total trip cost estimates across India and global destinations.",
};

export default function TravelHubPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#071411] text-[#F5F3EC]">
      <SiteHeader />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <Suspense fallback={<div className="p-12 text-center text-[#A8B8B0]">Loading travel hub...</div>}>
          <TravelHubClient />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}
