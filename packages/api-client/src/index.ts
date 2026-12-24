export class ApiError extends Error {
  status: number;
  detail: string;
  code?: string;

  constructor(status: number, detail: string, code?: string) {
    super(detail);
    this.status = status;
    this.detail = detail;
    this.code = code;
  }
}

export interface ApiClientConfig {
  baseUrl: string;
  getCsrfToken?: () => string | null;
}

export function createApiClient(config: ApiClientConfig) {
  let refreshPromise: Promise<boolean> | null = null;

  async function tryRefreshSession(): Promise<boolean> {
    if (refreshPromise) return refreshPromise;
    refreshPromise = (async () => {
      try {
        const csrf = config.getCsrfToken?.();
        const headers = new Headers({ "Content-Type": "application/json" });
        if (csrf) {
          headers.set("X-CSRF-Token", csrf);
        }
        const refreshRes = await fetch(`${config.baseUrl.replace(/\/$/, "")}/auth/refresh`, {
          method: "POST",
          headers,
          credentials: "include",
        });
        return refreshRes.ok;
      } catch {
        return false;
      } finally {
        refreshPromise = null;
      }
    })();
    return refreshPromise;
  }

  async function request<T>(path: string, init: RequestInit = {}, allowRefresh = true): Promise<T> {
    const url = `${config.baseUrl.replace(/\/$/, "")}${path}`;
    const headers = new Headers(init.headers);
    if (!headers.has("Content-Type") && !(init.body instanceof FormData)) {
      headers.set("Content-Type", "application/json");
    }
    const csrf = config.getCsrfToken?.();
    if (csrf && init.method && !["GET", "HEAD", "OPTIONS"].includes(init.method.toUpperCase())) {
      headers.set("X-CSRF-Token", csrf);
    }

    const res = await fetch(url, {
      ...init,
      headers,
      credentials: "include",
    });

    if (
      res.status === 401 &&
      allowRefresh &&
      !path.startsWith("/auth/login") &&
      !path.startsWith("/auth/register") &&
      !path.startsWith("/auth/refresh") &&
      !path.startsWith("/auth/logout")
    ) {
      const refreshed = await tryRefreshSession();
      if (refreshed) {
        return request<T>(path, init, false);
      }
    }

    if (!res.ok) {
      let detail = `Request failed (${res.status})`;
      let code: string | undefined;
      try {
        const body = await res.json();
        detail = body.detail || body.message || detail;
        code = body.code;
      } catch {
        // non-JSON response
      }
      throw new ApiError(res.status, detail, code);
    }

    if (res.status === 204) {
      return undefined as T;
    }
    return res.json() as Promise<T>;
  }

  return {
    get: <T>(path: string, init?: RequestInit) => request<T>(path, { ...init, method: "GET" }),
    post: <T>(path: string, body?: unknown, init?: RequestInit) =>
      request<T>(path, {
        ...init,
        method: "POST",
        body: body !== undefined ? JSON.stringify(body) : undefined,
      }),
    patch: <T>(path: string, body?: unknown, init?: RequestInit) =>
      request<T>(path, {
        ...init,
        method: "PATCH",
        body: body !== undefined ? JSON.stringify(body) : undefined,
      }),
    delete: <T>(path: string, init?: RequestInit) => request<T>(path, { ...init, method: "DELETE" }),
  };
}
