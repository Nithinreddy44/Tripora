import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { AttractionDetail } from "@tripora/shared-types";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { AttractionDetailClient } from "@/components/attractions/AttractionDetailClient";

const SERVER_API =
  process.env.INTERNAL_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://127.0.0.1:8000/api/v1";

async function fetchAttraction(slug: string): Promise<AttractionDetail | null> {
  try {
    const res = await fetch(`${SERVER_API}/attractions/${encodeURIComponent(slug)}`, {
      cache: "no-store",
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
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const attr = await fetchAttraction(slug);
  if (!attr) return { title: "Attraction Not Found" };
  return {
    title: `${attr.name}${attr.destination_name ? ` · ${attr.destination_name}` : ""} — TRIPORA`,
    description: attr.description,
  };
}

export default async function AttractionPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const attraction = await fetchAttraction(slug);
  if (!attraction) {
    notFound();
  }

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <AttractionDetailClient attraction={attraction} />
      </main>
      <SiteFooter />
    </div>
  );
}
