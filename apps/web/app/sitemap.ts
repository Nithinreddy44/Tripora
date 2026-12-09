import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const routes = [
    "",
    "/explore",
    "/plan-trip",
    "/assistant",
    "/community",
    "/stays",
    "/flights",
    "/transport",
    "/activities",
    "/compare",
    "/destinations/rameswaram-india",
    "/destinations/jaipur-india",
    "/destinations/kyoto-japan",
    "/destinations/amalfi-coast-italy",
  ];
  return routes.map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date(),
  }));
}
