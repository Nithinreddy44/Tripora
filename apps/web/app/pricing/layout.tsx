import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Tripora Premium Pricing",
  description:
    "Compare Tripora Explorer (Free) and Tripora Premium for PDF itinerary exports, offline PWA access, and unlimited AI trip planning.",
};

export default function PricingLayout({ children }: { children: React.ReactNode }) {
  return children;
}
