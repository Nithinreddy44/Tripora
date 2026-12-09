import type { Metadata } from "next";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { TripEditorClient } from "@/components/trips/TripEditorClient";

export const metadata: Metadata = {
  title: "Itinerary Editor — TRIPORA",
};

export default async function TripDetailPage({
  params,
}: {
  params: Promise<{ tripId: string }>;
}) {
  const { tripId } = await params;

  return (
    <div className="flex min-h-screen flex-col bg-[#071411] text-[#F5F3EC]">
      <SiteHeader />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <TripEditorClient tripId={tripId} />
      </main>
      <SiteFooter />
    </div>
  );
}
