import type { SessionTokens } from '../types/admin';
import { getApiBaseUrl } from './apiBaseUrl';
import {
  clearAdminClientCache,
  invalidateAdminClientCache,
  peekAdminCache,
  withFreshParam,
  writeAdminCache,
} from './queryCache';

export {
  clearAdminClientCache,
  invalidateAdminClientCache,
  peekAdminCache,
} from './queryCache';

export {
  API_BASE_URL_STORAGE_KEY,
  clearApiBaseUrlOverride,
  getApiBaseUrl,
  getApiBaseUrlOverride,
  getDefaultApiBaseUrl,
  normalizeApiBaseUrl,
  setApiBaseUrlOverride,
  testBackendUrl,
} from './apiBaseUrl';
export type { BackendUrlTestResult } from './apiBaseUrl';

export function resolveApiUrl(path: string): string {
  const base = getApiBaseUrl();
  if (!base) return path;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${base}${normalizedPath}`;
}

/**
 * Security: Keep auth tokens strictly in JS memory rather than localStorage/sessionStorage.
 */
let currentTokens: SessionTokens | null = null;
let onUnauthorizedHandler: (() => void) | null = null;

export function setSessionTokens(tokens: SessionTokens | null) {
  currentTokens = tokens;
}

export function getSessionTokens(): SessionTokens | null {
  return currentTokens;
}

export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorizedHandler = handler;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function tryRefreshTokens(): Promise<boolean> {
  if (!currentTokens?.refreshToken) return false;
  try {
    const resp = await fetch(resolveApiUrl('/api/auth/refresh'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: currentTokens.refreshToken }),
    });
    if (!resp.ok) return false;
    const data = await resp.json();
    if (data?.session?.accessToken && data?.session?.refreshToken) {
      currentTokens = data.session;
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { auth?: boolean } = {}
): Promise<T> {
  const { auth = true, headers, ...rest } = options;

  const exec = async (tokenOverride?: string) => {
    const reqHeaders = new Headers(headers);
    if (!reqHeaders.has('Content-Type') && rest.body !== undefined) {
      reqHeaders.set('Content-Type', 'application/json');
    }
    const token = tokenOverride ?? currentTokens?.accessToken;
    if (auth && token) {
      reqHeaders.set('Authorization', `Bearer ${token}`);
    }
    return fetch(resolveApiUrl(path), {
      ...rest,
      headers: reqHeaders,
    });
  };

  let resp: Response;
  try {
    resp = await exec();
  } catch {
    throw new ApiError(
      getApiBaseUrl()
        ? 'ارتباط با سرور بک‌اند برقرار نشد. آدرس سرور بک‌اند (Render)، وضعیت اجرا بودن سرور و تنظیم CORS_ALLOWED_ORIGINS را بررسی کنید.'
        : 'ارتباط با سرور برنامه برقرار نشد. ممکن است سرور در حال راه‌اندازی مجدد باشد.',
      0,
      'NETWORK_ERROR'
    );
  }

  if (auth && resp.status === 401 && currentTokens?.refreshToken) {
    const refreshed = await tryRefreshTokens();
    if (refreshed && currentTokens?.accessToken) {
      resp = await exec(currentTokens.accessToken);
    }
  }

  const contentType = resp.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');

  let body: Record<string, unknown> = {};
  if (isJson) {
    try {
      body = (await resp.json()) as Record<string, unknown>;
    } catch {
      body = {};
    }
  } else if (resp.ok) {
    throw new ApiError(
      'پاسخ دریافتی از سرور API معتبر نیست (احتمالاً برنامه روی میزبان استاتیک مثل GitHub Pages بدون آدرس بک‌اند اجرا شده است).',
      502,
      'STATIC_HOST_NO_API'
    );
  }

  if (!resp.ok) {
    if (auth && (resp.status === 401 || body.code === 'INVALID_TOKEN')) {
      currentTokens = null;
      clearAdminClientCache();
      onUnauthorizedHandler?.();
    }
    const isMissingStaticApi = !isJson && resp.status === 404;
    throw new ApiError(
      typeof body.error === 'string'
        ? body.error
        : isMissingStaticApi
          ? 'سرور بک‌اند روی این دامنه در دسترس نیست. آدرس سرور Render را در تنظیمات یا صفحه ورود وارد کنید.'
          : 'خطا در ارتباط با سرور. لطفاً دوباره تلاش کنید.',
      resp.status,
      typeof body.code === 'string'
        ? body.code
        : isMissingStaticApi
          ? 'STATIC_HOST_NO_API'
          : undefined
    );
  }

  const method = String(rest.method || 'GET').toUpperCase();
  if (method !== 'GET' && path.startsWith('/api/admin')) {
    invalidateAdminClientCache();
  }

  return body as T;
}

export async function apiGet<T>(
  path: string,
  options: { fresh?: boolean; auth?: boolean } = {}
): Promise<T> {
  const requestPath = withFreshParam(path, options.fresh);
  const data = await apiRequest<T>(requestPath, {
    auth: options.auth,
    headers: options.fresh ? { 'Cache-Control': 'no-cache' } : undefined,
  });
  if (path.startsWith('/api/admin')) {
    writeAdminCache(path, data);
  }
  return data;
}

export async function apiGetSwr<T>(
  path: string,
  options: {
    fresh?: boolean;
    onCache?: (data: T) => void;
  } = {}
): Promise<T> {
  if (!options.fresh) {
    const cached = peekAdminCache<T>(path);
    if (cached) options.onCache?.(cached);
  }
  return apiGet<T>(path, { fresh: options.fresh });
}

export function prefetchAdminGet(path: string): void {
  void apiGet(path).catch(() => {
    // Prefetch is best-effort.
  });
}
