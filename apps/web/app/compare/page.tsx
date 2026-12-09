import React from "react";
import type { Metadata } from "next";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { ComparisonPanel } from "@/components/booking/ComparisonPanel";

export const metadata: Metadata = {
  title: "Compare Travel Services | TRIPORA",
  description: "Side-by-side price, duration, and policy comparison across connected travel service providers.",
};

export default function ComparePage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#071411] text-[#F5F3EC]">
      <SiteHeader />
      <main id="main-content" className="flex-1 mx-auto w-full max-w-[1360px] px-4 py-10 sm:px-6 lg:px-8">
        <ComparisonPanel />
      </main>
      <SiteFooter />
    </div>
  );
}
