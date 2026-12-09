import { API_BASE_URL } from "./api";

export type TriporaAnalyticsEvent =
  | "search"
  | "plan_trip_start"
  | "ai_question"
  | "booking_click";

export function trackEvent(
  eventName: TriporaAnalyticsEvent,
  properties: Record<string, string | number | boolean | null | undefined> = {}
) {
  if (typeof window === "undefined") return;

  const cleaned: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(properties)) {
    if (v !== null && v !== undefined && v !== "") {
      cleaned[k] = v;
    }
  }

  const body = JSON.stringify({
    event_name: eventName,
    path: window.location.pathname,
    properties: cleaned,
  });

  const endpoint = `${API_BASE_URL}/analytics/events`;
  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([body], { type: "application/json" });
      if (navigator.sendBeacon(endpoint, blob)) {
        return;
      }
    }
    void fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
      credentials: "include",
    });
  } catch {
    // Analytics must never interrupt user flows
  }
}
