export type AffiliateCategory = "accommodation" | "flights" | "activities" | "transportation";

export interface AffiliatePartnerConfig {
  id: string;
  label: string;
  baseUrl: string;
  queryParam: string;
  partnerIdEnv?: string;
}

export const AFFILIATE_PARTNERS: Record<AffiliateCategory, AffiliatePartnerConfig> = {
  accommodation: {
    id: process.env.NEXT_PUBLIC_STAYS_PARTNER_ID || "tripora-stays",
    label: "Booking.com",
    baseUrl: "https://www.booking.com/searchresults.html",
    queryParam: "ss",
  },
  flights: {
    id: process.env.NEXT_PUBLIC_FLIGHTS_PARTNER_ID || "tripora-flights",
    label: "Skyscanner",
    baseUrl: "https://www.skyscanner.com/transport/flights-from/",
    queryParam: "q",
  },
  activities: {
    id: process.env.NEXT_PUBLIC_ACTIVITIES_PARTNER_ID || "tripora-activities",
    label: "GetYourGuide",
    baseUrl: "https://www.getyourguide.com/s/",
    queryParam: "q",
  },
  transportation: {
    id: process.env.NEXT_PUBLIC_TRANSIT_PARTNER_ID || "tripora-transit",
    label: "Rome2Rio",
    baseUrl: "https://www.rome2rio.com/s/",
    queryParam: "q",
  },
};

export function buildAffiliateBookingUrl(params: {
  category: AffiliateCategory | string;
  title: string;
  locationLabel?: string | null;
  directBookingUrl?: string | null;
}): { url: string; partnerLabel: string; isDirectProvider: boolean } {
  const cat = (
    params.category in AFFILIATE_PARTNERS ? params.category : "activities"
  ) as AffiliateCategory;
  const partner = AFFILIATE_PARTNERS[cat];
  const searchQuery = [params.title, params.locationLabel].filter(Boolean).join(" ").trim();

  const target = params.directBookingUrl
    ? new URL(params.directBookingUrl)
    : (() => {
        const u = new URL(partner.baseUrl);
        if (searchQuery) {
          u.searchParams.set(partner.queryParam, searchQuery);
        }
        return u;
      })();

  target.searchParams.set("utm_source", "tripora");
  target.searchParams.set("utm_medium", "affiliate");
  target.searchParams.set("utm_campaign", cat);
  target.searchParams.set("utm_content", partner.id);

  return {
    url: target.toString(),
    partnerLabel: partner.label,
    isDirectProvider: Boolean(params.directBookingUrl),
  };
}
