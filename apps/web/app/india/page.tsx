import type { Metadata } from "next";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { ExploreIndiaClient } from "@/components/india/ExploreIndiaClient";

export const metadata: Metadata = {
  title: "Explore India — 28 States, 8 Union Territories & Heritage Circuits",
  description:
    "Discover verified tourist places, districts, spiritual circuits, forts, waterfalls, and hidden gems across all 28 Indian states and 8 union territories.",
};

export default function ExploreIndiaPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#071411] text-[#F5F3EC]">
      <SiteHeader />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <ExploreIndiaClient />
      </main>
      <SiteFooter />
    </div>
  );
}
