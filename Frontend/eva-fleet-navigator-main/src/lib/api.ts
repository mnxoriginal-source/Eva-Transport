/**
 * Central API client for the EVA Transport ASP.NET Core backend.
 *
 * - Base URL comes from VITE_API_BASE_URL ("" = same origin, e.g. through the Vite dev proxy).
 * - The short-lived access token is kept in memory only (never in localStorage).
 * - The refresh token lives in an httpOnly cookie set by the API; on a 401 the client
 *   transparently calls /api/auth/refresh once (single-flight) and retries the request.
 * - Errors are normalised from RFC 7807 ProblemDetails into ApiError.
 */
import type { AuthResponse, MeDto } from "./types";

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/+$/, "");

let accessToken: string | null = null;
let accessExpiresAt = 0;
let refreshInFlight: Promise<AuthResponse | null> | null = null;
const sessionListeners = new Set<(me: MeDto | null) => void>();

export const session = {
  get token() {
    return accessToken;
  },
  set(auth: AuthResponse | null) {
    accessToken = auth?.accessToken ?? null;
    accessExpiresAt = auth ? new Date(auth.expiresAt).getTime() : 0;
    sessionListeners.forEach((l) => l(auth?.user ?? null));
  },
  /** Called with the new user after every refresh, or null when the session is lost. */
  subscribe(listener: (me: MeDto | null) => void) {
    sessionListeners.add(listener);
    return () => { sessionListeners.delete(listener); };
  },
};

export class ApiError extends Error {
  status: number;
  fieldErrors?: Record<string, string[]>;
  /** Machine-readable reason, e.g. "vehicle_assigned". */
  code?: string;
  /** The whole ProblemDetails body (extra values such as "assignedTo"). */
  extra: Record<string, unknown>;
  constructor(status: number, message: string, fieldErrors?: Record<string, string[]>, extra: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
    this.extra = extra;
    this.code = typeof extra.code === "string" ? extra.code : undefined;
  }
}

async function toApiError(res: Response): Promise<ApiError> {
  let message = res.status === 429 ? "Too many requests. Please wait a moment and try again." : `Request failed (${res.status})`;
  let fieldErrors: Record<string, string[]> | undefined;
  let extra: Record<string, unknown> = {};
  try {
    const data = await res.json();
    if (data && typeof data === "object") extra = data;
    if (data?.errors && typeof data.errors === "object") {
      fieldErrors = data.errors;
      const first = Object.values(data.errors as Record<string, string[]>).flat()[0];
      message = first ?? data.title ?? message;
    } else if (data?.detail) message = data.detail;
    else if (data?.title) message = data.title;
  } catch {
    /* non-JSON body */
  }
  return new ApiError(res.status, message, fieldErrors, extra);
}

/** Refreshes the access token using the httpOnly refresh cookie. Returns null when there is no valid session. */
export function refreshSession(): Promise<AuthResponse | null> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/auth/refresh`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        });
        if (!res.ok) {
          session.set(null);
          return null;
        }
        const auth = (await res.json()) as AuthResponse;
        session.set(auth);
        return auth;
      } catch {
        return null;
      } finally {
        refreshInFlight = null;
      }
    })();
  }
  return refreshInFlight;
}

/** Returns a valid access token, refreshing it when it expires within 30 seconds. Used by SignalR. */
export async function getFreshToken(): Promise<string> {
  if (accessToken && Date.now() < accessExpiresAt - 30_000) return accessToken;
  const auth = await refreshSession();
  return auth?.accessToken ?? "";
}

type Options = { skipAuthRefresh?: boolean; signal?: AbortSignal };

async function request<T>(method: string, path: string, body?: unknown, opts: Options = {}): Promise<T> {
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  const send = () =>
    fetch(`${API_BASE_URL}${path}`, {
      method,
      credentials: "include",
      signal: opts.signal,
      headers: {
        ...(body !== undefined && !isForm ? { "Content-Type": "application/json" } : {}),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
    });

  let res: Response;
  try {
    res = await send();
  } catch {
    throw new ApiError(0, "Cannot reach the EVA Transport server. Check your connection.");
  }

  if (res.status === 401 && !opts.skipAuthRefresh) {
    const refreshed = await refreshSession();
    if (refreshed) res = await send();
  }
  if (!res.ok) throw await toApiError(res);
  if (res.status === 204) return undefined as T;
  const type = res.headers.get("content-type") ?? "";
  return (type.includes("json") ? await res.json() : await res.text()) as T;
}

/** Builds a query string, skipping empty values. */
export function qs(params: Record<string, unknown>): string {
  const p = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v === undefined || v === null || v === "") return;
    p.set(k, String(v));
  });
  const s = p.toString();
  return s ? `?${s}` : "";
}

export const api = {
  get: <T>(path: string, opts?: Options) => request<T>("GET", path, undefined, opts),
  post: <T>(path: string, body?: unknown, opts?: Options) => request<T>("POST", path, body ?? {}, opts),
  put: <T>(path: string, body: unknown) => request<T>("PUT", path, body),
  patch: <T>(path: string, body: unknown) => request<T>("PATCH", path, body),
  del: <T = void>(path: string) => request<T>("DELETE", path),
  upload: <T>(path: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<T>("POST", path, form);
  },
  /** Downloads an authorised file and opens it via an object URL (the token is never put in a URL). */
  async download(path: string, fileName: string) {
    const doFetch = () => fetch(`${API_BASE_URL}${path}`, { credentials: "include", headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {} });
    let res = await doFetch();
    if (res.status === 401 && (await refreshSession())) res = await doFetch();
    if (!res.ok) throw await toApiError(res);
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },
};

export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  if (e instanceof Error) return e.message;
  return "Something went wrong.";
}
