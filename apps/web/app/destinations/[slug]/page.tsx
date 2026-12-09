import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { DestinationDetail } from "@tripora/shared-types";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { DestinationDetailClient } from "@/components/destinations/DestinationDetailClient";

const SERVER_API =
  process.env.INTERNAL_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:8000/api/v1";

async function fetchDestination(slug: string): Promise<DestinationDetail | null> {
  try {
    const res = await fetch(`${SERVER_API}/destinations/${slug}`, {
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
  const dest = await fetchDestination(slug);
  if (!dest) {
    return { title: "Destination Not Found" };
  }
  return {
    title: `${dest.name}, ${dest.country_name} — Travel Guide`,
    description: dest.summary,
    openGraph: {
      title: `${dest.name} | TRIPORA`,
      description: dest.summary,
    },
  };
}

export default async function DestinationPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ attraction?: string }>;
}) {
  const { slug } = await params;
  const { attraction } = await searchParams;
  const destination = await fetchDestination(slug);
  if (!destination) {
    notFound();
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "TouristDestination",
    name: destination.name,
    description: destination.summary,
    url: `https://tripora-snowy-nu.vercel.app/destinations/${destination.slug}`,
    geo: {
      "@type": "GeoCoordinates",
      latitude: destination.latitude,
      longitude: destination.longitude,
    },
    containedInPlace: {
      "@type": "Country",
      name: destination.country_name,
    },
    touristType: destination.travel_styles,
  };

  return (
    <div className="flex min-h-screen flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <SiteHeader />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <DestinationDetailClient
          destination={destination}
          initialAttractionSlug={attraction}
        />
      </main>
      <SiteFooter />
    </div>
  );
}
