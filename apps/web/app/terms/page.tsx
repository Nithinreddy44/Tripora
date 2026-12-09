import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";

export const metadata = { title: "Terms of Use" };

export default function TermsPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#071411] text-[#F5F3EC]">
      <SiteHeader />
      <main id="main-content" tabIndex={-1} className="flex-1 mx-auto w-full max-w-4xl px-4 py-14 space-y-5">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E9B86A]">Terms</p>
        <h1 className="font-heading text-4xl font-bold">Terms of Use</h1>
        <p className="text-sm text-[#A8B8B0] leading-relaxed">
          Destination budgets, transit transfer durations, and seasonal recommendations on Tripora are
          reference guidance. Always verify live flight, rail, bus schedules, local entry fees, and weather
          advisories with official operators prior to travel.
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
