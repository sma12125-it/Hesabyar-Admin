import type { SessionTokens } from '../types/admin';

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
    const resp = await fetch('/api/auth/refresh', {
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
    return fetch(path, {
      ...rest,
      headers: reqHeaders,
    });
  };

  let resp = await exec();

  if (auth && resp.status === 401 && currentTokens?.refreshToken) {
    const refreshed = await tryRefreshTokens();
    if (refreshed && currentTokens?.accessToken) {
      resp = await exec(currentTokens.accessToken);
    }
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await resp.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }

  if (!resp.ok) {
    if (auth && (resp.status === 401 || body.code === 'INVALID_TOKEN')) {
      currentTokens = null;
      onUnauthorizedHandler?.();
    }
    throw new ApiError(
      typeof body.error === 'string'
        ? body.error
        : 'خطا در ارتباط با سرور. لطفاً دوباره تلاش کنید.',
      resp.status,
      typeof body.code === 'string' ? body.code : undefined
    );
  }

  return body as T;
}
