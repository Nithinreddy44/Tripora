import Link from "next/link";
import { WifiOff } from "lucide-react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";

export const metadata = {
  title: "Offline Mode",
};

export default function OfflinePage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#071411] text-[#F5F3EC]">
      <SiteHeader />
      <main id="main-content" tabIndex={-1} className="flex-1 mx-auto max-w-xl px-4 py-20 text-center space-y-5">
        <WifiOff className="mx-auto h-12 w-12 text-[#E9B86A]" aria-hidden="true" />
        <h1 className="font-heading text-3xl font-bold">You are currently offline</h1>
        <p className="text-sm text-[#A8B8B0]">
          Cached pages and previously loaded destination guides remain available. Reconnect to
          refresh live Open-Meteo weather, AI chat, and booking links.
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <Link
            href="/"
            className="rounded-full bg-[#E9B86A] px-5 py-2.5 text-xs font-semibold text-[#071411]"
          >
            Back to Home
          </Link>
          <Link
            href="/explore"
            className="rounded-full border border-[#F5F3EC]/25 px-5 py-2.5 text-xs font-semibold text-[#F5F3EC]"
          >
            Cached Destinations
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
