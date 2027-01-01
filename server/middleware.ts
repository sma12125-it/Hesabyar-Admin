import type { Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getConfigStatus, isAdminEmailAllowed } from './config.ts';
import { createEphemeralAnonClient, getAdminClient } from './supabase.ts';
import { ensureSettingsLoaded } from './settingsStore.ts';

export interface AuthenticatedAdmin {
  id: string;
  email: string;
  accessToken: string;
  aal: string | null;
  mfaEnabled: boolean;
}

declare global {
  namespace Express {
    interface Request {
      admin?: AuthenticatedAdmin;
    }
  }
}

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'تعداد درخواست‌های احراز هویت بیش از حد مجاز است. لطفاً چند دقیقه دیگر دوباره تلاش کنید.',
  },
});

export const adminLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'تعداد درخواست‌ها به سرور بیش از حد مجاز است. لطفاً کمی صبر کنید.',
  },
});

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  const parts = header.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') return null;
  const token = parts[1].trim();
  return token.length > 0 ? token : null;
}

export function decodeJwtAal(token: string): string | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payloadJson = Buffer.from(parts[1], 'base64url').toString('utf8');
    const payload = JSON.parse(payloadJson) as { aal?: unknown };
    return typeof payload.aal === 'string' ? payload.aal : null;
  } catch {
    return null;
  }
}

export interface TotpFactorRecord {
  id: string;
  friendly_name?: string;
  status: string;
  created_at: string;
}

export type TotpFactorsResult =
  | { ok: true; factors: TotpFactorRecord[]; verified: TotpFactorRecord[] }
  | { ok: false; status: number; code: string; error: string };

const MFA_CHECK_FAILED = {
  ok: false as const,
  status: 503,
  code: 'MFA_CHECK_FAILED',
  error: 'بررسی وضعیت ورود دومرحله‌ای ناموفق بود. لطفاً دوباره تلاش کنید.',
};

/**
 * Fail-closed TOTP factor lookup. A transport/API error must never be treated
 * as "MFA is disabled", otherwise an aal1 session could skip the aal2 gate.
 */
export async function listUserTotpFactors(userClient: SupabaseClient): Promise<TotpFactorsResult> {
  try {
    const { data: factorsData, error } = await userClient.auth.mfa.listFactors();
    if (error) {
      return MFA_CHECK_FAILED;
    }
    const factors = (factorsData?.totp || []).map((factor) => ({
      id: factor.id,
      friendly_name: factor.friendly_name,
      status: factor.status,
      created_at: factor.created_at,
    }));
    return {
      ok: true,
      factors,
      verified: factors.filter((factor) => factor.status === 'verified'),
    };
  } catch {
    return MFA_CHECK_FAILED;
  }
}

export function mfaRequiredResponse() {
  return {
    ok: false as const,
    status: 403,
    code: 'MFA_REQUIRED',
    error: 'تأیید ورود دومرحله‌ای (کد ۶ رقمی TOTP) برای دسترسی به پنل الزامی است.',
  };
}

export async function verifyAdminToken(token: string): Promise<{
  ok: boolean;
  status: number;
  error?: string;
  code?: string;
  admin?: AuthenticatedAdmin;
}> {
  try {
    await ensureSettingsLoaded();
  } catch {
    // Fall back to environment variables if settings cannot be loaded.
  }

  const status = getConfigStatus();
  if (!status.supabaseConfigured) {
    return {
      ok: false,
      status: 503,
      code: 'SUPABASE_NOT_CONFIGURED',
      error: 'پیکربندی Supabase روی سرور انجام نشده است.',
    };
  }

  try {
    const adminClient = getAdminClient();
    const { data, error } = await adminClient.auth.getUser(token);
    if (error || !data?.user) {
      return {
        ok: false,
        status: 401,
        code: 'INVALID_TOKEN',
        error: 'نشست شما منقضی شده یا نامعتبر است. لطفاً دوباره وارد شوید.',
      };
    }

    const user = data.user;
    if (!user.email || !user.email_confirmed_at) {
      return {
        ok: false,
        status: 403,
        code: 'EMAIL_NOT_CONFIRMED',
        error: 'ایمیل حساب ادمین تأیید نشده است.',
      };
    }

    if (!isAdminEmailAllowed(user.email)) {
      return {
        ok: false,
        status: 403,
        code: 'FORBIDDEN_EMAIL',
        error: 'این ایمیل در فهرست مدیران مجاز پنل حساب‌یار ثبت نشده است.',
      };
    }

    // Check if user has verified TOTP factors -> enforce aal2 (fail closed)
    const userClient = createEphemeralAnonClient(token);
    const factorsResult = await listUserTotpFactors(userClient);
    if (!factorsResult.ok) {
      return factorsResult;
    }
    const mfaEnabled = factorsResult.verified.length > 0;

    const aal = decodeJwtAal(token);
    if (mfaEnabled && aal !== 'aal2') {
      return mfaRequiredResponse();
    }

    return {
      ok: true,
      status: 200,
      admin: {
        id: user.id,
        email: user.email.toLowerCase(),
        accessToken: token,
        aal,
        mfaEnabled,
      },
    };
  } catch (err) {
    return {
      ok: false,
      status: 500,
      code: 'AUTH_CHECK_FAILED',
      error: err instanceof Error ? err.message : 'خطا در اعتبارسنجی دسترسی ادمین',
    };
  }
}

export async function requireAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({
      code: 'MISSING_TOKEN',
      error: 'برای دسترسی به این بخش باید وارد حساب ادمین شوید.',
    });
    return;
  }

  const verification = await verifyAdminToken(token);
  if (!verification.ok || !verification.admin) {
    res.status(verification.status).json({
      code: verification.code || 'UNAUTHORIZED',
      error: verification.error || 'دسترسی غیرمجاز است.',
    });
    return;
  }

  req.admin = verification.admin;
  next();
}
