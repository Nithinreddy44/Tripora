import type { MetadataRoute } from "next";

const SITE_URL =
  process.env.NEXT_PUBLIC_APP_URL ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "https://tripora-snowy-nu.vercel.app");

const SERVER_API =
  process.env.INTERNAL_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://127.0.0.1:8000/api/v1";

const FALLBACK_SLUGS = [
  "rameswaram-india",
  "jaipur-india",
  "varanasi-india",
  "munnar-kerala-india",
  "goa-india",
  "hyderabad-india",
  "hampi-india",
  "coorg-india",
  "kyoto-japan",
  "bali-indonesia",
  "singapore-city",
  "amalfi-coast-italy",
  "paris-france",
  "swiss-alps-interlaken",
  "cairo-giza-egypt",
  "cape-town-south-africa",
  "petra-jordan",
  "new-york-city-usa",
  "cusco-machu-picchu-peru",
  "queenstown-new-zealand",
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  let destinationSlugs = FALLBACK_SLUGS;
  try {
    const res = await fetch(`${SERVER_API}/destinations?limit=100`, {
      next: { revalidate: 3600 },
    });
    if (res.ok) {
      const items = (await res.json()) as Array<{ slug: string }>;
      if (Array.isArray(items) && items.length > 0) {
        destinationSlugs = items.map((d) => d.slug);
      }
    }
  } catch {
    // Use static fallback list when backend is unavailable at build time
  }

  const staticRoutes = [
    "",
    "/explore",
    "/explore/map",
    "/plan-trip",
    "/assistant",
    "/pricing",
    "/about",
    "/community",
    "/stays",
    "/flights",
    "/transport",
    "/activities",
    "/compare",
  ];

  const now = new Date();
  return [
    ...staticRoutes.map((route) => ({
      url: `${SITE_URL}${route}`,
      lastModified: now,
    })),
    ...destinationSlugs.map((slug) => ({
      url: `${SITE_URL}/destinations/${slug}`,
      lastModified: now,
    })),
  ];
}
