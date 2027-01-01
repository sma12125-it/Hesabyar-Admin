import { createClient } from '@supabase/supabase-js';
import { isTableMissingError } from './supabase.ts';

export interface DbTableCheck {
  name: string;
  exists: boolean;
  accessible: boolean;
  error: string | null;
}

export interface DbProbeResult {
  ok: boolean;
  urlValid: boolean;
  authReachable: boolean;
  anonKeyAccepted: boolean;
  tables: DbTableCheck[];
  summary: string;
  details: string[];
}

const REQUIRED_TABLES = ['profiles', 'snapshots', 'admin_audit_logs', 'admin_settings'] as const;

export function normalizeSupabaseHttpsUrl(raw: string): string | null {
  const value = raw.trim().replace(/\/+$/, '');
  if (!/^https:\/\//i.test(value)) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    if (!parsed.hostname) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export async function probeSupabaseConnection(params: {
  supabaseUrl: string;
  supabaseAnonKey: string;
  supabaseServiceRoleKey: string;
}): Promise<DbProbeResult> {
  const details: string[] = [];
  const url = normalizeSupabaseHttpsUrl(params.supabaseUrl);
  if (!url) {
    return {
      ok: false,
      urlValid: false,
      authReachable: false,
      anonKeyAccepted: false,
      tables: [],
      summary: 'آدرس Supabase نامعتبر است. باید با https:// شروع شود و یک نشانی معتبر باشد.',
      details: ['قالب SUPABASE_URL باید دقیقاً به شکل https://PROJECT.supabase.co باشد.'],
    };
  }

  const anonKey = params.supabaseAnonKey.trim();
  const serviceKey = params.supabaseServiceRoleKey.trim();
  if (!anonKey || !serviceKey) {
    return {
      ok: false,
      urlValid: true,
      authReachable: false,
      anonKeyAccepted: false,
      tables: [],
      summary: 'کلیدهای Supabase ناقص هستند.',
      details: ['هر دو مقدار SUPABASE_ANON_KEY و SUPABASE_SERVICE_ROLE_KEY باید وارد شوند.'],
    };
  }

  let anonKeyAccepted = false;
  try {
    const anonResp = await fetch(`${url}/auth/v1/health`, {
      method: 'GET',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
      },
    });
    if (anonResp.ok) {
      anonKeyAccepted = true;
      details.push('کلید عمومی (anon) توسط Auth پذیرفته شد.');
    } else if (anonResp.status === 401) {
      anonKeyAccepted = false;
      details.push('کلید عمومی (anon) توسط Auth رد شد.');
    } else {
      // Some projects return 404 on /health but still accept the key on other endpoints.
      const settingsResp = await fetch(`${url}/auth/v1/settings`, {
        method: 'GET',
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`,
        },
      });
      anonKeyAccepted = settingsResp.ok;
      details.push(
        anonKeyAccepted
          ? 'کلید عمومی (anon) توسط Auth پذیرفته شد.'
          : `بررسی کلید عمومی ناموفق بود (کد ${settingsResp.status}).`
      );
    }
  } catch (err) {
    details.push(
      err instanceof Error
        ? `ارتباط با Auth از طریق کلید عمومی برقرار نشد: ${err.message}`
        : 'ارتباط با Auth از طریق کلید عمومی برقرار نشد.'
    );
  }

  const admin = createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });

  let authReachable = false;
  try {
    const { error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1 });
    if (error) {
      details.push(`اتصال Service Role به Auth ناموفق بود: ${error.message}`);
    } else {
      authReachable = true;
      details.push('اتصال Service Role به Supabase Auth برقرار شد.');
    }
  } catch (err) {
    details.push(
      err instanceof Error
        ? `اتصال Service Role به Auth ناموفق بود: ${err.message}`
        : 'اتصال Service Role به Auth ناموفق بود.'
    );
  }

  const tables: DbTableCheck[] = [];
  if (authReachable) {
    for (const tableName of REQUIRED_TABLES) {
      const result = await admin.from(tableName).select('*', { count: 'exact', head: true });
      if (result.error) {
        const missing = isTableMissingError(result.error);
        tables.push({
          name: tableName,
          exists: !missing,
          accessible: false,
          error: missing ? 'جدول در دیتابیس یافت نشد' : result.error.message,
        });
        details.push(
          missing
            ? `جدول public.${tableName} یافت نشد.`
            : `خواندن جدول public.${tableName} ناموفق بود: ${result.error.message}`
        );
      } else {
        tables.push({
          name: tableName,
          exists: true,
          accessible: true,
          error: null,
        });
        details.push(`جدول public.${tableName} در دسترس است.`);
      }
    }
  }

  const requiredPresent = tables.filter((t) => t.name !== 'admin_settings').every((t) => t.exists && t.accessible);
  const settingsTable = tables.find((t) => t.name === 'admin_settings');
  const ok = url !== null && authReachable && anonKeyAccepted && requiredPresent;

  let summary: string;
  if (!authReachable) {
    summary = 'اتصال به دیتابیس جدید برقرار نشد. آدرس پروژه و کلید Service Role را بررسی کنید.';
  } else if (!anonKeyAccepted) {
    summary = 'Auth در دسترس است اما کلید عمومی (anon) پذیرفته نشد.';
  } else if (!requiredPresent) {
    summary = 'اتصال برقرار شد اما بعضی جدول‌های ضروری حساب‌یار در این پروژه یافت نشدند.';
  } else if (settingsTable && !settingsTable.exists) {
    summary =
      'اتصال برقرار است و جدول‌های اصلی موجودند، اما جدول public.admin_settings هنوز ساخته نشده است. پس از اعمال، مهاجرت SQL تنظیمات را اجرا کنید.';
  } else {
    summary = 'اتصال به پروژه Supabase جدید با موفقیت تأیید شد و جدول‌های کلیدی در دسترس هستند.';
  }

  return {
    ok,
    urlValid: true,
    authReachable,
    anonKeyAccepted,
    tables,
    summary,
    details,
  };
}

export async function verifyAdminTokenAgainstCandidate(params: {
  supabaseUrl: string;
  supabaseServiceRoleKey: string;
  accessToken: string;
  adminEmail: string;
}): Promise<{ ok: boolean; error?: string }> {
  const url = normalizeSupabaseHttpsUrl(params.supabaseUrl);
  if (!url) {
    return { ok: false, error: 'آدرس Supabase نامعتبر است.' };
  }

  try {
    const admin = createClient(url, params.supabaseServiceRoleKey.trim(), {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    });
    const { data, error } = await admin.auth.getUser(params.accessToken);
    if (error || !data?.user?.email) {
      return {
        ok: false,
        error:
          'نشست فعلی ادمین روی پروژه جدید معتبر نیست. قبل از اعمال اتصال، مطمئن شوید همین حساب ادمین در پروژه مقصد وجود دارد؛ در غیر این صورت پس از جابه‌جایی از پنل خارج می‌شوید.',
      };
    }
    if (data.user.email.trim().toLowerCase() !== params.adminEmail.trim().toLowerCase()) {
      return {
        ok: false,
        error: 'ایمیل نشست فعلی با کاربر متناظر در پروژه مقصد هم‌خوانی ندارد.',
      };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'بررسی نشست ادمین روی پروژه مقصد ناموفق بود.',
    };
  }
}
