import type { Metadata } from "next";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import {
  InternationalClient,
  type InternationalOverviewResponse,
} from "@/components/international/InternationalClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Explore International Destinations — 44+ Countries Across 7 Regions",
  description:
    "Explore verified international destinations across Asia, Europe, Middle East, Africa, North America, South America, and Oceania with visa notes, currency estimates, and curated itineraries.",
};

async function fetchInternationalOverview(): Promise<InternationalOverviewResponse | null> {
  const apiUrl =
    process.env.INTERNAL_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://127.0.0.1:8000/api/v1";
  const base = apiUrl.startsWith("http") ? apiUrl.replace(/\/$/, "") : "http://127.0.0.1:8000/api/v1";

  try {
    const res = await fetch(`${base}/international/overview`, { next: { revalidate: 120 } });
    if (!res.ok) return null;
    return (await res.json()) as InternationalOverviewResponse;
  } catch {
    return null;
  }
}

export default async function InternationalPage() {
  const overview = await fetchInternationalOverview();
  return (
    <div className="flex min-h-screen flex-col bg-[#071411] text-[#F5F3EC]">
      <SiteHeader />
      <InternationalClient initialOverview={overview} />
      <SiteFooter />
    </div>
  );
}
