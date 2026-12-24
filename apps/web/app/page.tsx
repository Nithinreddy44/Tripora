import type { DestinationSummary } from "@tripora/shared-types";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { HomeClient } from "@/components/home/HomeClient";

export const dynamic = "force-dynamic";

const SERVER_API =
  process.env.INTERNAL_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:8000/api/v1";

async function getInitialDestinations(): Promise<DestinationSummary[]> {
  try {
    const res = await fetch(`${SERVER_API}/destinations?featured=true&limit=24`, {
      next: { revalidate: 60 },
    });
    if (!res.ok) return [];
    return res.json();
  } catch {
    return [];
  }
}

export default async function HomePage() {
  const destinations = await getInitialDestinations();

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <HomeClient initialDestinations={destinations} />
      </main>
      <SiteFooter />
    </div>
  );
}
