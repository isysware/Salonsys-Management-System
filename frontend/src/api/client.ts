export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;
  readonly requestId?: string;

  constructor(
    message: string,
    status: number,
    code = 'API_ERROR',
    details?: unknown,
    requestId?: string,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
  }
}

const configuredApiUrl = String(
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_API_BASE_URL ||
  '',
).trim();

function normalizeApiOrigin(value: string): string {
  if (!value) {
    if (import.meta.env.PROD) {
      throw new Error('VITE_API_BASE_URL must be set for production builds.');
    }
    return '';
  }
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error('VITE_API_BASE_URL must be an absolute HTTP(S) URL.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('VITE_API_BASE_URL must use HTTP or HTTPS.');
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error('VITE_API_BASE_URL must not contain credentials, query, or hash values.');
  }
  const path = parsed.pathname.replace(/\/+$/, '');
  if (path && !/^\/api\/v1$/i.test(path)) {
    throw new Error('VITE_API_BASE_URL must be an API origin, optionally ending in /api/v1.');
  }
  return `${parsed.origin}`;
}

export const API_ORIGIN = normalizeApiOrigin(configuredApiUrl);
export const API_BASE_URL = `${API_ORIGIN}/api/v1`;

export function buildApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalizedPath = `/${path.replace(/^\/+/, '')}`;
  if (/^\/api\/v1(?:\/|$)/i.test(normalizedPath)) {
    return `${API_ORIGIN}${normalizedPath}`;
  }
  return `${API_BASE_URL}${normalizedPath}`;
}

let inMemoryAccessToken: string | null = null;
let refreshPromise: Promise<boolean> | null = null;
let onUnauthorizedCallback: (() => void) | null = null;

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function setOnUnauthorized(cb: (() => void) | null): void {
  onUnauthorizedCallback = cb;
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const prefix = `${name}=`;
  const parts = document.cookie.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return null;
}

function getCsrfToken(): string | null {
  return (
    readCookie('salonsys_csrf_token') ||
    readCookie('csrf_token') ||
    readCookie('XSRF-TOKEN')
  );
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  timeoutMs?: number;
  idempotencyKey?: string;
  skipAuthRefresh?: boolean;
  signal?: AbortSignal;
}

async function performRefresh(): Promise<boolean> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const csrf = getCsrfToken();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (csrf) {
        headers['X-CSRF-Token'] = csrf;
      }

      const res = await fetch(buildApiUrl('/api/v1/auth/refresh'), {
        method: 'POST',
        credentials: 'include',
        headers,
      });

      if (!res.ok) {
        inMemoryAccessToken = null;
        return false;
      }

      const json = await res.json().catch(() => null);
      const token = json?.data?.accessToken ?? json?.accessToken ?? null;
      if (typeof token === 'string' && token.length > 0) {
        inMemoryAccessToken = token;
      }
      return typeof token === 'string' && token.length > 0;
    } catch {
      inMemoryAccessToken = null;
      return false;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export async function apiRequest<T = unknown>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const {
    method = 'GET',
    body,
    headers = {},
    timeoutMs = 25000,
    idempotencyKey,
    skipAuthRefresh = false,
    signal: externalSignal,
  } = options;

  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  const finalHeaders: Record<string, string> = { ...headers };

  if (!isFormData && body !== undefined && !finalHeaders['Content-Type']) {
    finalHeaders['Content-Type'] = 'application/json';
  }

  if (inMemoryAccessToken && !finalHeaders['Authorization']) {
    finalHeaders['Authorization'] = `Bearer ${inMemoryAccessToken}`;
  }

  if (method !== 'GET') {
    const csrf = getCsrfToken();
    if (csrf && !finalHeaders['X-CSRF-Token']) {
      finalHeaders['X-CSRF-Token'] = csrf;
    }
  }

  if (idempotencyKey && !finalHeaders['Idempotency-Key']) {
    finalHeaders['Idempotency-Key'] = idempotencyKey;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', () => controller.abort(), { once: true });
    }
  }

  const url = buildApiUrl(path);

  try {
    const res = await fetch(url, {
      method,
      credentials: 'include',
      headers: finalHeaders,
      body: isFormData ? (body as FormData) : body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    const isAuthEndpoint =
      path.includes('/auth/login') ||
      path.includes('/auth/refresh') ||
      path.includes('/auth/logout');

    if (res.status === 401 && !skipAuthRefresh && !isAuthEndpoint) {
      const refreshed = await performRefresh();
      if (refreshed) {
        return apiRequest<T>(path, { ...options, skipAuthRefresh: true });
      }
      if (onUnauthorizedCallback) {
        onUnauthorizedCallback();
      }
    }

    const contentType = res.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    const payload = isJson ? await res.json().catch(() => null) : await res.text().catch(() => null);

    if (!res.ok) {
      const errObj = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null;
      const nestedError =
        errObj?.error && typeof errObj.error === 'object'
          ? (errObj.error as Record<string, unknown>)
          : null;

      const message =
        (nestedError?.message as string) ||
        (errObj?.message as string) ||
        `Request failed with status ${res.status}`;
      const code =
        (nestedError?.code as string) ||
        (errObj?.code as string) ||
        'API_ERROR';
      const details = nestedError?.details ?? errObj?.details;
      const requestId = (errObj?.requestId as string) || res.headers.get('x-request-id') || undefined;

      throw new ApiError(message, res.status, code, details, requestId);
    }

    if (method !== 'GET' && !path.includes('/auth/') && typeof window !== 'undefined') {
      window.dispatchEvent(new Event('salonsys:mutation'));
    }

    if (payload && typeof payload === 'object' && 'data' in (payload as Record<string, unknown>)) {
      return (payload as { data: T }).data;
    }

    return payload as T;
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError('Request timed out or was cancelled.', 408, 'REQUEST_TIMEOUT');
    }
    throw new ApiError(
      err instanceof Error ? err.message : 'Network request failed.',
      0,
      'NETWORK_ERROR',
    );
  } finally {
    clearTimeout(timeoutId);
  }
}

export const api = {
  get: <T = unknown>(path: string, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'GET' }),
  post: <T = unknown>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'POST', body }),
  put: <T = unknown>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'PUT', body }),
  patch: <T = unknown>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'PATCH', body }),
  del: <T = unknown>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'DELETE', body }),
  upload: <T = unknown>(path: string, formData: FormData, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'POST', body: formData }),
};
