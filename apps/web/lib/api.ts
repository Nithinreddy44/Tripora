import { createApiClient, ApiError } from "@tripora/api-client";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "/api/v1";

function getCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(^| )${name}=([^;]+)`));
  return match ? decodeURIComponent(match[2]) : null;
}

export const api = createApiClient({
  baseUrl: API_BASE_URL,
  getCsrfToken: () => getCookie("tripora_csrf"),
});

export { ApiError };
