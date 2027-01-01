import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import {
  getSupabaseAnonKey,
  getSupabaseServiceRoleKey,
  getSupabaseUrl,
} from './config.ts';
import { cacheGet, cacheSet } from './cache.ts';

let cachedAdminClient: SupabaseClient | null = null;
let cachedAdminSignature = '';

export function resetAdminClientCache(): void {
  cachedAdminClient = null;
  cachedAdminSignature = '';
}

export function getAdminClient(): SupabaseClient {
  const url = getSupabaseUrl();
  const serviceKey = getSupabaseServiceRoleKey();
  if (!url || !serviceKey) {
    throw new Error('SUPABASE_NOT_CONFIGURED');
  }
  const sig = `${url}|${serviceKey.slice(0, 12)}|${serviceKey.length}`;
  if (!cachedAdminClient || cachedAdminSignature !== sig) {
    cachedAdminClient = createClient(url, serviceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    });
    cachedAdminSignature = sig;
  }
  return cachedAdminClient;
}

export function createEphemeralAnonClient(accessToken?: string): SupabaseClient {
  const url = getSupabaseUrl();
  const anonKey = getSupabaseAnonKey();
  if (!url || !anonKey) {
    throw new Error('SUPABASE_NOT_CONFIGURED');
  }
  return createClient(url, anonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
    global: accessToken
      ? {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      : undefined,
  });
}

/**
 * Fetches all users from Supabase Auth Admin API in paginated batches.
 * Keeps safety limit so accidental huge deployments don't OOM the Node server.
 */
export async function listAllAuthUsers(maxPages = 50, fresh = false): Promise<User[]> {
  const cacheKey = 'auth-users';
  if (!fresh) {
    const cached = cacheGet<User[]>(cacheKey);
    if (cached) return cached;
  }

  const admin = getAdminClient();
  const perPage = 200;
  const first = await admin.auth.admin.listUsers({ page: 1, perPage });
  if (first.error) {
    throw new Error(`خطا در دریافت لیست کاربران از Supabase Auth: ${first.error.message}`);
  }

  const users: User[] = [...(first.data?.users || [])];
  const lastPageRaw = (first.data as { lastPage?: number } | null)?.lastPage;
  const totalRaw = (first.data as { total?: number } | null)?.total;
  const inferredLastPage =
    typeof lastPageRaw === 'number' && lastPageRaw > 0
      ? lastPageRaw
      : typeof totalRaw === 'number' && totalRaw > 0
        ? Math.ceil(totalRaw / perPage)
        : users.length < perPage
          ? 1
          : null;

  if (inferredLastPage && inferredLastPage > 1) {
    const pages = Array.from(
      { length: Math.min(maxPages, inferredLastPage) - 1 },
      (_, index) => index + 2
    );
    const batches = await Promise.all(
      pages.map(async (page) => {
        const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
        if (error) {
          throw new Error(`خطا در دریافت لیست کاربران از Supabase Auth: ${error.message}`);
        }
        return data?.users || [];
      })
    );
    for (const batch of batches) users.push(...batch);
  } else if (users.length === perPage) {
    for (let page = 2; page <= maxPages; page++) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
      if (error) {
        throw new Error(`خطا در دریافت لیست کاربران از Supabase Auth: ${error.message}`);
      }
      const batch = data?.users || [];
      users.push(...batch);
      if (batch.length < perPage) break;
    }
  }

  cacheSet(cacheKey, users);
  return users;
}

/**
 * Revokes all sessions globally for a given user using Supabase Auth Admin REST endpoint.
 */
export async function revokeAllUserSessions(userId: string): Promise<void> {
  const url = getSupabaseUrl();
  const serviceKey = getSupabaseServiceRoleKey();
  if (!url || !serviceKey) {
    throw new Error('SUPABASE_NOT_CONFIGURED');
  }
  const endpoint = `${url}/auth/v1/admin/users/${encodeURIComponent(userId)}/logout?scope=global`;
  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${serviceKey}`,
      apikey: serviceKey,
      'Content-Type': 'application/json',
    },
  });
  if (!resp.ok) {
    const body = await resp.text().catch(() => '');
    throw new Error(
      `خروج اجباری کاربر با خطا مواجه شد (${resp.status})${body ? `: ${body.slice(0, 140)}` : ''}`
    );
  }
}

export function isTableMissingError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  if (err.code === '42P01' || err.code === 'PGRST205') return true;
  const msg = (err.message || '').toLowerCase();
  return msg.includes('does not exist') || msg.includes('could not find the table');
}

export function isColumnMissingError(
  err: { code?: string; message?: string } | null | undefined,
  column?: string
): boolean {
  if (!err) return false;
  if (err.code === '42703' || err.code === 'PGRST204') return true;
  const msg = (err.message || '').toLowerCase();
  const mentionsColumn = column ? msg.includes(column.toLowerCase()) : msg.includes('column');
  return mentionsColumn && (msg.includes('does not exist') || msg.includes('could not find') || msg.includes('schema cache'));
}
