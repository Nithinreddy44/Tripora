export interface TransitHubTemplate {
  mode: "Flight" | "Train" | "Bus";
  hub_name: string;
  hub_code: string;
  summary: string;
  estimated_transfer: string;
}

export interface IndiaAttractionTemplate {
  slug: string;
  name: string;
  category: "spiritual" | "heritage" | "nature" | "culture" | "beaches" | "adventure";
  description: string;
  latitude: number;
  longitude: number;
  recommendedMinutes: number;
}

export interface IndiaDestinationTemplate {
  slug: string;
  name: string;
  countryIso: "IND";
  regionName: string;
  tagline: string;
  summary: string;
  latitude: number;
  longitude: number;
  daysMin: number;
  daysMax: number;
  bestSeason: string;
  dailyBudgetUsd: number;
  styles: string[];
  transit: {
    flights: TransitHubTemplate[];
    trains: TransitHubTemplate[];
    buses: TransitHubTemplate[];
    localNotes: string;
  };
  attractions: IndiaAttractionTemplate[];
}

export function createIndiaDestinationEntry(
  input: IndiaDestinationTemplate
): IndiaDestinationTemplate {
  return {
    ...input,
    countryIso: "IND",
  };
}
