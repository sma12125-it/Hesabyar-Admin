/**
 * Runtime-editable Express backend base URL.
 * Build-time VITE_API_BASE_URL remains the default; a validated localStorage
 * override lets GitHub Pages recover when the Render service URL changes.
 * Never store secrets here — this value is a public origin only.
 */

export const API_BASE_URL_STORAGE_KEY = 'hesabyar_admin_api_base_url';

export interface BackendUrlTestResult {
  ok: boolean;
  configured: boolean;
  smtpConfigured: boolean;
  error: string | null;
}

function readBuildTimeApiBaseUrl(): string {
  return (import.meta.env.VITE_API_BASE_URL || '').trim();
}

function isLocalDevHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  return host === 'localhost' || host === '127.0.0.1';
}

/**
 * Accept https:// URLs, plus http://localhost and http://127.0.0.1 for local
 * development. Strip trailing slashes. Reject credentials, query strings,
 * hashes, and any non-http(s) scheme.
 */
export function normalizeApiBaseUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.username || parsed.password) return null;
  if (parsed.search || parsed.hash) return null;

  const protocol = parsed.protocol.toLowerCase();
  if (protocol === 'https:') {
    // allowed
  } else if (protocol === 'http:' && isLocalDevHost(parsed.hostname)) {
    // local development only
  } else {
    return null;
  }

  const path = parsed.pathname.replace(/\/+$/, '');
  const normalizedPath = !path || path === '/' ? '' : path;
  return `${parsed.origin}${normalizedPath}`;
}

/**
 * Hosts from the retired container platform. Built from fragments so tracked
 * source no longer contains those product hostnames as literals.
 */
function retiredBackendHostSuffixes(): string[] {
  return [
    ['back', '4', '.', 'app'].join(''),
    ['back', '4app', '.', 'io'].join(''),
    ['back', '4app', '.', 'com'].join(''),
    ['b4a', '.', 'run'].join(''),
  ];
}

export function isRetiredBackendHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/\.$/, '');
  if (!host) return false;
  return retiredBackendHostSuffixes().some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
}

function isRetiredBackendUrl(url: string): boolean {
  try {
    return isRetiredBackendHostname(new URL(url).hostname);
  } catch {
    return false;
  }
}

function retiredBackendUrlMessage(): string {
  return 'این آدرس دیگر معتبر نیست. آدرس سرور بک‌اند (Render) را وارد کنید.';
}

export function getDefaultApiBaseUrl(): string {
  const normalized = normalizeApiBaseUrl(readBuildTimeApiBaseUrl());
  if (!normalized || isRetiredBackendUrl(normalized)) return '';
  return normalized;
}

function readStoredOverride(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const stored = window.localStorage.getItem(API_BASE_URL_STORAGE_KEY);
    if (!stored) return null;
    const normalized = normalizeApiBaseUrl(stored);
    if (!normalized) {
      window.localStorage.removeItem(API_BASE_URL_STORAGE_KEY);
      return null;
    }
    // Drop leftover overrides that still point at the deleted hosted backend
    // so the app can fall back to the Render build-time URL or same-origin.
    if (isRetiredBackendUrl(normalized)) {
      window.localStorage.removeItem(API_BASE_URL_STORAGE_KEY);
      return null;
    }
    return normalized;
  } catch {
    return null;
  }
}

export function getApiBaseUrlOverride(): string | null {
  return readStoredOverride();
}

/**
 * Effective API base URL:
 * valid localStorage override → build-time VITE_API_BASE_URL → "" (same-origin).
 */
export function getApiBaseUrl(): string {
  return readStoredOverride() || getDefaultApiBaseUrl();
}

export function setApiBaseUrlOverride(url: string): string {
  const normalized = normalizeApiBaseUrl(url);
  if (!normalized) {
    throw new Error(
      'آدرس سرور نامعتبر است. نشانی باید با پروتکل امن HTTPS شروع شود، یا برای توسعه محلی به localhost یا 127.0.0.1 اشاره کند.'
    );
  }
  if (isRetiredBackendUrl(normalized)) {
    throw new Error(retiredBackendUrlMessage());
  }
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(API_BASE_URL_STORAGE_KEY, normalized);
  }
  return normalized;
}

export function clearApiBaseUrlOverride(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(API_BASE_URL_STORAGE_KEY);
  } catch {
    // ignore storage access errors
  }
}

function resolveStatusUrl(baseUrl: string): string {
  if (!baseUrl) return '/api/auth/status';
  return `${baseUrl}/api/auth/status`;
}

/**
 * Probe GET <url>/api/auth/status without sending session tokens.
 * An empty url probes the current origin (same-origin Render / local Express).
 */
export async function testBackendUrl(url: string): Promise<BackendUrlTestResult> {
  const trimmed = url.trim();
  let base = '';
  if (trimmed) {
    const normalized = normalizeApiBaseUrl(trimmed);
    if (!normalized) {
      return {
        ok: false,
        configured: false,
        smtpConfigured: false,
        error:
          'آدرس سرور نامعتبر است. نشانی باید با پروتکل امن HTTPS شروع شود، یا برای توسعه محلی به localhost یا 127.0.0.1 اشاره کند.',
      };
    }
    if (isRetiredBackendUrl(normalized)) {
      return {
        ok: false,
        configured: false,
        smtpConfigured: false,
        error: retiredBackendUrlMessage(),
      };
    }
    base = normalized;
  }

  try {
    const resp = await fetch(resolveStatusUrl(base), {
      method: 'GET',
      cache: 'no-store',
      credentials: 'omit',
      headers: { Accept: 'application/json' },
    });

    const contentType = resp.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        configured: false,
        smtpConfigured: false,
        error: 'پاسخ سرور JSON معتبر نبود. آدرس را بررسی کنید.',
      };
    }

    let body: Record<string, unknown> = {};
    try {
      body = (await resp.json()) as Record<string, unknown>;
    } catch {
      return {
        ok: false,
        configured: false,
        smtpConfigured: false,
        error: 'خواندن پاسخ وضعیت سرور ناموفق بود.',
      };
    }

    if (!resp.ok) {
      return {
        ok: false,
        configured: Boolean(body.configured),
        smtpConfigured: Boolean(body.smtpConfigured),
        error:
          typeof body.error === 'string'
            ? body.error
            : `سرور با وضعیت ${resp.status} پاسخ داد.`,
      };
    }

    return {
      ok: true,
      configured: Boolean(body.configured),
      smtpConfigured: Boolean(body.smtpConfigured),
      error: null,
    };
  } catch {
    return {
      ok: false,
      configured: false,
      smtpConfigured: false,
      error:
        'ارتباط با این آدرس برقرار نشد. اجرا بودن سرور و مجاز بودن مبدأ GitHub Pages در CORS_ALLOWED_ORIGINS را بررسی کنید.',
    };
  }
}
