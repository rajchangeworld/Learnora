/**
 * Typed API client. Every request goes through here so error handling,
 * auth headers and token refresh live in one place.
 *
 * Auth model: the short-lived access token lives only in memory (never
 * localStorage, so XSS can't lift a long-lived credential). The refresh token
 * is an httpOnly cookie the browser sends to /api/auth/refresh.
 */

const BASE_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '';

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiEnvelope<T> {
  data: T;
  meta?: PageMeta;
}

export interface FieldIssue {
  location?: string;
  path: string;
  message: string;
}

export class ApiRequestError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiRequestError';
  }

  /** Field-level validation messages keyed by field name. */
  get fieldErrors(): Record<string, string> {
    if (!Array.isArray(this.details)) return {};
    const out: Record<string, string> = {};
    for (const d of this.details as FieldIssue[]) if (d?.path && !out[d.path]) out[d.path] = d.message;
    return out;
  }
}

type Query = Record<string, string | number | boolean | undefined | null>;

// ── access token (memory only) ───────────────────────────
let accessToken: string | null = null;
type SessionListener = (session: { accessToken: string; user: unknown } | null) => void;
let onSession: SessionListener | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}
/** AuthProvider subscribes so a silent refresh can update the signed-in user. */
export function setSessionListener(fn: SessionListener | null) {
  onSession = fn;
}

function buildUrl(path: string, query?: Query): string {
  const url = `${BASE_URL}/api${path}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== null && v !== '') params.set(k, String(v));
  }
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

interface RequestOptions {
  method?: string;
  query?: Query;
  body?: unknown;
  signal?: AbortSignal;
  /** Internal: prevents refresh loops. */
  retried?: boolean;
}

async function rawRequest(path: string, options: RequestOptions): Promise<Response> {
  try {
    return await fetch(buildUrl(path, options.query), {
      method: options.method ?? 'GET',
      headers: {
        Accept: 'application/json',
        ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      credentials: 'include',
      signal: options.signal,
    });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw new ApiRequestError(0, 'NETWORK_ERROR', 'Could not reach Learnora. Check your connection and try again.');
  }
}

// One refresh at a time, shared by every request that hit a 401 together.
let refreshing: Promise<boolean> | null = null;

export function refreshSession(): Promise<boolean> {
  refreshing ??= (async () => {
    try {
      const res = await rawRequest('/auth/refresh', { method: 'POST', retried: true });
      if (!res.ok) {
        setAccessToken(null);
        onSession?.(null);
        return false;
      }
      const payload = (await res.json()) as ApiEnvelope<{ accessToken: string; user: unknown }>;
      setAccessToken(payload.data.accessToken);
      onSession?.(payload.data);
      return true;
    } catch {
      return false;
    } finally {
      setTimeout(() => (refreshing = null), 0);
    }
  })();
  return refreshing;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<ApiEnvelope<T>> {
  const res = await rawRequest(path, options);

  if (res.status === 401 && accessToken && !options.retried && !path.startsWith('/auth/')) {
    if (await refreshSession()) return apiRequest<T>(path, { ...options, retried: true });
  }
  if (res.status === 204) return { data: undefined as T };

  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    const e = payload?.error;
    throw new ApiRequestError(
      res.status,
      e?.code ?? 'HTTP_ERROR',
      e?.message ?? (res.status >= 500 ? 'The server had a problem. Please try again shortly.' : 'Request failed.'),
      e?.details,
    );
  }
  return payload as ApiEnvelope<T>;
}

/** Multipart upload (admin). Returns the stored file reference. */
export async function uploadFile(file: File): Promise<{ url: string; name: string; size: number; mime: string }> {
  const form = new FormData();
  form.append('file', file);
  const send = () =>
    fetch(buildUrl('/admin/uploads'), {
      method: 'POST',
      body: form,
      credentials: 'include',
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    });
  let res = await send();
  if (res.status === 401 && (await refreshSession())) res = await send();
  const payload = await res.json().catch(() => null);
  if (!res.ok) throw new ApiRequestError(res.status, payload?.error?.code ?? 'HTTP_ERROR', payload?.error?.message ?? 'Upload failed.');
  return payload.data;
}

/** Absolute URL for files served by the API (/uploads/...). */
export function fileUrl(url?: string): string | undefined {
  if (!url) return undefined;
  return /^https?:\/\//.test(url) ? url : `${BASE_URL}${url}`;
}

export const api = {
  get: <T>(path: string, query?: Query, signal?: AbortSignal) => apiRequest<T>(path, { query, signal }),
  post: <T>(path: string, body?: unknown) => apiRequest<T>(path, { method: 'POST', body }),
  put: <T>(path: string, body?: unknown) => apiRequest<T>(path, { method: 'PUT', body }),
  patch: <T>(path: string, body?: unknown) => apiRequest<T>(path, { method: 'PATCH', body }),
  delete: <T>(path: string, body?: unknown) => apiRequest<T>(path, { method: 'DELETE', body }),
};
