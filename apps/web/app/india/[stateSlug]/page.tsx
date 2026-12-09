import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import {
  IndiaStateDetailClient,
  type StateDetailPayload,
} from "@/components/india/IndiaStateDetailClient";

const SERVER_API =
  process.env.INTERNAL_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://127.0.0.1:8000/api/v1";

async function fetchStateDetail(slug: string): Promise<StateDetailPayload | null> {
  try {
    const res = await fetch(`${SERVER_API}/india/states/${encodeURIComponent(slug)}`, {
      next: { revalidate: 300 },
    });
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ stateSlug: string }>;
}): Promise<Metadata> {
  const { stateSlug } = await params;
  const data = await fetchStateDetail(stateSlug);
  if (!data) return { title: "State Directory Not Found" };
  return {
    title: `${data.state.name} Tourism Directory — Tourist Places & Map`,
    description: data.coverage_note,
  };
}

export default async function IndiaStatePage({
  params,
}: {
  params: Promise<{ stateSlug: string }>;
}) {
  const { stateSlug } = await params;
  const data = await fetchStateDetail(stateSlug);
  if (!data) notFound();

  return (
    <div className="flex min-h-screen flex-col bg-[#071411] text-[#F5F3EC]">
      <SiteHeader />
      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 mx-auto w-full max-w-[1360px] px-4 py-10 sm:px-6 lg:px-8"
      >
        <IndiaStateDetailClient initialData={data} />
      </main>
      <SiteFooter />
    </div>
  );
}
