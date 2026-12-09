import React, { Suspense } from "react";
import type { Metadata } from "next";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { AIChatInterface } from "@/components/ai/AIChatInterface";

export const metadata: Metadata = {
  title: "AI Travel Assistant | TRIPORA",
  description:
    "Grounded travel recommendations, Rameswaram island & temple guidance, itinerary generation proposals, and budget context backed by verified Tripora records.",
};

export default function AssistantPage() {
  return (
    <div className="min-h-screen bg-[#071411] text-[#F5F3EC] flex flex-col">
      <SiteHeader />
      <main id="assistant" className="flex-1">
        <Suspense
          fallback={
            <div className="mx-auto max-w-7xl px-6 py-12 text-sm text-[#A8B8B0]">
              Loading Tripora AI Travel Assistant…
            </div>
          }
        >
          <AIChatInterface />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}
