export function formatCurrency(
  amountUsd: number | null | undefined,
  currency = "USD",
  locale = "en-US",
  rateFromUsd = 1
): string {
  if (amountUsd === null || amountUsd === undefined || Number.isNaN(amountUsd)) {
    return "Estimate unavailable";
  }
  const converted = amountUsd * rateFromUsd;
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: converted >= 100 ? 0 : 2,
  }).format(converted);
}

export function formatDurationMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

export function formatDistance(km: number | null | undefined, unit: "metric" | "imperial" = "metric"): string {
  if (km === null || km === undefined) return "";
  if (unit === "imperial") {
    const miles = km * 0.621371;
    return `${miles.toFixed(1)} mi`;
  }
  return `${km.toFixed(1)} km`;
}
