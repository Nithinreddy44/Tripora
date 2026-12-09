import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import Link from "next/link";

export const metadata = { title: "Help & Support" };

export default function HelpPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#071411] text-[#F5F3EC]">
      <SiteHeader />
      <main id="main-content" tabIndex={-1} className="flex-1 mx-auto w-full max-w-4xl px-4 py-14 space-y-6">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E9B86A]">Help &amp; Support</p>
        <h1 className="font-heading text-4xl font-bold">How to Use Tripora</h1>
        <div className="grid gap-4 sm:grid-cols-2 pt-2">
          <div className="rounded-xl border border-[#F5F3EC]/12 bg-[#0c1e1a] p-5">
            <h2 className="font-semibold text-[#F5F3EC]">Planning &amp; Saving Trips</h2>
            <p className="mt-2 text-sm text-[#A8B8B0]">
              Sign in and open the Smart Trip Planner to generate editable, cost-estimated itineraries grounded in verified attraction coordinates.
            </p>
          </div>
          <div className="rounded-xl border border-[#F5F3EC]/12 bg-[#0c1e1a] p-5">
            <h2 className="font-semibold text-[#F5F3EC]">Account &amp; Privacy Controls</h2>
            <p className="mt-2 text-sm text-[#A8B8B0]">
              Export your account data, manage 2FA, revoke active sessions, or request account deletion anytime in{" "}
              <Link href="/profile" className="text-[#E9B86A] underline">Profile Settings</Link>.
            </p>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
