import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "TRIPORA — Global Travel Discovery & AI Trip Planner",
    short_name: "tripora",
    description:
      "India-first travel discovery, interactive MapLibre maps, Open-Meteo weather, and grounded AI itineraries.",
    start_url: "/",
    display: "standalone",
    background_color: "#071411",
    theme_color: "#2E3A8C",
    icons: [
      {
        src: "/brand/favicon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
      {
        src: "/brand/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/brand/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
