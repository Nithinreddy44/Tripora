import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import Link from "next/link";

export const metadata = { title: "About Tripora" };

export default function AboutPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#071411] text-[#F5F3EC]">
      <SiteHeader />
      <main id="main-content" tabIndex={-1} className="flex-1 mx-auto w-full max-w-4xl px-4 py-14 space-y-6">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E9B86A]">About Tripora</p>
        <h1 className="font-heading text-4xl font-bold">Travel Discovery Grounded in Real Geography</h1>
        <p className="text-[#A8B8B0] leading-relaxed">
          Tripora pairs verified destination data, structured air/rail/bus connectivity, live Open-Meteo
          weather feeds, and MapLibre geospatial mapping so travelers can understand any destination before
          booking or building an itinerary.
        </p>
        <div className="pt-4">
          <Link href="/explore" className="rounded-lg bg-[#E9B86A] px-5 py-2.5 text-sm font-semibold text-[#071411]">
            Explore Verified Destinations
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
