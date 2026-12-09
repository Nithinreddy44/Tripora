import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";

export const metadata = { title: "Privacy Policy" };

export default function PrivacyPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#071411] text-[#F5F3EC]">
      <SiteHeader />
      <main id="main-content" tabIndex={-1} className="flex-1 mx-auto w-full max-w-4xl px-4 py-14 space-y-5">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E9B86A]">Privacy</p>
        <h1 className="font-heading text-4xl font-bold">Privacy &amp; Data Controls</h1>
        <p className="text-sm text-[#A8B8B0] leading-relaxed">
          Tripora stores only the account, preference, and itinerary data needed to power your travel planning.
          Location-assisted discovery is strictly opt-in, private itineraries are never exposed in public or
          administrative analytics, and full JSON export plus account deletion are available in Profile Settings.
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
