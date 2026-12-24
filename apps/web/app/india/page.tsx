import type { Metadata } from "next";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import {
  ExploreIndiaClient,
  type IndiaCircuitItem,
  type IndiaStatesResponse,
} from "@/components/india/ExploreIndiaClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Explore India — 28 States, 8 Union Territories & Heritage Circuits",
  description:
    "Discover verified tourist places, districts, spiritual circuits, forts, waterfalls, and hidden gems across all 28 Indian states and 8 union territories.",
};

async function fetchInitialIndiaData(): Promise<{
  states: IndiaStatesResponse | null;
  circuits: IndiaCircuitItem[];
}> {
  const apiUrl =
    process.env.INTERNAL_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://127.0.0.1:8000/api/v1";
  const base = apiUrl.startsWith("http") ? apiUrl.replace(/\/$/, "") : "http://127.0.0.1:8000/api/v1";

  try {
    const [statesRes, circuitsRes] = await Promise.all([
      fetch(`${base}/india/states`, { next: { revalidate: 120 } }),
      fetch(`${base}/india/circuits`, { next: { revalidate: 120 } }),
    ]);
    const states = statesRes.ok ? ((await statesRes.json()) as IndiaStatesResponse) : null;
    const circuits = circuitsRes.ok ? ((await circuitsRes.json()) as IndiaCircuitItem[]) : [];
    return { states, circuits };
  } catch {
    return { states: null, circuits: [] };
  }
}

export default async function ExploreIndiaPage() {
  const { states, circuits } = await fetchInitialIndiaData();
  return (
    <div className="flex min-h-screen flex-col bg-[#071411] text-[#F5F3EC]">
      <SiteHeader />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <ExploreIndiaClient initialStatesData={states} initialCircuits={circuits} />
      </main>
      <SiteFooter />
    </div>
  );
}
