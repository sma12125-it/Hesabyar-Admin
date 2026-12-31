import type { SessionTokens } from '../types/admin';

/**
 * Optional external Express backend base URL (used when frontend is deployed
 * as a static site on GitHub Pages). Never store secrets in VITE_* variables.
 */
export function getApiBaseUrl(): string {
  const raw = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  return raw;
}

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
        ? 'ارتباط با سرور بک‌اند برقرار نشد. آدرس VITE_API_BASE_URL، وضعیت اجرا بودن سرور و تنظیم CORS_ALLOWED_ORIGINS را بررسی کنید.'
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
      onUnauthorizedHandler?.();
    }
    const isMissingStaticApi = !isJson && resp.status === 404;
    throw new ApiError(
      typeof body.error === 'string'
        ? body.error
        : isMissingStaticApi
          ? 'سرور بک‌اند روی این دامنه در دسترس نیست. برای اجرا روی GitHub Pages، متغیر عمومی VITE_API_BASE_URL را به آدرس سرور Express متصل کنید.'
          : 'خطا در ارتباط با سرور. لطفاً دوباره تلاش کنید.',
      resp.status,
      typeof body.code === 'string'
        ? body.code
        : isMissingStaticApi
          ? 'STATIC_HOST_NO_API'
          : undefined
    );
  }

  return body as T;
}
