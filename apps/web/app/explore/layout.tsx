import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Explore Global Destinations",
  description:
    "Filter verified destinations across India and the world by travel style, duration, daily budget, and interactive MapLibre atlas.",
};

export default function ExploreLayout({ children }: { children: React.ReactNode }) {
  return children;
}
