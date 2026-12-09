import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";

export default function IndiaStateLoading() {
  return (
    <div className="flex min-h-screen flex-col bg-[#071411] text-[#F5F3EC]">
      <SiteHeader />
      <main className="flex-1 mx-auto w-full max-w-[1360px] px-4 py-10 sm:px-6 lg:px-8 space-y-8 animate-pulse">
        <div className="space-y-3">
          <div className="h-3 w-36 rounded bg-[#102B26]" />
          <div className="h-10 w-72 max-w-full rounded bg-[#102B26]" />
          <div className="h-4 w-96 max-w-full rounded bg-[#102B26]/70" />
        </div>
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="h-8 w-28 rounded-full bg-[#0b1f1a]" />
          ))}
        </div>
        <div className="h-[380px] w-full rounded-2xl border border-[#F5F3EC]/10 bg-[#0b1f1a]" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-36 rounded-2xl border border-[#F5F3EC]/10 bg-[#0b1f1a]" />
          ))}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
