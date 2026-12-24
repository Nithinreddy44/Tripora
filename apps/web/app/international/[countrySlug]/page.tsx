import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import {
  CountryDetailClient,
  type CountryDetailData,
} from "@/components/international/CountryDetailClient";

export const dynamic = "force-dynamic";

async function fetchCountryDetail(countrySlug: string): Promise<CountryDetailData | null> {
  const apiUrl =
    process.env.INTERNAL_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://127.0.0.1:8000/api/v1";
  const base = apiUrl.startsWith("http") ? apiUrl.replace(/\/$/, "") : "http://127.0.0.1:8000/api/v1";

  try {
    const res = await fetch(`${base}/international/countries/${encodeURIComponent(countrySlug)}`, {
      next: { revalidate: 120 },
    });
    if (!res.ok) return null;
    return (await res.json()) as CountryDetailData;
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ countrySlug: string }>;
}): Promise<Metadata> {
  const { countrySlug } = await params;
  const country = await fetchCountryDetail(countrySlug);
  if (!country) {
    return { title: "Country Not Found | Tripora International" };
  }
  return {
    title: `${country.name} Travel Guide — Visa, Best Season, Attractions & Budget`,
    description: country.description,
  };
}

export default async function CountryDetailPage({
  params,
}: {
  params: Promise<{ countrySlug: string }>;
}) {
  const { countrySlug } = await params;
  const country = await fetchCountryDetail(countrySlug);
  if (!country) {
    notFound();
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#071411] text-[#F5F3EC]">
      <SiteHeader />
      <CountryDetailClient country={country} />
      <SiteFooter />
    </div>
  );
}
